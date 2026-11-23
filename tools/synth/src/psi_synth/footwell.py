"""정답을 아는 합성 풋웰(페달) 영상 생성기.

스마트폰으로 운전석 하단을 찍은 장면을 흉내 낸다. 무늬가 있는 신발이 가속·브레이크 페달 사이를
정해진 시각에 오가며, 이동 중에는 발뒤꿈치를 축으로 회전하고 위로 살짝 들린다.
조명 깜빡임·센서 잡음·모션 블러·가림(손이나 물체)을 넣어 추적기를 시험한다.

정답(truth)은 프레임별 실제 신발 박스와, 같은 페달 영역 규칙을 적용한 이상적 상태열이다.
이 영상은 알고리즘 검증용이며 실제 사용자 분석 결과로 화면에 보여 주지 않는다.

    python -m psi_synth.footwell --scenario alternate --out footwell.mp4
"""

from __future__ import annotations

import argparse
import json
import math
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import cv2
import numpy as np

# 정규화 좌표 (x, y, w, h). 운전자 시점에서 브레이크는 왼쪽, 가속은 오른쪽.
BRAKE_REGION = (0.275, 0.42, 0.17, 0.16)
ACCEL_REGION = (0.62, 0.35, 0.08, 0.26)
SHOE_SIZE = (0.172, 0.21)  # 신발 스프라이트 크기 (화면 대비)
REST_OFFSET_Y = 0.055  # 페달 위에 있을 때 신발 중심이 발판 중심보다 아래 (뒤꿈치 쪽)
ANGLES = {"accel": -9.0, "brake": 6.0}


@dataclass
class Move:
    to: str
    duration_ms: int
    reach: float = 1.0  # 1보다 작으면 목표까지 가지 않고 되돌아온다 (망설임)
    detour: float = 0.0  # 이동 중 옆으로 벗어나는 정도 (페달 간 거리 대비)


@dataclass
class FootwellScenario:
    start: str = "accel"
    first_dwell_ms: int = 900
    moves: list[Move] = field(default_factory=list)
    dwell_ms: list[int] = field(default_factory=list)
    width: int = 640
    height: int = 360
    fps: float = 30.0
    seed: int = 0
    noise_sigma: float = 3.0
    flicker: float = 0.04
    motion_blur: bool = True
    occlusions_ms: list[tuple[int, int]] = field(default_factory=list)
    shake_px: float = 0.0  # 주행 중 카메라 진동 (프레임 전체 평행이동, 픽셀)
    tail_ms: int = 600


def scenario(name: str, seed: int = 0, **overrides: Any) -> FootwellScenario:
    rng = np.random.default_rng(seed)
    if name in ("alternate", "occlusion"):
        durations = [int(v) for v in rng.integers(280, 460, size=10)]
        moves = [Move("brake" if k % 2 == 0 else "accel", d) for k, d in enumerate(durations)]
        dwell = [int(v) for v in rng.integers(650, 1000, size=10)]
        base = FootwellScenario(moves=moves, dwell_ms=dwell, seed=seed)
        if name == "occlusion":
            # 브레이크 위에 머무는 동안 한 번, 이동 중에 한 번 가린다.
            t = base.first_dwell_ms + moves[0].duration_ms
            base.occlusions_ms = [(t + 150, t + 550)]
            t2 = t + dwell[0] + moves[1].duration_ms + dwell[1]
            base.occlusions_ms.append((t2 + 40, t2 + moves[2].duration_ms - 40))
    elif name == "hesitation":
        moves = [Move("brake", 360), Move("accel", 340), Move("brake", 420, reach=0.45), Move("brake", 520, detour=0.35), Move("accel", 330), Move("brake", 380)]
        base = FootwellScenario(moves=moves, dwell_ms=[800, 800, 700, 800, 800, 800], seed=seed)
    elif name == "driving":
        # 주행 중 블랙박스: 가속에 오래 머물다 제동, 다시 가속. 카메라 진동·조명 변화가 크다.
        moves = [Move("brake", int(rng.integers(300, 520))) if k % 2 == 0 else Move("accel", int(rng.integers(280, 480))) for k in range(8)]
        dwell = [int(rng.integers(900, 2600)) for _ in range(8)]
        base = FootwellScenario(moves=moves, dwell_ms=dwell, seed=seed, shake_px=3.0, flicker=0.12, noise_sigma=5.0, first_dwell_ms=1500)
    elif name == "wrong_pedal":
        # 지시는 가속→브레이크 번갈아 5회. 중간에 브레이크로 가야 할 때 가속에 머물렀다가 다시 시작한다.
        targets = ["brake", "accel", "brake", "accel", "brake", "accel", "brake", "accel"]
        moves = [Move(to, 340 + 10 * k) for k, to in enumerate(targets)]
        base = FootwellScenario(moves=moves, dwell_ms=[800] * len(moves), seed=seed)
    else:
        raise ValueError(f"unknown scenario: {name}")
    for key, value in overrides.items():
        setattr(base, key, value)
    return base


def _rest_center(zone: str) -> tuple[float, float]:
    x, y, w, h = ACCEL_REGION if zone == "accel" else BRAKE_REGION
    return x + w / 2, y + h / 2 + REST_OFFSET_Y


def _ease(p: float) -> float:
    return 0.5 - 0.5 * math.cos(math.pi * min(1.0, max(0.0, p)))


def build_plan(spec: FootwellScenario) -> list[dict[str, Any]]:
    """(시작 ms, 끝 ms, 상태) 계획. 상태는 dwell 또는 move."""
    plan = [{"kind": "dwell", "zone": spec.start, "start": 0, "end": spec.first_dwell_ms}]
    t, zone = spec.first_dwell_ms, spec.start
    for k, move in enumerate(spec.moves):
        final = move.to if move.reach >= 1.0 else zone
        plan.append({"kind": "move", "from": zone, "to": move.to, "reach": move.reach, "detour": move.detour, "start": t, "end": t + move.duration_ms, "final": final})
        t += move.duration_ms
        zone = final
        dwell = spec.dwell_ms[k] if k < len(spec.dwell_ms) else 800
        plan.append({"kind": "dwell", "zone": zone, "start": t, "end": t + dwell})
        t += dwell
    plan[-1]["end"] += spec.tail_ms
    return plan


def pose(plan: list[dict[str, Any]], t_ms: float) -> tuple[float, float, float]:
    """신발 중심 (정규화 x, y)과 회전각."""
    step = next((s for s in plan if s["start"] <= t_ms < s["end"]), plan[-1])
    if step["kind"] == "dwell":
        cx, cy = _rest_center(step["zone"])
        return cx, cy, ANGLES[step["zone"]]
    p = (t_ms - step["start"]) / (step["end"] - step["start"])
    (ax, ay), (bx, by) = _rest_center(step["from"]), _rest_center(step["to"])
    reach = step["reach"]
    # reach < 1: 목표 방향으로 reach만큼 갔다가 돌아온다.
    s = reach * math.sin(math.pi * p) if reach < 1.0 else _ease(p)
    lift = 0.05 * math.sin(math.pi * min(1.0, p))
    detour = step["detour"] * math.sin(2 * math.pi * p) * abs(bx - ax)
    cx = ax + (bx - ax) * s + detour
    cy = ay + (by - ay) * s - lift
    angle = ANGLES[step["from"]] + (ANGLES[step["to"]] - ANGLES[step["from"]]) * s
    return cx, cy, angle


def _shoe_sprite(width: int, height: int, rng: np.random.Generator) -> np.ndarray:
    """BGRA 신발 스프라이트 (앞코가 위쪽)."""
    sw, sh = int(SHOE_SIZE[0] * width), int(SHOE_SIZE[1] * height)
    sprite = np.zeros((sh, sw, 4), dtype=np.uint8)
    mask = np.zeros((sh, sw), dtype=np.uint8)
    cv2.ellipse(mask, (sw // 2, sh // 2), (sw // 2 - 2, sh // 2 - 2), 0, 0, 360, 255, -1)
    body = np.zeros((sh, sw, 3), dtype=np.uint8)
    body[:] = (150, 70, 45)  # BGR 남색 계열 운동화
    speckle = rng.integers(-28, 28, size=(sh, sw, 1))
    body = np.clip(body.astype(int) + speckle, 0, 255).astype(np.uint8)
    cv2.ellipse(body, (sw // 2, sh // 2), (sw // 2 - 2, sh // 2 - 2), 0, 0, 360, (235, 235, 235), max(3, sw // 22))  # 밑창
    for k in range(4):
        y = int(sh * (0.3 + 0.1 * k))
        cv2.line(body, (int(sw * 0.36), y), (int(sw * 0.64), y + 3), (245, 245, 245), 2)  # 끈
    cv2.circle(body, (int(sw * 0.72), int(sh * 0.62)), max(4, sw // 12), (40, 190, 230), -1)  # 로고
    cv2.rectangle(body, (int(sw * 0.2), int(sh * 0.7)), (int(sw * 0.45), int(sh * 0.78)), (30, 30, 30), -1)
    sprite[..., :3] = body
    sprite[..., 3] = mask
    return sprite


def _background(width: int, height: int, rng: np.random.Generator) -> np.ndarray:
    low = cv2.resize(rng.normal(0, 1, size=(9, 16)).astype(np.float32), (width, height), interpolation=cv2.INTER_CUBIC)
    fine = rng.normal(0, 1, size=(height, width)).astype(np.float32)
    gray = 38 + 10 * low + 5 * fine
    image = np.repeat(gray[..., None], 3, axis=2)
    image[..., 0] += 4  # 약간 푸른 카펫
    cv2.line(image, (0, int(height * 0.88)), (width, int(height * 0.82)), (70, 70, 74), 3)  # 매트 가장자리
    return np.clip(image, 0, 255).astype(np.uint8)


def _draw_pedal(frame: np.ndarray, region: tuple[float, float, float, float], pressed: bool) -> None:
    height, width = frame.shape[:2]
    x, y, w, h = region
    shift = int(height * 0.012) if pressed else 0
    x0, y0, x1, y1 = int(x * width), int(y * height) + shift, int((x + w) * width), int((y + h) * height) + shift
    cv2.line(frame, ((x0 + x1) // 2, 0), ((x0 + x1) // 2, y0), (88, 88, 92), max(4, width // 90))  # 페달 암
    cv2.rectangle(frame, (x0, y0), (x1, y1), (128, 128, 134), -1)
    for yy in range(y0 + 5, y1 - 3, 7):
        cv2.line(frame, (x0 + 4, yy), (x1 - 4, yy), (92, 92, 98), 2)  # 미끄럼 방지 홈
    cv2.rectangle(frame, (x0, y0), (x1, y1), (170, 170, 176), 2)


def _place(frame: np.ndarray, sprite: np.ndarray, cx: float, cy: float, angle: float) -> tuple[float, float, float, float]:
    """회전한 스프라이트를 (cx, cy) 픽셀 중심에 합성하고 실제 축 정렬 박스를 돌려준다."""
    sh, sw = sprite.shape[:2]
    diag = int(math.ceil(math.hypot(sw, sh))) + 2
    canvas = np.zeros((diag, diag, 4), dtype=np.uint8)
    oy, ox = (diag - sh) // 2, (diag - sw) // 2
    canvas[oy : oy + sh, ox : ox + sw] = sprite
    matrix = cv2.getRotationMatrix2D((diag / 2, diag / 2), angle, 1.0)
    rotated = cv2.warpAffine(canvas, matrix, (diag, diag), flags=cv2.INTER_LINEAR)
    height, width = frame.shape[:2]
    left, top = int(round(cx - diag / 2)), int(round(cy - diag / 2))
    fx0, fy0 = max(0, left), max(0, top)
    fx1, fy1 = min(width, left + diag), min(height, top + diag)
    if fx1 <= fx0 or fy1 <= fy0:
        return (0.0, 0.0, 0.0, 0.0)
    part = rotated[fy0 - top : fy1 - top, fx0 - left : fx1 - left]
    alpha = part[..., 3:4].astype(np.float32) / 255.0
    region = frame[fy0:fy1, fx0:fx1].astype(np.float32)
    frame[fy0:fy1, fx0:fx1] = (alpha * part[..., :3] + (1 - alpha) * region).astype(np.uint8)
    ys, xs = np.nonzero(part[..., 3] > 127)
    if xs.size == 0:
        return (0.0, 0.0, 0.0, 0.0)
    return (float(fx0 + xs.min()), float(fy0 + ys.min()), float(xs.max() - xs.min() + 1), float(ys.max() - ys.min() + 1))


def render(spec: FootwellScenario, out_path: str | Path) -> dict[str, Any]:
    import imageio_ffmpeg

    rng = np.random.default_rng(spec.seed)
    width, height = spec.width, spec.height
    plan = build_plan(spec)
    total_ms = plan[-1]["end"]
    count = int(total_ms * spec.fps / 1000)
    background = _background(width, height, rng)
    sprite = _shoe_sprite(width, height, rng)
    occluder = np.clip(rng.normal(70, 18, size=(height, width, 3)), 0, 255).astype(np.uint8)
    frame_dt = 1000.0 / spec.fps

    writer = imageio_ffmpeg.write_frames(
        str(out_path), (width, height), fps=spec.fps, codec="libx264", pix_fmt_in="rgb24", quality=8, macro_block_size=2,
        output_params=["-g", "15"], ffmpeg_log_level="error",
    )
    writer.send(None)
    boxes, occluded, times = [], [], []
    try:
        for i in range(count):
            t = i * frame_dt
            cx, cy, angle = pose(plan, t)
            on_pedal = next((s for s in plan if s["start"] <= t < s["end"]), plan[-1])
            pressed_zone = on_pedal["zone"] if on_pedal["kind"] == "dwell" else None
            frame = background.copy()
            _draw_pedal(frame, BRAKE_REGION, pressed_zone == "brake")
            _draw_pedal(frame, ACCEL_REGION, pressed_zone == "accel")
            if spec.motion_blur:
                layers = []
                for offset in (-frame_dt / 3, 0.0, frame_dt / 3):
                    layer = frame.copy()
                    px, py, pa = pose(plan, max(0.0, t + offset))
                    box = _place(layer, sprite, px * width, py * height, pa)
                    layers.append(layer.astype(np.float32))
                    if offset == 0.0:
                        true_box = box
                frame = (sum(layers) / len(layers)).astype(np.uint8)
            else:
                true_box = _place(frame, sprite, cx * width, cy * height, angle)
            hidden = any(a <= t < b for a, b in spec.occlusions_ms)
            if hidden:
                x, y, w, h = true_box
                pad = 0.35
                x0, y0 = int(max(0, x - w * pad)), int(max(0, y - h * pad))
                x1, y1 = int(min(width, x + w * (1 + pad))), int(min(height, y + h * (1 + pad)))
                frame[y0:y1, x0:x1] = occluder[y0:y1, x0:x1]
            if spec.shake_px > 0:
                dx, dy = rng.normal(0, spec.shake_px / 2, size=2).clip(-spec.shake_px, spec.shake_px)
                frame = cv2.warpAffine(frame, np.float32([[1, 0, dx], [0, 1, dy]]), (width, height), borderMode=cv2.BORDER_REFLECT)
                true_box = (true_box[0] + dx, true_box[1] + dy, true_box[2], true_box[3])
            gain = 1.0 + spec.flicker * math.sin(2 * math.pi * 1.3 * t / 1000.0)
            noisy = frame.astype(np.float32) * gain + rng.normal(0, spec.noise_sigma, size=frame.shape)
            frame = np.clip(noisy, 0, 255).astype(np.uint8)
            writer.send(np.ascontiguousarray(frame[..., ::-1]))
            boxes.append([true_box[0] / width, true_box[1] / height, true_box[2] / width, true_box[3] / height])
            occluded.append(hidden)
            times.append(int(round(i * 1e6 / spec.fps)))
    finally:
        writer.close()

    return {
        "schema": "psi.synth.footwell/1",
        "note": "알고리즘 검증용 합성 영상의 정답. 실제 사용자 데이터가 아님",
        "width": width,
        "height": height,
        "fps": spec.fps,
        "frame_count": count,
        "regions": {"accel": list(ACCEL_REGION), "brake": list(BRAKE_REGION)},
        "initial_foot_box": [round(v, 4) for v in boxes[0]],
        "plan": plan,
        "frames": {"t_us": times, "box": [[round(v, 5) for v in b] for b in boxes], "occluded": occluded},
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--scenario", default="alternate", choices=["alternate", "driving", "occlusion", "hesitation", "wrong_pedal"])
    parser.add_argument("--seed", type=int, default=0)
    parser.add_argument("--width", type=int, default=640)
    parser.add_argument("--height", type=int, default=360)
    parser.add_argument("--fps", type=float, default=30.0)
    parser.add_argument("--out", default="footwell.mp4")
    args = parser.parse_args(argv)
    spec = scenario(args.scenario, args.seed, width=args.width, height=args.height, fps=args.fps)
    truth = render(spec, args.out)
    truth_path = Path(args.out).with_suffix(".truth.json")
    truth_path.write_text(json.dumps(truth, ensure_ascii=False), encoding="utf-8")
    print(f"{args.out} ({truth['frame_count']} frames) + {truth_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
