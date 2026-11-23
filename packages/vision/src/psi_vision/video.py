"""영상 확인·검증·정규화.

업로드 원본은 코덱·회전·가변 프레임레이트가 제각각이다. 분석과 브라우저 재생이 같은 프레임 시각을
쓰도록 ffmpeg로 H.264 사본을 만들고, 이후 모든 단계는 이 사본만 사용한다.
"""

from __future__ import annotations

import subprocess
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Callable, Iterator

import cv2
import numpy as np

from psi_vision.errors import VisionError

ProgressFn = Callable[[float], None]


@dataclass(frozen=True)
class VideoInfo:
    width: int
    height: int
    fps: float
    frame_count: int
    duration_us: int
    codec: str

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def _fourcc(value: float) -> str:
    code = int(value)
    text = "".join(chr((code >> (8 * i)) & 0xFF) for i in range(4))
    return text.strip("\x00").strip() or "unknown"


def probe_video(path: str | Path) -> VideoInfo:
    """OpenCV로 열어 첫 프레임까지 디코딩되는지 확인한다. 회전 메타데이터는 적용된 크기를 돌려준다."""
    cap = cv2.VideoCapture(str(path))
    try:
        if not cap.isOpened():
            raise VisionError("decode_failed", "영상 파일을 열 수 없습니다.", "MP4(H.264) 또는 MOV 형식으로 다시 저장해 업로드해 주세요.")
        ok, frame = cap.read()
        if not ok or frame is None:
            raise VisionError("decode_failed", "영상에서 프레임을 읽을 수 없습니다.", "파일이 손상되었거나 지원하지 않는 코덱일 수 있습니다.")
        height, width = frame.shape[:2]
        fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
        frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        codec = _fourcc(cap.get(cv2.CAP_PROP_FOURCC))
    finally:
        cap.release()

    if fps <= 0 or fps > 1000 or frame_count <= 0:
        # MediaRecorder(WebM) 등은 길이 정보가 없다. 전체를 디코딩해 센다.
        frame_count, duration_s = _count_frames(path)
        fps = frame_count / duration_s if duration_s > 0 else 0.0
    else:
        duration_s = frame_count / fps
    if fps <= 0:
        raise VisionError("decode_failed", "영상의 프레임레이트를 확인할 수 없습니다.", "다른 앱으로 다시 저장해 업로드해 주세요.")
    return VideoInfo(width, height, round(fps, 3), frame_count, int(round(duration_s * 1e6)), codec)


def _count_frames(path: str | Path) -> tuple[int, float]:
    import imageio_ffmpeg

    try:
        return imageio_ffmpeg.count_frames_and_secs(str(path))
    except Exception as exc:  # noqa: BLE001 - ffmpeg 오류 메시지는 사용자에게 의미가 없다
        raise VisionError("decode_failed", "영상 길이를 확인할 수 없습니다.", "파일이 손상되었을 수 있습니다.") from exc


def validate_upload(info: VideoInfo, size_bytes: int, extension: str, config: dict[str, Any]) -> list[dict[str, str]]:
    """업로드 제한을 확인한다. 치명적이면 VisionError, 분석은 가능하지만 주의할 점은 경고로 돌려준다."""
    limits = config["upload"]
    if extension.lower().lstrip(".") not in limits["allowed_extensions"]:
        raise VisionError("unsupported_format", f"지원하지 않는 파일 형식입니다 (.{extension}).", "MP4, MOV, M4V, WebM 영상만 업로드할 수 있습니다.")
    if size_bytes > limits["max_upload_mb"] * 1024 * 1024:
        raise VisionError("file_too_large", f"파일이 {limits['max_upload_mb']}MB보다 큽니다.", "1080p 이하 해상도로 30초 안팎만 촬영해 주세요.")
    duration_s = info.duration_us / 1e6
    if duration_s < limits["min_duration_s"]:
        raise VisionError("too_short", f"영상이 너무 짧습니다 ({duration_s:.1f}초).", f"최소 {limits['min_duration_s']:g}초 이상 촬영해 주세요.")
    if duration_s > limits["max_duration_s"]:
        raise VisionError("too_long", f"영상이 너무 깁니다 ({duration_s:.0f}초).", f"분석할 구간만 {limits['max_duration_s']}초 이내로 잘라 업로드해 주세요.")
    if min(info.width, info.height) < limits["min_short_side_px"]:
        raise VisionError("low_resolution", f"해상도가 너무 낮습니다 ({info.width}×{info.height}).", "720p 이상으로 촬영해 주세요.")

    warnings = []
    if info.fps < 24:
        warnings.append({"code": "low_fps", "message": f"프레임레이트가 {info.fps:.0f}fps로 낮아 시간 측정 오차가 ±{500 / info.fps:.0f}ms까지 커집니다."})
    return warnings


def ffmpeg_executable() -> str | None:
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:  # noqa: BLE001
        return None


def normalize_video(src: str | Path, dst: str | Path, config: dict[str, Any], duration_us: int, progress: ProgressFn | None = None) -> None:
    """회전을 적용하고 음성·메타데이터(위치 포함)를 지운 H.264 사본을 만든다.

    프레임 시각은 원본 PTS를 유지한다(가변 프레임레이트를 고정으로 바꾸지 않는다).
    """
    exe = ffmpeg_executable()
    if exe is None:
        raise VisionError("ffmpeg_missing", "서버에 영상 변환 도구(ffmpeg)가 없습니다.", "관리자: pip install imageio-ffmpeg")
    norm = config["normalize"]
    long_side = int(norm["max_long_side_px"])
    scale = (
        f"scale=w='if(gte(iw,ih),trunc(min(iw,{long_side})/2)*2,-2)'"
        f":h='if(gte(iw,ih),-2,trunc(min(ih,{long_side})/2)*2)'"
    )
    command = [
        exe, "-y", "-hide_banner", "-loglevel", "error", "-nostats", "-progress", "pipe:1",
        "-i", str(src),
        "-map", "0:v:0", "-map_metadata", "-1", "-vf", scale,
        "-c:v", "libx264", "-preset", "veryfast", "-crf", str(norm["crf"]), "-g", str(norm["gop_frames"]),
        "-pix_fmt", "yuv420p", "-fps_mode", "vfr", "-movflags", "+faststart",
    ]
    if norm.get("strip_audio", True):
        command.append("-an")
    command.append(str(dst))

    timeout_s = max(120.0, duration_us / 1e6 * 20)
    process = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    try:
        assert process.stdout is not None
        for line in process.stdout:
            if progress and line.startswith("out_time_us=") and duration_us > 0:
                try:
                    progress(min(1.0, max(0.0, int(line.split("=", 1)[1]) / duration_us)))
                except ValueError:
                    pass
        process.wait(timeout=timeout_s)
    except subprocess.TimeoutExpired as exc:
        process.kill()
        raise VisionError("normalize_failed", "영상 변환 시간이 초과되었습니다.", "더 짧거나 낮은 해상도의 영상을 업로드해 주세요.") from exc
    if process.returncode != 0 or not Path(dst).exists():
        detail = (process.stderr.read() if process.stderr else "")[-400:]
        raise VisionError("normalize_failed", "영상을 분석용 형식으로 변환하지 못했습니다.", detail.strip() or None)


def read_frame_times_us(path: str | Path) -> np.ndarray:
    """모든 프레임의 표시 시각(µs). 브라우저 재생 시각과 같은 PTS 기준이다."""
    cap = cv2.VideoCapture(str(path))
    times = []
    try:
        while cap.grab():
            times.append(int(round(cap.get(cv2.CAP_PROP_POS_MSEC) * 1000)))
    finally:
        cap.release()
    return np.asarray(times, dtype=np.int64)


def iter_frames(path: str | Path) -> Iterator[tuple[int, int, np.ndarray]]:
    """(프레임 번호, 표시 시각 µs, BGR 프레임)."""
    cap = cv2.VideoCapture(str(path))
    if not cap.isOpened():
        raise VisionError("decode_failed", "분석용 영상을 열 수 없습니다.")
    index = 0
    try:
        while True:
            ok, frame = cap.read()
            if not ok or frame is None:
                break
            yield index, int(round(cap.get(cv2.CAP_PROP_POS_MSEC) * 1000)), frame
            index += 1
    finally:
        cap.release()


def frame_jpeg(path: str | Path, index: int = 0, max_long_side: int = 960) -> bytes:
    cap = cv2.VideoCapture(str(path))
    try:
        if index > 0:
            cap.set(cv2.CAP_PROP_POS_FRAMES, index)
        ok, frame = cap.read()
    finally:
        cap.release()
    if not ok or frame is None:
        raise VisionError("decode_failed", "프레임을 읽을 수 없습니다.")
    height, width = frame.shape[:2]
    scale = min(1.0, max_long_side / max(height, width))
    if scale < 1.0:
        frame = cv2.resize(frame, (int(width * scale), int(height * scale)), interpolation=cv2.INTER_AREA)
    ok, buffer = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 82])
    if not ok:
        raise VisionError("decode_failed", "미리보기 이미지를 만들 수 없습니다.")
    return buffer.tobytes()
