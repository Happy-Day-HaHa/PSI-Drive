"""분석 세션 저장소 (로컬 파일).

세션마다 폴더 하나를 쓴다. MVP에서는 DB·오브젝트 스토리지 없이 동작하도록 파일로 두고,
이후 PostgreSQL + S3로 옮길 때 이 모듈만 바꾼다.

    <data_dir>/<session_id>/
        session.json   상태·메타데이터
        original.<ext> 업로드 원본 (사본 생성 후 기본 삭제)
        video.mp4      분석·재생용 H.264 사본 (음성·위치 메타데이터 제거)
        poster.jpg     첫 프레임
        analysis.json  이벤트·전환·지표·점수
        track.json     프레임별 발 위치
"""

from __future__ import annotations

import json
import os
import re
import secrets
import shutil
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

SESSION_ID = re.compile(r"^pv_[0-9a-f]{16}$")
ACTIVE = ("preparing", "queued", "analyzing")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def default_data_dir() -> Path:
    env = os.environ.get("PSI_VISION_DATA_DIR")
    if env:
        return Path(env)
    return Path(__file__).resolve().parents[4] / "data" / "vision"


class SessionStore:
    def __init__(self, root: Path | None = None, retention_hours: float | None = None):
        self.root = Path(root or default_data_dir())
        self.root.mkdir(parents=True, exist_ok=True)
        self.retention_hours = float(retention_hours if retention_hours is not None else os.environ.get("PSI_VISION_RETENTION_HOURS", 168))
        self._lock = threading.Lock()

    # 경로 ---------------------------------------------------------------
    def folder(self, session_id: str) -> Path:
        if not SESSION_ID.match(session_id):
            raise KeyError(session_id)
        return self.root / session_id

    def path(self, session_id: str, name: str) -> Path:
        return self.folder(session_id) / name

    # 세션 ---------------------------------------------------------------
    def create(self, **fields: Any) -> dict[str, Any]:
        session_id = f"pv_{secrets.token_hex(8)}"
        self.folder(session_id).mkdir(parents=True)
        created = datetime.now(timezone.utc)
        session = {
            "id": session_id,
            "created_at": created.isoformat(timespec="seconds"),
            "updated_at": created.isoformat(timespec="seconds"),
            "expires_at": (created + timedelta(hours=self.retention_hours)).isoformat(timespec="seconds"),
            "status": "uploading",
            "stage": "upload",
            "progress": 0.0,
            "error": None,
            "warnings": [],
            "calibration": None,
            "summary": None,
            **fields,
        }
        self.save(session)
        return session

    def get(self, session_id: str) -> dict[str, Any]:
        path = self.path(session_id, "session.json")
        if not path.exists():
            raise KeyError(session_id)
        return json.loads(path.read_text(encoding="utf-8"))

    def save(self, session: dict[str, Any]) -> None:
        session["updated_at"] = _now()
        self.write_json(session["id"], "session.json", session)

    def update(self, session_id: str, **fields: Any) -> dict[str, Any]:
        with self._lock:
            session = self.get(session_id)
            session.update(fields)
            self.save(session)
            return session

    def write_json(self, session_id: str, name: str, data: Any) -> None:
        target = self.path(session_id, name)
        temporary = target.with_suffix(target.suffix + ".tmp")
        temporary.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        os.replace(temporary, target)

    def read_json(self, session_id: str, name: str) -> Any:
        path = self.path(session_id, name)
        if not path.exists():
            raise KeyError(name)
        return json.loads(path.read_text(encoding="utf-8"))

    def list(self, participant: str | None = None) -> list[dict[str, Any]]:
        sessions = []
        for folder in self.root.glob("pv_*"):
            try:
                session = self.get(folder.name)
            except (KeyError, json.JSONDecodeError):
                continue
            if participant and session.get("participant") != participant:
                continue
            sessions.append(session)
        return sorted(sessions, key=lambda item: item["created_at"], reverse=True)

    def delete(self, session_id: str) -> None:
        folder = self.folder(session_id)
        if not folder.exists():
            raise KeyError(session_id)
        shutil.rmtree(folder)

    # 운영 ---------------------------------------------------------------
    def purge_expired(self) -> list[str]:
        """보관 기간이 지난 세션(영상·결과 전체)을 지운다."""
        removed = []
        now = datetime.now(timezone.utc)
        for session in self.list():
            expires = datetime.fromisoformat(session["expires_at"])
            if expires <= now and session["status"] not in ACTIVE:
                self.delete(session["id"])
                removed.append(session["id"])
        # 업로드 중 끊겨 session.json이 없는 폴더
        for folder in self.root.glob("pv_*"):
            if not (folder / "session.json").exists() and time.time() - folder.stat().st_mtime > 3600:
                shutil.rmtree(folder, ignore_errors=True)
        return removed

    def recover_interrupted(self) -> list[str]:
        """서버가 처리 중에 꺼졌던 세션을 실패로 표시해 다시 시도할 수 있게 한다."""
        recovered = []
        for session in self.list():
            if session["status"] in ACTIVE or session["status"] == "uploading":
                self.update(
                    session["id"],
                    status="failed",
                    error={"code": "interrupted", "message": "서버가 다시 시작되어 처리가 중단되었습니다.", "hint": "다시 시도 버튼을 눌러 주세요."},
                )
                recovered.append(session["id"])
        return recovered
