"""PSI Vision 분석 파이프라인을 정답을 아는 합성 풋웰 영상으로 검증한다.

합성 영상은 알고리즘 검증용이다. 실제 촬영 영상에서의 정확도는 별도 검증이 필요하다 (docs/VISION_MVP.md).
"""

from __future__ import annotations

import copy
import subprocess
from statistics import median

import numpy as np
import pytest

from psi_synth.footwell import render, scenario
from psi_vision import VisionError, analyze_video, load_config, normalize_video, probe_video, validate_upload
from psi_vision.geometry import iou
from psi_vision.scoring import score_driving, score_experiment
from psi_vision.video import ffmpeg_executable
from psi_vision.zones import Segment

CONFIG = load_config()
FRAME_US = 33_333


def _run(tmp_path_factory, name: str, mode: str, seed: int = 1):
    folder = tmp_path_factory.mktemp(name)
    source, proxy = folder / "source.mp4", folder / "proxy.mp4"
    truth = render(scenario(name, seed=seed), source)
    info = probe_video(source)
    normalize_video(source, proxy, CONFIG, info.duration_us)
    proxy_info = probe_video(proxy)
    calibration = {"start_frame": 0, "foot": truth["initial_foot_box"], **truth["regions"]}
    analysis, track = analyze_video(proxy, proxy_info, calibration, mode=mode, protocol={"repetitions": 5}, config=CONFIG)
    return truth, analysis, track


@pytest.fixture(scope="module")
def alternate(tmp_path_factory):
    return _run(tmp_path_factory, "alternate", "experiment")


@pytest.fixture(scope="module")
def driving(tmp_path_factory):
    return _run(tmp_path_factory, "driving", "driving")


@pytest.fixture(scope="module")
def occlusion(tmp_path_factory):
    return _run(tmp_path_factory, "occlusion", "driving")


@pytest.fixture(scope="module")
def hesitation(tmp_path_factory):
    return _run(tmp_path_factory, "hesitation", "driving")


@pytest.fixture(scope="module")
def wrong_pedal(tmp_path_factory):
    return _run(tmp_path_factory, "wrong_pedal", "experiment")


def _scripted_moves(truth):
    return [step for step in truth["plan"] if step["kind"] == "move" and step["final"] != step["from"]]


def _tracking_iou(truth, track):
    boxes = truth["frames"]["box"]
    return [iou(tuple(frame["box"]), tuple(boxes[frame["index"]])) for frame in track["frames"] if "box" in frame]


@pytest.mark.parametrize("fixture", ["alternate", "driving"])
def test_foot_tracking_follows_true_box(fixture, request):
    truth, analysis, track = request.getfixturevalue(fixture)
    ious = _tracking_iou(truth, track)
    assert analysis["tracking"]["coverage"] >= 0.98
    assert np.mean(ious) >= 0.9
    assert min(ious) >= 0.75


@pytest.mark.parametrize("fixture,max_error_ms,median_error_ms", [("alternate", 70, 45), ("driving", 100, 50)])
def test_transition_movement_time_matches_script(fixture, max_error_ms, median_error_ms, request):
    truth, analysis, _ = request.getfixturevalue(fixture)
    moves = _scripted_moves(truth)
    switches = [item for item in analysis["transitions"] if item["kind"] == "switch"]
    assert [(item["from"], item["to"]) for item in switches] == [(move["from"], move["to"]) for move in moves]
    errors = []
    for item, move in zip(switches, moves):
        assert item["valid"] and item["timing_basis"] == "movement"
        errors.append(abs(item["duration_us"] / 1000 - (move["end"] - move["start"])))
        # 감지한 이동 구간은 실제 이동 구간과 겹쳐야 한다.
        assert item["start_us"] / 1000 < move["end"] and item["end_us"] / 1000 > move["start"]
    assert max(errors) <= max_error_ms, errors
    assert median(errors) <= median_error_ms, errors


def test_zone_events_match_ideal_classification(alternate):
    """같은 영역 규칙을 정답 박스에 적용한 이상적 상태 변화와 1프레임 이내로 일치한다."""
    from psi_vision.tracking import TrackFrame
    from psi_vision.zones import build_segments, classify_frames

    truth, analysis, _ = alternate
    width, height = 640, 360  # 분석 해상도 = 원본 (640 이하)
    frames = [
        TrackFrame(k, t, (b[0] * width, b[1] * height, b[2] * width, b[3] * height), 1.0, "tracked")
        for k, (t, b) in enumerate(zip(truth["frames"]["t_us"], truth["frames"]["box"]))
    ]
    regions = {name: (r[0] * width, r[1] * height, r[2] * width, r[3] * height) for name, r in truth["regions"].items()}
    zones, _ = classify_frames(frames, regions, CONFIG)
    ideal = build_segments(frames, zones, FRAME_US, CONFIG)
    detected = analysis["segments"]
    assert [segment.zone for segment in ideal] == [segment["zone"] for segment in detected]
    for expected, actual in zip(ideal, detected):
        assert abs(expected.start_us - actual["start_us"]) <= FRAME_US + 1


def test_events_store_time_uncertainty_and_config_version(alternate):
    _, analysis, track = alternate
    assert analysis["config_version"] == CONFIG["version"] == track["config_version"]
    kinds = {event["type"] for event in analysis["events"]}
    assert {"accel_exit", "brake_enter", "brake_exit", "accel_enter", "move_start", "move_end"} <= kinds
    for event in analysis["events"]:
        assert isinstance(event["t_us"], int) and isinstance(event["uncertainty_us"], int)
        assert 0 <= event["uncertainty_us"] <= FRAME_US
    times = [event["t_us"] for event in analysis["events"]]
    assert times == sorted(times)
    for item in analysis["transitions"]:
        assert isinstance(item["duration_us"], int) and item["uncertainty_us"] <= 2 * FRAME_US
    assert "실제 페달 입력" in analysis["measurement_basis"]


def test_occlusion_is_reported_not_filled(occlusion):
    truth, analysis, track = occlusion
    hidden = [frame for frame in track["frames"] if truth["frames"]["occluded"][frame["index"]]]
    lost = [frame for frame in hidden if frame["status"] == "lost"]
    assert len(lost) >= 0.8 * len(hidden)
    for frame in track["frames"]:
        if frame["status"] == "lost":
            assert frame["zone"] == "unknown" and "box" not in frame
    assert analysis["tracking"]["lost_segments"]
    excluded = [item for item in analysis["transitions"] if not item["valid"]]
    assert excluded and all(item["status"] == "tracking_gap" for item in excluded)
    assert any(warning["code"] == "transitions_excluded" for warning in analysis["warnings"])
    valid = [item for item in analysis["transitions"] if item["valid"]]
    assert analysis["summary"]["all"]["count"] == sum(1 for item in valid if item["kind"] == "switch")


def test_hesitation_shows_return_and_lowers_unnecessary_movement(hesitation, alternate):
    _, analysis, _ = hesitation
    returns = [item for item in analysis["transitions"] if item["kind"] == "return" and item["valid"]]
    assert returns and returns[0]["from"] == "accel"
    assert analysis["summary"]["return_count"] == len(returns)
    component = analysis["score"]["components"]["unnecessary_movement"]
    assert component["value"]["returns"] >= 1 and component["score"] < 100


def test_driving_mode_produces_explained_score(driving):
    _, analysis, _ = driving
    score = analysis["score"]
    assert score["kind"] == "driving" and score["available"]
    assert 0 <= score["overall"] <= 100
    assert set(score["components"]) == {"transition_time", "movement_efficiency", "consistency", "unnecessary_movement"}
    assert sum(item["weight"] for item in score["components"].values()) == 100
    assert not score["reaction_time"]["available"]
    assert "사고 위험도를 나타내지 않습니다" in score["disclaimer"]


def test_experiment_accuracy_reflects_followed_sequence(alternate, wrong_pedal):
    assert alternate[1]["score"]["components"]["target_accuracy"]["score"] == 100
    wrong = wrong_pedal[1]["score"]["components"]["target_accuracy"]
    assert wrong["score"] < 100 and wrong["value"]["edit_distance"] >= 1


def _segments(sequence):
    out, t = [], 0
    for zone, ms in sequence:
        out.append(Segment(zone, 0, 0, t, t + ms * 1000))
        t += ms * 1000
    return out


def _switch(direction, ms, efficiency=0.95, reversals=0, valid=True):
    origin, target = direction.split("->")
    return {"kind": "switch", "from": origin, "to": target, "direction": direction, "duration_us": ms * 1000, "valid": valid, "path_efficiency": efficiency, "reversals": reversals}


def test_scores_are_pure_and_config_driven():
    segments = _segments([("accel", 800), ("between", 300), ("brake", 800), ("between", 300), ("accel", 800), ("between", 300), ("brake", 800), ("between", 300), ("accel", 800)])
    transitions = [_switch("accel->brake", 320), _switch("brake->accel", 360), _switch("accel->brake", 400), _switch("brake->accel", 340)]
    first = score_driving(segments=segments, transitions=transitions, rapid=[], coverage=1.0, config=CONFIG)
    again = score_driving(segments=segments, transitions=copy.deepcopy(transitions), rapid=[], coverage=1.0, config=CONFIG)
    assert first == again and first["available"]
    changed = copy.deepcopy(CONFIG)
    changed["driving_scoring"]["curves"]["transition_time_ms"] = [[200, 100], [400, 0]]
    other = score_driving(segments=segments, transitions=transitions, rapid=[], coverage=1.0, config=changed)
    assert other["components"]["transition_time"]["score"] < first["components"]["transition_time"]["score"]
    experiment = score_experiment(protocol={"repetitions": 2}, segments=segments, transitions=transitions, coverage=1.0, config=CONFIG)
    assert experiment["components"]["target_accuracy"]["score"] == 100 and experiment["available"]


def test_score_withheld_when_data_is_insufficient():
    segments = _segments([("accel", 800), ("between", 300), ("brake", 800)])
    few = score_driving(segments=segments, transitions=[_switch("accel->brake", 320)], rapid=[], coverage=1.0, config=CONFIG)
    assert few["overall"] is None and not few["available"]
    assert any("데이터 부족" in reason for reason in few["reasons"])
    transitions = [_switch("accel->brake", 320), _switch("brake->accel", 360), _switch("accel->brake", 400)]
    low = score_driving(segments=segments, transitions=transitions, rapid=[], coverage=0.5, config=CONFIG)
    assert low["overall"] is None and "추적 성공률" in low["reasons"][0]


def test_upload_validation_explains_rejections(tmp_path):
    from psi_vision.video import VideoInfo

    info = VideoInfo(1280, 720, 30.0, 300, 10_000_000, "h264")
    assert validate_upload(info, 10_000_000, "mp4", CONFIG) == []
    cases = [
        (info, 10, "avi", "unsupported_format"),
        (info, 10**10, "mp4", "file_too_large"),
        (VideoInfo(1280, 720, 30.0, 10, 333_333, "h264"), 10, "mp4", "too_short"),
        (VideoInfo(1280, 720, 30.0, 30_000, 1_000_000_000, "h264"), 10, "mp4", "too_long"),
        (VideoInfo(160, 120, 30.0, 300, 10_000_000, "h264"), 10, "mp4", "low_resolution"),
    ]
    for video, size, extension, code in cases:
        with pytest.raises(VisionError) as error:
            validate_upload(video, size, extension, CONFIG)
        assert error.value.code == code and error.value.message
    slow = validate_upload(VideoInfo(1280, 720, 15.0, 150, 10_000_000, "h264"), 10, "mov", CONFIG)
    assert slow[0]["code"] == "low_fps"


def test_unreadable_file_is_rejected(tmp_path):
    broken = tmp_path / "broken.mp4"
    broken.write_bytes(b"not a video" * 100)
    with pytest.raises(VisionError) as error:
        probe_video(broken)
    assert error.value.code == "decode_failed"


def test_calibration_problems_are_explained(tmp_path):
    source = tmp_path / "clip.mp4"
    truth = render(scenario("alternate", seed=3, moves=[], dwell_ms=[], first_dwell_ms=1200, tail_ms=0), source)
    info = probe_video(source)
    base = {"start_frame": 0, "foot": truth["initial_foot_box"], **truth["regions"]}
    cases = {
        "regions_overlap": {**base, "brake": truth["regions"]["accel"]},
        "region_out_of_bounds": {**base, "accel": [0.9, 0.9, 0.3, 0.3]},
        "invalid_calibration": {key: value for key, value in base.items() if key != "foot"},
        "start_frame_out_of_range": {**base, "start_frame": 10_000},
    }
    resolved = analyze_video(source, info, {**base, "start_time_us": 500_000}, mode="driving", protocol=None, config=CONFIG)[0]
    assert resolved["calibration"]["start_frame"] == 15 and resolved["calibration"]["start_time_us"] == 500_000
    for code, calibration in cases.items():
        with pytest.raises(VisionError) as error:
            analyze_video(source, info, calibration, mode="driving", protocol=None, config=CONFIG)
        assert error.value.code == code, code


def test_featureless_foot_box_is_rejected():
    """어두워 무늬가 보이지 않는 발 영역은 추적하지 않고 원인을 알린다."""
    from psi_vision.tracking import NCCTemplateTracker

    dark = np.full((360, 640), 20.0, dtype=np.float32) + np.random.default_rng(0).normal(0, 1.5, (360, 640)).astype(np.float32)
    with pytest.raises(VisionError) as error:
        NCCTemplateTracker(CONFIG).init(dark, (100, 100, 80, 60))
    assert error.value.code == "foot_box_low_texture" and error.value.hint
    with pytest.raises(VisionError) as error:
        NCCTemplateTracker(CONFIG).init(dark, (100, 100, 6, 6))
    assert error.value.code == "foot_box_too_small"


def test_phone_rotation_is_applied_before_analysis(tmp_path):
    source, rotated, proxy = tmp_path / "s.mp4", tmp_path / "r.mp4", tmp_path / "p.mp4"
    render(scenario("alternate", seed=4, moves=[], dwell_ms=[], first_dwell_ms=1200, tail_ms=0), source)
    subprocess.run([ffmpeg_executable(), "-y", "-loglevel", "error", "-display_rotation", "90", "-i", str(source), "-c", "copy", str(rotated)], check=True)
    normalize_video(rotated, proxy, CONFIG, probe_video(rotated).duration_us)
    info = probe_video(proxy)
    assert (info.width, info.height) == (360, 640)


def test_config_weights_sum_to_one_hundred():
    for section in ("experiment_scoring", "driving_scoring"):
        assert sum(CONFIG[section]["weights"].values()) == 100
    assert CONFIG["normalize"]["strip_audio"] is True
