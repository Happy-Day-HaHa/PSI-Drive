"""프레임별 발 위치를 페달 영역 상태로 바꾸고, 깜빡임을 걸러 구간(segment)으로 묶는다.

상태
- accel / brake: 발 박스가 해당 페달 영역을 충분히 덮음 (영상상 접근·접촉 '추정'이며 실제 페달 입력이 아님)
- between: 발은 보이지만 어느 페달에도 없음 (페달 사이 이동)
- ambiguous: 두 페달을 비슷하게 덮어 판별 불가
- unknown: 추적 실패. 앞뒤 상태로 채워 넣지 않는다
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any

from psi_vision.geometry import Box, coverage
from psi_vision.tracking import TrackFrame

PEDALS = ("accel", "brake")
ZONES = ("accel", "brake", "between", "ambiguous", "unknown")


def classify(box: Box | None, regions: dict[str, Box], previous: str, config: dict[str, Any]) -> tuple[str, dict[str, float]]:
    if box is None:
        return "unknown", {}
    cfg = config["zones"]
    covered = {name: coverage(regions[name], box) for name in PEDALS}
    candidates = [name for name in PEDALS if covered[name] >= (cfg["exit_coverage"] if previous == name else cfg["enter_coverage"])]
    if len(candidates) == 2:
        first, second = sorted(candidates, key=lambda name: covered[name], reverse=True)
        if covered[first] >= cfg["ambiguity_ratio"] * max(covered[second], 1e-9):
            return first, covered
        return "ambiguous", covered
    if candidates:
        return candidates[0], covered
    return "between", covered


def classify_frames(frames: list[TrackFrame], regions: dict[str, Box], config: dict[str, Any]) -> tuple[list[str], list[dict[str, float]]]:
    zones: list[str] = []
    coverages: list[dict[str, float]] = []
    previous = "unknown"
    for frame in frames:
        zone, covered = classify(frame.stabilized_box(), regions, previous, config)
        zones.append(zone)
        coverages.append(covered)
        previous = zone
    return zones, coverages


@dataclass
class Segment:
    zone: str
    start: int  # frames 리스트의 위치 (포함)
    end: int  # (미포함)
    start_us: int
    end_us: int  # 다음 구간의 첫 프레임 시각

    @property
    def duration_us(self) -> int:
        return self.end_us - self.start_us

    def to_dict(self) -> dict[str, Any]:
        data = asdict(self)
        data["duration_us"] = self.duration_us
        return data


def _runs(zones: list[str]) -> list[list[Any]]:
    runs: list[list[Any]] = []
    for position, zone in enumerate(zones):
        if runs and runs[-1][0] == zone:
            runs[-1][2] = position + 1
        else:
            runs.append([zone, position, position + 1])
    return runs


def build_segments(frames: list[TrackFrame], zones: list[str], frame_interval_us: int, config: dict[str, Any]) -> list[Segment]:
    if not frames:
        return []
    times = [frame.t_us for frame in frames]
    end_time = times[-1] + frame_interval_us
    min_dwell = config["zones"]["min_dwell_ms"] * 1000

    def duration(run: list[Any]) -> int:
        start, end = run[1], run[2]
        return (times[end] if end < len(times) else end_time) - times[start]

    runs = _runs(zones)
    changed = True
    while changed and len(runs) > 1:
        changed = False
        for k, run in enumerate(runs):
            zone = run[0]
            if zone == "unknown" or duration(run) >= min_dwell:
                continue
            prev_run = runs[k - 1] if k > 0 else None
            next_run = runs[k + 1] if k + 1 < len(runs) else None
            if zone == "between":
                # 같은 페달로 곧바로 돌아온 짧은 이탈만 흡수한다. 서로 다른 페달 사이의 이동은 짧아도 남긴다.
                if prev_run and next_run and prev_run[0] == next_run[0] and prev_run[0] in PEDALS:
                    target = prev_run
                else:
                    continue
            else:
                if prev_run and prev_run[0] != "unknown":
                    target = prev_run
                elif next_run and next_run[0] != "unknown":
                    target = next_run
                else:
                    continue
            run[0] = target[0]
            changed = True
            break
        if changed:
            merged: list[list[Any]] = []
            for run in runs:
                if merged and merged[-1][0] == run[0]:
                    merged[-1][2] = run[2]
                else:
                    merged.append(list(run))
            runs = merged

    segments = []
    for zone, start, end in runs:
        segments.append(Segment(zone, start, end, times[start], times[end] if end < len(times) else end_time))
    return segments


def frame_zones(segments: list[Segment], count: int) -> list[str]:
    """구간 병합을 반영한 프레임별 최종 상태."""
    zones = ["unknown"] * count
    for segment in segments:
        for position in range(segment.start, segment.end):
            zones[position] = segment.zone
    return zones
