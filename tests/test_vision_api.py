"""PSI Vision API 왕복: 업로드 → 검증·변환 → 영역 지정 → 분석 → 결과 → 삭제."""

from __future__ import annotations

import time
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from psi_api.main import app
from psi_api.vision import routes
from psi_api.vision.store import SessionStore
from psi_synth.footwell import render, scenario


@pytest.fixture()
def client(tmp_path):
    routes.set_store(SessionStore(tmp_path / "vision", retention_hours=24))
    with TestClient(app) as test_client:
        yield test_client
    routes.set_store(None)


@pytest.fixture(scope="module")
def clip(tmp_path_factory):
    path = tmp_path_factory.mktemp("clip") / "pedal.mp4"
    truth = render(scenario("alternate", seed=5), path)
    return path, truth


def _wait(client, session_id, statuses, timeout=120):
    deadline = time.time() + timeout
    while time.time() < deadline:
        session = client.get(f"/api/vision/sessions/{session_id}").json()
        if session["status"] in statuses:
            return session
        time.sleep(0.2)
    raise AssertionError(f"timeout waiting for {statuses}: {session}")


def _upload(client, path, **params):
    query = {"filename": path.name, **params}
    return client.post("/api/vision/sessions", params=query, content=path.read_bytes(), headers={"Content-Type": "video/mp4"})


def test_full_round_trip(client, clip):
    path, truth = clip
    assert client.get("/api/vision/status").json()["available"]

    response = _upload(client, path, mode="experiment", participant="driver-01", repetitions=5)
    assert response.status_code == 201, response.text
    session_id = response.json()["id"]
    assert "stored_filename" not in response.json()

    ready = _wait(client, session_id, {"ready", "failed"})
    assert ready["status"] == "ready", ready
    assert ready["video_info"]["width"] == 640 and ready["video_info"]["fps"] == pytest.approx(30, abs=0.1)
    assert ready["original_deleted"] is True  # 기본 정책: 사본 생성 후 원본 삭제
    assert client.get(f"/api/vision/sessions/{session_id}/poster.jpg").headers["content-type"] == "image/jpeg"

    video = client.get(f"/api/vision/sessions/{session_id}/video", headers={"Range": "bytes=0-99"})
    assert video.status_code == 206 and len(video.content) == 100  # 브라우저 탐색용 Range 지원

    calibration = {"start_frame": 0, "foot": truth["initial_foot_box"], **truth["regions"]}
    started = client.post(f"/api/vision/sessions/{session_id}/analyze", json={"calibration": calibration})
    assert started.status_code == 202, started.text
    done = _wait(client, session_id, {"completed", "failed"})
    assert done["status"] == "completed", done
    assert done["summary"]["valid_switch_count"] == 10
    assert done["summary"]["score_kind"] == "experiment" and done["summary"]["score"] is not None

    analysis = client.get(f"/api/vision/sessions/{session_id}/analysis").json()
    track = client.get(f"/api/vision/sessions/{session_id}/track").json()
    assert analysis["session_id"] == session_id and analysis["mode"] == "experiment"
    assert len(track["frames"]) == analysis["video"]["analyzed_frames"]

    listed = client.get("/api/vision/sessions", params={"participant": "driver-01"}).json()["sessions"]
    assert [item["id"] for item in listed] == [session_id]
    assert client.get("/api/vision/sessions", params={"participant": "someone-else"}).json()["sessions"] == []

    # 같은 영상을 주행 모드로 다시 분석할 수 있다.
    again = client.post(f"/api/vision/sessions/{session_id}/analyze", json={"calibration": calibration, "mode": "driving"})
    assert again.status_code == 202
    assert _wait(client, session_id, {"completed", "failed"})["summary"]["score_kind"] == "driving"

    assert client.delete(f"/api/vision/sessions/{session_id}").status_code == 200
    assert client.get(f"/api/vision/sessions/{session_id}").status_code == 404
    assert client.get(f"/api/vision/sessions/{session_id}/video").status_code == 404


def test_bad_calibration_fails_with_reason_and_can_retry(client, clip):
    path, truth = clip
    session_id = _upload(client, path).json()["id"]
    _wait(client, session_id, {"ready"})
    bad = {"start_frame": 0, "foot": truth["initial_foot_box"], "accel": truth["regions"]["accel"], "brake": truth["regions"]["accel"]}
    client.post(f"/api/vision/sessions/{session_id}/analyze", json={"calibration": bad})
    failed = _wait(client, session_id, {"failed", "completed"})
    assert failed["status"] == "failed" and failed["error"]["code"] == "regions_overlap" and failed["error"]["hint"]
    good = {"start_frame": 0, "foot": truth["initial_foot_box"], **truth["regions"]}
    client.post(f"/api/vision/sessions/{session_id}/analyze", json={"calibration": good})
    assert _wait(client, session_id, {"completed", "failed"})["status"] == "completed"


def test_upload_rejections_explain_the_cause(client, tmp_path):
    response = client.post("/api/vision/sessions", params={"filename": "clip.avi"}, content=b"x")
    assert response.status_code == 415 and response.json()["detail"]["code"] == "unsupported_format"
    empty = client.post("/api/vision/sessions", params={"filename": "clip.mp4"}, content=b"")
    assert empty.status_code == 400 and empty.json()["detail"]["code"] == "empty_file"
    broken = tmp_path / "broken.mp4"
    broken.write_bytes(b"\x00" * 4096)
    session_id = _upload(client, broken).json()["id"]
    failed = _wait(client, session_id, {"failed", "ready"})
    assert failed["status"] == "failed" and failed["error"]["code"] == "decode_failed"
    assert client.get("/api/vision/sessions/pv_0000000000000000").status_code == 404
    assert client.get("/api/vision/sessions/..%2Fetc").status_code == 404


def test_retention_and_interrupted_jobs(tmp_path):
    store = SessionStore(tmp_path, retention_hours=1)
    old = store.create(status="completed")
    store.update(old["id"], expires_at=(datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat())
    running = store.create(status="analyzing")
    assert store.purge_expired() == [old["id"]]
    assert store.recover_interrupted() == [running["id"]]
    assert store.get(running["id"])["error"]["code"] == "interrupted"


def test_cors_allows_deployed_site_to_reach_local_api(client):
    response = client.options(
        "/api/vision/status",
        headers={"Origin": "https://psi-drive.pages.dev", "Access-Control-Request-Method": "GET", "Access-Control-Request-Private-Network": "true"},
    )
    assert response.headers["access-control-allow-origin"] == "https://psi-drive.pages.dev"
    assert response.headers["access-control-allow-private-network"] == "true"
