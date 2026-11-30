"""Measure this camera's depth scale against a tape-measured distance.

Point the camera straight at a flat surface (a wall or a door) that fills the
middle of the picture, measure the distance from the lens to it, and run:

    python -m drone_ai.calibrate_depth 1.5

Repeat at two or three distances; every run adds a point and refits one scale
(true distance / predicted distance), saved to depth_calibration.json and used
by drone_ai.webcam and drone_ai.server from then on.
"""
import argparse
import json
import sys
import time

import cv2
import numpy as np

from .depth_estimation import CALIBRATION, MetricDepth, fit_scale


def centre_depth(depth):
    """Median of the middle fifth of the picture and how uneven that patch is."""
    h, w = depth.shape
    patch = depth[int(h*.4):int(h*.6), int(w*.4):int(w*.6)]
    q25, median, q75 = np.percentile(patch, [25, 50, 75])
    return float(median), float((q75-q25)/median)


def grab(args):
    if args.image:
        frame = cv2.imread(args.image)
        if frame is None:
            sys.exit("사진을 열 수 없습니다: " + args.image)
        return [frame]
    from webcam import open_camera
    cap = open_camera(args.camera)
    deadline = time.monotonic() + 20
    while not cap.isOpened() and time.monotonic() < deadline:
        cap.release()
        time.sleep(1)
        cap = open_camera(args.camera)
    if not cap.isOpened():
        sys.exit("웹캠을 열 수 없습니다. 카메라 권한과 번호를 확인하세요.")
    frames = []
    try:
        for index in range(15 + args.frames * 5):
            ok, frame = cap.read()
            # 처음 몇 장은 노출이 자리 잡는 중이라 버리고, 그 뒤로 띄엄띄엄 고른다.
            if ok and index >= 15 and index % 5 == 0:
                frames.append(frame)
    finally:
        cap.release()
    if not frames:
        sys.exit("웹캠에서 프레임을 받지 못했습니다.")
    return frames


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('distance', type=float, nargs='?', help='렌즈에서 화면 가운데 평면까지 줄자로 잰 거리(m)')
    parser.add_argument('--camera', type=int, default=0)
    parser.add_argument('--image', help='웹캠 대신 같은 카메라로 찍은 사진 사용')
    parser.add_argument('--depth', choices=['indoor', 'outdoor'], default='indoor')
    parser.add_argument('--depth-size', type=int, default=518, choices=[518, 364, 266])
    parser.add_argument('--device', default='auto', choices=['auto', 'cpu', 'mps', 'cuda:0'])
    parser.add_argument('--frames', type=int, default=8)
    parser.add_argument('--reset', action='store_true', help='저장된 보정값을 지우고 끝낸다(거리를 함께 주면 새로 시작)')
    args = parser.parse_args()
    if args.reset:
        CALIBRATION.unlink(missing_ok=True)
        print("저장된 거리 보정값을 지웠습니다.")
        if args.distance is None:
            return
    if args.distance is None or not .2 <= args.distance <= 10:
        parser.error("줄자로 잰 거리를 0.2~10 m 사이로 입력하세요. 예: python -m drone_ai.calibrate_depth 1.5")

    import torch
    device = args.device
    if device == 'auto':
        device = 'cuda:0' if torch.cuda.is_available() else ('mps' if torch.backends.mps.is_available() else 'cpu')
    frames = grab(args)
    model = MetricDepth(args.depth, device, args.depth_size, scale=1.)
    readings = [centre_depth(model.predict(frame)) for frame in frames]
    predicted = float(np.median([r[0] for r in readings]))
    unevenness = float(np.median([r[1] for r in readings]))
    jitter = float(np.ptp([r[0] for r in readings]) / predicted)
    print(f"모델 추정 {predicted:.2f} m | 실제 {args.distance:.2f} m | 이 지점 배율 {args.distance/predicted:.3f}")
    if unevenness > .15 or jitter > .15:
        sys.exit(f"가운데 영역이 평평하지 않거나(편차 {unevenness:.0%}) 프레임마다 흔들립니다({jitter:.0%}). "
                 "벽을 정면으로 보게 하고 카메라를 고정한 뒤 다시 실행하세요. 저장하지 않았습니다.")

    key = dict(sha256=model.metadata['sha256'], input_size=args.depth_size, mode=args.depth)
    try:
        saved = json.loads(CALIBRATION.read_text())
    except (OSError, ValueError):
        saved = {}
    points = saved.get('points', []) if all(saved.get(k) == v for k, v in key.items()) else []
    if saved and not points:
        print("이전 보정값은 다른 모델·입력 크기로 잰 것이라 새로 시작합니다.")
    points.append([args.distance, round(predicted, 4)])
    scale = fit_scale(points)
    CALIBRATION.write_text(json.dumps(dict(key, scale=round(scale, 4), points=points,
                                           camera=args.image or args.camera), ensure_ascii=False, indent=2) + '\n')
    print(f"저장한 배율 {scale:.3f} (측정 {len(points)}회) → {CALIBRATION.name}")
    for true, raw in points:
        print(f"  실제 {true:.2f} m → 보정 후 {raw*scale:.2f} m ({raw*scale/true-1:+.0%})")
    if len(points) < 2:
        print("다른 거리에서 한두 번 더 재면 배율 하나로 맞는지 확인할 수 있습니다.")
    elif max(abs(raw*scale/true-1) for true, raw in points) > .15:
        print("거리에 따라 오차가 15%를 넘습니다. 배율 하나로는 다 맞지 않으니 주로 쓰는 거리대에서 잰 값만 남기세요(--reset).")


if __name__ == '__main__':
    main()
