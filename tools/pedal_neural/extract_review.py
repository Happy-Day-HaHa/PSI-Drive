"""Extract camera-view review images, retaining actual decoded PTS and lineage."""
import argparse
import json
import math
from pathlib import Path

import cv2
import numpy as np

from .model import sha256


def run(args):
    if not math.isfinite(args.every_ms) or args.every_ms < 1:
        raise ValueError("Review sampling interval must be at least 1 ms")
    folder = Path(args.out)
    folder.mkdir(parents=True, exist_ok=True)
    cap = cv2.VideoCapture(args.video)
    records, tiles, next_ms = [], [], 0
    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            pts = cap.get(cv2.CAP_PROP_POS_MSEC)
            if pts < next_ms:
                continue
            next_ms = pts + args.every_ms - .01
            if args.crop:
                x, y, w, h = args.crop
                if min(x, y) < 0 or min(w, h) <= 0 or x+w > frame.shape[1] or y+h > frame.shape[0]:
                    raise ValueError("Camera-view crop exceeds decoded frame")
                frame = frame[y:y+h, x:x+w]
            image = folder / f"{len(records):04d}.jpg"
            cv2.imwrite(str(image), frame)
            records.append({"image": image.name, "pts_ms": pts, "source_pts_ms": pts + args.source_start_ms,
                            "reviewed": False})
            tile = np.full((220, 320, 3), 240, dtype=np.uint8)
            ratio = min(320/frame.shape[1], 195/frame.shape[0])
            resized = cv2.resize(frame, (round(frame.shape[1]*ratio), round(frame.shape[0]*ratio)))
            tile[:resized.shape[0], :resized.shape[1]] = resized
            cv2.putText(tile, f"{len(records)-1}: {pts/1000:.2f}s", (4, 213), cv2.FONT_HERSHEY_SIMPLEX, .5, (0, 0, 0), 1)
            tiles.append(tile)
    finally:
        cap.release()
    if not records:
        raise ValueError("No review frames")
    for page in range(0, len(tiles), 20):
        group = tiles[page:page+20]
        canvas = np.full((((len(group)+3)//4)*220, 1280, 3), 240, dtype=np.uint8)
        for i, tile in enumerate(group):
            row, col = divmod(i, 4)
            canvas[row*220:(row+1)*220, col*320:(col+1)*320] = tile
        cv2.imwrite(str(folder / f"contact-{page//20}.jpg"), canvas)
    manifest = {"video": str(Path(args.video).resolve()), "source_sha256": sha256(args.video),
                "source_start_ms": args.source_start_ms, "camera_view_crop": args.crop,
                "scope": "dataset camera extraction; not a per-video inference setting", "frames": records}
    (folder / "review.json").write_text(json.dumps(manifest, indent=2))
    print(folder, len(records), "unlabeled review images")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--video", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--crop", nargs=4, type=int)
    parser.add_argument("--every-ms", type=float, default=3000)
    parser.add_argument("--source-start-ms", type=float, default=0)
    run(parser.parse_args())
