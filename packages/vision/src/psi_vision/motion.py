"""발 중심 좌표의 운동학 지표.

거리는 실제 cm가 아니라 '페달 간 거리'(두 페달 영역 중심 사이 거리)를 1로 둔 상대 단위다.
카메라 위치·화각을 보정하지 않으므로 다른 촬영 간 절대 비교는 할 수 없다.
"""

from __future__ import annotations

import math
from statistics import median
from typing import Any

import numpy as np

from psi_vision.geometry import Box, center
from psi_vision.tracking import TrackFrame


def pedal_distance(regions: dict[str, Box]) -> float:
    (ax, ay), (bx, by) = center(regions["accel"]), center(regions["brake"])
    return math.hypot(ax - bx, ay - by)


def centers(frames: list[TrackFrame]) -> np.ndarray:
    points = np.full((len(frames), 2), np.nan)
    for k, frame in enumerate(frames):
        box = frame.stabilized_box()
        if box is not None:
            points[k] = center(box)
    return points


def smooth(points: np.ndarray, window: int) -> np.ndarray:
    """추적이 이어진 구간 안에서만 이동평균. 끊긴 구간을 넘어 섞지 않는다."""
    if window <= 1:
        return points.copy()
    half = window // 2
    out = points.copy()
    valid = ~np.isnan(points[:, 0])
    for k in range(len(points)):
        if not valid[k]:
            continue
        lo, hi = k, k
        while lo - 1 >= 0 and valid[lo - 1] and k - (lo - 1) <= half:
            lo -= 1
        while hi + 1 < len(points) and valid[hi + 1] and (hi + 1) - k <= half:
            hi += 1
        out[k] = points[lo : hi + 1].mean(axis=0)
    return out


def _speeds(points: np.ndarray, times_s: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """프레임별 속도 벡터와 크기 (단위/s). 앞뒤 프레임이 모두 추적된 경우만 계산한다."""
    n = len(points)
    velocity = np.full((n, 2), np.nan)
    for k in range(n):
        lo, hi = max(0, k - 1), min(n - 1, k + 1)
        if hi == lo or np.isnan(points[lo, 0]) or np.isnan(points[hi, 0]):
            continue
        dt = times_s[hi] - times_s[lo]
        if dt > 0:
            velocity[k] = (points[hi] - points[lo]) / dt
    return velocity, np.hypot(velocity[:, 0], velocity[:, 1])


def _path_length(points: np.ndarray) -> float:
    total = 0.0
    for k in range(1, len(points)):
        if not (np.isnan(points[k, 0]) or np.isnan(points[k - 1, 0])):
            total += float(np.hypot(*(points[k] - points[k - 1])))
    return total


def count_reversals(progress: list[float], deadband: float) -> int:
    """진행 방향이 deadband 이상 되돌아간 횟수 (지그재그 꼭짓점 수)."""
    if len(progress) < 3:
        return 0
    reversals = 0
    direction = 0
    reference = progress[0]
    for value in progress[1:]:
        if direction == 0:
            if abs(value - reference) >= deadband:
                direction = 1 if value > reference else -1
                reference = value
        elif (value - reference) * direction > 0:
            reference = value  # 같은 방향으로 계속 진행
        elif abs(value - reference) >= deadband:
            reversals += 1
            direction = -direction
            reference = value
    return reversals


def analyze_motion(frames: list[TrackFrame], regions: dict[str, Box], transitions: list[dict[str, Any]], config: dict[str, Any]) -> dict[str, Any]:
    cfg = config["motion"]
    scale = pedal_distance(regions)
    raw = centers(frames) / scale  # 페달 간 거리 단위
    points = smooth(raw, cfg["smoothing_frames"])
    times_s = np.array([frame.t_us for frame in frames], dtype=float) / 1e6
    velocity, speed = _speeds(points, times_s)

    # 급격한 위치 변화: 속도 변화율(가속도)의 크기가 임계값을 넘는 프레임들을 하나의 사건으로 묶는다.
    acceleration = np.full(len(frames), np.nan)
    for k in range(1, len(frames) - 1):
        if np.isnan(velocity[k - 1, 0]) or np.isnan(velocity[k + 1, 0]):
            continue
        dt = times_s[k + 1] - times_s[k - 1]
        if dt > 0:
            acceleration[k] = float(np.hypot(*(velocity[k + 1] - velocity[k - 1])) / dt)
    sudden: list[dict[str, Any]] = []
    for k, value in enumerate(acceleration):
        if np.isnan(value) or value < cfg["sudden_change_accel"]:
            continue
        if sudden and k - sudden[-1]["_last"] <= 1:
            sudden[-1]["_last"] = k
            sudden[-1]["end_us"] = frames[k].t_us
            sudden[-1]["peak"] = max(sudden[-1]["peak"], float(value))
        else:
            sudden.append({"start_us": frames[k].t_us, "end_us": frames[k].t_us, "peak": float(value), "_last": k})
    for item in sudden:
        item.pop("_last")
        item["peak"] = round(item["peak"], 2)

    accel_center = np.array(center(regions["accel"])) / scale
    brake_center = np.array(center(regions["brake"])) / scale
    # 전환 시작·정지: 발이 출발 페달의 '정지 위치'에서 반경 r 밖으로 나간 순간부터 도착 페달의 정지 위치
    # 반경 r 안에 들어온 순간까지. 정지 위치는 해당 페달 구간 좌표의 중앙값이다. 평활화하지 않은 좌표를 쓴다.
    times_us = [frame.t_us for frame in frames]
    radius = max(cfg["rest_radius"], cfg["rest_radius_min_px"] / scale)

    def rest_position(span: list[int]) -> np.ndarray | None:
        chunk = raw[span[0] : span[1]]
        chunk = chunk[~np.isnan(chunk[:, 0])]
        return np.median(chunk, axis=0) if len(chunk) else None

    floor = cfg["onset_floor_px"] / scale

    def distance(k: int, rest: np.ndarray, source: np.ndarray = raw) -> float:
        return float("nan") if np.isnan(source[k, 0]) else float(np.hypot(*(source[k] - rest)))

    def smooth_distance(k: int, rest: np.ndarray) -> float:
        return distance(k, rest, points)

    def away(k: int, rest: np.ndarray) -> bool | None:
        value = distance(k, rest)
        return None if np.isnan(value) else value >= radius

    for item in transitions:
        lo, hi = item["frames"]
        origin_start, target_end = item["origin_span"][0], item["target_span"][1]
        rest_o, rest_t = rest_position(item["origin_span"]), rest_position(item["target_span"])
        if item["valid"] and rest_o is not None and rest_t is not None:
            first = lo + 1  # 출발 정지 위치를 벗어난 첫 프레임
            while first - 1 >= origin_start and away(first - 1, rest_o):
                first -= 1
            last = hi  # 도착 정지 위치에 들어온 첫 프레임
            while last < target_end and away(last, rest_t):
                last += 1
            started = first - 1 >= origin_start and away(first - 1, rest_o) is False
            settled = last < target_end and away(last, rest_t) is False and last >= 1
            # 반경 경계에서 시작해, 정지 위치와의 거리가 잡음 하한보다 크고 계속 줄어드는 동안 바깥으로 늘린다 (onset 역추적).
            # 진동 보정 잔차가 단조 판정을 끊지 않도록 역추적에는 평활화한 좌표를 쓴다.
            while started and first - 2 >= origin_start and floor < smooth_distance(first - 1, rest_o) and smooth_distance(first - 2, rest_o) < smooth_distance(first - 1, rest_o):
                first -= 1
            while settled and last + 1 < target_end and floor < smooth_distance(last, rest_t) and smooth_distance(last + 1, rest_t) < smooth_distance(last, rest_t):
                last += 1
            if started and settled and last > first:
                # 경계는 두 프레임 사이에 있으므로 중간 시각을 쓰고 간격의 절반을 불확실성으로 둔다.
                item["start_us"] = (times_us[first - 1] + times_us[first]) // 2
                item["end_us"] = (times_us[last - 1] + times_us[last]) // 2
                item["duration_us"] = item["end_us"] - item["start_us"]
                item["timing_basis"] = "movement"
                item["uncertainty_us"] = (times_us[first] - times_us[first - 1]) // 2 + (times_us[last] - times_us[last - 1]) // 2
                lo, hi = first - 1, last
                item["frames"] = [lo, hi]
        segment = points[lo : hi + 1]
        valid = segment[~np.isnan(segment[:, 0])]
        origin = accel_center if item["from"] == "accel" else brake_center
        target = brake_center if item["from"] == "accel" else accel_center
        axis = target - origin
        axis = axis / max(float(np.linalg.norm(axis)), 1e-9)
        path = _path_length(segment)
        displacement = float(np.hypot(*(valid[-1] - valid[0]))) if len(valid) >= 2 else 0.0
        progress = [float(np.dot(point - origin, axis)) for point in valid]
        item["path_length"] = round(path, 4)
        item["displacement"] = round(displacement, 4)
        item["path_efficiency"] = round(min(1.0, displacement / path), 4) if path > 1e-6 and item["kind"] == "switch" else None
        item["reversals"] = count_reversals(progress, cfg["reversal_deadband"])
        peak = speed[lo : hi + 1]
        item["peak_speed"] = round(float(np.nanmax(peak)), 3) if np.any(~np.isnan(peak)) else None

    tracked = ~np.isnan(points[:, 0])
    per_frame = []
    for k, frame in enumerate(frames):
        if not tracked[k]:
            per_frame.append(None)
            continue
        vx, vy = velocity[k]
        per_frame.append(
            {
                "speed": None if np.isnan(speed[k]) else round(float(speed[k]), 4),
                "heading_deg": None if np.isnan(vx) or speed[k] < 1e-6 else round(math.degrees(math.atan2(vy, vx)), 1),
            }
        )

    switches = [item for item in transitions if item["kind"] == "switch" and item["valid"]]
    moving = speed[~np.isnan(speed)]
    return {
        "unit": "pedal_distance",
        "pedal_distance_px": round(scale, 2),
        "total_path_length": round(_path_length(points), 4),
        "net_displacement_x": round(float(np.nanmax(points[:, 0]) - np.nanmin(points[:, 0])), 4) if tracked.any() else None,
        "net_displacement_y": round(float(np.nanmax(points[:, 1]) - np.nanmin(points[:, 1])), 4) if tracked.any() else None,
        "peak_speed": round(float(moving.max()), 3) if moving.size else None,
        "median_speed": round(float(median(moving.tolist())), 3) if moving.size else None,
        "reversal_count": sum(item["reversals"] for item in switches),
        "return_count": sum(1 for item in transitions if item["kind"] == "return" and item["valid"]),
        "sudden_changes": sudden,
        "per_frame": per_frame,
    }


def duration_stats(values_us: list[int]) -> dict[str, Any]:
    if not values_us:
        return {"count": 0, "mean_us": None, "median_us": None, "std_us": None, "cv": None, "min_us": None, "max_us": None}
    array = np.asarray(values_us, dtype=float)
    mean = float(array.mean())
    std = float(array.std(ddof=1)) if len(array) > 1 else None
    return {
        "count": len(values_us),
        "mean_us": int(round(mean)),
        "median_us": int(round(float(np.median(array)))),
        "std_us": None if std is None else int(round(std)),
        "cv": None if std is None or mean <= 0 else round(std / mean, 4),
        "min_us": int(array.min()),
        "max_us": int(array.max()),
    }
