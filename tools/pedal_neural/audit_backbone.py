"""Execute a downloaded pretrained encoder on real frames; no pedal claims."""
import argparse
import json
import platform
import time
from pathlib import Path

import cv2
import torch
import torchvision

from .model import PedalNet, preprocess, sha256


def run(args):
    torch.set_num_threads(4)
    model = PedalNet(args.backbone).eval()
    records = []
    with torch.inference_mode():
        for name in args.video:
            cap = cv2.VideoCapture(name)
            try:
                ok, frame = cap.read()
                if not ok:
                    raise ValueError(f"Cannot decode {name}")
                tensor = preprocess(frame).unsqueeze(0)
                start = time.perf_counter()
                features = model.pool(model.features(tensor)).flatten(1)
                elapsed = time.perf_counter() - start
                if not torch.isfinite(features).all():
                    raise ValueError("Nonfinite encoder features")
                records.append({"video": name, "source_sha256": sha256(name), "pts_ms": cap.get(cv2.CAP_PROP_POS_MSEC),
                                "input_shape": list(frame.shape), "features": list(features.shape),
                                "feature_norm": float(features.norm()), "elapsed_seconds": elapsed})
            finally:
                cap.release()
    report = {"scope": "pretrained encoder execution only; pedal head NOT trained or evaluated",
              "backbone_sha256": sha256(args.backbone), "torch": torch.__version__,
              "torchvision": torchvision.__version__, "platform": platform.platform(),
              "cuda": torch.cuda.is_available(), "mps": torch.backends.mps.is_available(), "records": records}
    path = Path(args.out)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--backbone", required=True)
    parser.add_argument("--video", nargs="+", required=True)
    parser.add_argument("--out", required=True)
    run(parser.parse_args())
