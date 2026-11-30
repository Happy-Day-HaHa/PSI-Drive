"""Offline neural inference on uploaded video pixels, with decoder timestamps."""
import argparse
import json
import math
import subprocess
from pathlib import Path

import cv2
import torch

from .model import decode, load_checkpoint, preprocess, sha256


def analyze(args):
    if not math.isfinite(args.sample_ms) or args.sample_ms < 1:
        raise ValueError("sample-ms must be at least 1")
    torch.set_num_threads(args.threads)
    model, checkpoint = load_checkpoint(args.checkpoint)
    if checkpoint.get("evaluation_status") != "independently_validated" and not args.research:
        raise ValueError("Checkpoint is not independently validated; only explicit --research inference is allowed")
    metadata = json.loads(subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=duration:format=duration",
         "-of", "json", str(args.video)], capture_output=True, check=True, text=True).stdout)
    streams = metadata.get("streams", [])
    if not streams:
        raise ValueError("No video stream")
    duration = streams[0].get("duration", metadata.get("format", {}).get("duration"))
    if duration is None or not math.isfinite(float(duration)) or float(duration) <= 0:
        raise ValueError("No valid video duration")
    duration_ms = round(float(duration) * 1000)
    cap = cv2.VideoCapture(str(args.video), cv2.CAP_FFMPEG)
    samples, next_time, previous_pts, first_pts = [], 0., None, None
    try:
        with torch.inference_mode():
            while True:
                ok, frame = cap.read()
                if not ok:
                    break
                pts = cap.get(cv2.CAP_PROP_POS_MSEC)
                if not math.isfinite(pts) or pts < 0 or (previous_pts is not None and pts <= previous_pts):
                    raise ValueError("Missing or nonmonotonic video timestamps")
                if first_pts is None:
                    first_pts = pts
                previous_pts = pts
                elapsed = pts - first_pts
                if elapsed < next_time:
                    continue
                time_ms = round(elapsed)
                if time_ms >= duration_ms:
                    raise ValueError("Decoded timestamp exceeds video duration")
                probabilities = model(preprocess(frame).unsqueeze(0)).sigmoid()[0].tolist()
                decision = decode(probabilities, args.state_threshold, args.observable_threshold)
                samples.append({"time_ms": time_ms, **decision, "probabilities": probabilities})
                next_time = (math.floor(elapsed / args.sample_ms) + 1) * args.sample_ms
        if not samples:
            raise ValueError("No video frames decoded")
        # Detect early truncation without inventing a CFR timeline.
        if duration_ms - (previous_pts - first_pts) > max(1000., args.sample_ms * 2):
            raise ValueError("Decode ended well before declared video duration")
    finally:
        cap.release()
    result = {"schema_version": 2, "video": args.web_video, "duration_ms": duration_ms,
              "method": "neural per-pedal state and observability; no templates",
              "model": {"architecture": checkpoint["architecture"], "sha256": sha256(args.checkpoint),
                        "dataset_sha256": checkpoint["dataset_sha256"],
                        "evaluation_status": checkpoint.get("evaluation_status"),
                        "state_threshold": args.state_threshold, "observable_threshold": args.observable_threshold},
              "source_sha256": sha256(args.video), "samples": samples}
    output = Path(args.out)
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(".partial")
    temporary.write_text(json.dumps(result, indent=2))
    temporary.replace(output)
    print(json.dumps({"samples": len(samples), "duration_ms": duration_ms, "checkpoint_sha256": result["model"]["sha256"]}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--video", required=True)
    parser.add_argument("--checkpoint", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--web-video", default="/research-video")
    parser.add_argument("--sample-ms", type=float, default=200)
    parser.add_argument("--state-threshold", type=float, default=.8)
    parser.add_argument("--observable-threshold", type=float, default=.8)
    parser.add_argument("--threads", type=int, default=4)
    parser.add_argument("--research", action="store_true", help="Explicitly allow an unvalidated trained checkpoint")
    analyze(parser.parse_args())
