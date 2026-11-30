# 드론 AI (인식 · 거리 추정 · 판단 · 관제 백엔드)

USWA 자율주행 드론 프로젝트의 AI 부분이다. 두 YOLO 가중치와 NYU로 파인튜닝한 실내 거리 추정 모델, SigLIP2 대상 매칭을 함께 사용하고, 관제 프론트(레포 루트)가 쓰는 API를 웹캠으로 제공한다.

## 폴더 구조

```
ai/
├── drone_ai/              # 파이썬 패키지
│   ├── server.py          # 관제 화면용 HTTP 백엔드 (python -m drone_ai.server)
│   ├── webcam.py          # 터미널 웹캠 분석 (python -m drone_ai.webcam)
│   ├── calibrate_depth.py # 카메라별 거리 보정 (python -m drone_ai.calibrate_depth)
│   ├── pipeline.py        # YOLO 2종 + 깊이 추정 + 판단을 묶는 파이프라인
│   ├── decision.py        # 구역별 깊이로 HOLD / MOVE_FORWARD 판단
│   ├── depth_estimation.py# Depth Anything V2 Metric 래퍼
│   ├── matcher.py         # SigLIP2 글·사진 일치도
│   └── yaw.py             # 영상 기반 회전(방향) 추정
├── scripts/               # 가중치 다운로드·검증 (download_depth.py, download_matcher.py)
├── tests/                 # 단위 테스트 (python -m unittest)
├── models/                # 가중치 (objects.pt, person.pt, depth-anything-v2/, siglip2/)
├── vendor/                # Depth Anything V2 metric_depth 소스
├── assets/sample.jpg      # 테스트용 사진
├── docs/decision_review.json # 판단 규칙 검토 결과
└── requirements.txt
```

## 설치와 실행

Git LFS를 설치하고 다음 명령으로 프로젝트와 실내 모델(1.34 GB)을 받는다. 아래 명령은 모두 `ai/` 폴더에서 실행한다.

```sh
git lfs install
git clone --branch main https://github.com/USWA-Ulsan-Small-Whale-Assosiation/self_driving_drone.git
cd self_driving_drone/ai
git lfs pull
```

기존 사용자라면 `main` 브랜치에서 `git pull --ff-only` 후 `git lfs pull`을 실행한다. 아래의 `scripts/download_depth.py indoor`는 받은 가중치의 SHA-256을 검증한다. 실외용 가중치는 `scripts/download_depth.py outdoor`로 받는다. Python 3.11 또는 3.12를 권장한다.

**Windows**
```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe scripts\download_depth.py indoor
.\.venv\Scripts\python.exe scripts\download_matcher.py
.\.venv\Scripts\python.exe -m drone_ai.webcam
```

**macOS / Linux**
```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python scripts/download_depth.py indoor
.venv/bin/python scripts/download_matcher.py
.venv/bin/python -m drone_ai.webcam
```

웹캠 사용 권한을 허용한다. 다른 카메라는 실행 명령 끝에 `--camera 1`, 실외는 `--depth outdoor`, 저장된 영상은 `--video "영상.mp4"`를 붙인다. Ctrl+C로 종료한다. 자동 선택 순서는 PyTorch에서 사용 가능한 CUDA, Apple MPS, CPU다.

**프레임 처리** — 16 FPS를 요청하고 초당 최대 약 16장의 프레임을 샘플링한다. 샘플마다 순서 번호를 붙인다. 세 모델은 같은 프레임을 보고, 추론 중에는 가장 최근 샘플 하나만 대기한다. 노트북이 느리면 중간 샘플을 건너뛴다. 로그의 sampled_fps와 analysis_fps는 각각 실행 이후 평균 샘플링 및 분석 속도다.

**관제 화면 연결** — `drone_ai/server.py`는 USWA 관제 프론트(레포 루트)의 API 형식(`/api/status`, `/api/stream`, `/api/chat`, `/api/search/*`, `/api/findings`)을 웹캠으로 제공한다. 분석하는 프레임마다 Objects365, CrowdHuman, Depth Anything V2를 모두 실행하고 SigLIP2로 설명과의 일치도를 매긴다. 옵션은 `drone_ai.webcam`과 같고 `--port`(기본 8080)가 추가된다.

```bash
.venv/bin/python -m drone_ai.server --demo-state
```

레포 루트(프론트)에서는 백엔드 주소만 바꿔 실행하고 `/console/`을 연다.

```bash
BACKEND_URL=http://127.0.0.1:8080 npm run dev
```

영상에는 탐지 박스·종류·신뢰도·거리·일치도와 사람 수·구역별 깊이·판단이 겹쳐 표시된다(빨강: 일치도 50% 이상, 초록: CrowdHuman, 파랑: Objects365). 탐색 대상 채팅에 메시지를 보내면 그 대상만 찾기 시작하고(이전 대상과 결과 목록은 새 탐색으로 바뀐다), 영상에는 그 대상의 박스만 표시된다. 지도 범위를 그리거나 탐색 시작을 누를 필요가 없다. 일치도 50% 이상으로 보일 때마다 탐지 결과에 사진을 남기고, 계속 보이면 3초마다 다시 남긴다(최근 200장). 탐색 중지를 누르면 기록을 멈춘다. 기체는 이 노트북이다(기체 카드에 `이 노트북 · 웹캠`). 관제 화면을 연 브라우저가 위치 권한을 받아 노트북 위치를 `POST /api/device/position`으로 보내면 `/api/status`의 기체 위치와 탐지 결과의 촬영 위치가 되고, 지도가 그곳으로 옮겨진다. Wi-Fi 측위라 수십 m 오차가 있으며 오차 범위 안의 흔들림은 무시한다. 권한을 거부하면 기체 카드에 `위치 권한 필요`가 뜨고 위치는 비어 있다. 영상 아래 정보도 노트북 기준이다: 이동 거리는 화면을 연 뒤 노트북이 움직인 거리, 경과는 탐색 전에는 카메라가 연결된 뒤 지난 시간(`연결 경과`), 속도·방향은 측위가 주면 그 값을, 없으면 위치 변화로 계산한 값을 쓴다. 방향은 영상으로 잰다(`drone_ai/yaw.py`). 노트북에는 나침반·자이로가 없어서, 배경이 옆으로 밀리는 양을 웹캠이 돈 각도로 바꿔 나침반을 돌린다(사람 박스 안은 기준점에서 뺀다). 이것만으로는 북쪽을 알 수 없어 처음에는 시작할 때 보던 쪽을 0°로 둔 `회전 035°`로 표시한다. 나침반 위 이름표를 눌러 웹캠이 지금 보는 방향(8방위)을 한 번 알려 주면(`POST /api/device/heading`) 그 뒤로는 `125° 남동`처럼 방위로 따라가고 지도의 기체 화살표도 돈다. 각도 환산은 가로 화각 `--hfov`(기본 60°, 이 웹캠에 맞춰 재지 않은 값)에 비례한다. 합성 회전 영상에서는 초당 약 30°까지 오차 0.1° 안이었고, 실제 웹캠에서의 정확도는 재지 않았다. 빨리 돌려 화면이 흐려지거나 벽처럼 무늬가 없는 곳을 보면 그동안의 회전을 놓치고, 노트북을 옆으로 옮기는 것도 조금 돈 것으로 읽는다. 오래 쓰면 오차가 쌓이므로 어긋나면 다시 맞춘다. 비행 명령은 보내지 않는다. 대화·결과는 메모리에만 있어 서버를 끄면 사라진다.

**발견 위치 핀** — 대상을 찾으면(일치도 50% 이상) 지도에 번호가 적힌 물방울 핀이 꽂힌다. 핀 자리는 대상이 있는 곳의 추정 위치다(`drone_ai/geo.py`): 촬영 위치에서 웹캠이 보는 방향에 화면 속 대상의 가로 각도를 더한 쪽으로, 추정 거리만큼 나간 지점. 응답의 `targetPosition`·`targetDistanceM`·`targetBearingDeg`로 나가고, 핀을 고르면 촬영 지점에서 핀까지 점선이 그려지며 상세 보기에 `발견 위치 (추정)` 좌표가 나온다. 나침반 기준(북쪽 맞추기)을 아직 주지 않았거나 거리를 추정하지 못하면 방향을 알 수 없어 핀은 촬영 위치에 꽂힌다. 브라우저 위치 권한이 없으면 위치 자체가 없어 핀이 없다. 정확도는 Wi-Fi 측위(수십 m), 영상으로 잰 방향, 단안 거리 추정의 오차를 모두 물려받는다.

**판단 로그** — 판단 알고리즘의 결과는 `/api/status`의 `decision`으로 나가고, 관제 화면의 이벤트 로그에 `판단` 항목으로 남는다(예: `오른쪽 회피 제안 · 전방 장애물 (좌 0.4 · 전방 0.5 · 우 2.6 m) · 오른쪽 여유 2.6 m · 0.5 m 이동`). 판단(행동·이유)이 바뀔 때만 한 줄 남기며 거리 숫자만 바뀌면 남기지 않는다. 제안일 뿐 기체에 보내지 않는다. 프론트의 `types.ts`, `lib/contract.ts`, `hooks/useEventLog.ts`, `components/EventLog.tsx`에 이 항목을 추가했다.

**자연어 대상 설명** — 네 번째 모델 SigLIP2(다국어 이미지·글 비교, `scripts/download_matcher.py`로 약 1.5 GB를 한 번 받는다)가 탐색 대상 채팅의 글과 참고 사진을 이해한다. `빨간 옷 입은 사람`, `파란색 버스`처럼 쓰면 탐지된 물체를 잘라 설명과 비교하고, 사진을 올리면 사진과 비교해 일치도를 매긴다. 글에 `사람`, `버스`, `backpack` 같은 물체 이름이 있으면 그 종류로 탐지된 물체만(신뢰도 높은 순 6개까지), 없으면 탐지된 모든 물체를 비교한다. `사람`처럼 이름만 쓰면 탐지 신뢰도를 점수로 쓴다.

일치도는 보정되지 않은 유사도 점수다. assets/sample.jpg 한 장으로 기준을 정했고 다른 장면에서의 정확도는 측정하지 않았다. 그 사진에서는 옷 색·겉옷 종류, 버스 색, 참고 사진 속 인물이 구분됐다. 선글라스 같은 작은 소품이나 자세는 잘 구분하지 못했다. 탐지기가 박스를 치지 못한 물체는 설명해도 찾지 못한다. 후보 6개 비교에 프레임당 약 40 ms가 더 든다.

**끊김 복구** — 웹캠 프레임이 잠시 끊겨도 종료하지 않고 다시 시도하며, 2초 넘게 끊기면 카메라를 다시 연다. 10초 동안 복구되지 않을 때만 종료한다. 카메라가 여러 대면 시작 시 표시되는 번호·해상도를 보고 `--camera`로 고른다.

**속도** — Apple M5 Pro(MPS) 실측으로 YOLO는 모델당 약 22 ms, 깊이 추정은 `--depth-size` 518(기본) 약 360 ms, 364 약 170 ms, 266 약 85 ms다. 따라서 세 모델을 16 FPS 전부에 적용하지는 못하고 밀린 프레임은 건너뛴다. 크기를 줄이면 빨라지지만 같은 장면의 거리값이 달라진다(assets/sample.jpg 중앙값 6.0 → 6.9 m).

**테스트** — `python -m unittest`로 판단 로직 단위 테스트를 실행한다.

**결과** — 터미널에 사람 수, 탐지 항목별 거리, 판단과 이유가 표시된다. logs 폴더에 프레임별 JSONL이 저장된다. detections에는 모델 출처, 종류, 신뢰도, 픽셀 박스와 추정 깊이(m)가 들어간다. 사람 수는 CrowdHuman과 Objects365의 겹치는 사람 박스를 합친 결과다. 거리값은 박스 중심 영역의 카메라 축 방향 추정 깊이다. 계산할 수 없으면 null이다.

**거리 보정** — 거리 모델은 학습에 쓰인 카메라와 화각이 다르면 전체 거리가 일정한 비율로 어긋난다(노트북 웹캠에서는 대체로 실제보다 멀게 나온다). 카메라마다 한 번 보정한다. 웹캠이 벽이나 문 같은 평평한 면을 정면으로 보게 하고(화면 가운데가 그 면으로 채워져야 한다), 렌즈에서 면까지 줄자로 잰 거리(m)를 넣어 실행한다.

```bash
.venv/bin/python -m drone_ai.calibrate_depth 1.5
```

1 m, 2 m, 3 m처럼 거리를 바꿔 두세 번 반복하면 측정값 전체에 맞는 배율 하나(실제 거리 ÷ 모델 추정 거리)를 `depth_calibration.json`에 저장하고, 지점별로 보정 후 오차를 보여 준다. 이후 `drone_ai.webcam`과 `drone_ai.server`는 이 배율을 자동으로 곱해 물체 거리, 구역별 깊이, 판단에 모두 같은 값을 쓴다. 배율은 모델 파일과 `--depth-size`가 같을 때만 적용되므로 둘 중 하나를 바꾸면 다시 잰다. 다른 카메라로 바꿔도 다시 잰다. 처음부터 다시 하려면 `--reset`, 직접 배율을 주려면 실행 명령에 `--depth-scale 0.6`을 붙인다. 배율 하나로 맞추는 방식이라 거리에 따라 달라지는 오차는 남는다.

**판단 데모** — 웹캠에는 드론 상태 정보가 없어 기본 판단은 HOLD다. 실행 명령에 `--demo-state`를 붙이면 정지 속도·비행 중·위치 유효를 가정해 기존 판단 로직을 시험한다. 로그에 simulated_state가 표시된다. 처리 시간이 길어 프레임이 오래되면 데모에서도 HOLD가 나온다. 비행 명령 전송 기능은 없다.

**가중치** — models/person.pt는 CrowdHuman 파인튜닝, models/objects.pt는 Objects365 파인튜닝 YOLO26l이다. models/depth-anything-v2에는 Depth Anything V2 Metric Large 실내·실외 가중치와 출처 및 해시가 있다. 실행 시 선택한 환경의 깊이 모델 하나를 사용한다.

**장애물 회피·고도 상승** — 전방이 정지 기준 거리 안에서 막히면 멈추기만 하지 않고 비켜 갈 방향을 제안한다(`drone_ai/decision.py`). 왼쪽·오른쪽과 위(화면 가운데 열의 위쪽 1/3) 중 가장 가까운 면이 정지 기준보다 0.5 m 넘게 먼 방향만 후보가 되고, 그중 가장 열린 쪽을 고른다: `AVOID_LEFT`/`AVOID_RIGHT`(옆으로 0.5 m, `suggested_lateral_m`) 또는 `CLIMB`(0.5 m 상승, `suggested_climb_m`). 세 방향이 모두 막혔거나 어느 쪽이든 0.75 m 안에 장애물이 있으면 `HOLD`다. 관제 화면에는 영상 위쪽에 판단 표시(화살표 아이콘 + `왼쪽 회피 제안` 등)가 뜨고, 영상 가운데에 그 방향 화살표가 그려지며, 이벤트 로그에 `판단` 항목으로 남는다. 위쪽 여유는 카메라가 보는 범위 안에서만 알 수 있어 화면 밖 천장·전선은 보지 못한다. 다른 판단과 마찬가지로 제안일 뿐 기체에 명령을 보내지 않는다.

실내 판단에는 학습·평가 범위인 0 초과 10m 이하만 사용한다. 각 방향을 4×4로 나누고, 한 칸이라도 유효 픽셀이 90% 미만이면 HOLD한다. 각 칸의 하위 5% 깊이 중 가장 가까운 값으로 기존 정지·전진 제안 기준을 검사한다. 바닥이나 천장이 포함되면 보수적으로 멈출 수 있고, 아주 가는 장애물이나 연기 속 오추정은 여전히 놓칠 수 있다. 추정 거리는 카메라 축 방향의 깊이이며 비행 명령은 실행하지 않는다.
