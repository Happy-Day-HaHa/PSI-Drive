"""PSI Vision API.

흐름: 업로드(POST /sessions) → 자동 검증·변환(prepare) → 영역 지정 후 분석 요청(POST /analyze)
→ 상태 조회(GET /sessions/{id}) → 결과(analysis·track) → 사용자가 직접 삭제(DELETE).
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any, Literal

import cv2
from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import BaseModel, Field

from psi_vision import load_config
from psi_vision.scoring import PROTOCOLS
from psi_vision.video import ffmpeg_executable

from psi_api.vision import jobs
from psi_api.vision.store import ACTIVE, SessionStore

router = APIRouter(prefix="/api/vision", tags=["vision"])
_store: SessionStore | None = None


def store() -> SessionStore:
    global _store
    if _store is None:
        _store = SessionStore()
    return _store


def set_store(value: SessionStore | None) -> None:
    """테스트용."""
    global _store
    _store = value


def _error(status: int, code: str, message: str, hint: str | None = None) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message, "hint": hint})


def _session(session_id: str) -> dict[str, Any]:
    try:
        return store().get(session_id)
    except KeyError:
        raise _error(404, "not_found", "분석 기록을 찾을 수 없습니다. 삭제되었거나 보관 기간이 지났을 수 있습니다.") from None


def _public(session: dict[str, Any]) -> dict[str, Any]:
    hidden = {"stored_filename"}
    return {key: value for key, value in session.items() if key not in hidden}


def _participant(value: str | None) -> str | None:
    if not value:
        return None
    cleaned = re.sub(r"[^0-9A-Za-z가-힣_\-]", "", value)[:40]
    return cleaned or None


@router.get("/status")
def status() -> dict[str, Any]:
    config = load_config()
    return {
        "available": ffmpeg_executable() is not None,
        "config_version": config["version"],
        "opencv": cv2.__version__,
        "ffmpeg": ffmpeg_executable() is not None,
        "tracker": config["tracking"]["method"],
        "detector": None,
        "limits": config["upload"],
        "retention_hours": store().retention_hours,
        "protocols": PROTOCOLS,
        "default_repetitions": config["experiment"]["default_repetitions"],
    }


@router.post("/sessions", status_code=201)
async def upload(
    request: Request,
    filename: str = Query(..., max_length=200),
    mode: Literal["driving", "experiment"] = "driving",
    participant: str | None = Query(None, max_length=80),
    repetitions: int = Query(5, ge=2, le=20),
) -> dict[str, Any]:
    """영상 파일 바이트를 본문으로 그대로 받는다 (multipart 불필요, 진행률 표시 쉬움)."""
    config = load_config()
    limits = config["upload"]
    extension = Path(filename).suffix.lower().lstrip(".")
    if extension not in limits["allowed_extensions"]:
        raise _error(415, "unsupported_format", f"지원하지 않는 파일 형식입니다 (.{extension or '?'}).", "MP4, MOV, M4V, WebM 영상만 업로드할 수 있습니다.")
    max_bytes = limits["max_upload_mb"] * 1024 * 1024
    declared = int(request.headers.get("content-length") or 0)
    if declared > max_bytes:
        raise _error(413, "file_too_large", f"파일이 {limits['max_upload_mb']}MB보다 큽니다.", "1080p 이하로 30초 안팎만 촬영해 주세요.")

    session = store().create(
        mode=mode,
        participant=_participant(participant),
        protocol={"name": "alternate", "repetitions": repetitions} if mode == "experiment" else None,
        original_filename=Path(filename).name[:120],
        extension=extension,
        stored_filename=f"original.{extension}",
        size_bytes=0,
    )
    target = store().path(session["id"], session["stored_filename"])
    size = 0
    try:
        with target.open("wb") as output:
            async for chunk in request.stream():
                size += len(chunk)
                if size > max_bytes:
                    raise _error(413, "file_too_large", f"파일이 {limits['max_upload_mb']}MB보다 큽니다.")
                output.write(chunk)
    except HTTPException:
        store().delete(session["id"])
        raise
    except Exception:
        store().delete(session["id"])
        raise _error(400, "upload_interrupted", "업로드가 중간에 끊겼습니다.", "네트워크를 확인한 뒤 다시 시도해 주세요.") from None
    if size == 0:
        store().delete(session["id"])
        raise _error(400, "empty_file", "빈 파일입니다.")
    session = store().update(session["id"], size_bytes=size, status="preparing", stage="validate")
    jobs.submit(jobs.prepare, store(), session["id"])
    return _public(session)


@router.get("/sessions")
def list_sessions(participant: str | None = None) -> dict[str, Any]:
    store().purge_expired()
    return {"sessions": [_public(item) for item in store().list(_participant(participant))]}


@router.get("/sessions/{session_id}")
def get_session(session_id: str) -> dict[str, Any]:
    return _public(_session(session_id))


class AnalyzeRequest(BaseModel):
    calibration: dict[str, Any]
    mode: Literal["driving", "experiment"] | None = None
    repetitions: int | None = Field(None, ge=2, le=20)


@router.post("/sessions/{session_id}/analyze", status_code=202)
def start_analysis(session_id: str, body: AnalyzeRequest) -> dict[str, Any]:
    session = _session(session_id)
    if session["status"] in ACTIVE:
        raise _error(409, "busy", "이미 처리 중입니다. 잠시 후 다시 확인해 주세요.")
    if not session.get("video_info"):
        raise _error(409, "not_ready", "영상 준비가 끝나지 않았습니다.", "영상 변환에 실패했다면 다시 업로드해 주세요.")
    mode = body.mode or session["mode"]
    repetitions = body.repetitions or (session.get("protocol") or {}).get("repetitions") or load_config()["experiment"]["default_repetitions"]
    protocol = {"name": "alternate", "repetitions": repetitions} if mode == "experiment" else None
    session = store().update(session_id, status="queued", stage="queued", progress=0.0, mode=mode, protocol=protocol, calibration=body.calibration, error=None)
    jobs.submit(jobs.analyze, store(), session_id, body.calibration, mode, protocol)
    return _public(session)


@router.post("/sessions/{session_id}/retry", status_code=202)
def retry(session_id: str) -> dict[str, Any]:
    """실패한 단계부터 다시 처리한다."""
    session = _session(session_id)
    if session["status"] != "failed":
        raise _error(409, "not_failed", "실패한 분석만 다시 시도할 수 있습니다.")
    if session.get("video_info") and store().path(session_id, "video.mp4").exists():
        if not session.get("calibration"):
            return _public(store().update(session_id, status="ready", stage="calibrate", error=None))
        session = store().update(session_id, status="queued", stage="queued", progress=0.0, error=None)
        jobs.submit(jobs.analyze, store(), session_id, session["calibration"], session["mode"], session.get("protocol"))
        return _public(session)
    if store().path(session_id, session["stored_filename"]).exists():
        session = store().update(session_id, status="preparing", stage="validate", progress=0.0, error=None)
        jobs.submit(jobs.prepare, store(), session_id)
        return _public(session)
    raise _error(409, "source_missing", "원본 영상이 남아 있지 않아 다시 처리할 수 없습니다.", "영상을 다시 업로드해 주세요.")


def _file(session_id: str, name: str, media_type: str) -> FileResponse:
    _session(session_id)
    path = store().path(session_id, name)
    if not path.exists():
        raise _error(404, "not_found", "파일이 아직 준비되지 않았습니다.")
    return FileResponse(path, media_type=media_type, headers={"Cache-Control": "private, max-age=3600"})


@router.get("/sessions/{session_id}/video")
def video(session_id: str) -> FileResponse:
    return _file(session_id, "video.mp4", "video/mp4")


@router.get("/sessions/{session_id}/poster.jpg")
def poster(session_id: str) -> FileResponse:
    return _file(session_id, "poster.jpg", "image/jpeg")


@router.get("/sessions/{session_id}/analysis")
def analysis(session_id: str) -> Response:
    return _file(session_id, "analysis.json", "application/json")


@router.get("/sessions/{session_id}/track")
def track(session_id: str) -> Response:
    return _file(session_id, "track.json", "application/json")


@router.delete("/sessions/{session_id}")
def delete(session_id: str) -> JSONResponse:
    session = _session(session_id)
    if session["status"] in ("analyzing", "preparing"):
        raise _error(409, "busy", "처리 중에는 삭제할 수 없습니다. 끝난 뒤 다시 시도해 주세요.")
    store().delete(session_id)
    return JSONResponse({"deleted": session_id})
