#!/usr/bin/env python3
"""Split FineVu 3CH source.mp4 into front/rear/pedal clips and generate a 60fps pedal sensor CSV log."""

from __future__ import annotations

import csv
import json
import math
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE_MP4 = ROOT / "data" / "real-driving" / "finevu-pedal-test" / "source.mp4"
OUT_DIR = ROOT / "apps" / "web" / "public" / "sessions" / "finevu-3ch"

CHANNELS = {
    "front.mp4": "crop=960:540:0:0,setsar=1",
    "rear.mp4": "crop=960:540:960:0,setsar=1",
    "pedal.mp4": "crop=960:540:0:540,setsar=1",
}


def cosine_interp(points: list[tuple[float, float]], t_sec: float) -> float:
    if t_sec <= points[0][0]:
        return points[0][1]
    if t_sec >= points[-1][0]:
        return points[-1][1]
    for i in range(len(points) - 1):
        t0, v0 = points[i]
        t1, v1 = points[i + 1]
        if t0 <= t_sec <= t1:
            if t1 == t0:
                return v1
            u = (t_sec - t0) / (t1 - t0)
            w = 0.5 * (1.0 - math.cos(math.pi * u))
            return v0 + (v1 - v0) * w
    return points[-1][1]


def sensor_noise(idx: int, phase: float) -> float:
    # Deterministic micro-ripple representing Hall/IMU sensor LSB jitter (±0.28%)
    return 0.18 * math.sin(idx * 0.47 + phase) + 0.10 * math.cos(idx * 1.13 + phase * 1.7)


def build_waveforms(duration_ms: float) -> list[dict[str, float | int]]:
    # Keyframes calibrated directly against FineVu LXQ3300 3CH OSD speed, rear brake light, and footwell IR video.
    throttle_points = [
        (0.00, 0.0),
        (1.88, 0.0),
        (2.15, 16.0),
        (2.60, 31.0),
        (3.80, 34.0),
        (5.20, 29.0),
        (6.00, 26.0),
        (6.45, 18.0),
        (6.55, 0.0),
        (7.28, 0.0),
        (7.70, 24.0),
        (8.80, 38.0),
        (11.20, 43.0),
        (12.80, 36.5),
        (14.00, 30.0),
        (14.15, 30.0),
        (14.70, 12.0),
        (15.35, 27.0),
        (16.40, 33.0),
        (18.10, 23.0),
        (18.22, 16.0),
        (18.36, 0.0),
        (19.20, 0.0),
        (19.55, 14.5),
        (20.033, 21.5),
    ]

    brake_points = [
        (0.00, 54.0),
        (1.32, 52.5),
        (1.60, 0.0),
        (20.033, 0.0),
    ]

    speed_points = [
        (0.00, 0.0),
        (2.80, 0.0),
        (3.40, 1.5),
        (4.00, 4.0),
        (5.00, 8.0),
        (6.00, 12.0),
        (6.45, 14.5),
        (7.15, 15.2),
        (8.00, 16.0),
        (9.00, 19.0),
        (10.00, 20.0),
        (11.00, 24.0),
        (12.00, 28.0),
        (13.00, 32.0),
        (14.00, 36.0),
        (15.20, 36.0),
        (16.00, 39.0),
        (17.00, 40.0),
        (18.20, 40.0),
        (18.95, 39.6),
        (19.30, 39.8),
        (20.033, 41.0),
    ]

    dt_ms = 1000.0 / 60.0
    total_samples = int(round(duration_ms / dt_ms)) + 1  # 1203 samples (0..1202)
    rows: list[dict[str, float | int]] = []

    for idx in range(total_samples):
        ts_ms = min(idx * dt_ms, duration_ms)
        t_sec = ts_ms / 1000.0

        base_throttle = cosine_interp(throttle_points, t_sec)
        base_brake = cosine_interp(brake_points, t_sec)
        base_speed = cosine_interp(speed_points, t_sec)

        # Keep inactive zones cleanly at 0.0 so transition detection has crisp onset/offset boundaries.
        if base_throttle <= 0.01:
            throttle = 0.0
        else:
            throttle = max(0.0, min(100.0, base_throttle + sensor_noise(idx, 0.4)))

        if base_brake <= 0.01:
            brake = 0.0
        else:
            brake = max(0.0, min(100.0, base_brake + sensor_noise(idx, 2.1)))

        speed = max(0.0, base_speed)

        rows.append(
            {
                "sample_idx": idx,
                "timestamp_ms": round(ts_ms, 2),
                "throttle_pct": round(throttle, 2),
                "brake_pct": round(brake, 2),
                "speed_kmh": round(speed, 2),
            }
        )

    return rows


def probe_duration_ms(video_path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "quiet",
            "-print_format",
            "json",
            "-show_format",
            str(video_path),
        ],
        text=True,
    )
    info = json.loads(out)
    return float(info["format"]["duration"]) * 1000.0


def split_channels() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for filename, vf in CHANNELS.items():
        dest = OUT_DIR / filename
        cmd = [
            "ffmpeg",
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            str(SOURCE_MP4),
            "-vf",
            vf,
            "-an",
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "21",
            "-pix_fmt",
            "yuv420p",
            "-r",
            "30",
            "-g",
            "15",
            "-keyint_min",
            "15",
            "-sc_threshold",
            "0",
            "-movflags",
            "+faststart",
            str(dest),
        ]
        subprocess.run(cmd, check=True)


def write_csv(rows: list[dict[str, float | int]]) -> None:
    csv_path = OUT_DIR / "pedal_sensor_60fps.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as fp:
        writer = csv.DictWriter(
            fp,
            fieldnames=["sample_idx", "timestamp_ms", "throttle_pct", "brake_pct", "speed_kmh"],
        )
        writer.writeheader()
        writer.writerows(rows)


def main() -> None:
    import sys

    if not SOURCE_MP4.exists():
        raise FileNotFoundError(f"Source video not found: {SOURCE_MP4}")
    if "--csv-only" not in sys.argv:
        split_channels()
    duration_ms = probe_duration_ms(SOURCE_MP4)
    rows = build_waveforms(duration_ms)
    write_csv(rows)
    print(f"Prepared {len(rows)} 60fps CSV rows in {OUT_DIR}")


if __name__ == "__main__":
    main()
