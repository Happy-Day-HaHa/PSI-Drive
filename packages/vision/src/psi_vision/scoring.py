"""페달 조작 점수 (순수 함수). 주행 영상 모드와 실험 모드 두 가지.

같은 입력과 같은 설정 버전이면 항상 같은 결과를 낸다. 점수는 '페달 조작 수행 점수'이며
운전 안전성이나 사고 위험도를 뜻하지 않는다.

반응시간(지시 → 발 움직임 시작)은 지시 시점과 영상 시각을 맞출 수단이 없어 계산하지 않는다.
여기서 쓰는 '전환 시간'은 영상에서 직접 잰 이동 시간(출발 페달 이탈 → 도착 페달 진입)이다.
"""

from __future__ import annotations

from statistics import median
from typing import Any

from psi_vision.zones import PEDALS, Segment

PROTOCOLS = {
    "alternate": {
        "label": "가속 ↔ 브레이크 번갈아 옮기기",
        "instruction": "가속페달에 발을 올린 상태로 시작해 브레이크 → 가속 순서로 정해진 횟수만큼 옮깁니다. 각 페달에서 약 1초씩 머무르세요.",
    },
}


def expected_sequence(protocol: dict[str, Any]) -> list[str]:
    repetitions = int(protocol.get("repetitions", 5))
    return ["accel"] + ["brake", "accel"] * repetitions


def piecewise(value: float, points: list[list[float]]) -> float:
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    if value <= xs[0]:
        return float(ys[0])
    if value >= xs[-1]:
        return float(ys[-1])
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        if x0 <= value <= x1:
            return float(y0 + (y1 - y0) * (value - x0) / (x1 - x0))
    return float(ys[-1])


def edit_distance(a: list[str], b: list[str]) -> int:
    row = list(range(len(b) + 1))
    for i, item in enumerate(a, 1):
        previous, row[0] = row[0], i
        for j, other in enumerate(b, 1):
            previous, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, previous + (item != other))
    return row[-1]


def observed_visits(segments: list[Segment], min_visit_us: int) -> list[str]:
    visits: list[str] = []
    for segment in segments:
        if segment.zone in PEDALS and segment.duration_us >= min_visit_us:
            if not visits or visits[-1] != segment.zone:
                visits.append(segment.zone)
    return visits


def _component(score: float | None, weight: int, value: Any, detail: str, reason: str | None = None) -> dict[str, Any]:
    return {"score": None if score is None else round(max(0.0, min(100.0, score)), 1), "weight": weight, "value": value, "detail": detail, "reason": reason}


def score_experiment(
    *,
    protocol: dict[str, Any],
    segments: list[Segment],
    transitions: list[dict[str, Any]],
    coverage: float,
    config: dict[str, Any],
) -> dict[str, Any]:
    cfg = config["experiment_scoring"]
    weights = cfg["weights"]
    curves = cfg["curves"]
    expected = expected_sequence(protocol)
    visits = observed_visits(segments, int(config["experiment"]["min_visit_ms"] * 1000))
    switches = [item for item in transitions if item["kind"] == "switch" and item["valid"]]
    returns = [item for item in transitions if item["kind"] == "return" and item["valid"]]
    enough = len(switches) >= cfg["min_valid_transitions"]
    shortfall = f"유효한 페달 전환이 {len(switches)}회로 최소 {cfg['min_valid_transitions']}회보다 적습니다."

    distance = edit_distance(expected, visits)
    accuracy = max(0.0, 1.0 - distance / len(expected))
    components = {
        "target_accuracy": _component(
            accuracy * 100,
            weights["target_accuracy"],
            {"expected": expected, "observed": visits, "edit_distance": distance},
            f"지시한 페달 순서 {len(expected)}개 중 차이 {distance}개",
        )
    }

    durations_ms = [item["duration_us"] / 1000 for item in switches]
    if enough:
        median_ms = median(durations_ms)
        components["transition_time"] = _component(piecewise(median_ms, curves["transition_time_ms"]), weights["transition_time"], round(median_ms, 1), f"영상상 전환 시간 중앙값 {median_ms:.0f}ms ({len(switches)}회)")
    else:
        components["transition_time"] = _component(None, weights["transition_time"], None, "측정 불가", shortfall)

    efficiencies = [item["path_efficiency"] for item in switches if item.get("path_efficiency") is not None]
    reversals = sum(item["reversals"] for item in switches)
    if enough and efficiencies:
        mean_efficiency = sum(efficiencies) / len(efficiencies)
        penalty = cfg["reversal_penalty"] * (reversals + len(returns))
        components["movement_efficiency"] = _component(
            piecewise(mean_efficiency, curves["path_efficiency"]) - penalty,
            weights["movement_efficiency"],
            {"mean_path_efficiency": round(mean_efficiency, 3), "reversals": reversals, "returns": len(returns)},
            f"경로 효율 {mean_efficiency * 100:.0f}% · 방향 전환 {reversals}회 · 같은 페달 복귀 {len(returns)}회",
        )
    else:
        components["movement_efficiency"] = _component(None, weights["movement_efficiency"], None, "측정 불가", shortfall)

    by_direction: dict[str, list[float]] = {}
    for item in switches:
        by_direction.setdefault(item["direction"], []).append(item["duration_us"] / 1000)
    cvs = []
    for values in by_direction.values():
        if len(values) >= 2:
            mean = sum(values) / len(values)
            std = (sum((v - mean) ** 2 for v in values) / (len(values) - 1)) ** 0.5
            if mean > 0:
                cvs.append(std / mean)
    if enough and cvs:
        cv = sum(cvs) / len(cvs)
        components["consistency"] = _component(piecewise(cv, curves["transition_cv"]), weights["consistency"], round(cv, 4), f"같은 방향 전환 시간의 변동계수 {cv * 100:.0f}%")
    else:
        components["consistency"] = _component(None, weights["consistency"], None, "측정 불가", shortfall if not enough else "같은 방향 전환이 2회 이상 필요합니다.")

    reasons = []
    if coverage < cfg["min_tracking_coverage"]:
        reasons.append(f"발 추적 성공률 {coverage * 100:.0f}%가 기준 {cfg['min_tracking_coverage'] * 100:.0f}%보다 낮아 점수를 내지 않습니다.")
    missing = [key for key, item in components.items() if item["score"] is None]
    if missing:
        reasons.append("일부 항목을 측정할 수 없어 종합 점수를 내지 않습니다.")
    overall = None
    if not reasons:
        overall = round(sum(item["score"] * item["weight"] for item in components.values()) / 100, 1)

    return {
        "label": cfg["label"],
        "kind": "experiment",
        "config_version": config["version"],
        "protocol": {"name": protocol.get("name", "alternate"), "repetitions": int(protocol.get("repetitions", 5)), "expected": expected},
        "available": overall is not None,
        "overall": overall,
        "reasons": reasons,
        "components": components,
        "reaction_time": {"available": False, "reason": "지시 시점과 영상 시각을 동기화하는 수단이 없어 반응시간은 측정·채점하지 않습니다."},
        "feedback": feedback(components),
        "disclaimer": "페달 조작 실험 수행 점수이며 운전 안전성이나 사고 위험도를 나타내지 않습니다.",
    }


def feedback(components: dict[str, dict[str, Any]]) -> list[str]:
    notes = []
    accuracy = components.get("target_accuracy")
    if accuracy and accuracy["score"] is not None and accuracy["score"] < 100:
        notes.append("지시한 순서와 다른 페달 방문이 있었습니다. 다음 페달을 확인한 뒤 옮겨 보세요.")
    time = components["transition_time"]
    if time["score"] is not None and time["score"] < 70:
        notes.append(f"전환 시간 중앙값이 {time['value']:.0f}ms입니다. 발뒤꿈치를 바닥에 둔 채 앞꿈치만 옮기는 연습을 해 보세요.")
    efficiency = components["movement_efficiency"]
    if efficiency["score"] is not None and efficiency["score"] < 70:
        notes.append("이동 중 방향을 바꾸거나 같은 페달로 되돌아온 동작이 있었습니다. 한 번에 곧게 옮기는 데 집중해 보세요.")
    consistency = components["consistency"]
    if consistency["score"] is not None and consistency["score"] < 70:
        notes.append("반복할 때마다 전환 시간이 크게 달랐습니다. 같은 속도로 일정하게 반복해 보세요.")
    unnecessary = components.get("unnecessary_movement")
    if unnecessary and unnecessary["score"] is not None and unnecessary["score"] < 70:
        notes.append("페달을 떠났다가 되돌아오거나 두 페달을 동시에 덮은 장면이 있었습니다. 해당 구간을 영상에서 확인해 보세요.")
    if not notes and all(item["score"] is not None for item in components.values()):
        notes.append("모든 항목이 기준 이상입니다. 반복 실험으로 변화를 확인해 보세요.")
    return notes


def score_driving(
    *,
    segments: list[Segment],
    transitions: list[dict[str, Any]],
    rapid: list[dict[str, Any]],
    coverage: float,
    config: dict[str, Any],
) -> dict[str, Any]:
    """페달 블랙박스 주행 영상 점수.

    지시가 없으므로 '목표 페달 정확성'과 반응시간은 계산하지 않는다. 영상에서 관측한
    전환 이동 시간·경로·반복 일관성·불필요한 동작만 쓴다.
    """
    cfg = config["driving_scoring"]
    weights = cfg["weights"]
    curves = cfg["curves"]
    switches = [item for item in transitions if item["kind"] == "switch" and item["valid"]]
    returns = [item for item in transitions if item["kind"] == "return" and item["valid"]]
    enough = len(switches) >= cfg["min_valid_transitions"]
    shortfall = f"유효한 페달 전환이 {len(switches)}회로 최소 {cfg['min_valid_transitions']}회보다 적습니다."
    components: dict[str, dict[str, Any]] = {}

    if enough:
        median_ms = median(item["duration_us"] / 1000 for item in switches)
        components["transition_time"] = _component(piecewise(median_ms, curves["transition_time_ms"]), weights["transition_time"], round(median_ms, 1), f"영상상 전환 시간 중앙값 {median_ms:.0f}ms ({len(switches)}회)")
    else:
        components["transition_time"] = _component(None, weights["transition_time"], None, "측정 불가", shortfall)

    efficiencies = [item["path_efficiency"] for item in switches if item.get("path_efficiency") is not None]
    reversals = sum(item["reversals"] for item in switches)
    if enough and efficiencies:
        mean_efficiency = sum(efficiencies) / len(efficiencies)
        components["movement_efficiency"] = _component(
            piecewise(mean_efficiency, curves["path_efficiency"]) - cfg["reversal_penalty"] * reversals,
            weights["movement_efficiency"],
            {"mean_path_efficiency": round(mean_efficiency, 3), "reversals": reversals},
            f"경로 효율 {mean_efficiency * 100:.0f}% · 이동 중 방향 전환 {reversals}회",
        )
    else:
        components["movement_efficiency"] = _component(None, weights["movement_efficiency"], None, "측정 불가", shortfall)

    by_direction: dict[str, list[float]] = {}
    for item in switches:
        by_direction.setdefault(item["direction"], []).append(item["duration_us"] / 1000)
    cvs = []
    for values in by_direction.values():
        if len(values) >= cfg["min_consistency_samples"]:
            mean = sum(values) / len(values)
            std = (sum((v - mean) ** 2 for v in values) / (len(values) - 1)) ** 0.5
            if mean > 0:
                cvs.append(std / mean)
    if enough and cvs:
        cv = sum(cvs) / len(cvs)
        components["consistency"] = _component(piecewise(cv, curves["transition_cv"]), weights["consistency"], round(cv, 4), f"같은 방향 전환 시간의 변동계수 {cv * 100:.0f}%")
    else:
        components["consistency"] = _component(None, weights["consistency"], None, "측정 불가", shortfall if not enough else "같은 방향 전환이 2회 이상 필요합니다.")

    ambiguous = [segment for segment in segments if segment.zone == "ambiguous"]
    penalty = cfg["return_penalty"] * len(returns) + cfg["ambiguous_penalty"] * len(ambiguous) + cfg["rapid_alternation_penalty"] * len(rapid)
    components["unnecessary_movement"] = _component(
        100 - penalty,
        weights["unnecessary_movement"],
        {"returns": len(returns), "ambiguous_episodes": len(ambiguous), "rapid_alternations": len(rapid)},
        f"같은 페달 복귀 {len(returns)}회 · 두 페달 동시 덮음 {len(ambiguous)}회 · 짧은 반복 이동 {len(rapid)}회",
    )

    reasons = []
    if coverage < cfg["min_tracking_coverage"]:
        reasons.append(f"발 추적 성공률 {coverage * 100:.0f}%가 기준 {cfg['min_tracking_coverage'] * 100:.0f}%보다 낮아 점수를 내지 않습니다.")
    if any(item["score"] is None for item in components.values()):
        reasons.append("데이터 부족: 일부 항목을 측정할 수 없어 종합 점수를 내지 않습니다.")
    overall = None if reasons else round(sum(item["score"] * item["weight"] for item in components.values()) / 100, 1)
    return {
        "label": cfg["label"],
        "kind": "driving",
        "config_version": config["version"],
        "available": overall is not None,
        "overall": overall,
        "reasons": reasons,
        "components": components,
        "reaction_time": {"available": False, "reason": "위험 상황 발생 시점을 알 수 없어 반응시간은 측정·채점하지 않습니다."},
        "feedback": feedback(components),
        "disclaimer": "영상에서 관측한 발 움직임만으로 계산한 페달 조작 점수입니다. 실제 페달 입력, 운전 안전성, 사고 위험도를 나타내지 않습니다.",
    }
