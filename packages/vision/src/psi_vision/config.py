"""버전이 붙은 분석 설정(config/vision_analysis.v1.yaml) 로딩."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml

CONFIG_FILENAME = "vision_analysis.v1.yaml"


def _default_path() -> Path:
    env = os.environ.get("PSI_VISION_CONFIG")
    if env:
        return Path(env)
    # packages/vision/src/psi_vision/config.py → 저장소 루트
    for parent in Path(__file__).resolve().parents:
        candidate = parent / "config" / CONFIG_FILENAME
        if candidate.exists():
            return candidate
    raise FileNotFoundError(f"{CONFIG_FILENAME} not found; set PSI_VISION_CONFIG")


def load_config(path: str | Path | None = None) -> dict[str, Any]:
    if path is None:
        return _cached_default()
    return _read(Path(path))


@lru_cache(maxsize=1)
def _cached_default() -> dict[str, Any]:
    return _read(_default_path())


def _read(path: Path) -> dict[str, Any]:
    config = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(config, dict) or "version" not in config:
        raise ValueError(f"{path}: version is required")
    for section in ("experiment_scoring", "driving_scoring"):
        if sum(config[section]["weights"].values()) != 100:
            raise ValueError(f"{path}: {section}.weights must sum to 100")
    return config
