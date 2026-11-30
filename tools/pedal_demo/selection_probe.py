"""Stage 01 frame/contact-sheet and optional downloaded foot-detector smoke test.

This is an inspection tool, not the stage 02 analyzer or its result JSON.
"""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np


def read_frame(video, seconds):
    cap = cv2.VideoCapture(str(video))
    cap.set(cv2.CAP_PROP_POS_MSEC, seconds * 1000)
    ok, frame = cap.read()
    pts_ms = cap.get(cv2.CAP_PROP_POS_MSEC)
    cap.release()
    if not ok:
        raise ValueError(f"Cannot decode {video} at {seconds}s")
    return frame, pts_ms


def roi_gray(frame, roi):
    x, y, width, height = roi
    patch = frame[y:y+height, x:x+width]
    return cv2.resize(cv2.cvtColor(patch, cv2.COLOR_BGR2GRAY), (96, 96))


def load_templates(config_path):
    path = Path(config_path)
    config = json.loads(path.read_text())
    templates = {}
    for label, names in config['templates'].items():
        templates[label] = []
        for name in names:
            patch = cv2.imread(str(path.parent / name), cv2.IMREAD_GRAYSCALE)
            if patch is None:
                raise ValueError(f'Cannot read/decode template: {path.parent / name}')
            templates[label].append(cv2.resize(patch, (96, 96)))
    return config, templates


def classify_frame(frame, config, templates):
    """Static appearance comparison. No time/frame-index argument or motion gate."""
    patch = roi_gray(frame, config['roi_xywh'])
    scores = {
        label: max(float(cv2.matchTemplate(patch, ref, cv2.TM_CCOEFF_NORMED)[0, 0])
                   for ref in references)
        for label, references in templates.items()
    }
    ranked = sorted(scores, key=scores.get, reverse=True)
    margin = scores[ranked[0]] - scores[ranked[1]]
    label = ranked[0] if (scores[ranked[0]] >= config['min_score']
                         and margin >= config['min_margin']) else None
    return {'label': label, 'scores': scores, 'margin': margin}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--video', required=True)
    parser.add_argument('--times', required=True, help='Comma-separated inspection times in seconds')
    parser.add_argument('--out-dir', required=True)
    parser.add_argument('--weights', help='Optional tonyassi fasterrcnn_foot.pth')
    parser.add_argument('--template-config', help='Optional static ROI template probe')
    args = parser.parse_args()
    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    rule = load_templates(args.template_config) if args.template_config else None
    model = None
    if args.weights:
        import torch
        from torchvision.models.detection import fasterrcnn_resnet50_fpn
        from torchvision.models.detection.faster_rcnn import FastRCNNPredictor
        torch.set_num_threads(4)
        # Complete checkpoint; do not download unused COCO/backbone weights.
        model = fasterrcnn_resnet50_fpn(weights=None, weights_backbone=None)
        features = model.roi_heads.box_predictor.cls_score.in_features
        model.roi_heads.box_predictor = FastRCNNPredictor(features, 2)
        model.load_state_dict(torch.load(args.weights, map_location='cpu', weights_only=True))
        model.eval()
    records, tiles = [], []
    for seconds in map(float, args.times.split(',')):
        frame, pts_ms = read_frame(args.video, seconds)
        record = {'requested_seconds': seconds, 'decoded_pts_ms': pts_ms}
        if rule is not None:
            record['template_probe'] = classify_frame(frame, *rule)
        if model is not None:
            from torchvision.transforms.functional import to_tensor
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            with torch.inference_mode():
                prediction = model([to_tensor(rgb)])[0]
            detections = []
            for box, score in zip(prediction['boxes'].tolist(), prediction['scores'].tolist()):
                if score < 0.1:
                    continue
                detections.append({'box': box, 'score': score})
                x1,y1,x2,y2 = map(int, box)
                cv2.rectangle(frame,(x1,y1),(x2,y2),(0,255,255),2)
                cv2.putText(frame,f'{score:.2f}',(x1,max(y1,20)),cv2.FONT_HERSHEY_SIMPLEX,0.6,(0,255,255),2)
            record['foot_detections_at_0_1'] = detections
        records.append(record)
        cv2.imwrite(str(out / f'frame-{seconds:07.3f}.jpg'), frame)
        tile = cv2.resize(frame, (480, round(frame.shape[0]*480/frame.shape[1])))
        cv2.putText(tile,f'{seconds:.3f}s',(8,24),cv2.FONT_HERSHEY_SIMPLEX,0.7,(0,255,255),2)
        tiles.append(tile)
    while len(tiles) % 4:
        tiles.append(np.zeros_like(tiles[0]))
    sheet = np.vstack([np.hstack(tiles[i:i+4]) for i in range(0,len(tiles),4)])
    cv2.imwrite(str(out / 'contact-sheet.jpg'), sheet)
    (out / 'inspection.json').write_text(json.dumps(records, indent=2)+'\n')
    print(json.dumps(records, indent=2))


if __name__ == '__main__':
    main()
