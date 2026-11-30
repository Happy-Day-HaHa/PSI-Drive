"""Acquire licensed footwell candidates with provenance, without inventing labels."""
import argparse
import hashlib
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path


TITLES = [
    "2019 BMW 740Le xDrive (57).jpg", "2019 Honda HR-V 1.8 RS (139).jpg",
    "2019 Mazda CX-5 2.2 SkyActiv-D 2WD High (43).jpg", "2019 Volkswagen Polo 1.6 (89).jpg",
    "Car pedals 20180814.jpg", "Kia Opirus Pedals.JPG", "Mazda RX-8 pedals.jpeg",
    "Pedal Locations in 2007 Subaru Legacy.jpg", "Pedalerie Peugeot 206.jpg", "Heel & Toe girl.jpg",
]


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "PSI-Drive-PedalResearch/1.0 (local dataset provenance audit)"})
    with urllib.request.urlopen(request, timeout=45) as response:
        return response.read()


def run(args):
    folder = Path(args.out)
    folder.mkdir(parents=True, exist_ok=True)
    query = urllib.parse.urlencode({"action": "query", "format": "json", "prop": "imageinfo",
                                   "iiprop": "url|extmetadata|sha1|size", "iiurlwidth": 960,
                                   "titles": "|".join("File:" + title for title in TITLES)})
    raw = fetch("https://commons.wikimedia.org/w/api.php?" + query)
    (folder / "api-response.json").write_bytes(raw)
    sources = []
    for page in json.loads(raw)["query"]["pages"].values():
        if "imageinfo" not in page:
            continue
        info = page["imageinfo"][0]
        metadata = info.get("extmetadata", {})
        license_name = metadata.get("LicenseShortName", {}).get("value", "")
        if not license_name.startswith(("CC BY", "CC0", "Public domain")):
            print("Skipping unverified usage basis:", page["title"], license_name, flush=True)
            continue
        url = info.get("thumburl", info["url"])
        path = folder / (str(page["pageid"]) + Path(urllib.parse.urlsplit(url).path).suffix)
        if not path.exists():
            path.write_bytes(fetch(url))
            time.sleep(.2)
        sources.append({"source_id": f"commons:{page['pageid']}", "title": page["title"],
                        "source_url": info["descriptionurl"], "download_url": url,
                        "license": license_name, "metadata": metadata,
                        "path": str(path.resolve()), "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
                        "status": "candidate_unreviewed_no_state_labels"})
        (folder / "sources.json").write_text(json.dumps(sources, indent=2, ensure_ascii=False))
        print(page["title"], license_name, path.stat().st_size, flush=True)
    if not sources:
        raise ValueError("No usable candidate acquired")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True)
    run(parser.parse_args())
