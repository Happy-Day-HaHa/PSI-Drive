"""Upload boundary checks; actual pixel/UI integration is documented in 04-demo."""
from pathlib import Path
import subprocess
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from psi_api.main import app
from psi_api import pedal


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(pedal, "DATA_DIR", tmp_path)
    return TestClient(app)


def test_invalid_and_failed_requests_never_publish_video(client, tmp_path, monkeypatch):
    monkeypatch.setattr(pedal, "MAX_BYTES", 4)
    assert client.post("/v1/pedal-analyses", files={"video": ("../../x.mp4", b"12345")}).status_code == 413
    assert client.post("/v1/pedal-analyses", files={"video": ("empty.mp4", b"")}).status_code == 422
    for folder in tmp_path.iterdir():
        assert not (folder / "input.mp4").exists()
        assert client.get(f"/v1/pedal-analyses/{folder.name}/video").status_code == 404
    assert client.get("/v1/pedal-analyses/not-a-uuid/video").status_code == 422
    assert client.get(f"/v1/pedal-analyses/{uuid4()}/video").status_code == 404


@pytest.mark.parametrize("failure, status", [("exit", 422), ("timeout", 504), ("contract", 502)])
def test_analyzer_failures_are_not_success(client, tmp_path, monkeypatch, failure, status):
    def run(args, **kwargs):
        if failure == "timeout":
            raise subprocess.TimeoutExpired(args, 60)
        if failure == "contract":
            Path(args[args.index("--out") + 1]).write_text('{"samples": []}')
            return subprocess.CompletedProcess(args, 0, "", "")
        return subprocess.CompletedProcess(args, 1, "", "decode failed")
    monkeypatch.setattr(pedal.subprocess, "run", run)
    response = client.post("/v1/pedal-analyses", files={"video": ("x.mp4", b"uploaded bytes")})
    assert response.status_code == status
    for folder in tmp_path.iterdir():
        assert not (folder / "success.json").exists()
        assert client.get(f"/v1/pedal-analyses/{folder.name}/video").status_code == 404


def test_cors_only_allows_local_web(client):
    for origin, allowed in [("http://127.0.0.1:3000", True), ("https://unrelated.example", False)]:
        response = client.options("/v1/pedal-analyses", headers={"Origin": origin, "Access-Control-Request-Method": "POST"})
        assert (response.headers.get("access-control-allow-origin") == origin) is allowed


def test_real_cli_binds_each_upload_and_supports_range(client, tmp_path):
    import hashlib
    cv2 = pytest.importorskip("cv2")
    np = pytest.importorskip("numpy")
    # A tiny pixel-generated video verifies the route cannot return the 333-frame
    # static sample result. No network or repository video copy is required.
    source = tmp_path / "tiny.mp4"
    writer = cv2.VideoWriter(str(source), cv2.VideoWriter_fourcc(*"mp4v"), 25, (960, 540))
    if not writer.isOpened():
        pytest.skip("OpenCV mp4v encoder unavailable")
    for level in (20, 50, 80):
        writer.write(np.full((540, 960, 3), level, dtype=np.uint8))
    writer.release()
    payload = source.read_bytes()
    responses = [client.post("/v1/pedal-analyses", files={"video": (name, payload)}) for name in ("tiny.mp4", "renamed.mp4")]
    assert all(response.status_code == 200 for response in responses)
    first, second = [response.json() for response in responses]
    assert first["analysis_id"] != second["analysis_id"]
    for analysis in (first, second):
        assert analysis["source_sha256"] == hashlib.sha256(payload).hexdigest()
        result = analysis["result"]
        assert result["duration_ms"] == 120
        assert [s["time_ms"] for s in result["samples"]] == [0, 40, 80]
        assert result["video"] == f'/v1/pedal-analyses/{analysis["analysis_id"]}/video'
        response = client.get(result["video"], headers={"Range": "bytes=10-29"})
        assert response.status_code == 206
        assert response.content == payload[10:30]
        assert response.headers["content-range"] == f"bytes 10-29/{len(payload)}"
