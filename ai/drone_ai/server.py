"""Local backend for the USWA console (self_driving_drone).

Serves the console's HTTP contract (src/console/types.ts) from this machine's
webcam: /api/status, /api/stream (MJPEG), /api/chat, /api/search/*, /api/findings.
The device is this laptop; its location comes from the console's browser
(POST /api/device/position).
Every analysed frame goes through the Objects365 detector, the CrowdHuman person
detector and Depth Anything V2; SigLIP2 then scores the detected objects against
the operator's description and reference photos. No drone is commanded.
"""
import argparse
import io
from email.parser import BytesParser
from email.policy import HTTP
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import os
import queue
import re
import sys
import threading
import time
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

import cv2
from PIL import Image

from . import webcam
from .geo import target_position
from .matcher import Matcher
from .pipeline import Pipeline
from .yaw import YawTracker

FINDING_MIN_SCORE = 0.5
FINDING_EVERY_S = 3  # 대상이 계속 보이는 동안 다시 기록하는 간격
MAX_MATCHED = 6  # 한 프레임에서 설명과 비교하는 후보 수(신뢰도 높은 순)
MAX_FINDINGS = 200
MAX_UPLOAD = 10 * 1024 * 1024
MODEL_LABEL = {'objects.pt': 'Objects365 YOLO26l', 'person.pt': 'CrowdHuman YOLO26l'}

ACTION_LABEL = {'HOLD': '정지 유지', 'MOVE_FORWARD': '전진 제안', 'AVOID_LEFT': '왼쪽 회피 제안',
                'AVOID_RIGHT': '오른쪽 회피 제안', 'CLIMB': '고도 상승 제안'}
AVOID_NAME = {'left': '왼쪽', 'right': '오른쪽', 'up': '위'}
REASON_LABEL = {
    'near_obstacle': '0.75 m 안에 장애물', 'front_obstacle': '전방 장애물',
    'front_depth_above_experimental_margin': '전방 여유 있음', 'insufficient_depth': '깊이 정보 부족',
    'missing_telemetry': '기체 상태 정보 없음', 'invalid_or_stale_telemetry': '기체 상태 정보가 오래됨',
    'stale_or_future_frame': '분석이 늦어 프레임이 오래됨', 'not_flying': '비행 중 아님',
    'position_unavailable': '위치 정보 없음', 'perception_failed': '탐지 한도 초과',
}

# 한국어 대상 설명 → Objects365 클래스 이름. 모델에 없는 이름은 시작할 때 걸러낸다.
KOREAN_ALIASES = {
    '사람': 'person', '인물': 'person', '실종자': 'person', '남자': 'person', '여자': 'person',
    '아이': 'person', '어린이': 'person', '노인': 'person', '등산객': 'person',
    '자동차': 'car', '승용차': 'car', '차량': 'car', '트럭': 'truck', '버스': 'bus',
    '자전거': 'bicycle', '오토바이': 'motorcycle', '배낭': 'backpack', '가방': 'backpack',
    '핸드백': 'handbag/satchel', '우산': 'umbrella', '모자': 'hat', '안경': 'glasses',
    '강아지': 'dog', '개': 'dog', '고양이': 'cat', '의자': 'chair', '노트북': 'laptop',
    '휴대폰': 'cell phone', '핸드폰': 'cell phone', '스마트폰': 'cell phone',
    '병': 'bottle', '컵': 'cup', '책': 'book', '키보드': 'keyboard', '모니터': 'monitor/tv',
    '운동화': 'sneakers', '신발': 'sneakers', '배': 'boat', '보트': 'boat', '텐트': 'tent',
}


def now_ms():
    return int(time.time() * 1000)


class ApiError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status
        self.message = message


class Backend:
    """Camera capture, model analysis and the console's in-memory state."""

    def __init__(self, args):
        self.args = args
        self.lock = threading.Lock()
        self.fresh = threading.Condition(self.lock)
        self.closing = threading.Event()
        self.frame = None            # (index, captured_at, bgr) newest camera sample
        self.frame_at = 0.0          # monotonic time of the newest sample
        self.jpeg = None             # newest annotated JPEG for the stream
        self.jpeg_seq = 0
        self.result = None           # newest analysis
        self.analysis_fps = 0.0
        self.session = None
        self.processed = 0
        self.chat = []
        self.uploads = {}            # id -> (content type, bytes)
        self.findings = []
        self.finding_images = {}
        self.last_finding = (0.0, 0)  # (monotonic time, target count)
        self.position = None         # 관제 화면 브라우저가 알려 준 이 노트북의 위치 (lat, lng, accuracy_m)
        self.motion = (None, None)   # 브라우저 측위가 함께 준 (진행 방향 °, 속도 m/s). 노트북은 대개 둘 다 없다
        # 노트북에는 나침반이 없다. 영상의 배경이 옆으로 밀리는 양으로 웹캠이 돈 각도를 재고(yaw),
        # 운영자가 한 번 알려 준 방향을 기준으로 삼는다(north: yaw가 0일 때의 방위, 모르면 None)
        self.tracker = YawTracker(args.hfov)
        self.yaw = 0.0
        self.north = None
        self.online_since = None     # 카메라 프레임이 끊기지 않고 들어오기 시작한 시각 (ms)

        os.environ['DEPTH_MODE'] = args.depth
        os.environ['DEVICE'] = args.device
        os.environ['DEPTH_SIZE'] = str(args.depth_size)
        os.environ['DEPTH_SCALE'] = '' if args.depth_scale is None else str(args.depth_scale)
        print("모델 4개 불러오는 중...", flush=True)
        self.engine = Pipeline()
        self.engine.analyze(Image.new('RGB', (640, 480)), {}, time.time(), 'warmup')
        self.matcher = Matcher(self.engine.device)
        self.matcher.score([Image.new('RGB', (64, 64))], self.matcher.embed_texts(['warmup']), [])
        self.queries = []            # one per operator message: classes, text and photo embeddings
        self.class_names = {}
        for model in self.engine.models.values():
            for name in model.names.values():
                self.class_names.setdefault(name.lower(), name)
        self.aliases = {k: v for k, v in KOREAN_ALIASES.items() if v in self.class_names}
        self.targets = {'person'}
        print(f"  1) {MODEL_LABEL['objects.pt']} · {len(self.engine.models['objects.pt'].names)}종\n"
              f"  2) {MODEL_LABEL['person.pt']} · 사람 전용\n"
              f"  3) Depth Anything V2 Metric Large · {args.depth} · 입력 {args.depth_size} · 거리 배율 {self.engine.depth.scale:.3f}\n"
              f"  4) SigLIP2 base · 설명·참고 사진 일치도\n"
              f"  장치 {self.engine.device}", flush=True)

    # ── camera ────────────────────────────────────────────────────────
    def camera_loop(self):
        """Keep the input open for the life of the server. A video file loops."""
        while not self.closing.is_set():
            video = self.args.video
            cap = cv2.VideoCapture(video) if video else webcam.open_camera(self.args.camera)
            if not cap.isOpened():
                cap.release()
                print("입력을 열 수 없습니다. 카메라 권한·번호 또는 영상 경로를 확인하세요. 3초 뒤 다시 시도합니다.",
                      file=sys.stderr, flush=True)
                self.closing.wait(3)
                continue
            if not video:
                print(f"카메라 {self.args.camera}번 | {int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))}x"
                      f"{int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))}", flush=True)
            frames = queue.Queue(maxsize=1)
            stopped = threading.Event()
            reader = threading.Thread(target=webcam.capture, daemon=True,
                                      args=(cap, frames, stopped, None if video else self.args.camera))
            reader.start()
            while not self.closing.is_set() and (not stopped.is_set() or not frames.empty()):
                try:
                    index, captured_at, bgr, _ = frames.get(timeout=.25)
                except queue.Empty:
                    continue
                with self.lock:
                    result = self.result
                # 사람은 스스로 움직이므로 회전을 재는 기준점에서 뺀다
                people, size = [], None
                if result is not None:
                    people = [d['bbox_xyxy'] for d in result['detections'] if d['name'].lower() == 'person']
                    size = (result['image_size']['width'], result['image_size']['height'])
                try:
                    yaw = self.tracker.update(bgr, people, size)
                except cv2.error:
                    yaw = self.tracker.yaw
                with self.fresh:
                    self.frame = (index, captured_at, bgr)
                    self.frame_at = time.monotonic()
                    self.yaw = yaw
                    self.fresh.notify_all()
                jpeg = self.encode(self.annotate(bgr.copy(), result))
                with self.fresh:
                    self.jpeg = jpeg
                    self.jpeg_seq += 1
                    self.fresh.notify_all()
            stopped.set()
            reader.join(timeout=2)

    def online(self):
        return time.monotonic() - self.frame_at < 2

    # ── analysis ──────────────────────────────────────────────────────
    def analysis_loop(self):
        done = None
        count = 0
        started = time.monotonic()
        while not self.closing.is_set():
            with self.fresh:
                while not self.closing.is_set() and (self.frame is None or self.frame is done):
                    self.fresh.wait(.5)
                if self.closing.is_set():
                    return
                done = self.frame
            index, captured_at, bgr = done
            image = Image.fromarray(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB))
            state = {}
            if self.args.demo_state:
                state = dict(timestamp_unix_s=captured_at, speed_mps=0., flight_state='flying', position_valid=True)
            try:
                result = self.engine.analyze(image, state, captured_at, str(index))
            except Exception as error:  # keep serving; one bad frame must not end the stream
                print(f"분석 실패: {error}", file=sys.stderr, flush=True)
                continue
            with self.lock:
                targets = None if self.targets is None else set(self.targets)
                queries = list(self.queries)
            try:
                self.match(image, result, targets, queries)
            except Exception as error:
                print(f"일치도 계산 실패: {error}", file=sys.stderr, flush=True)
            count += 1
            rate = count / max(1e-6, time.monotonic() - started)
            by_model = {}
            for item in result['detections']:
                by_model[item['source_model']] = by_model.get(item['source_model'], 0) + 1
            with self.lock:
                self.result = result
                self.analysis_fps = rate
                running = self.session is not None and self.session['state'] == 'running'
                if running:
                    self.processed += 1
            if running:
                self.record_finding(bgr, result, captured_at)
            names = []
            for item in result['detections']:
                depth = item['estimated_distance_m']
                name = f"{item['name']} {depth:.1f}m" if depth is not None else f"{item['name']} 거리 미상"
                if item['match_score'] is not None:
                    name += f" 일치 {item['match_score']:.0%}"
                names.append(name)
            decision = result['decision']
            print(f"[{index}] 사람 {result['person_count']}명 | {', '.join(names) or '탐지 없음'} | "
                  f"{decision['action']} ({decision['reason']}) | "
                  f"Objects365 {by_model.get('objects.pt', 0)}개 · CrowdHuman {by_model.get('person.pt', 0)}개 · "
                  f"깊이 전방 {result['depth_regions']['front']['depth_p05_m']}m | 분석 {rate:.2f} FPS", flush=True)

    def match(self, image, result, targets, queries):
        """Give each candidate detection a match_score against the operator's description.

        Candidates are detections of the classes named in the chat (all detections
        when none was named). With only a class name to go on, the score is the
        detector's confidence; otherwise SigLIP2 compares each crop with the
        descriptions and reference photos.
        """
        for item in result['detections']:
            item.update(match_score=None, match_text=None, match_photo=None)
        result['target_only'] = bool(queries)
        candidates = [d for d in result['detections'] if targets is None or d['name'].lower() in targets]
        texts = [q['text'] for q in queries if q['text'] is not None]
        photos = [q['photo'] for q in queries if q['photo'] is not None]
        if not texts and not photos:
            for item in candidates:
                item['match_score'] = item['confidence']
            return
        candidates.sort(key=lambda d: -d['confidence'])
        crops, kept = [], []
        for item in candidates[:MAX_MATCHED]:
            x1, y1, x2, y2 = (int(v) for v in item['bbox_xyxy'])
            if x2 - x1 >= 16 and y2 - y1 >= 16:
                crops.append(image.crop((x1, y1, x2, y2)))
                kept.append(item)
        if not crops:
            return
        for item, score in zip(kept, self.matcher.score(crops, texts, photos)):
            item.update(match_score=round(score['score'], 4),
                        match_text=None if score['text'] is None else round(score['text'], 4),
                        match_photo=None if score['photo'] is None else round(score['photo'], 4))

    def record_finding(self, bgr, result, captured_at):
        hits = [d for d in result['detections']
                if d['match_score'] is not None and d['match_score'] >= FINDING_MIN_SCORE]
        if not hits:
            with self.lock:
                self.last_finding = (self.last_finding[0], 0)
            return
        now = time.monotonic()
        with self.lock:
            last_at, last_count = self.last_finding
            if now - last_at < FINDING_EVERY_S and len(hits) <= last_count:
                return
            self.last_finding = (now, len(hits))
            session_id = self.session['id']
        best = max(hits, key=lambda d: d['match_score'])
        name = self.class_names[best['name'].lower()]
        if best['match_text'] is None and best['match_photo'] is None:
            basis = "설명에 물체 종류만 있어 탐지 신뢰도를 점수로 썼습니다."
        else:
            parts = []
            if best['match_text'] is not None:
                parts.append(f"설명 일치 {best['match_text']:.0%}")
            if best['match_photo'] is not None:
                parts.append(f"참고 사진 일치 {best['match_photo']:.0%}")
            basis = ' · '.join(parts) + " (SigLIP2, 보정되지 않은 유사도 점수)."
        depth = best['estimated_distance_m']
        decision = result['decision']
        with self.lock:
            label = self.queries[0]['label'] if self.queries else '사람'
            position = self.position and dict(lat=self.position['lat'], lng=self.position['lng'])
            heading = None if self.north is None else (self.north + self.yaw) % 360
        # 대상이 있는 곳: 촬영 위치에서 웹캠 방향 + 화면 속 가로 각도로 추정 거리만큼 나간 지점.
        # 북쪽 기준(나침반)을 받았고 거리가 추정된 경우에만 계산한다
        target = target_position(position, heading, best['bbox_xyxy'], result['image_size']['width'], self.args.hfov, depth)
        reason = (f"찾는 대상 {label} · {name} · {basis} 탐지 신뢰도 {best['confidence']:.0%} ({MODEL_LABEL[best['source_model']]}). "
                  + (f"거리 약 {depth:.1f} m (Depth Anything V2, {'이 카메라로 배율을 보정한' if self.engine.depth.metadata['calibrated'] else '보정되지 않은'} 추정값). "
                     if depth is not None else "거리는 추정하지 못했습니다. ")
                  + (f"같은 화면의 다른 후보 {len(hits) - 1}개. " if len(hits) > 1 else "")
                  + (f"대상 추정 위치는 촬영 지점에서 {target['bearing_deg']}° 방향 {target['distance_m']:.1f} m. " if target else "")
                  + f"판단: {decision['action']} ({decision['reason']}).")
        finding_id = uuid4().hex[:12]
        image = self.encode(self.annotate(bgr.copy(), result))
        finding = dict(id=finding_id, sessionId=session_id, ts=int(captured_at * 1000),
                       imageUrl=f"/api/findings/{finding_id}.jpg", score=best['match_score'],
                       reason=reason, position=position,
                       targetPosition=target and dict(lat=target['lat'], lng=target['lng']),
                       targetDistanceM=target and target['distance_m'], targetBearingDeg=target and target['bearing_deg'])
        with self.lock:
            if self.findings and finding['ts'] <= self.findings[-1]['ts']:
                finding['ts'] = self.findings[-1]['ts'] + 1  # the console pages by ts
            self.findings.append(finding)
            self.finding_images[finding_id] = image
            for old in self.findings[:-MAX_FINDINGS]:
                self.finding_images.pop(old['id'], None)
            del self.findings[:-MAX_FINDINGS]

    # ── drawing ───────────────────────────────────────────────────────
    def annotate(self, frame, result):
        """Draw every model's output. OpenCV fonts are ASCII-only, so labels are English."""
        rate = self.analysis_fps
        height, width = frame.shape[:2]
        font = cv2.FONT_HERSHEY_SIMPLEX
        if result is None:
            cv2.rectangle(frame, (0, 0), (width, 24), (20, 20, 20), -1)
            cv2.putText(frame, 'AI: waiting for first analysis', (8, 17), font, .5, (255, 255, 255), 1, cv2.LINE_AA)
            return frame
        size = result['image_size']
        sx, sy = width / size['width'], height / size['height']
        for item in result['detections']:
            x1, y1, x2, y2 = item['bbox_xyxy']
            x1, y1, x2, y2 = int(x1 * sx), int(y1 * sy), int(x2 * sx), int(y2 * sy)
            person_model = item['source_model'] == 'person.pt'
            color = (60, 200, 60) if person_model else (255, 170, 40)
            match = item.get('match_score')
            hit = match is not None and match >= FINDING_MIN_SCORE
            if result.get('target_only') and not hit:
                continue
            if hit:
                color = (40, 60, 255)
            depth = item['estimated_distance_m']
            label = f"{item['name']} {item['confidence']:.2f} " + (f"{depth:.1f}m" if depth is not None else '?m')
            if match is not None:
                label += f" match {match:.0%}"
            cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)
            (tw, th), _ = cv2.getTextSize(label, font, .45, 1)
            top = max(26 + th + 4, y1)
            cv2.rectangle(frame, (x1, top - th - 6), (min(width, x1 + tw + 6), top), color, -1)
            cv2.putText(frame, label, (x1 + 3, top - 4), font, .45, (0, 0, 0), 1, cv2.LINE_AA)
        decision = result['decision']
        regions = result['depth_regions']
        depth_text = ' '.join(f"{k[0].upper()}{'-' if v['depth_p05_m'] is None else format(v['depth_p05_m'], '.1f')}"
                              for k, v in regions.items())
        text = (f"people {result['person_count']} | objects {result['detection_count']} | depth {depth_text} m | "
                f"{decision['action']} {decision['reason']} | {rate:.1f} fps")
        # 회피·상승 제안은 화면 가운데에서 그 방향으로 화살표를 그린다
        vector = {'AVOID_LEFT': (-1, 0), 'AVOID_RIGHT': (1, 0), 'CLIMB': (0, -1)}.get(decision['action'])
        if vector:
            cx, cy, reach = width // 2, height // 2, min(width, height) // 5
            tip = (cx + vector[0] * reach, cy + vector[1] * reach)
            cv2.arrowedLine(frame, (cx, cy), tip, (0, 0, 0), 8, cv2.LINE_AA, tipLength=.35)
            cv2.arrowedLine(frame, (cx, cy), tip, (36, 165, 245), 4, cv2.LINE_AA, tipLength=.35)
        cv2.rectangle(frame, (0, 0), (width, 24), (20, 20, 20), -1)
        scale = min(.5, .5 * (width - 16) / max(1, cv2.getTextSize(text, font, .5, 1)[0][0]))
        cv2.putText(frame, text, (8, 17), font, scale, (255, 255, 255), 1, cv2.LINE_AA)
        return frame

    @staticmethod
    def encode(frame):
        ok, data = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 80])
        if not ok:
            raise RuntimeError('JPEG 인코딩 실패')
        return data.tobytes()

    # ── console API ───────────────────────────────────────────────────
    def status(self):
        with self.lock:
            online = self.online()
            position = self.position
            if not online:
                self.online_since = None
            elif self.online_since is None:
                self.online_since = now_ms()
            device = dict(online=online, lastSeenAt=now_ms() if online else None, onlineSince=self.online_since,
                          # 기준을 받기 전에는 시작할 때 보던 쪽을 0°로 둔 상대 각도다
                          headingDeg=round((self.north or 0) + self.yaw) % 360 if online else None,
                          headingCalibrated=self.north is not None, speedMps=self.motion[1],
                          position=position and dict(lat=position['lat'], lng=position['lng']),
                          accuracyM=position and position['accuracy_m'],
                          # 기체는 이 노트북이다. 위치는 관제 화면을 연 브라우저가 보내 준다
                          name='이 노트북 · 웹캠', positionSource='browser')
            return dict(session=self.session, device=device,
                        ai=dict(processed=self.processed, pending=0),
                        decision=self.decision_summary(self.result) if online else None)

    def set_heading(self, body):
        """The direction the webcam faces right now, told once by the operator (null forgets it).

        From then on the heading follows the camera as it turns.
        """
        value = body.get('heading') if isinstance(body, dict) else False
        if value is not None and (isinstance(value, bool) or not isinstance(value, (int, float)) or not 0 <= value <= 360):
            raise ApiError(400, '방향은 0~360 사이 숫자여야 합니다.')
        with self.lock:
            self.north = None if value is None else float(value) - self.yaw

    def set_position(self, body):
        """Take this laptop's location from the console's browser (Wi-Fi positioning)."""
        try:
            if not isinstance(body, dict):
                raise TypeError
            lat, lng, accuracy = (float(body[k]) for k in ('lat', 'lng', 'accuracy'))
        except (KeyError, TypeError, ValueError):
            raise ApiError(400, '위치 형식이 올바르지 않습니다.')
        if not (-90 <= lat <= 90 and -180 <= lng <= 180 and 0 <= accuracy < 1e7):  # NaN도 걸러진다
            raise ApiError(400, '위치 형식이 올바르지 않습니다.')
        def optional(key, low, high):
            value = body.get(key)
            if isinstance(value, (int, float)) and not isinstance(value, bool) and low <= value <= high:
                return round(float(value), 1)
            return None
        with self.lock:
            self.motion = (optional('heading', 0, 360), optional('speed', 0, 1000))
            old = self.position
            if old is not None:
                # 제자리에서도 측위값이 흔들린다. 오차 범위 안의 변화는 더 정확한 값일 때만 받는다
                moved = math.hypot((lat - old['lat']) * 111_320,
                                   (lng - old['lng']) * 111_320 * math.cos(math.radians(lat)))
                if moved <= max(accuracy, old['accuracy_m']) and accuracy >= old['accuracy_m']:
                    return
            self.position = dict(lat=lat, lng=lng, accuracy_m=round(accuracy, 1))

    @staticmethod
    def decision_summary(result):
        """The decision algorithm's latest output as one line for the console's event log."""
        if result is None:
            return None
        decision = result['decision']
        action, reason = decision['action'], decision['reason']
        depths = {k: v['depth_p05_m'] for k, v in result['depth_regions'].items()}
        shown = ' · '.join(f"{name} {'-' if depths[k] is None else format(depths[k], '.1f')}"
                           for k, name in (('left', '좌'), ('front', '전방'), ('right', '우'))) + ' m'
        text = f"{ACTION_LABEL.get(action, action)} · {REASON_LABEL.get(reason, reason)} ({shown})"
        way = decision.get('avoidance')
        if way:
            step = decision['suggested_climb_m'] if way == 'up' else abs(decision['suggested_lateral_m'])
            text += f" · {AVOID_NAME[way]} 여유 {decision['avoidance_clearance_m'][way]:.1f} m · {step} m {'상승' if way == 'up' else '이동'}"
        elif reason == 'front_obstacle':
            text += ' · 좌우·위 모두 막힘'
        if action == 'MOVE_FORWARD':
            text += f" · 제안 속도 {decision['suggested_speed_mps']} m/s"
        level = 'good' if action == 'MOVE_FORWARD' else 'warning' if reason in ('near_obstacle', 'front_obstacle') else 'info'
        return dict(key=f"{action}:{reason}", level=level, text=text,
                    action=action, label=ACTION_LABEL.get(action, action), reason=REASON_LABEL.get(reason, reason))

    def match_targets(self, text):
        """Class names the detectors know that appear in the operator's text."""
        lowered = text.lower()
        found = [target for word, target in self.aliases.items() if word in lowered]
        for name in self.class_names:
            if re.search(r'(?<![a-z])' + re.escape(name) + r'(?![a-z])', lowered):
                found.append(name)
        return list(dict.fromkeys(found))

    def only_names(self, text):
        """True when the text is just object names, with nothing to compare a crop against."""
        rest = text.lower()
        for word in sorted([*self.aliases, *self.class_names], key=len, reverse=True):
            rest = rest.replace(word, ' ')
        rest = re.sub(r'[\W_]+', '', rest)
        return len(re.sub(r'(을|를|이|가|은|는|과|와|랑|하고|and)', '', rest)) == 0

    @staticmethod
    def description(text):
        """The operator's text without the request itself ("... 찾아줘", "find ...")."""
        text = re.sub(r'\s*(좀\s*)?(찾아\s*주세요|찾아\s*줘요?|찾아\s*봐|찾아라|찾아|찾기|보여\s*줘|탐지해\s*줘|탐지)\s*[.!?]*$', '', text.strip())
        text = re.sub(r'^(please\s+)?(find|search for|look for|detect|show me)\s+', '', text, flags=re.I)
        return re.sub(r'(을|를)$', '', text).strip()

    def send_chat(self, text, upload):
        text = text.strip()
        if not text and not upload:
            raise ApiError(400, '대상 설명이나 참고 사진을 추가해 주세요.')
        image_url = None
        if upload:
            content_type, data = upload
            if content_type not in ('image/png', 'image/jpeg', 'image/webp', 'image/gif') or len(data) > MAX_UPLOAD:
                raise ApiError(400, '10MB 이하의 PNG, JPEG, WebP 또는 GIF 사진을 선택해 주세요.')
            upload_id = uuid4().hex[:12]
            image_url = f"/api/chat/images/{upload_id}"
            try:
                photo = self.matcher.embed_images([Image.open(io.BytesIO(data))])[0]
            except Exception:
                raise ApiError(400, '사진을 읽을 수 없습니다. 다른 파일을 선택해 주세요.')
        else:
            photo = None
        described = self.description(text)
        matched = self.match_targets(described)
        # 물체 이름뿐인 글("사람")은 비교할 특징이 없으므로 탐지 신뢰도를 그대로 쓴다.
        descriptive = bool(described) and not self.only_names(described)
        label = ' + '.join(([f"“{described}”"] if described else []) + (["참고 사진"] if upload else []))
        query = dict(classes=matched, photo=photo, label=label,
                     text=self.matcher.embed_texts([described])[0] if descriptive else None)
        with self.lock:
            # 새 메시지가 탐지 대상을 통째로 바꾼다. 결과 창도 새 탐색으로 비운다.
            self.queries = [query]
            self.targets = set(matched) or None
            area = self.session['area'] if self.session else []
            self.session = dict(id=uuid4().hex[:12], state='running', area=area, startedAt=now_ms(), endedAt=None)
            self.processed = 0
            self.last_finding = (0.0, 0)
            before = self.result
        # 이 대상으로 분석한 첫 화면을 기다려 지금 보이는지 바로 알려 준다.
        seen = 0
        deadline = time.monotonic() + 4
        while seen < 2 and time.monotonic() < deadline:
            time.sleep(.05)
            with self.lock:
                if self.result is not before:
                    before = self.result
                    seen += 1
        hits = [d for d in (before or {}).get('detections', [])
                if d.get('match_score') is not None and d['match_score'] >= FINDING_MIN_SCORE]
        if matched:
            scope = ', '.join(sorted(self.class_names[c] for c in matched)) + "(으)로 탐지된 물체"
        else:
            scope = "탐지된 모든 물체"
        if descriptive or upload:
            how = f"{scope}를 잘라 설명·사진과 비교합니다(SigLIP2)."
        else:
            how = f"{scope}를 탐지 신뢰도로 판단합니다."
        if seen < 2:
            live = "카메라 화면을 아직 분석하지 못했습니다."
        elif hits:
            best = max(hits, key=lambda d: d['match_score'])
            depth = best['estimated_distance_m']
            live = (f"지금 화면에 {len(hits)}개 보입니다(최고 일치도 {best['match_score']:.0%}"
                    + (f", 약 {depth:.1f} m)." if depth is not None else ")."))
        else:
            live = "지금 화면에는 보이지 않습니다."
        reply = (f"{label}만 찾습니다. {how} {live} "
                 f"일치도 {FINDING_MIN_SCORE:.0%} 이상으로 보일 때마다 탐지 결과에 사진을 남깁니다"
                 f"(계속 보이면 {FINDING_EVERY_S}초마다). 일치도는 보정되지 않은 유사도 점수입니다.")
        with self.lock:
            stamp = now_ms()
            messages = [dict(id=uuid4().hex[:12], ts=stamp, role='user', text=text, imageUrl=image_url),
                        dict(id=uuid4().hex[:12], ts=stamp + 1, role='ai', text=reply, imageUrl=None)]
            self.chat = messages  # 화면의 대상 목록도 지금 찾는 대상만 보이게 한다
            self.uploads = {upload_id: upload} if upload else {}
            return messages

    def clear_chat(self):
        with self.lock:
            if self.session and self.session['state'] in ('running', 'stopping'):
                raise ApiError(409, '탐색을 중지한 뒤 대상 조건을 초기화해 주세요.')
            self.chat = []
            self.uploads = {}
            self.queries = []
            self.targets = {'person'}

    def start(self, area):
        valid = isinstance(area, list) and len(area) >= 3 and all(
            isinstance(p, dict) and all(isinstance(p.get(k), (int, float)) and not isinstance(p.get(k), bool)
                                        for k in ('lat', 'lng')) for p in area)
        if not valid:
            raise ApiError(400, '점 3개 이상으로 탐색 범위를 그려 주세요.')
        with self.lock:
            if self.session and self.session['state'] in ('running', 'stopping'):
                raise ApiError(409, '이미 진행 중인 탐색이 있습니다.')
            if not any(m['role'] == 'user' for m in self.chat):
                raise ApiError(400, '먼저 탐색 대상을 설명해 주세요.')
            if not self.online():
                raise ApiError(409, '카메라가 연결되지 않았습니다.')
            self.session = dict(id=uuid4().hex[:12], state='running',
                                area=[dict(lat=p['lat'], lng=p['lng']) for p in area],
                                startedAt=now_ms(), endedAt=None)
            self.processed = 0
            self.last_finding = (0.0, 0)
            return self.session

    def stop(self):
        with self.lock:
            if self.session is None:
                raise ApiError(409, '진행 중인 탐색이 없습니다.')
            if self.session['state'] in ('running', 'stopping'):
                self.session = dict(self.session, state='stopped', endedAt=now_ms())
            return self.session

    def list_findings(self, since):
        with self.lock:
            return [f for f in self.findings if f['ts'] > since]


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    backend = None

    def log_message(self, *_):
        pass  # the terminal is for model output

    def send_bytes(self, status, content_type, data, cache='no-store'):
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', cache)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        self.wfile.write(data)

    def send_json(self, value, status=200):
        self.send_bytes(status, 'application/json; charset=utf-8', json.dumps(value, ensure_ascii=False).encode())

    def body(self):
        length = int(self.headers.get('Content-Length') or 0)
        if length > MAX_UPLOAD + 1024 * 1024:
            raise ApiError(413, '요청이 너무 큽니다.')
        return self.rfile.read(length) if length else b''

    def handle_api(self, method):
        backend = self.backend
        url = urlparse(self.path)
        path = url.path.rstrip('/')
        try:
            if method == 'OPTIONS':
                self.send_response(204)
                self.send_header('Access-Control-Allow-Origin', '*')
                self.send_header('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
                self.send_header('Access-Control-Allow-Headers', 'Content-Type, Accept')
                self.send_header('Content-Length', '0')
                self.end_headers()
            elif (method, path) == ('GET', '/api/status'):
                self.send_json(backend.status())
            elif (method, path) == ('GET', '/api/stream'):
                self.stream()
            elif (method, path) == ('GET', '/api/chat'):
                with backend.lock:
                    self.send_json(list(backend.chat))
            elif (method, path) == ('POST', '/api/chat'):
                self.send_json(backend.send_chat(*self.chat_form()))
            elif (method, path) == ('DELETE', '/api/chat'):
                self.body()
                backend.clear_chat()
                self.send_response(204)
                self.send_header('Access-Control-Allow-Origin', '*')
                self.send_header('Content-Length', '0')
                self.end_headers()
            elif (method, path) == ('POST', '/api/device/position'):
                try:
                    body = json.loads(self.body() or b'{}')
                except ValueError:
                    raise ApiError(400, '요청 형식이 올바르지 않습니다.')
                backend.set_position(body)
                self.send_json({'ok': True})
            elif (method, path) == ('POST', '/api/device/heading'):
                try:
                    body = json.loads(self.body() or b'{}')
                except ValueError:
                    raise ApiError(400, '요청 형식이 올바르지 않습니다.')
                backend.set_heading(body)
                self.send_json({'ok': True})
            elif (method, path) == ('POST', '/api/search/start'):
                try:
                    area = json.loads(self.body() or b'{}').get('area')
                except (ValueError, AttributeError):
                    raise ApiError(400, '요청 형식이 올바르지 않습니다.')
                self.send_json(backend.start(area))
            elif (method, path) == ('POST', '/api/search/stop'):
                self.body()
                self.send_json(backend.stop())
            elif (method, path) == ('GET', '/api/findings'):
                try:
                    since = float(parse_qs(url.query).get('since', ['0'])[0])
                except ValueError:
                    raise ApiError(400, 'since는 숫자여야 합니다.')
                self.send_json(backend.list_findings(since))
            elif method == 'GET' and (match := re.fullmatch(r'/api/findings/([0-9a-f]{12})\.jpg', path)):
                with backend.lock:
                    data = backend.finding_images.get(match[1])
                if data is None:
                    raise ApiError(404, '사진을 찾을 수 없습니다.')
                self.send_bytes(200, 'image/jpeg', data, 'private, max-age=3600')
            elif method == 'GET' and (match := re.fullmatch(r'/api/chat/images/([0-9a-f]{12})', path)):
                with backend.lock:
                    upload = backend.uploads.get(match[1])
                if upload is None:
                    raise ApiError(404, '사진을 찾을 수 없습니다.')
                self.send_bytes(200, upload[0], upload[1], 'private, max-age=3600')
            else:
                if method != 'GET':
                    self.body()
                raise ApiError(404, '없는 주소입니다.')
        except ApiError as error:
            self.send_json({'message': error.message}, error.status)
        except (BrokenPipeError, ConnectionResetError):
            self.close_connection = True

    def chat_form(self):
        content_type = self.headers.get('Content-Type', '')
        raw = self.body()
        if not content_type.startswith('multipart/form-data'):
            raise ApiError(400, '요청 형식이 올바르지 않습니다.')
        message = BytesParser(policy=HTTP).parsebytes(
            b'Content-Type: ' + content_type.encode() + b'\r\nMIME-Version: 1.0\r\n\r\n' + raw)
        text, upload = '', None
        for part in message.iter_parts():
            name = part.get_param('name', header='content-disposition')
            data = part.get_payload(decode=True) or b''
            if name == 'text':
                text = data.decode('utf-8', 'replace')
            elif name == 'image' and data:
                upload = (part.get_content_type(), data)
        return text, upload

    def stream(self):
        backend = self.backend
        self.send_response(200)
        self.send_header('Content-Type', 'multipart/x-mixed-replace; boundary=frame')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Connection', 'close')
        self.end_headers()
        self.close_connection = True
        seen = 0
        while not backend.closing.is_set():
            with backend.fresh:
                if backend.jpeg_seq == seen:
                    backend.fresh.wait(1)
                if backend.jpeg_seq == seen:
                    continue
                seen, data = backend.jpeg_seq, backend.jpeg
            self.wfile.write(b'--frame\r\nContent-Type: image/jpeg\r\nContent-Length: '
                             + str(len(data)).encode() + b'\r\n\r\n' + data + b'\r\n')
            self.wfile.flush()

    def do_GET(self): self.handle_api('GET')
    def do_POST(self): self.handle_api('POST')
    def do_DELETE(self): self.handle_api('DELETE')
    def do_OPTIONS(self): self.handle_api('OPTIONS')


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--camera', type=int, default=0)
    group.add_argument('--video', help='카메라 대신 로컬 영상을 반복 재생')
    parser.add_argument('--depth', choices=['indoor', 'outdoor'], default='indoor')
    parser.add_argument('--depth-size', type=int, default=518, choices=[518, 364, 266])
    parser.add_argument('--depth-scale', type=float, help='거리 보정 배율. 생략하면 drone_ai.calibrate_depth가 저장한 값')
    parser.add_argument('--device', default='auto', choices=['auto', 'cpu', 'mps', 'cuda:0'])
    parser.add_argument('--hfov', type=float, default=60, help='카메라 가로 화각(°). 회전 각도 환산에 쓴다')
    parser.add_argument('--demo-state', action='store_true', help='판단 결과 확인용 가상 비행 상태 사용')
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=8080)
    options = parser.parse_args()
    backend = Backend(options)
    Handler.backend = backend
    server = Server((options.host, options.port), Handler)
    threading.Thread(target=backend.camera_loop, daemon=True).start()
    threading.Thread(target=backend.analysis_loop, daemon=True).start()
    print(f"관제 백엔드 http://{options.host}:{options.port} | 종료 Ctrl+C", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("종료했습니다.")
    finally:
        backend.closing.set()
        server.server_close()
