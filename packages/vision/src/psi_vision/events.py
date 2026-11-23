"""구간 경계에서 이벤트를, 페달 구간 사이에서 전환을 만든다.

이벤트 시각은 새 상태가 처음 관측된 프레임의 시각이며, 실제 변화는 직전 프레임과의 사이에서
일어났으므로 불확실성은 그 간격의 절반(±½ frame)이다.
"""

from __future__ import annotations

from typing import Any

from psi_vision.zones import PEDALS, Segment

LABELS = {
    "analysis_start": "분석 시작",
    "accel_enter": "가속페달 영역 진입",
    "accel_exit": "가속페달 영역 이탈",
    "brake_enter": "브레이크페달 영역 진입",
    "brake_exit": "브레이크페달 영역 이탈",
    "between_start": "페달 사이 이동",
    "ambiguous_start": "판별 불가 (두 페달 겹침)",
    "tracking_lost": "추적 끊김",
    "tracking_recovered": "추적 재개",
    "move_start": "발 이동 시작",
    "move_end": "발 이동 정지 (도착)",
}

DIRECTION_LABELS = {"accel->brake": "가속 → 브레이크", "brake->accel": "브레이크 → 가속"}


def _uncertainty(segments: list[Segment], times: list[int], k: int) -> int:
    """segments[k] 시작 이벤트의 불확실성 = 직전 관측 프레임과의 간격 / 2."""
    start = segments[k].start
    if start == 0:
        return 0
    return (times[start] - times[start - 1]) // 2


def build_events(segments: list[Segment], times: list[int], frame_indices: list[int]) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []

    def add(kind: str, k: int, **extra: Any) -> None:
        segment = segments[k]
        events.append(
            {
                "type": kind,
                "label": LABELS[kind],
                "t_us": segment.start_us,
                "uncertainty_us": _uncertainty(segments, times, k),
                "frame_index": frame_indices[segment.start],
                **extra,
            }
        )

    for k, segment in enumerate(segments):
        if k == 0:
            add("analysis_start", k, zone=segment.zone)
            if segment.zone == "unknown":
                add("tracking_lost", k)
            continue
        previous = segments[k - 1].zone
        if previous in PEDALS:
            add(f"{previous}_exit", k)
        if previous == "unknown":
            add("tracking_recovered", k)
        if segment.zone in PEDALS:
            add(f"{segment.zone}_enter", k)
        elif segment.zone == "between":
            add("between_start", k)
        elif segment.zone == "ambiguous":
            add("ambiguous_start", k)
        elif segment.zone == "unknown":
            add("tracking_lost", k)
    return events


def build_transitions(segments: list[Segment], times: list[int]) -> list[dict[str, Any]]:
    """연속한 두 페달 구간 사이의 이동.

    - switch: 다른 페달로 이동 (예: 가속 → 브레이크). 영상상 전환 시간 = 도착 페달 진입 − 출발 페달 이탈
    - return: 페달을 떠났다가 같은 페달로 돌아옴 (불필요한 이동 후보)
    사이에 추적 실패 구간이 있으면 시간을 신뢰할 수 없으므로 valid=False로 두고 통계에서 뺀다.
    """
    pedal_positions = [k for k, segment in enumerate(segments) if segment.zone in PEDALS]
    transitions = []
    for a, b in zip(pedal_positions, pedal_positions[1:]):
        origin, target = segments[a], segments[b]
        middle = segments[a + 1 : b]
        has_unknown = any(segment.zone == "unknown" for segment in middle)
        has_ambiguous = any(segment.zone == "ambiguous" for segment in middle)
        kind = "switch" if origin.zone != target.zone else "return"
        direction = f"{origin.zone}->{target.zone}"
        start_uncertainty = (times[origin.end] - times[origin.end - 1]) // 2 if origin.end < len(times) else 0
        end_uncertainty = (times[target.start] - times[target.start - 1]) // 2 if target.start > 0 else 0
        transitions.append(
            {
                "id": f"TR{len(transitions) + 1:02d}",
                "kind": kind,
                "from": origin.zone,
                "to": target.zone,
                "direction": direction,
                "label": DIRECTION_LABELS.get(direction, "같은 페달로 복귀"),
                # 영역 기준 시각. motion.annotate_transitions가 움직임 시작·정지 기준으로 start/end를 다시 잡는다.
                "zone_exit_us": origin.end_us,
                "zone_enter_us": target.start_us,
                "zone_gap_us": target.start_us - origin.end_us,
                "start_us": origin.end_us,
                "end_us": target.start_us,
                "duration_us": target.start_us - origin.end_us,
                "timing_basis": "zone",
                "uncertainty_us": start_uncertainty + end_uncertainty,
                "valid": not has_unknown,
                "status": "tracking_gap" if has_unknown else ("ambiguous_path" if has_ambiguous else "measured"),
                # frames 리스트 위치: 출발 페달의 마지막 프레임 ~ 도착 페달의 첫 프레임
                "frames": [origin.end - 1, target.start],
                "origin_span": [origin.start, origin.end],
                "target_span": [target.start, target.end],
            }
        )
    return transitions


def rapid_alternations(transitions: list[dict[str, Any]], config: dict[str, Any]) -> list[dict[str, Any]]:
    """짧은 시간 안에 페달 사이를 여러 번 오간 구간."""
    cfg = config["events"]
    window = cfg["rapid_alternation_window_ms"] * 1000
    need = cfg["rapid_alternation_min_transitions"]
    moves = [item for item in transitions if item["valid"]]
    found: list[dict[str, Any]] = []
    k = 0
    while k < len(moves):
        j = k
        while j + 1 < len(moves) and moves[j + 1]["end_us"] - moves[k]["start_us"] <= window:
            j += 1
        if j - k + 1 >= need:
            found.append({"start_us": moves[k]["start_us"], "end_us": moves[j]["end_us"], "count": j - k + 1, "transition_ids": [m["id"] for m in moves[k : j + 1]]})
            k = j + 1
        else:
            k += 1
    return found


def movement_events(transitions: list[dict[str, Any]], frame_indices: list[int]) -> list[dict[str, Any]]:
    """움직임 기준으로 시각을 잡은 전환의 시작·정지 이벤트."""
    events = []
    for item in transitions:
        if item["timing_basis"] != "movement":
            continue
        lo, hi = item["frames"]
        for kind, t_us, position in (("move_start", item["start_us"], lo), ("move_end", item["end_us"], hi)):
            events.append({"type": kind, "label": LABELS[kind], "t_us": t_us, "uncertainty_us": item["uncertainty_us"] // 2, "frame_index": frame_indices[position], "transition_id": item["id"]})
    return events
