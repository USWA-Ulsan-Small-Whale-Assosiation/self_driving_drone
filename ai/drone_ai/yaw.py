"""Which way the webcam has turned, measured from the picture itself.

A laptop has no compass or gyroscope, so the only signal for "the camera turned"
is the background sliding sideways in the image. This tracks background corners
against a reference frame and converts the sideways shift to degrees of yaw.
It gives rotation relative to where the camera started, not true north, and it
reads a sideways move of the laptop as a small turn.
"""
import math
import time

import cv2
import numpy as np

WIDTH = 320          # 추적용으로 줄인 영상 폭
REKEY_DEG = 5        # 기준 화면에서 이만큼 돌면 기준 화면을 바꾼다
REKEY_KEPT = .6      # 기준 화면의 점이 이 비율 아래로 남아도 바꾼다 (점이 화면 밖으로 나가기 전에)
REKEY_S = 3          # 가만히 있어도 이 간격으로 기준 화면을 바꾼다 (사람 위치가 달라지므로)
MIN_POINTS = 25
MAX_FAILS = 2        # 연속으로 이만큼 추적에 실패하면 기준 화면을 버린다 (그동안의 회전은 놓친다)
LK = dict(winSize=(21, 21), maxLevel=3,
          criteria=(cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 20, .03))


class YawTracker:
    def __init__(self, hfov_deg):
        self.focal = WIDTH / 2 / math.tan(math.radians(hfov_deg) / 2)  # 줄인 영상 기준 초점 거리(px)
        self.yaw = 0.0        # 시작한 뒤 오른쪽(시계 방향)으로 돈 각도. 누적값이라 360을 넘을 수 있다
        self.key = None       # 기준 화면 (회색)
        self.points = None    # 기준 화면의 배경 모서리
        self.key_yaw = 0.0
        self.key_at = 0.0
        self.fails = 0

    def update(self, bgr, person_boxes=(), box_size=None):
        """Feed the newest frame; returns the accumulated yaw in degrees.

        person_boxes are xyxy boxes (in box_size = (width, height) pixels) to keep
        out of the reference corners: people move on their own.
        """
        height, width = bgr.shape[:2]
        size = (WIDTH, max(8, round(height * WIDTH / width)))
        gray = cv2.cvtColor(cv2.resize(bgr, size, interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
        gray = cv2.GaussianBlur(gray, (5, 5), 0)  # 밋밋한 면의 센서 잡음을 모서리로 잡지 않게
        tracked = False
        if self.key is not None and self.key.shape == gray.shape:
            turned = self.turned(gray)
            if turned is None:
                self.fails += 1
                if self.fails < MAX_FAILS:
                    return self.yaw  # 흐려졌거나 사람이 가렸다. 잠깐은 같은 기준 화면으로 다시 본다
            else:
                self.fails = 0
                tracked = True
                degrees, kept = turned
                self.yaw = self.key_yaw + degrees
                if abs(degrees) < REKEY_DEG and kept >= REKEY_KEPT and time.monotonic() - self.key_at < REKEY_S:
                    return self.yaw
        if not tracked and self.key is not None:
            self.fails = 0  # 놓친 동안의 회전은 알 수 없다. 지금 각도에서 다시 시작한다
        mask = np.full(gray.shape, 255, np.uint8)
        if box_size:
            sx, sy = size[0] / box_size[0], size[1] / box_size[1]
            for x1, y1, x2, y2 in person_boxes:
                cv2.rectangle(mask, (int(x1 * sx) - 4, int(y1 * sy) - 4), (int(x2 * sx) + 4, int(y2 * sy) + 4), 0, -1)
        points = cv2.goodFeaturesToTrack(gray, 200, .01, 8, mask=mask)
        self.key, self.key_yaw, self.key_at = gray, self.yaw, time.monotonic()
        self.points = points if points is not None and len(points) >= MIN_POINTS else None
        return self.yaw

    def turned(self, gray):
        """(degrees the camera has turned right since the reference frame, share of points still tracked), or None."""
        if self.points is None:
            return None
        moved, found, _ = cv2.calcOpticalFlowPyrLK(self.key, gray, self.points, None, **LK)
        back, found_back, _ = cv2.calcOpticalFlowPyrLK(gray, self.key, moved, None, **LK)
        # 갔다가 되돌아왔을 때 제자리인 점만 믿는다
        good = ((found.ravel() == 1) & (found_back.ravel() == 1)
                & (np.abs(back - self.points).reshape(-1, 2).max(axis=1) < 1))
        if good.sum() < MIN_POINTS:
            return None
        # 카메라가 돌면 가장자리 점이 가운데 점보다 많이 밀린다. 점마다 픽셀이 아니라 각도로 바꿔 비교한다
        center = gray.shape[1] / 2
        before = np.arctan((self.points.reshape(-1, 2)[good, 0] - center) / self.focal)
        after = np.arctan((moved.reshape(-1, 2)[good, 0] - center) / self.focal)
        angles = before - after  # 오른쪽으로 돌면 배경은 왼쪽으로 간다
        middle = np.median(angles)
        # 배경이 통째로 같은 각도만큼 밀렸을 때만 회전으로 본다. 제각각 움직이면 사람·물체가 움직인 것이다
        if (np.abs(angles - middle) * self.focal < 2).mean() < .6:
            return None
        return float(math.degrees(middle)), float(good.mean())
