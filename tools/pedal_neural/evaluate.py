"""Image baseline diagnostics. Does not certify temporal or broad generalization."""
import argparse
import json
from collections import Counter
from pathlib import Path

import torch

from .data import PedalImages, read_manifest
from .model import decode, load_checkpoint, sha256


def truth_label(accelerator, brake):
    if min(accelerator, brake) < 0:
        return None
    return "both" if accelerator and brake else "accelerator" if accelerator else "brake" if brake else "none"


def metrics(pairs):
    known = [(truth, predicted) for truth, predicted in pairs if truth is not None]
    labels = ["accelerator", "brake", "none"]
    if any(truth == "both" for truth, _ in known):
        labels.append("both")
    per_class = {}
    for label in labels:
        tp = sum(t == label and p == label for t, p in known)
        fp = sum(t != label and p == label for t, p in known)
        fn = sum(t == label and p != label for t, p in known)
        per_class[label] = {"support": tp+fn, "tp": tp, "fp": fp, "fn": fn,
                            "precision": tp/(tp+fp) if tp+fp else 0.,
                            "recall": tp/(tp+fn) if tp+fn else 0.,
                            "f1": 2*tp/(2*tp+fp+fn) if 2*tp+fp+fn else 0.}
    unknown = [p for t, p in pairs if t is None]
    return {"known_count": len(known), "unknown_count": len(unknown),
            "missing_core_classes": [label for label in ("accelerator", "brake", "none") if per_class[label]["support"] == 0],
            "coverage": sum(p is not None for _, p in known)/len(known) if known else None,
            "macro_f1": sum(v["f1"] for v in per_class.values())/len(labels),
            "per_class": per_class,
            "null_recall": sum(p is None for p in unknown)/len(unknown) if unknown else None,
            "confusion": dict(Counter(f"{t or 'null'} -> {p or 'null'}" for t, p in pairs))}


def run(args):
    torch.set_num_threads(4)
    model, checkpoint = load_checkpoint(args.checkpoint)
    rows = read_manifest(args.manifest)
    dataset = PedalImages(rows, args.split)
    if args.split == "test":
        if any(row.get("final_test_eligible") is not True for row in dataset.rows):
            raise ValueError("Final test requires independently reviewed final_test_eligible annotations")
        # Check checkpoints trained against another manifest too.
        lineage = checkpoint.get("development_lineage")
        if lineage is None:
            raise ValueError("Checkpoint lacks development lineage; independent test cannot be established")
        for row in dataset.rows:
            for key in ("source_id", "session_id", "vehicle_group"):
                if row[key] in lineage[key]:
                    raise ValueError(f"Test overlaps model development: {key}={row[key]}")
            if sha256(row["image_path"]) in lineage["image_sha256"]:
                raise ValueError("Test image duplicates model development data")
    predictions = []
    with torch.inference_mode():
        for index, row in enumerate(dataset.rows):
            image, _, _ = dataset[index]
            probabilities = model(image.unsqueeze(0)).sigmoid()[0].tolist()
            decision = decode(probabilities, args.state_threshold, args.observable_threshold)
            predictions.append({"image": row["image"], "source_id": row["source_id"],
                                "vehicle_group": row["vehicle_group"],
                                "label_basis": row.get("label_basis", "unspecified"),
                                "truth": truth_label(row["accelerator"], row["brake"]),
                                "predicted": decision["label"], "probabilities": probabilities})
    pairs = [(row["truth"], row["predicted"]) for row in predictions]
    report = {"scope": "image baseline diagnostics only; temporal/generalization gates NOT satisfied",
              "split": args.split, "checkpoint_sha256": sha256(args.checkpoint),
              "manifest_sha256": sha256(args.manifest), "state_threshold": args.state_threshold,
              "observable_threshold": args.observable_threshold, "metrics": metrics(pairs),
              "groups": {group: metrics([(r["truth"], r["predicted"]) for r in predictions if r["vehicle_group"] == group])
                         for group in sorted({r["vehicle_group"] for r in predictions})},
              "predictions": predictions}
    output = Path(args.out)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, indent=2))
    print(json.dumps(report["metrics"], indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", required=True)
    parser.add_argument("--checkpoint", required=True)
    parser.add_argument("--split", choices=["val", "test"], required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--state-threshold", type=float, default=.8)
    parser.add_argument("--observable-threshold", type=float, default=.8)
    run(parser.parse_args())
