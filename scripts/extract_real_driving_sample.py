"""Extract recorded signals, without interpolation or synthetic pedal values.

Requires numpy and pycapnp. Run from any directory; defaults to the bundled sample.
"""
import argparse
import bz2
import csv
import json
from pathlib import Path

import capnp
import numpy as np


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sample", type=Path, default=Path(__file__).resolve().parents[1] / "data/real-driving/comma2k19-sample")
    root = parser.parse_args().sample.resolve()
    schema_dir = root / "source/cereal"
    schema = capnp.load(str(schema_dir / "log.capnp"), imports=[str(schema_dir)])
    frame_times = np.rint(np.load(root / "global_pose/frame_times", allow_pickle=False) * 1_000_000).astype(np.int64)
    origin = int(frame_times[0])
    with (root / "front_frames.csv").open("w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["frame_idx", "device_ts_us", "relative_ts_us", "mp4_pts_us"])
        writer.writerows((i, int(t), int(t) - origin, i * 50_000) for i, t in enumerate(frame_times))

    rows, controls, frames = [], [], []
    raw = bz2.decompress((root / "raw_log.bz2").read_bytes())
    for event in schema.Event.read_multiple_bytes(raw):
        timestamp = (int(event.logMonoTime) + 500) // 1000
        kind = event.which()
        if kind == "carState":
            s = event.carState
            rows.append([timestamp, timestamp - origin, float(s.gas), int(s.gasPressed),
                         float(s.brake), int(s.brakePressed), float(s.vEgo),
                         int(s.cruiseState.enabled)])
        elif kind == "controlsState":
            controls.append([timestamp, timestamp - origin, int(event.controlsState.enabled)])
        elif kind == "frame":
            frames.append(int(event.frame.timestampEof))
    assert len(frames) == len(frame_times) == 1200
    assert len(rows) == 6000
    assert all(b[0] > a[0] for a, b in zip(rows, rows[1:]))
    for name, header, records in [
        ("vehicle_state.csv", ["device_ts_us", "relative_ts_us", "gas", "gas_pressed", "brake", "brake_pressed", "speed_mps", "cruise_enabled"], rows),
        ("controls_state.csv", ["device_ts_us", "relative_ts_us", "openpilot_enabled"], controls),
    ]:
        with (root / name).open("w", newline="") as f:
            writer = csv.writer(f)
            writer.writerow(header)
            writer.writerows(records)
    transitions = lambda index: [{"relative_ts_us": b[1], "value": b[index]}
                                  for a, b in zip(rows, rows[1:]) if a[index] != b[index]]
    report = {
        "frame_count": len(frame_times), "car_state_rows": len(rows),
        "video_origin_device_ts_us": origin,
        "frame_span_us": int(frame_times[-1]) - origin,
        "frame_interval_us_min_max": [int(np.diff(frame_times).min()), int(np.diff(frame_times).max())],
        "mp4_nominal_fps": 20,
        "mp4_vs_recorded_frame_time_max_error_us": int(np.max(np.abs(frame_times - origin - np.arange(len(frame_times)) * 50_000))),
        "car_state_relative_range_us": [rows[0][1], rows[-1][1]],
        "car_state_interval_us_min_max": [min(b[0]-a[0] for a,b in zip(rows,rows[1:])), max(b[0]-a[0] for a,b in zip(rows,rows[1:]))],
        "gas_min_max": [min(r[2] for r in rows), max(r[2] for r in rows)],
        "gas_pressed_rows": sum(r[3] for r in rows),
        "brake_pressed_rows": sum(r[5] for r in rows),
        "speed_mps_min_max": [min(r[6] for r in rows), max(r[6] for r in rows)],
        "gas_pressed_transitions": transitions(3),
        "cruise_enabled_transitions": transitions(7),
        "openpilot_enabled_rows": sum(r[2] for r in controls),
        "raw_frame_eof_vs_pose_max_difference_us": int(np.max(np.abs(np.rint(np.array(frames)/1000).astype(np.int64)-frame_times))),
    }
    (root / "validation.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
