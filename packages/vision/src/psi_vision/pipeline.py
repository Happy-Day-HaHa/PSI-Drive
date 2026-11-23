"""분석 파이프라인: 보정값 검증 → 발 추적 → 페달 영역 상태 → 이벤트·전환 → 움직임 지표 → (실험 모드) 점수."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Callable

import cv2
import numpy as np

from psi_vision.errors import VisionError
from psi_vision.events import build_events, build_transitions, movement_events, rapid_alternations
from psi_vision.geometry import Box, coverage, iou, to_pixels
from psi_vision.motion import analyze_motion, duration_stats
from psi_vision.scoring import score_driving, score_experiment
from psi_vision.tracking import TrackFrame, track_frames
from psi_vision.video import VideoInfo, iter_frames, read_frame_times_us
from psi_vision.zones import PEDALS, build_segments, classify_frames, frame_zones

SCHEMA = "psi.vision.analysis/1"
TRACK_SCHEMA = "psi.vision.track/1"
ProgressFn = Callable[[float, str], None]


def _box(value: Any, name: str) -> Box:
    try:
        x, y, w, h = (float(v) for v in value)
    except (TypeError, ValueError) as exc:
        raise VisionError("invalid_calibration", f"{name} 영역 값이 올바르지 않습니다.") from exc
    if w <= 0 or h <= 0 or x < -0.01 or y < -0.01 or x + w > 1.01 or y + h > 1.01:
        raise VisionError("region_out_of_bounds", f"{name} 영역이 화면 밖에 있습니다.", "영상 안쪽에 다시 그려 주세요.")
    return (max(0.0, x), max(0.0, y), min(w, 1.0 - max(0.0, x)), min(h, 1.0 - max(0.0, y)))


def validate_calibration(calibration: dict[str, Any], info: VideoInfo) -> dict[str, Any]:
    names = {"accel": "가속페달", "brake": "브레이크페달", "foot": "발"}
    missing = [names[key] for key in names if key not in calibration]
    if missing:
        raise VisionError("invalid_calibration", f"{', '.join(missing)} 영역을 지정해 주세요.")
    boxes = {key: _box(calibration[key], names[key]) for key in names}
    for key in names:
        w_px, h_px = boxes[key][2] * info.width, boxes[key][3] * info.height
        if w_px < 8 or h_px < 8:
            raise VisionError("region_too_small", f"{names[key]} 영역이 너무 작습니다.", "확대해서 조금 더 크게 그려 주세요.")
    if iou(boxes["accel"], boxes["brake"]) > 0.2 or coverage(boxes["accel"], boxes["brake"]) > 0.5 or coverage(boxes["brake"], boxes["accel"]) > 0.5:
        raise VisionError("regions_overlap", "가속페달과 브레이크페달 영역이 너무 많이 겹칩니다.", "각 페달의 발판 부분만 따로 지정해 주세요.")
    start = int(calibration.get("start_frame", 0))
    if start < 0 or start >= max(1, info.frame_count):
        raise VisionError("start_frame_out_of_range", "분석 시작 프레임이 영상 범위를 벗어났습니다.")
    result: dict[str, Any] = {"start_frame": start, **{key: list(boxes[key]) for key in names}}
    if calibration.get("start_time_us") is not None:
        start_time = int(calibration["start_time_us"])
        if start_time < 0 or start_time > info.duration_us:
            raise VisionError("start_frame_out_of_range", "분석 시작 시각이 영상 범위를 벗어났습니다.")
        result["start_time_us"] = start_time
    return result


def resolve_start_frame(path: str | Path, calibration: dict[str, Any]) -> dict[str, Any]:
    """화면에서 고른 시각(start_time_us)을 실제 프레임 번호로 바꾼다. 가변 프레임레이트에서도 같은 프레임을 가리킨다."""
    if "start_time_us" not in calibration:
        return calibration
    times = read_frame_times_us(path)
    if times.size == 0:
        raise VisionError("decode_failed", "분석용 영상을 읽을 수 없습니다.")
    index = int(np.argmin(np.abs(times - calibration["start_time_us"])))
    return {**calibration, "start_frame": index, "start_time_us": int(times[index])}


def analyze_video(
    path: str | Path,
    info: VideoInfo,
    calibration: dict[str, Any],
    *,
    mode: str,
    protocol: dict[str, Any] | None,
    config: dict[str, Any],
    progress: ProgressFn | None = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """(analysis, track) 두 JSON 문서를 돌려준다."""
    calibration = resolve_start_frame(path, validate_calibration(calibration, info))
    start = calibration["start_frame"]
    total = max(1, info.frame_count - start)

    def on_frame(index: int) -> None:
        if progress and (index - start) % 10 == 0:
            progress(min(0.98, (index - start + 1) / total), "tracking")

    frames, size, stride, tracker_name = track_frames(
        iter_frames(path), start, tuple(calibration["foot"]), (info.width, info.height), info.fps, config, on_frame
    )
    if progress:
        progress(0.99, "events")
    width, height = size
    regions = {name: to_pixels(tuple(calibration[name]), width, height) for name in PEDALS}
    times = [frame.t_us for frame in frames]
    intervals = np.diff(times) if len(times) > 1 else np.array([int(1e6 / max(info.fps, 1))])
    frame_interval = int(np.median(intervals))

    raw_zones, coverages = classify_frames(frames, regions, config)
    segments = build_segments(frames, raw_zones, frame_interval, config)
    zones = frame_zones(segments, len(frames))
    events = build_events(segments, times, [frame.index for frame in frames])
    transitions = build_transitions(segments, times)
    motion = analyze_motion(frames, regions, transitions, config)
    events = sorted(events + movement_events(transitions, [frame.index for frame in frames]), key=lambda event: event["t_us"])
    per_frame_motion = motion.pop("per_frame")
    patterns = {"rapid_alternations": rapid_alternations(transitions, config), "sudden_changes": motion.pop("sudden_changes")}

    tracked = [frame for frame in frames if frame.status == "tracked"]
    tracking_coverage = len(tracked) / len(frames)
    lost_segments = [{"start_us": s.start_us, "end_us": s.end_us, "duration_us": s.duration_us} for s in segments if s.zone == "unknown"]
    confidences = [frame.confidence for frame in tracked[1:]]

    switches = [item for item in transitions if item["kind"] == "switch"]
    valid_switches = [item for item in switches if item["valid"]]
    summary = {
        "switch_count": len(switches),
        "valid_switch_count": len(valid_switches),
        "excluded_switch_count": len(switches) - len(valid_switches),
        "return_count": sum(1 for item in transitions if item["kind"] == "return" and item["valid"]),
        "all": duration_stats([item["duration_us"] for item in valid_switches]),
        "by_direction": {
            direction: duration_stats([item["duration_us"] for item in valid_switches if item["direction"] == direction])
            for direction in ("accel->brake", "brake->accel")
        },
        "time_in_zone_us": {zone: sum(s.duration_us for s in segments if s.zone == zone) for zone in ("accel", "brake", "between", "ambiguous", "unknown")},
    }

    warnings = []
    if tracking_coverage < config["experiment_scoring"]["min_tracking_coverage"]:
        warnings.append({"code": "low_tracking_coverage", "message": f"발 추적 성공률이 {tracking_coverage * 100:.0f}%입니다. 추적이 끊긴 구간의 결과는 '판별 불가'로 표시됩니다."})
    if not any(s.zone in PEDALS for s in segments):
        warnings.append({"code": "no_pedal_contact", "message": "발이 어느 페달 영역에도 들어가지 않았습니다. 페달 영역을 발판 위치에 맞게 다시 지정해 보세요."})
    elif not switches:
        warnings.append({"code": "no_transitions", "message": "페달 사이 전환이 감지되지 않았습니다."})
    if summary["excluded_switch_count"]:
        warnings.append({"code": "transitions_excluded", "message": f"추적이 끊긴 전환 {summary['excluded_switch_count']}회는 시간 통계에서 제외했습니다."})
    if frame_interval > 0 and 1e6 / frame_interval < 24:
        warnings.append({"code": "low_fps", "message": f"분석 프레임 간격이 {frame_interval / 1000:.0f}ms라 시간 측정 오차가 큽니다."})

    if mode == "experiment":
        score = score_experiment(protocol=protocol or {"name": "alternate"}, segments=segments, transitions=transitions, coverage=tracking_coverage, config=config)
    else:
        score = score_driving(segments=segments, transitions=transitions, rapid=patterns["rapid_alternations"], coverage=tracking_coverage, config=config)

    analysis = {
        "schema": SCHEMA,
        "config_version": config["version"],
        "mode": mode,
        "engine": {"tracker": tracker_name, "opencv": cv2.__version__, "detector": None},
        "video": {**info.to_dict(), "analysis_width": width, "analysis_height": height, "stride": stride, "frame_interval_us": frame_interval, "analyzed_frames": len(frames)},
        "calibration": calibration,
        "measurement_basis": "영상상 발 박스와 페달 영역의 겹침으로 추정한 접근·이탈입니다. 실제 페달 입력(압력)은 측정하지 않았습니다.",
        "tracking": {
            "coverage": round(tracking_coverage, 4),
            "tracked_frames": len(tracked),
            "lost_frames": len(frames) - len(tracked),
            "mean_confidence": round(float(np.mean(confidences)), 4) if confidences else None,
            "lost_segments": lost_segments,
        },
        "segments": [s.to_dict() for s in segments],
        "events": events,
        "transitions": transitions,
        "summary": summary,
        "motion": motion,
        "patterns": patterns,
        "warnings": warnings,
        "score": score,
    }
    track = {
        "schema": TRACK_SCHEMA,
        "config_version": config["version"],
        "coordinate_space": "normalized_0_1",
        "analysis_size": [width, height],
        "frame_interval_us": frame_interval,
        "regions": {name: calibration[name] for name in PEDALS},
        "frames": [_frame_record(frame, zones[k], raw_zones[k], coverages[k], per_frame_motion[k], width, height) for k, frame in enumerate(frames)],
    }
    return analysis, track


def _frame_record(frame: TrackFrame, zone: str, raw_zone: str, covered: dict[str, float], motion: dict[str, Any] | None, width: int, height: int) -> dict[str, Any]:
    record: dict[str, Any] = {"index": frame.index, "t_us": frame.t_us, "status": frame.status, "confidence": frame.confidence, "zone": zone}
    if raw_zone != zone:
        record["raw_zone"] = raw_zone
    if frame.box is not None:
        x, y, w, h = frame.box
        record["box"] = [round(x / width, 4), round(y / height, 4), round(w / width, 4), round(h / height, 4)]
        record["center"] = [round((x + w / 2) / width, 4), round((y + h / 2) / height, 4)]
        record["coverage"] = {key: round(value, 3) for key, value in covered.items()}
    if frame.shift != (0.0, 0.0):
        record["camera_shift"] = [round(frame.shift[0] / width, 4), round(frame.shift[1] / height, 4)]
    if motion:
        record.update(motion)
    return record
