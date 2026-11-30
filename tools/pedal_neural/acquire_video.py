"""Verify a source's explicit CC license and acquire a bounded review excerpt."""
import argparse
import json
from pathlib import Path

import yt_dlp
from yt_dlp.utils import download_range_func

from .model import sha256


def run(args):
    if args.start < 0 or not args.start < args.end or args.end - args.start > 120:
        raise ValueError("Acquire a review excerpt of at most 120 seconds")
    folder = Path(args.out)
    folder.mkdir(parents=True, exist_ok=True)
    common = {"quiet": True, "no_warnings": True, "cachedir": False, "socket_timeout": 30, "noplaylist": True}
    with yt_dlp.YoutubeDL(common) as dl:
        info = dl.extract_info(args.url, download=False)
    basis = info.get("license", "") or ""
    basename = f"{info['id']}-{args.start:g}-{args.end:g}"
    metadata = {key: info.get(key) for key in ("id", "title", "channel", "channel_id", "webpage_url", "upload_date", "duration", "license", "description")}
    metadata["requested_excerpt_seconds"] = [args.start, args.end]
    meta_path = folder / f"{basename}.source.json"
    meta_path.write_text(json.dumps(metadata, indent=2, ensure_ascii=False))
    if "creative commons" not in basis.lower():
        raise ValueError(f"Source does not explicitly report CC reuse: {info['id']} ({basis})")
    options = {**common, "format": "bestvideo[height<=720][ext=mp4]/best[height<=720][ext=mp4]",
               "outtmpl": str(folder / f"{basename}.%(ext)s"),
               "download_ranges": download_range_func(None, [(args.start, args.end)]),
               "force_keyframes_at_cuts": True, "overwrites": False}
    with yt_dlp.YoutubeDL(options) as dl:
        dl.extract_info(args.url, download=True)
    path = folder / f"{basename}.mp4"
    if not path.is_file():
        raise ValueError("Excerpt download did not produce the expected video")
    metadata.update({"path": str(path.resolve()), "sha256": sha256(path), "bytes": path.stat().st_size,
                     "review_status": "not_yet_visually_reviewed_or_labeled"})
    meta_path.write_text(json.dumps(metadata, indent=2, ensure_ascii=False))
    print(json.dumps({key: metadata[key] for key in ("id", "title", "license", "bytes", "sha256")}), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--start", type=float, default=30)
    parser.add_argument("--end", type=float, default=90)
    run(parser.parse_args())
