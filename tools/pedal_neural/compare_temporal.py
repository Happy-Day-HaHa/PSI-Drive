"""Train a VideoMAE head on the SAME development split as the image baseline.

Frozen encoder features are cached with input/encoder provenance. This is an
experiment, not an inference API or a promotion to independently validated.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path

import cv2
import torch
from torch import nn
from torch.nn import functional as F
from transformers import VideoMAEModel

from .data import read_manifest
from .evaluate import metrics, truth_label
from .model import decode, preprocess, sha256
from .train import check_training_coverage


def context_tensor(row):
    """Centered 2-second context; edge-repeat padding, no invented motion."""
    review_path = Path(row["image_path"]).parent / "review.json"
    if not review_path.exists():
        image = cv2.imread(row["image_path"])
        if image is None:
            raise ValueError("Unreadable static annotation")
        return torch.stack([preprocess(image)] * 16)
    review = json.loads(review_path.read_text())
    cap = cv2.VideoCapture(review["video"])
    fps, count = cap.get(cv2.CAP_PROP_FPS), cap.get(cv2.CAP_PROP_FRAME_COUNT)
    if not cap.isOpened() or not math.isfinite(fps) or not math.isfinite(count) or min(fps, count) <= 0:
        cap.release()
        raise ValueError("Invalid temporal context video metadata")
    # The development excerpts are CFR; production VFR context needs stream PTS.
    duration_ms = count / fps * 1000
    center = row["pts_ms"]
    frames = []
    try:
        for offset in range(16):
            requested_ms = max(0., center + (offset - 8) * 125)
            cap.set(cv2.CAP_PROP_POS_MSEC, requested_ms)
            ok, frame = cap.read()
            if not ok:
                if not frames or requested_ms < duration_ms:
                    raise ValueError("Temporal context decode failed before the video boundary")
                frames.append(frames[-1])
                continue
            if review["camera_view_crop"]:
                x, y, w, h = review["camera_view_crop"]
                frame = frame[y:y+h, x:x+w]
            frames.append(preprocess(frame))
    finally:
        cap.release()
    return torch.stack(frames)


def run(args):
    torch.set_num_threads(4)
    torch.manual_seed(42)
    rows = read_manifest(args.manifest)
    check_training_coverage(rows)
    development = [row for row in rows if row["split"] in {"train", "val"}]
    model_path = Path(args.model_dir) / "model.safetensors"
    fingerprint = {"manifest_sha256": sha256(args.manifest), "encoder_sha256": sha256(model_path),
                   "context": "centered16-at8Hz-letterbox224-v1", "samples": []}
    # Include actual reviewed image/video content in cache invalidation.
    for row in development:
        record = {"image_sha256": sha256(row["image_path"]), "pts_ms": row.get("pts_ms")}
        review_path = Path(row["image_path"]).parent / "review.json"
        if review_path.exists():
            review = json.loads(review_path.read_text())
            record.update({"video_sha256": sha256(review["video"]), "crop": review["camera_view_crop"]})
        fingerprint["samples"].append(record)
    cache_key = hashlib.sha256(json.dumps(fingerprint, sort_keys=True).encode()).hexdigest()
    cache = Path(args.out).parent / f"temporal-features-{cache_key[:16]}.pt"
    cache.parent.mkdir(parents=True, exist_ok=True)
    if cache.exists():
        data = torch.load(cache, map_location="cpu", weights_only=True)
        if data["cache_key"] != cache_key:
            raise ValueError("Feature cache provenance mismatch")
        features = data["features"]
    else:
        encoder, loading = VideoMAEModel.from_pretrained(args.model_dir, local_files_only=True, output_loading_info=True)
        if loading["missing_keys"] or loading.get("error_msgs") or loading.get("mismatched_keys"):
            raise ValueError("Temporal encoder not fully initialized from pretrained weights")
        encoder.eval()
        features = []
        with torch.inference_mode():
            for index, row in enumerate(development):
                embedding = encoder(pixel_values=context_tensor(row).unsqueeze(0)).last_hidden_state.mean(1)
                if not torch.isfinite(embedding).all():
                    raise ValueError("Nonfinite temporal encoder output")
                features.append(embedding[0].clone())
                if index % 10 == 0:
                    print(f"temporal features {index+1}/{len(development)}", flush=True)
        features = torch.stack(features).clone()
        torch.save({"cache_key": cache_key, "fingerprint": fingerprint, "features": features}, cache)
        del encoder
    # A frozen tensor cached during inference must be a regular training tensor.
    features = features.clone()
    targets, masks = [], []
    for row in development:
        states = torch.tensor([row["accelerator"], row["brake"]], dtype=torch.float32)
        visible = (states >= 0).float()
        targets.append(torch.cat([states.clamp(min=0), visible]))
        masks.append(torch.cat([visible, torch.ones(2)]))
    targets, masks = torch.stack(targets), torch.stack(masks)
    train = torch.tensor([row["split"] == "train" for row in development])
    val = ~train
    if not train.any() or not val.any():
        raise ValueError("Both training and validation development groups are required")
    # Encoder construction consumes RNG even when pretrained weights replace it.
    # Cache hit/miss must not change the initialization of the learned head.
    torch.manual_seed(42)
    head = nn.Linear(features.shape[1], 4)
    optimizer = torch.optim.AdamW(head.parameters(), lr=.003)
    best, history, selected = float("inf"), [], None
    for epoch in range(200):
        optimizer.zero_grad()
        loss = (F.binary_cross_entropy_with_logits(head(features[train]), targets[train], reduction="none") * masks[train]).sum()/masks[train].sum()
        loss.backward()
        optimizer.step()
        with torch.inference_mode():
            val_loss = float((F.binary_cross_entropy_with_logits(head(features[val]), targets[val], reduction="none") * masks[val]).sum()/masks[val].sum())
        if not math.isfinite(val_loss) or not torch.isfinite(loss):
            raise ValueError("Nonfinite temporal-head training loss")
        if val_loss < best:
            best = val_loss
            selected = {key: value.detach().clone() for key, value in head.state_dict().items()}
        history.append({"epoch": epoch+1, "train_loss": float(loss.detach()), "val_loss": val_loss})
    head.load_state_dict(selected)
    with torch.inference_mode():
        probabilities = head(features[val]).sigmoid().tolist()
    val_rows = [row for row in development if row["split"] == "val"]
    pairs = [(truth_label(row["accelerator"], row["brake"]), decode(p)["label"]) for row, p in zip(val_rows, probabilities)]
    output = Path(args.out)
    checkpoint = {"architecture": "videomae-base-pedal-head-v1", "head_state_dict": selected,
                  "training_steps": 200, "feature_cache_key": cache_key, "encoder_sha256": fingerprint["encoder_sha256"],
                  "dataset_sha256": fingerprint["manifest_sha256"], "evaluation_status": "not_independently_validated"}
    torch.save(checkpoint, output)
    report = {"scope": "development split only; no independent test, NOT a generalization pass",
              "checkpoint_sha256": sha256(output), "fingerprint": fingerprint, "history": history,
              "validation": metrics(pairs), "validation_probabilities": probabilities}
    output.with_suffix(".report.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report["validation"], indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", required=True)
    parser.add_argument("--model-dir", required=True)
    parser.add_argument("--out", required=True)
    run(parser.parse_args())
