"""Run the downloaded VideoMAE encoder on real decoded temporal context."""
import argparse
import json
import time
from pathlib import Path

import cv2
import torch
import transformers
from transformers import VideoMAEModel

from .model import preprocess, sha256


def run(args):
    torch.set_num_threads(4)
    model, loading = VideoMAEModel.from_pretrained(args.model_dir, local_files_only=True, output_loading_info=True)
    if loading["missing_keys"] or loading.get("mismatched_keys") or loading.get("error_msgs"):
        raise ValueError(f"VideoMAE encoder has uninitialized or incompatible weights: {loading}")
    model.eval()
    cap = cv2.VideoCapture(args.video)
    frames, timestamps = [], []
    next_ms = args.start_ms
    try:
        while len(frames) < model.config.num_frames:
            ok, frame = cap.read()
            if not ok:
                break
            pts = cap.get(cv2.CAP_PROP_POS_MSEC)
            if pts < next_ms:
                continue
            frames.append(preprocess(frame))
            timestamps.append(pts)
            next_ms = args.start_ms + len(frames) * 125
    finally:
        cap.release()
    if len(frames) != model.config.num_frames:
        raise ValueError("Video does not provide enough real temporal context")
    with torch.inference_mode():
        start = time.perf_counter()
        output = model(pixel_values=torch.stack(frames).unsqueeze(0)).last_hidden_state
        elapsed = time.perf_counter() - start
    if not torch.isfinite(output).all():
        raise ValueError("Nonfinite temporal features")
    report = {"scope": "pretrained temporal encoder only; no trained pedal classifier or pedal accuracy claim",
              "model_id": "MCG-NJU/videomae-base", "model_sha256": sha256(Path(args.model_dir) / "model.safetensors"),
              "video": args.video, "source_sha256": sha256(args.video), "pts_ms": timestamps,
              "preprocessing": "RGB letterbox224 ImageNet normalization; camera view preserved",
              "output_shape": list(output.shape), "feature_norm": float(output.norm()),
              "inference_seconds": elapsed, "torch": torch.__version__, "transformers": transformers.__version__,
              "loading_info": loading}
    path = Path(args.out)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model-dir", required=True)
    parser.add_argument("--video", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--start-ms", type=float, default=20000)
    run(parser.parse_args())
