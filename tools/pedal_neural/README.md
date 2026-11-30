# Neural pedal recognition — execution in progress

Run from the repository root with Python 3.12. This module does not import the
legacy ROI/template classifier. The current implementation is a MobileNetV3
backbone plus trained per-pedal state and observability heads. A trained pedal
checkpoint and independent evaluation are still required before replacing the
web application's legacy analyzer.

## Actual pretrained encoder audit

The official ImageNet V2 checkpoint is at
`out/pedal-neural/models/mobilenet_v3_large-5c1a4163.pth` locally; it is ignored by
Git. Its full SHA-256 is
`5c1a416349c4cf298f2a6a5e2600ed0ee55e604713578f5e74e6bc8bcaef7997`.
Download source: https://download.pytorch.org/models/mobilenet_v3_large-5c1a4163.pth

```sh
/private/tmp/psi-pedal-selection-venv/bin/python -m tools.pedal_neural.audit_backbone \
  --backbone out/pedal-neural/models/mobilenet_v3_large-5c1a4163.pth \
  --video data/real-driving/pedal-demo-selection/pedal.mp4 \
    data/real-driving/finevu-pedal-test/pedal-upload-25fps.mp4 \
    data/real-driving/tedward-pedal-sample/pedal.mp4 \
  --out out/pedal-neural/backbone-audit.json
```

This executes the pretrained encoder, not a trained pedal head. It cannot prove
pedal recognition accuracy.

## Acquiring review data

```sh
SSL_CERT_FILE=/etc/ssl/cert.pem /private/tmp/psi-pedal-selection-venv/bin/python \
  -m tools.pedal_neural.acquire_commons --out out/pedal-neural/data/commons
SSL_CERT_FILE=/etc/ssl/cert.pem /private/tmp/psi-pedal-selection-venv/bin/python \
  -m tools.pedal_neural.acquire_video --url 'https://www.youtube.com/watch?v=vlIi6clxTv8' \
  --start 420 --end 480 --out out/pedal-neural/data/tutorial-footwork
```

Acquisition requires `yt-dlp` and `ffmpeg` in addition to training dependencies.
The video downloader verifies the source's CC license before downloading. The
initial tutorial excerpt (60–120 seconds) shows an outside presenter, so it is an
out-of-scope negative candidate, not labeled pedal action. Downloaded candidates
must be visually reviewed; their titles alone do not establish useful footage.
Wikimedia returned HTTP 429 after nine images; preserve those downloads and
resume later rather than bypassing the limit.

## Ground truth and learning

The JSONL image manifest has one row per reviewed image, with `image` relative to
the manifest, `source_id` for the original recording, `session_id`,
`vehicle_group`, `source_url`, `usage_basis`, `reviewed: true`, `split`,
`accelerator`, and `brake`. Each pedal is `1` (visibly pressed), `0` (released),
or `-1` (state cannot be determined). Preserve the original recording's source
group across all crops and excerpts. No group or identical image may span splits.
Unknown vehicle identities must be reviewed before claiming vehicle-independent
evaluation. Do not use source identity as a proxy for a known different vehicle.

```sh
/private/tmp/psi-pedal-selection-venv/bin/python -m tools.pedal_neural.train \
  --manifest path/to/reviewed-labels.jsonl \
  --backbone out/pedal-neural/models/mobilenet_v3_large-5c1a4163.pth \
  --out out/pedal-neural/models/pedal.pt
```

The trainer masks unobservable state labels while training the observability
head. It rejects unreviewed annotations, split leakage, and datasets lacking
pressed/released training examples for either pedal. Frozen-backbone training
keeps BatchNorm statistics frozen too. `--finetune` also updates the encoder.
The best validation-loss checkpoint includes dataset/backbone hashes and stays
`not_independently_validated`. Test data is not used for model selection.

```sh
/private/tmp/psi-pedal-selection-venv/bin/python -m tools.pedal_neural.infer \
  --video path/to/video.mp4 --checkpoint out/pedal-neural/models/pedal.pt \
  --out out/pedal-neural/research-result.json --research
/private/tmp/psi-pedal-selection-venv/bin/python -m pytest tools/pedal_neural/test_neural.py -q
```

Research inference explicitly allows an unvalidated trained checkpoint and emits
that status in the result. A missing/untrained checkpoint cannot fall back to
templates. The tests cover pipeline invariants; their synthetic training fixture
checks gradients/checkpoint serialization and is not a pedal accuracy test.
Temporal evaluation, threshold calibration, and web integration remain pending.


## Execution results and temporal comparison

The first real development training has run; see
`docs/pedal-neural/03-model.md`. Neither initial model passed the required scope.
The 21-source/23-excerpt acquisition count includes rejected and unreviewed
material and is not the count of usable independent pedal sessions.

```sh
/private/tmp/psi-pedal-selection-venv/bin/python -m tools.pedal_neural.evaluate \
  --manifest docs/pedal-neural/development-labels-v1.jsonl \
  --checkpoint out/pedal-neural/models/development-v1.pt --split val \
  --out out/pedal-neural/development-v1-validation.json
/private/tmp/psi-pedal-selection-venv/bin/python -m tools.pedal_neural.audit_temporal \
  --model-dir out/pedal-neural/models/videomae-base \
  --video out/pedal-neural/data/review/e30/pedal.mp4 \
  --out out/pedal-neural/videomae-audit.json
/private/tmp/psi-pedal-selection-venv/bin/python -m tools.pedal_neural.compare_temporal \
  --manifest docs/pedal-neural/development-labels-v1.jsonl \
  --model-dir out/pedal-neural/models/videomae-base \
  --out out/pedal-neural/models/temporal-development-v1-reproducible.pt
```

Temporal experiments use `requirements-temporal.txt`. Local VideoMAE files are
pinned in `docs/pedal-neural/videomae-manifest.json`. This checkpoint is a local
CC-BY-NC-4.0 research candidate. The comparison head is a separate experimental
checkpoint and is not loaded by the image-model inference CLI. Temporal context
currently supports the collected CFR excerpts; production VFR integration and
independent temporal evaluation remain pending. The same development split is
used for both candidates. A missing core class is reported explicitly, and
provisional annotations are refused as final-test ground truth.
