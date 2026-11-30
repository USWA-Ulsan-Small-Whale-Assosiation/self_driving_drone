"""Local webcam perception. Run from a terminal; Ctrl+C stops the session."""
import argparse
import json
import os
from pathlib import Path
import queue
import sys
import threading
import time
from uuid import uuid4

import cv2
from PIL import Image

from .pipeline import Pipeline, ROOT

FPS = 16
RECOVERY_SECONDS = 10


class InputError(RuntimeError):
    """Reported to the user as one line, without a traceback."""


def open_camera(index):
    cap = cv2.VideoCapture(index)
    if cap.isOpened():
        cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
        cap.set(cv2.CAP_PROP_FPS, FPS)
        cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
    return cap


def capture(cap, frames, stopped, camera):
    """Drain the camera continuously and offer at most one current sample.

    A webcam read can fail briefly (OpenCV gives up after about a second
    without a new frame), so keep retrying and reopen the device before
    giving up. `camera` is the device index, or None for a video file.
    """
    playback = camera is None
    period = 1 / FPS
    started = due = time.monotonic()
    sampled = reads = 0
    failing_since = None
    reopened = 0
    file_rate = cap.get(cv2.CAP_PROP_FPS) if playback else 0
    try:
        while not stopped.is_set():
            if playback and stopped.wait(max(0, started + reads / (file_rate or FPS) - time.monotonic())):
                break
            ok, image = cap.read()
            if not ok:
                if playback:
                    break
                now = time.monotonic()
                if failing_since is None:
                    failing_since = now
                    print(f"웹캠 프레임이 잠시 끊겼습니다({now - started:.1f}초 시점). 다시 시도합니다...",
                          file=sys.stderr, flush=True)
                if now - failing_since > RECOVERY_SECONDS:
                    print(f"웹캠이 {RECOVERY_SECONDS}초 동안 복구되지 않았습니다.", file=sys.stderr, flush=True)
                    break
                if now - failing_since > 2 * (reopened + 1):
                    reopened += 1
                    print("웹캠을 다시 여는 중...", file=sys.stderr, flush=True)
                    cap.release()
                    cap = open_camera(camera)
                stopped.wait(.05)
                continue
            if failing_since is not None:
                print(f"웹캠 복구됨 ({time.monotonic() - failing_since:.1f}초 끊김).", file=sys.stderr, flush=True)
                failing_since = None
                reopened = 0
            reads += 1
            now = time.monotonic()
            if now < due:
                continue
            due += (1 + int((now - due) / period)) * period
            sampled += 1
            item = sampled, time.time(), image, sampled / max(period, now - started)
            try:
                frames.put_nowait(item)
            except queue.Full:
                try:
                    frames.get_nowait()
                except queue.Empty:
                    pass
                frames.put_nowait(item)
    finally:
        cap.release()
        stopped.set()


def run(args):
    os.environ['DEPTH_MODE'] = args.depth
    os.environ['DEVICE'] = args.device
    os.environ['DEPTH_SIZE'] = str(args.depth_size)
    os.environ['DEPTH_SCALE'] = '' if args.depth_scale is None else str(args.depth_scale)
    print("모델 불러오는 중...", flush=True)
    engine = Pipeline()
    # 첫 추론의 초기화 지연이 실제 프레임에 얹히지 않도록 미리 한 번 실행한다.
    engine.analyze(Image.new('RGB', (640, 480)), {}, time.time(), 'warmup')
    cap = cv2.VideoCapture(args.video) if args.video else open_camera(args.camera)
    if not args.video and not cap.isOpened():
        # macOS는 권한 창에 답하기 전에 열기가 실패하므로 잠시 기다리며 다시 연다.
        print("웹캠을 여는 중... 카메라 권한 창이 뜨면 허용해 주세요.", flush=True)
        deadline = time.monotonic() + 20
        while not cap.isOpened() and time.monotonic() < deadline:
            cap.release()
            time.sleep(1)
            cap = open_camera(args.camera)
    if not cap.isOpened():
        cap.release()
        raise InputError("입력을 열 수 없습니다. 웹캠 권한·카메라 번호 또는 영상 경로를 확인하세요.")
    if not args.video:
        print(f"카메라 {args.camera}번 | {int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))}x"
              f"{int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))} | 장치 {cap.get(cv2.CAP_PROP_FPS):.0f} FPS", flush=True)
    output = ROOT / 'logs' / (time.strftime('%Y%m%d-%H%M%S') + '-' + uuid4().hex[:6] + '.jsonl')
    output.parent.mkdir(exist_ok=True)
    print(f"목표 {FPS} FPS | {engine.device} | {args.depth} | 거리 배율 {engine.depth.scale:.3f}"
          f"{'' if engine.depth.scale != 1 else ' (보정 안 됨: drone_ai.calibrate_depth 참고)'} | 로그 {output}", flush=True)
    frames = queue.Queue(maxsize=1)
    stopped = threading.Event()
    reader = threading.Thread(target=capture, args=(cap, frames, stopped, None if args.video else args.camera), daemon=True)
    reader.start()
    count = previous = 0
    start = time.monotonic()
    try:
        with output.open('x', encoding='utf-8') as log:
            while not stopped.is_set() or not frames.empty():
                try:
                    idx, timestamp, bgr, rate = frames.get(timeout=.25)
                except queue.Empty:
                    continue
                image = Image.fromarray(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB))
                state = {}
                if args.demo_state:
                    state = dict(timestamp_unix_s=timestamp, speed_mps=0., flight_state='flying', position_valid=True)
                result = engine.analyze(image, state, timestamp, str(idx))
                count += 1
                record = dict(frame=idx, captured_at=timestamp, sample_target_fps=FPS,
                              sampled_fps=round(rate, 1), analysis_fps=round(count / (time.monotonic()-start), 2),
                              skipped_since_last=idx-previous-1, inference_ms=result['inference_ms'],
                              person_count=result['person_count'], detections=result['detections'],
                              depth_regions=result['depth_regions'], decision=result['decision'],
                              depth_checkpoint=engine.depth.metadata["checkpoint"], depth_sha256=engine.depth.metadata["sha256"],
                              depth_mode=args.depth, depth_input_size=args.depth_size, depth_scale=engine.depth.scale,
                              simulated_state=args.demo_state)
                previous = idx
                log.write(json.dumps(record, ensure_ascii=False, allow_nan=False) + '\n')
                log.flush()
                objects = []
                for item in record['detections']:
                    depth = item['estimated_distance_m']
                    objects.append(f"{item['name']} {depth:.1f}m" if depth is not None else f"{item['name']} 거리 미상")
                print(f"[{idx}] 사람 {record['person_count']}명 | {', '.join(objects) or '탐지 없음'} | "
                      f"{record['decision']['action']} ({record['decision']['reason']}) | "
                      f"분석 {record['analysis_fps']} FPS · 건너뜀 {record['skipped_since_last']}장", flush=True)
    finally:
        stopped.set()
        reader.join(timeout=2)
    if not count or not args.video:
        raise InputError("입력이 중단됐습니다. 카메라 연결 또는 영상 파일을 확인하세요.")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--camera', type=int, default=0)
    group.add_argument('--video', help='카메라 대신 로컬 영상으로 테스트')
    parser.add_argument('--depth', choices=['indoor', 'outdoor'], default='indoor')
    parser.add_argument('--depth-size', type=int, default=518, choices=[518, 364, 266],
                        help='거리 추정 입력 크기. 작을수록 빠르지만 거리값이 달라짐')
    parser.add_argument('--depth-scale', type=float,
                        help='거리 보정 배율(실제 거리 ÷ 표시 거리). 생략하면 drone_ai.calibrate_depth가 저장한 값을 쓴다')
    parser.add_argument('--device', default='auto', choices=['auto','cpu','mps','cuda:0'])
    parser.add_argument('--demo-state', action='store_true', help='판단 결과 확인용 가상 비행 상태 사용')
    try:
        run(parser.parse_args())
    except KeyboardInterrupt:
        print("종료했습니다.")
    except InputError as error:
        sys.exit(str(error))
