"""Analyze the selected CFR pedal clip sequentially, using pixel-only templates.

Run from any directory; template paths are relative to --config. No inspection
JSON, reference extraction times, edit boundaries, or previous results are read.
"""
import argparse
import json
import math
from pathlib import Path
import sys
import tempfile

import cv2
import numpy as np

from selection_probe import classify_frame, load_templates


LABELS = {"accelerator", "brake", "none"}
METHOD = (
    "static ROI grayscale 96x96; TM_CCOEFF_NORMED class maximum; "
    "min_score={min_score:g}, min_margin={min_margin:g}; "
    "every decoded frame (PTS); no smoothing"
)


def read_config(path):
    """Validate the small subset supported by the stage 01 comparison functions."""
    config = json.loads(path.read_text())
    if not isinstance(config, dict):
        raise ValueError("Config must be a JSON object")
    roi = config.get("roi_xywh")
    if (not isinstance(roi, list) or len(roi) != 4
            or any(type(v) is not int for v in roi)
            or min(roi[:2]) < 0 or min(roi[2:]) <= 0):
        raise ValueError("roi_xywh must contain nonnegative x/y and positive integer width/height")
    if config.get("patch_size") != [96, 96]:
        raise ValueError("Only patch_size [96, 96] is supported")
    if config.get("comparison") != "TM_CCOEFF_NORMED":
        raise ValueError("Only comparison TM_CCOEFF_NORMED is supported")
    for key, lower, upper in (("min_score", -1, 1), ("min_margin", 0, 2)):
        value = config.get(key)
        if (type(value) not in (int, float) or not math.isfinite(value)
                or not lower <= value <= upper):
            raise ValueError(f"{key} must be finite and within [{lower}, {upper}]")
    names = config.get("templates")
    if not isinstance(names, dict) or set(names) != LABELS:
        raise ValueError("templates must define exactly accelerator, brake, none")
    for label, entries in names.items():
        if (not isinstance(entries, list) or not entries
                or any(not isinstance(name, str) or not name for name in entries)):
            raise ValueError(f"templates.{label} must be a nonempty list of paths")
        for name in entries:
            if not (path.parent / name).is_file():
                raise ValueError(f"Missing template: {path.parent / name}")
    _, templates = load_templates(path)
    for label, references in templates.items():
        if any(float(np.std(ref)) < 1e-6 for ref in references):
            raise ValueError(f"Constant/invalid template for {label}: normalized correlation undefined")
    return config, templates


def analyze(video, config, templates, web_video, require_demo_format=False):
    if not video.is_file():
        raise ValueError(f"Missing input video: {video}")
    cap = cv2.VideoCapture(str(video), cv2.CAP_FFMPEG)
    if not cap.isOpened():
        cap.release()
        raise ValueError(f"Cannot open/decode video: {video}")
    try:
        fps = cap.get(cv2.CAP_PROP_FPS)
        count = cap.get(cv2.CAP_PROP_FRAME_COUNT)
        if (not math.isfinite(fps) or fps <= 0 or not math.isfinite(count)
                or count < 1 or abs(count - round(count)) > 1e-6):
            raise ValueError("Video has invalid FPS/frame-count metadata")
        expected_frames = round(count)
        if require_demo_format and (
            abs(fps - 25) > 0.001
            or cap.get(cv2.CAP_PROP_FRAME_WIDTH) != 960
            or cap.get(cv2.CAP_PROP_FRAME_HEIGHT) != 540
        ):
            raise ValueError("This demo requires 960x540, 25fps CFR video")
        frame_duration = 1000 / fps
        samples = []
        first_pts = previous_pts = None
        decoded = 0
        shape = None
        x, y, width, height = config["roi_xywh"]
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            pts = cap.get(cv2.CAP_PROP_POS_MSEC)
            if not math.isfinite(pts) or pts < 0:
                raise ValueError("Decoder returned invalid PTS")
            if first_pts is None:
                first_pts = pts
                shape = frame.shape
                if require_demo_format and shape[:2] != (540, 960):
                    raise ValueError("This demo requires decoded dimensions 960x540")
                if x + width > shape[1] or y + height > shape[0]:
                    raise ValueError(f"ROI exceeds decoded frame dimensions {shape[1]}x{shape[0]}")
            else:
                # This minimal analyzer supports the selected CFR clip. Refuse
                # missing/nonmonotonic timestamps and VFR rather than invent time.
                if abs(pts - previous_pts - frame_duration) > 0.1:
                    raise ValueError("Nonmonotonic/missing PTS or non-CFR video is unsupported")
                if frame.shape != shape:
                    raise ValueError("Video dimensions changed during decoding")
            time_ms = round(pts - first_pts)
            if samples and time_ms <= samples[-1]["time_ms"]:
                raise ValueError("Decoded PTS collide at millisecond precision")
            decision = classify_frame(frame, config, templates)
            if not all(math.isfinite(v) for v in decision["scores"].values()):
                raise ValueError(f"Invalid comparison score at PTS {pts}")
            samples.append({"time_ms": time_ms, "label": decision["label"]})
            previous_pts = pts
            decoded += 1
        if decoded != expected_frames:
            raise ValueError(f"Incomplete/corrupt video: decoded {decoded}, expected {expected_frames} frames")
        # All actual PTS intervals were checked against the stream's CFR period.
        # Only the last frame's end uses that period; sample times always use PTS.
        duration_ms = round(previous_pts - first_pts + frame_duration)
        if duration_ms <= samples[-1]["time_ms"]:
            raise ValueError("Invalid video end timestamp")
        return {
            "video": web_video,
            "duration_ms": duration_ms,
            "method": METHOD.format(**config),
            "samples": samples,
        }
    finally:
        cap.release()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--video", required=True, type=Path)
    parser.add_argument("--config", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--web-video", help="Web path for the same clip; default /pedal-demo/<input basename>. Does not copy video.")
    parser.add_argument("--require-demo-format", action="store_true", help="Require the upload demo's 960x540, 25fps format in addition to CFR/PTS validation.")
    args = parser.parse_args()
    try:
        config, templates = read_config(args.config)
        protected = [args.video, args.config] + [
            args.config.parent / name
            for entries in config["templates"].values() for name in entries
        ]
        if args.out.resolve() in {path.resolve() for path in protected}:
            raise ValueError("Output must not overwrite input video, config, or templates")
        web_video = args.web_video or f"/pedal-demo/{args.video.name}"
        if not web_video.startswith("/") or web_video.startswith("//") or "?" in web_video or "#" in web_video or ".." in web_video.split("/"):
            raise ValueError("--web-video must be a local absolute web path without query/fragment/traversal")
        result = analyze(args.video, config, templates, web_video, args.require_demo_format)
        args.out.parent.mkdir(parents=True, exist_ok=True)
        # Publish only a complete result. On failure any existing output stays
        # untouched; callers must check the exit status before using it.
        temporary = None
        try:
            with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=args.out.parent, suffix=".tmp", delete=False) as stream:
                temporary = Path(stream.name)
                stream.write(json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False) + "\n")
            temporary.replace(args.out)
        finally:
            if temporary is not None:
                temporary.unlink(missing_ok=True)
        print(f"Wrote {args.out}: {len(result['samples'])} samples, {result['duration_ms']} ms, video={web_video}")
        return 0
    except (OSError, ValueError, cv2.error) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
