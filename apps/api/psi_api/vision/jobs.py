"""백그라운드 처리. MVP는 API 프로세스 안의 단일 작업 스레드로 돌린다.

영상 처리는 CPU를 많이 쓰므로 한 번에 하나씩 처리한다. 사용자가 늘면 같은 함수를
기존 Celery 워커(workers/)의 태스크로 옮긴다.
"""

from __future__ import annotations

import logging
import time
import traceback
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from psi_vision import VisionError, analyze_video, load_config, normalize_video, probe_video, validate_upload
from psi_vision.video import VideoInfo, frame_jpeg

from psi_api.vision.store import SessionStore

log = logging.getLogger("psi_api.vision")
_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="psi-vision")


class Progress:
    """진행률을 0.4초마다만 기록해 파일 쓰기를 줄인다."""

    def __init__(self, store: SessionStore, session_id: str, stage: str, start: float, span: float):
        self.store, self.session_id, self.stage, self.start, self.span = store, session_id, stage, start, span
        self.last = 0.0

    def __call__(self, fraction: float, stage: str | None = None) -> None:
        now = time.monotonic()
        if now - self.last < 0.4:
            return
        self.last = now
        self.store.update(self.session_id, stage=stage or self.stage, progress=round(self.start + self.span * fraction, 3))


def _fail(store: SessionStore, session_id: str, stage: str, error: VisionError) -> None:
    store.update(session_id, status="failed", stage=stage, error=error.to_dict())


def _unexpected(store: SessionStore, session_id: str, stage: str) -> None:
    log.error("vision job failed: %s", traceback.format_exc())
    store.update(
        session_id,
        status="failed",
        stage=stage,
        error={"code": "internal_error", "message": "처리 중 예기치 않은 오류가 발생했습니다.", "hint": "다시 시도해도 같으면 영상을 다른 형식으로 저장해 업로드해 주세요."},
    )


def prepare(store: SessionStore, session_id: str) -> None:
    """업로드 원본 검증 → 분석·재생용 사본 생성 → 영역 지정 대기."""
    config = load_config()
    session = store.get(session_id)
    original = store.path(session_id, session["stored_filename"])
    try:
        store.update(session_id, status="preparing", stage="validate", progress=0.02, error=None)
        info = probe_video(original)
        warnings = validate_upload(info, session["size_bytes"], session["extension"], config)
        store.update(session_id, source_info=info.to_dict(), warnings=warnings, stage="normalize", progress=0.08)
        proxy = store.path(session_id, "video.mp4")
        normalize_video(original, proxy, config, info.duration_us, Progress(store, session_id, "normalize", 0.08, 0.87))
        video = probe_video(proxy)
        store.path(session_id, "poster.jpg").write_bytes(frame_jpeg(proxy, 0))
        if not config["normalize"].get("keep_original", False):
            original.unlink(missing_ok=True)
        store.update(session_id, status="ready", stage="calibrate", progress=1.0, video_info=video.to_dict(), original_deleted=not original.exists())
    except VisionError as error:
        _fail(store, session_id, "prepare", error)
    except Exception:  # noqa: BLE001
        _unexpected(store, session_id, "prepare")


def analyze(store: SessionStore, session_id: str, calibration: dict[str, Any], mode: str, protocol: dict[str, Any] | None) -> None:
    config = load_config()
    session = store.get(session_id)
    try:
        info = VideoInfo(**session["video_info"])
        store.update(session_id, status="analyzing", stage="tracking", progress=0.0, error=None)
        analysis, track = analyze_video(
            store.path(session_id, "video.mp4"), info, calibration, mode=mode, protocol=protocol, config=config,
            progress=Progress(store, session_id, "tracking", 0.0, 1.0),
        )
        analysis["session_id"] = session_id
        store.write_json(session_id, "track.json", track)
        store.write_json(session_id, "analysis.json", analysis)
        score = analysis["score"]
        store.update(
            session_id,
            status="completed",
            stage="done",
            progress=1.0,
            calibration=analysis["calibration"],
            analysis_warnings=analysis["warnings"],
            summary={
                "config_version": analysis["config_version"],
                "tracking_coverage": analysis["tracking"]["coverage"],
                "switch_count": analysis["summary"]["switch_count"],
                "valid_switch_count": analysis["summary"]["valid_switch_count"],
                "median_transition_us": analysis["summary"]["all"]["median_us"],
                "score": score["overall"] if score else None,
                "score_kind": score["kind"] if score else None,
                "score_components": {key: item["score"] for key, item in score["components"].items()} if score else None,
            },
        )
    except VisionError as error:
        _fail(store, session_id, "analyze", error)
    except Exception:  # noqa: BLE001
        _unexpected(store, session_id, "analyze")


def submit(function, *args) -> None:  # noqa: ANN001
    _executor.submit(function, *args)
