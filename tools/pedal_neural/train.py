"""Train a pedal head/backbone from reviewed, source-grouped annotations."""
import argparse
import json
import random
from pathlib import Path

import numpy as np
import torch
from torch.nn import functional as F
from torch.utils.data import DataLoader

from .data import PedalImages, read_manifest
from .model import ARCHITECTURE, PREPROCESS, PedalNet, sha256


def check_training_coverage(rows):
    for pedal in ("accelerator", "brake"):
        observed = {row[pedal] for row in rows if row["split"] == "train"}
        if not {0, 1}.issubset(observed):
            raise ValueError(f"Training data needs both released and pressed labels for {pedal}")


def run(args):
    if args.epochs < 1 or args.batch_size < 1:
        raise ValueError("epochs and batch size must be positive")
    random.seed(args.seed)
    np.random.seed(args.seed)
    torch.manual_seed(args.seed)
    torch.set_num_threads(args.threads)
    rows = read_manifest(args.manifest)
    check_training_coverage(rows)
    # Test labels are never fed into a model-selection pass.
    train = DataLoader(PedalImages(rows, "train"), batch_size=args.batch_size, shuffle=True)
    val = DataLoader(PedalImages(rows, "val"), batch_size=args.batch_size)
    model = PedalNet(args.backbone)
    if not args.finetune:
        for parameter in model.features.parameters():
            parameter.requires_grad = False
    optimizer = torch.optim.AdamW(filter(lambda p: p.requires_grad, model.parameters()), lr=args.lr)
    best, steps, history = float("inf"), 0, []
    output = Path(args.out)
    output.parent.mkdir(parents=True, exist_ok=True)
    provenance = {"architecture": ARCHITECTURE, "preprocess": PREPROCESS,
                  "dataset_sha256": sha256(args.manifest), "backbone_sha256": sha256(args.backbone),
                  "seed": args.seed, "config": vars(args)}
    development = [row for row in rows if row["split"] in {"train", "val"}]
    provenance["development_lineage"] = {
        key: sorted({row[key] for row in development}) for key in ("source_id", "session_id", "vehicle_group")}
    provenance["development_lineage"]["image_sha256"] = sorted({sha256(row["image_path"]) for row in development})
    provenance["validation_coverage"] = {
        pedal: sorted({row[pedal] for row in rows if row["split"] == "val"})
        for pedal in ("accelerator", "brake")}
    for epoch in range(args.epochs):
        model.train()
        if not args.finetune:
            model.features.eval()  # Do not update frozen backbone batch statistics.
        train_sum, train_count = 0., 0.
        for images, target, mask in train:
            optimizer.zero_grad()
            raw = F.binary_cross_entropy_with_logits(model(images), target, reduction="none")
            loss = (raw * mask).sum() / mask.sum()
            loss.backward()
            optimizer.step()
            steps += 1
            train_sum += float(loss.detach()) * float(mask.sum())
            train_count += float(mask.sum())
        model.eval()
        val_sum, val_count = 0., 0.
        with torch.inference_mode():
            for images, target, mask in val:
                raw = F.binary_cross_entropy_with_logits(model(images), target, reduction="none")
                val_sum += float((raw * mask).sum())
                val_count += float(mask.sum())
        val_loss = val_sum / val_count
        if not np.isfinite(val_loss):
            raise ValueError("Training produced a nonfinite validation loss")
        history.append({"epoch": epoch + 1, "train_loss": train_sum / train_count, "val_loss": val_loss})
        print(json.dumps(history[-1]), flush=True)
        if val_loss < best:
            best = val_loss
            checkpoint = {**provenance, "state_dict": model.state_dict(), "training_steps": steps,
                          "epoch": epoch + 1, "val_loss": val_loss,
                          "evaluation_status": "not_independently_validated"}
            temporary = output.with_suffix(".partial")
            torch.save(checkpoint, temporary)
            temporary.replace(output)
    output.with_suffix(".history.json").write_text(json.dumps(history, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", required=True)
    parser.add_argument("--backbone", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--epochs", type=int, default=20)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--lr", type=float, default=.001)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--threads", type=int, default=4)
    parser.add_argument("--finetune", action="store_true")
    run(parser.parse_args())
