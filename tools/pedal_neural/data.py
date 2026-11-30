"""Reviewed image annotations and leakage checks before any training."""
import json
from pathlib import Path

import cv2
import torch
from torch.utils.data import Dataset

from .model import PEDALS, preprocess, sha256


def read_manifest(path):
    path = Path(path)
    rows = [json.loads(line) for line in path.read_text().splitlines() if line.strip()]
    if not rows:
        raise ValueError("No reviewed pedal annotations available")
    assignments = {}
    for row in rows:
        if row.get("split") not in {"train", "val", "test"}:
            raise ValueError("Each sample needs an explicit train/val/test split")
        for key in ("source_id", "session_id", "vehicle_group", "source_url", "usage_basis"):
            if not isinstance(row.get(key), str) or not row[key].strip():
                raise ValueError(f"Missing {key}")
        if row.get("reviewed") is not True:
            raise ValueError("Unreviewed labels cannot be used as ground truth")
        image = (path.parent / row["image"]).resolve()
        if not image.is_file():
            raise ValueError(f"Missing annotation image: {image}")
        for name in PEDALS:
            if type(row.get(name)) is not int or row[name] not in (-1, 0, 1):
                raise ValueError(f"{name} must be -1 (unobservable), 0 (released), 1 (pressed)")
        for key, value in [(key, row[key]) for key in ("source_id", "session_id", "vehicle_group")] + [("image_sha256", sha256(image))]:
            group = (key, value)
            if group in assignments and assignments[group] != row["split"]:
                raise ValueError(f"Train/validation/test leakage: {key}={value}")
            assignments[group] = row["split"]
        row["image_path"] = str(image)
    return rows


class PedalImages(Dataset):
    def __init__(self, rows, split):
        self.rows = [row for row in rows if row["split"] == split]
        if not self.rows:
            raise ValueError(f"Missing {split} annotations")

    def __len__(self):
        return len(self.rows)

    def __getitem__(self, index):
        row = self.rows[index]
        image = cv2.imread(row["image_path"])
        if image is None:
            raise ValueError(f"Cannot decode: {row['image_path']}")
        states = torch.tensor([row[name] for name in PEDALS], dtype=torch.float32)
        observable = (states >= 0).float()
        target = torch.cat([states.clamp(min=0), observable])
        mask = torch.cat([observable, torch.ones(2)])
        return preprocess(image), target, mask
