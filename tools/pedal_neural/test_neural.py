"""Pipeline invariants, not claims of pedal recognition accuracy."""
import json
from argparse import Namespace
from pathlib import Path

import cv2
import numpy as np
import pytest
import torch

from .data import PedalImages, read_manifest
from .model import decode, load_checkpoint, preprocess
from .train import check_training_coverage, run
from .evaluate import metrics


def test_unknown_pedal_cannot_be_reported_as_none_or_single_pedal():
    assert decode([.01, .01, .99, .1])["label"] is None
    decision = decode([.99, .01, .99, .1])
    assert decision["label"] is None
    assert decision["pedals"]["accelerator"] is True
    assert decode([.99, .99, .99, .99])["label"] == "both"
    assert decode([.01, .01, .99, .99])["label"] == "none"


def test_letterbox_retains_edges():
    frame = np.zeros((40, 200, 3), dtype=np.uint8)
    frame[:, :10, 2] = 255
    frame[:, -10:, 0] = 255
    tensor = preprocess(frame)
    assert tensor.shape == (3, 224, 224)
    assert tensor[0, 112, 0] > 2
    assert tensor[2, 112, -1] > 2


def annotation(tmp_path, index, **overrides):
    path = tmp_path / f"{index}.png"
    cv2.imwrite(str(path), np.full((16, 32, 3), index, dtype=np.uint8))
    return {"image": path.name, "source_id": f"source-{index}", "session_id": f"session-{index}",
            "vehicle_group": f"vehicle-{index}", "source_url": "https://example.test/source",
            "usage_basis": "test fixture", "reviewed": True, "split": "train",
            "accelerator": -1, "brake": 1, **overrides}


@pytest.mark.parametrize("key", ["source_id", "session_id", "vehicle_group", "image"])
def test_no_leakage_across_splits(tmp_path, key):
    a, b = annotation(tmp_path, 1), annotation(tmp_path, 2, split="val")
    b[key] = a[key]
    manifest = tmp_path / "labels.jsonl"
    manifest.write_text("\n".join(json.dumps(row) for row in (a, b)))
    with pytest.raises(ValueError, match="leakage"):
        read_manifest(manifest)


def test_unobservable_state_is_masked_from_state_loss(tmp_path):
    manifest = tmp_path / "labels.jsonl"
    manifest.write_text(json.dumps(annotation(tmp_path, 1)))
    _, target, mask = PedalImages(read_manifest(manifest), "train")[0]
    assert target.tolist() == [0., 1., 0., 1.]
    assert mask.tolist() == [0., 1., 1., 1.]


def test_untrained_checkpoint_is_rejected(tmp_path):
    checkpoint = tmp_path / "untrained.pt"
    torch.save({"architecture": "mobilenet_v3_large-pedal-v1", "preprocess": "rgb-letterbox224-imagenet-v1",
                "training_steps": 0}, checkpoint)
    with pytest.raises(ValueError, match="no recorded pedal training"):
        load_checkpoint(checkpoint)


def test_empty_or_unreviewed_annotations_fail(tmp_path):
    manifest = tmp_path / "labels.jsonl"
    manifest.write_text("")
    with pytest.raises(ValueError, match="No reviewed"):
        read_manifest(manifest)
    manifest.write_text(json.dumps(annotation(tmp_path, 1, reviewed=False)))
    with pytest.raises(ValueError, match="Unreviewed"):
        read_manifest(manifest)


def test_dataset_with_only_released_pedals_cannot_train():
    with pytest.raises(ValueError, match="both released and pressed"):
        check_training_coverage([{"split": "train", "accelerator": 0, "brake": 0}])


def test_training_checkpoint_roundtrip_with_explicit_synthetic_fixture(tmp_path):
    """Exercise gradients and serialization, never evaluate recognition accuracy."""
    backbone = Path(__file__).resolve().parents[2] / "out/pedal-neural/models/mobilenet_v3_large-5c1a4163.pth"
    if not backbone.exists():
        pytest.skip("Run the documented official backbone acquisition first")
    rows = []
    for index in range(8):
        rows.append(annotation(tmp_path, index, split="train" if index < 4 else "val",
                               accelerator=index % 2, brake=(index // 2) % 2,
                               usage_basis="synthetic pipeline fixture; NOT pedal ground truth"))
    manifest = tmp_path / "synthetic-fixture.jsonl"
    manifest.write_text("\n".join(json.dumps(row) for row in rows))
    output = tmp_path / "fixture-only.pt"
    run(Namespace(manifest=str(manifest), backbone=str(backbone), out=str(output), epochs=1,
                  batch_size=4, lr=.001, seed=42, threads=2, finetune=False))
    model, checkpoint = load_checkpoint(output)
    assert checkpoint["training_steps"] == 1
    assert checkpoint["evaluation_status"] == "not_independently_validated"
    assert torch.isfinite(model(preprocess(np.zeros((64, 64, 3), np.uint8)).unsqueeze(0))).all()


def test_abstentions_reduce_recall_and_are_not_counted_as_correct():
    report = metrics([("brake", None), ("brake", "brake"), ("none", "none"), (None, None)])
    assert report["per_class"]["brake"]["recall"] == .5
    assert report["coverage"] == 2/3
    assert report["null_recall"] == 1.
