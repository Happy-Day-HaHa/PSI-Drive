"""발(신발) 추적.

MVP는 사용자가 지정한 발 박스를 템플릿으로 삼는 정규화 상호상관(NCC) 추적기다.
일반 사전학습 모델(COCO 등)에는 '신발'·'페달' 클래스가 없어 그대로 쓸 수 없으므로,
학습된 검출기가 준비되면 같은 FootTracker 인터페이스로 교체·보완한다.

신뢰도(confidence)는 해당 프레임의 템플릿 상관계수(−1~1)다. 임계값 미만인 프레임은
위치를 비워 두고 '추적 실패'로 기록한다. 보간으로 채우지 않는다.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any, Callable, Protocol

import cv2
import numpy as np

from psi_vision.errors import VisionError
from psi_vision.geometry import Box


@dataclass
class TrackFrame:
    index: int  # 영상 프레임 번호
    t_us: int
    box: Box | None  # 분석 해상도 픽셀 좌표, 추적 실패면 None
    confidence: float
    status: str  # "tracked" | "lost"
    shift: tuple[float, float] = (0.0, 0.0)  # 첫 프레임 대비 카메라 전체 이동 (진동 보정용)

    def stabilized_box(self) -> Box | None:
        """카메라 진동을 뺀 박스. 페달 영역(고정)과 비교할 때 쓴다."""
        if self.box is None:
            return None
        return (self.box[0] - self.shift[0], self.box[1] - self.shift[1], self.box[2], self.box[3])


class FootTracker(Protocol):
    name: str

    def init(self, gray: np.ndarray, box: Box) -> None: ...

    def update(self, gray: np.ndarray) -> tuple[Box | None, float]: ...


def prepare_gray(frame_bgr: np.ndarray, size: tuple[int, int]) -> np.ndarray:
    resized = cv2.resize(frame_bgr, size, interpolation=cv2.INTER_AREA)
    gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY).astype(np.float32)
    return cv2.GaussianBlur(gray, (3, 3), 0)


class NCCTemplateTracker:
    """정규화 상호상관 템플릿 추적기.

    - 직전 속도로 다음 위치를 예측하고 그 주변만 탐색한다.
    - 발뒤꿈치를 축으로 도는 회전에 대비해, 처음 지정한 템플릿을 여러 각도로 돌린 사본과 비교한다.
      회전 사본은 주변 배경까지 잘라 둔 패치를 돌려 만들어 모서리가 비지 않는다.
    - 크기 변화에 대비해 몇 가지 배율을 함께 비교한다.
    - 신뢰도가 충분할 때만 적응 템플릿을 갱신하고, 처음 템플릿(회전 사본)을 항상 같이 비교해 표류를 막는다.
    - 놓친 뒤에는 전체 화면에서 더 엄격한 임계값으로 다시 찾는다.
    """

    name = "ncc_template"

    def __init__(self, config: dict[str, Any]):
        self.cfg = config["tracking"]
        self.template0: np.ndarray | None = None
        self.template: np.ndarray | None = None
        self.rotated: dict[float, np.ndarray] = {}
        self.box: Box | None = None
        self.scale = 1.0
        self.angle = 0.0
        self.velocity = (0.0, 0.0)
        self.lost = False

    def init(self, gray: np.ndarray, box: Box) -> None:
        x, y, w, h = (int(round(v)) for v in box)
        height, width = gray.shape[:2]
        x, y = max(0, x), max(0, y)
        w, h = min(w, width - x), min(h, height - y)
        if w < self.cfg["min_box_px"] or h < self.cfg["min_box_px"]:
            raise VisionError("foot_box_too_small", "지정한 발 영역이 너무 작습니다.", "신발 전체가 들어가도록 박스를 더 크게 그려 주세요.")
        patch = gray[y : y + h, x : x + w].copy()
        if float(patch.std()) < self.cfg["min_template_std"]:
            raise VisionError(
                "foot_box_low_texture",
                "지정한 발 영역의 무늬가 거의 없어 추적할 수 없습니다.",
                "조명을 밝게 하거나, 신발이 배경과 구분되는 프레임에서 신발에 딱 맞게 다시 지정해 주세요.",
            )
        self.template0 = patch
        self.template = patch.copy()
        self.rotated = self._rotations(gray, (x, y, w, h))
        self.box = (float(x), float(y), float(w), float(h))
        self.scale = 1.0
        self.angle = 0.0
        self.velocity = (0.0, 0.0)
        self.lost = False

    def _rotations(self, gray: np.ndarray, box: tuple[int, int, int, int]) -> dict[float, np.ndarray]:
        x, y, w, h = box
        pad = int(math.ceil(0.5 * math.hypot(w, h)))
        padded = cv2.copyMakeBorder(gray, pad, pad, pad, pad, cv2.BORDER_REFLECT)
        context = padded[y : y + h + 2 * pad, x : x + w + 2 * pad]
        cy, cx = context.shape[0] / 2, context.shape[1] / 2
        step = float(self.cfg["rotation_step_deg"])
        limit = float(self.cfg["max_rotation_deg"])
        templates = {}
        for k in range(-int(limit // step), int(limit // step) + 1):
            angle = k * step
            matrix = cv2.getRotationMatrix2D((cx, cy), angle, 1.0)
            turned = cv2.warpAffine(context, matrix, (context.shape[1], context.shape[0]), flags=cv2.INTER_LINEAR)
            templates[angle] = turned[pad : pad + h, pad : pad + w].copy()
        return templates

    def _search(self, gray: np.ndarray, base: np.ndarray, scale: float, region: tuple[int, int, int, int]) -> tuple[float, Box] | None:
        th0, tw0 = self.template0.shape[:2]
        tw, th = int(round(tw0 * scale)), int(round(th0 * scale))
        if tw < self.cfg["min_box_px"] or th < self.cfg["min_box_px"]:
            return None
        x0, y0, x1, y1 = region
        sub = gray[y0:y1, x0:x1]
        if sub.shape[0] < th or sub.shape[1] < tw:
            return None
        template = base if (tw, th) == (base.shape[1], base.shape[0]) else cv2.resize(base, (tw, th), interpolation=cv2.INTER_AREA)
        result = cv2.matchTemplate(sub, template, cv2.TM_CCOEFF_NORMED)
        result = np.nan_to_num(result, nan=-1.0, posinf=-1.0, neginf=-1.0)
        _, max_val, _, max_loc = cv2.minMaxLoc(result)
        return float(np.clip(max_val, -1.0, 1.0)), (float(x0 + max_loc[0]), float(y0 + max_loc[1]), float(tw), float(th))

    def _region(self, width: int, height: int, cx: float, cy: float, tw: float, th: float) -> tuple[int, int, int, int]:
        if self.lost:
            return (0, 0, width, height)
        vx, vy = self.velocity
        margin = self.cfg["search_margin_ratio"] * max(tw, th)
        mx, my = margin + abs(vx), margin + abs(vy)
        return (
            max(0, int(cx - tw / 2 - mx)),
            max(0, int(cy - th / 2 - my)),
            min(width, int(math.ceil(cx + tw / 2 + mx))),
            min(height, int(math.ceil(cy + th / 2 + my))),
        )

    def update(self, gray: np.ndarray) -> tuple[Box | None, float]:
        assert self.template0 is not None and self.box is not None, "init() first"
        height, width = gray.shape[:2]
        x, y, w, h = self.box
        vx, vy = self.velocity
        cx, cy = x + w / 2 + vx * 0.7, y + h / 2 + vy * 0.7
        step = float(self.cfg["rotation_step_deg"])
        angles = sorted(self.rotated) if self.lost else [a for a in (self.angle - step, self.angle, self.angle + step) if a in self.rotated]
        # (후보 템플릿, 각도). 적응 템플릿은 각도를 바꾸지 않는다.
        candidates = [(self.template, None)] + [(self.rotated[a], a) for a in angles]

        best: tuple[float, Box, float, float | None] | None = None
        for base, angle in candidates:
            for factor in self.cfg["scales"]:
                scale = float(np.clip(self.scale * factor, self.cfg["min_scale"], self.cfg["max_scale"]))
                tw, th = self.template0.shape[1] * scale, self.template0.shape[0] * scale
                found = self._search(gray, base, scale, self._region(width, height, cx, cy, tw, th))
                if found is None:
                    continue
                # 상관이 같다면 배율·각도를 바꾸지 않는 쪽을 택해 표류를 막는다.
                penalised = found[0] - 0.01 * abs(math.log(factor)) - (0.002 * abs(angle - self.angle) if angle is not None else 0.0)
                if best is None or penalised > best[0]:
                    best = (penalised, found[1], scale, angle)

        if best is None:
            self.lost = True
            return None, 0.0
        confidence = best[0]
        threshold = self.cfg["reacquire_confidence"] if self.lost else self.cfg["min_confidence"]
        if confidence < threshold:
            self.lost = True
            self.velocity = (0.0, 0.0)
            return None, max(confidence, 0.0)

        new_box = best[1]
        new_cx, new_cy = new_box[0] + new_box[2] / 2, new_box[1] + new_box[3] / 2
        if self.lost:
            self.velocity = (0.0, 0.0)
        else:
            self.velocity = (0.5 * vx + 0.5 * (new_cx - (x + w / 2)), 0.5 * vy + 0.5 * (new_cy - (y + h / 2)))
        self.box = new_box
        self.scale = best[2]
        if best[3] is not None:
            self.angle = best[3]
        self.lost = False

        if confidence >= self.cfg["template_update_min_confidence"]:
            bx, by, bw, bh = (int(round(v)) for v in new_box)
            patch = gray[by : by + bh, bx : bx + bw]
            if patch.shape[0] == bh and patch.shape[1] == bw and bw > 0 and bh > 0:
                th0, tw0 = self.template0.shape[:2]
                resized = cv2.resize(patch, (tw0, th0), interpolation=cv2.INTER_AREA)
                rate = self.cfg["template_update_rate"]
                self.template = (1 - rate) * self.template + rate * resized
        return new_box, confidence


def make_tracker(config: dict[str, Any]) -> FootTracker:
    method = config["tracking"]["method"]
    if method == "ncc_template":
        return NCCTemplateTracker(config)
    raise ValueError(f"unknown tracking method: {method}")


def analysis_size(width: int, height: int, config: dict[str, Any]) -> tuple[int, int]:
    long_side = config["tracking"]["analysis_long_side_px"]
    scale = min(1.0, long_side / max(width, height))
    return max(2, int(round(width * scale))), max(2, int(round(height * scale)))


def track_frames(
    frames: Any,
    start_index: int,
    foot_box_norm: Box,
    source_size: tuple[int, int],
    fps: float,
    config: dict[str, Any],
    progress: Callable[[int], None] | None = None,
) -> tuple[list[TrackFrame], tuple[int, int], int, str]:
    """iter_frames 결과를 받아 start_index부터 추적한다.

    반환: (프레임별 결과, 분석 해상도, 프레임 간격(stride), 추적기 이름)
    """
    size = analysis_size(*source_size, config)
    stride = max(1, math.ceil(fps / config["tracking"]["max_analysis_fps"])) if fps > 0 else 1
    tracker = make_tracker(config)
    results: list[TrackFrame] = []
    initialized = False
    stabilize = bool(config["tracking"].get("stabilize", True))
    reference: np.ndarray | None = None
    window = cv2.createHanningWindow(size, cv2.CV_32F) if stabilize else None
    for index, t_us, frame in frames:
        if index < start_index or (index - start_index) % stride:
            continue
        gray = prepare_gray(frame, size)
        if not initialized:
            box = (foot_box_norm[0] * size[0], foot_box_norm[1] * size[1], foot_box_norm[2] * size[0], foot_box_norm[3] * size[1])
            tracker.init(gray, box)
            results.append(TrackFrame(index, t_us, tracker.box, 1.0, "tracked"))  # type: ignore[attr-defined]
            reference = gray
            initialized = True
        else:
            box, confidence = tracker.update(gray)
            shift = (0.0, 0.0)
            if stabilize and reference is not None:
                # 화면 대부분(차량 내부·페달)은 차와 함께 움직이므로 전체 이동을 카메라 진동으로 본다.
                (dx, dy), response = cv2.phaseCorrelate(reference, gray, window)
                if response > 0.05 and abs(dx) < size[0] * 0.1 and abs(dy) < size[1] * 0.1:
                    shift = (round(float(dx), 2), round(float(dy), 2))
            results.append(TrackFrame(index, t_us, box, round(confidence, 4), "tracked" if box else "lost", shift))
        if progress:
            progress(index)
    if not initialized:
        raise VisionError("start_frame_out_of_range", "분석 시작 프레임을 영상에서 찾을 수 없습니다.", "영상 범위 안의 프레임에서 다시 지정해 주세요.")
    return results, size, stride, tracker.name
