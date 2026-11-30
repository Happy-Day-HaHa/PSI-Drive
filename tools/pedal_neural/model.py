"""Learned, per-pedal state and observability. No reference-image comparisons."""
import hashlib
from pathlib import Path

import cv2
import numpy as np
import torch
from torch import nn
from torchvision.models import mobilenet_v3_large


ARCHITECTURE = "mobilenet_v3_large-pedal-v1"
PREPROCESS = "rgb-letterbox224-imagenet-v1"
PEDALS = ("accelerator", "brake")


def sha256(path):
    digest = hashlib.sha256()
    with Path(path).open("rb") as stream:
        while chunk := stream.read(1024 * 1024):
            digest.update(chunk)
    return digest.hexdigest()


def preprocess(frame):
    """Preserve the complete field of view, including pedals near the edges."""
    if frame is None or frame.ndim != 3 or frame.shape[2] != 3:
        raise ValueError("Expected a decoded BGR frame")
    height, width = frame.shape[:2]
    scale = 224 / max(height, width)
    resized = cv2.resize(frame, (max(1, round(width * scale)), max(1, round(height * scale))))
    canvas = np.full((224, 224, 3), 114, dtype=np.uint8)
    h, w = resized.shape[:2]
    y, x = (224 - h) // 2, (224 - w) // 2
    canvas[y:y+h, x:x+w] = resized[:, :, ::-1]
    tensor = torch.from_numpy(canvas.copy()).permute(2, 0, 1).float() / 255
    return (tensor - torch.tensor([.485, .456, .406])[:, None, None]) / torch.tensor([.229, .224, .225])[:, None, None]


class PedalNet(nn.Module):
    def __init__(self, backbone=None):
        super().__init__()
        base = mobilenet_v3_large(weights=None)
        if backbone is not None:
            base.load_state_dict(torch.load(backbone, map_location="cpu", weights_only=True), strict=True)
        self.features = base.features
        self.pool = base.avgpool
        self.head = nn.Linear(960, 4)

    def forward(self, images):
        # First two logits: pressed, last two: visually decidable state.
        return self.head(self.pool(self.features(images)).flatten(1))


def decode(probabilities, state_threshold=.8, observable_threshold=.8):
    if not .5 < state_threshold < 1 or not .5 < observable_threshold < 1:
        raise ValueError("Decision thresholds must be between .5 and 1")
    states, reasons = {}, []
    for index, name in enumerate(PEDALS):
        pressed, observable = probabilities[index], probabilities[index + 2]
        if not np.isfinite([pressed, observable]).all() or not 0 <= min(pressed, observable) <= max(pressed, observable) <= 1:
            raise ValueError("Invalid model probabilities")
        if observable < observable_threshold:
            states[name] = None
            reasons.append(f"{name}:unobservable")
        elif pressed >= state_threshold:
            states[name] = True
        elif pressed <= 1 - state_threshold:
            states[name] = False
        else:
            states[name] = None
            reasons.append(f"{name}:uncertain")
    a, b = (states[name] for name in PEDALS)
    label = None if a is None or b is None else "both" if a and b else "accelerator" if a else "brake" if b else "none"
    return {"label": label, "pedals": states, "reason": ";".join(reasons) or None}


def load_checkpoint(path):
    checkpoint = torch.load(path, map_location="cpu", weights_only=True)
    if checkpoint.get("architecture") != ARCHITECTURE or checkpoint.get("preprocess") != PREPROCESS:
        raise ValueError("Unsupported pedal checkpoint or preprocessing")
    if type(checkpoint.get("training_steps")) is not int or checkpoint["training_steps"] < 1:
        raise ValueError("Checkpoint has no recorded pedal training")
    if not checkpoint.get("dataset_sha256") or not checkpoint.get("backbone_sha256"):
        raise ValueError("Checkpoint is missing training provenance")
    model = PedalNet()
    model.load_state_dict(checkpoint["state_dict"], strict=True)
    return model.eval(), checkpoint
