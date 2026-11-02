# AI 탐색 관제 웹

지도에서 올가미로 탐색 범위를 그리고, 무엇을 찾을지 채팅(글·사진)으로 알려 준 뒤 **탐색 시작**을 누르면, 기체가 그 범위를 돌며 사진을 올리고 AI가 대상과 비슷한 사진을 찾아 보여주는 운영자 화면입니다.

```
웹 (별도 배포) ──HTTPS──▶ Rocky (제어 백엔드 + AI) ──▶ AWS IoT ──MQTT──▶ ESP (제어)
                                  ▲                                        ESP (카메라)
                                  └──────────── 이미지 업로드 ─────────────────┘
AI: 이미지 폴더에 올라온 순서대로 사진을 확인
```

백엔드가 없어도 **모의 모드**로 바로 돌아갑니다. 브라우저 안의 가상 백엔드가 기체 이동, 카메라 사진 업로드, AI 확인, 탐지 결과를 흉내 냅니다.

## 실행

### 준비물

- [Node.js](https://nodejs.org/) 20.19 이상 또는 22.12 이상 (Vite 8 요구 사항). `node -v`로 확인
- npm (Node.js에 같이 들어 있음)

### 처음 한 번

```bash
git clone -b frontend https://github.com/USWA-Ulsan-Small-Whale-Assosiation/self_driving_drone.git
cd self_driving_drone
npm install
```

### 개발 서버 (모의 모드)

```bash
npm run dev
```

브라우저에서 http://localhost:5173 을 엽니다. `.env` 파일 없이도 모의 모드로 바로 동작합니다. 실제 백엔드에 붙이려면 아래 [개발 중 실제 백엔드에 붙이기](#개발-중-실제-백엔드에-붙이기)를 보세요.

### 그 밖의 명령

| 명령 | 하는 일 |
|---|---|
| `npm run build` | 타입 검사 후 `dist/`에 배포용 정적 파일 생성 |
| `npm run preview` | 빌드 결과를 http://localhost:4173 에서 미리 보기 |
| `npm run lint` | oxlint로 코드 검사 |

### 사용 순서

1. 오른쪽 **탐색 대상** 탭에서 찾을 대상을 글로 쓰거나 사진을 올립니다 (사진 버튼, 끌어다 놓기, 붙여넣기 모두 됨)
2. 지도 왼쪽 위 **범위 그리기**를 누릅니다. **드래그**로 둘러싸거나, **지점 선택**에서 경계를 차례로 찍고 **범위 저장**을 누릅니다 (3개 이상 지점, 100 m² 이상)
3. 준비 항목 3개(대상·범위·기체 연결)를 확인하고 **탐색 시작** → 확인 창에서 **탐색 시작**
4. 지도 오른쪽 아래에서 기체 카메라 실시간 영상을 보고, **탐지 결과** 탭과 지도의 카메라 표식으로 AI가 찾은 사진을 봅니다
5. **탐색 중지**로 멈춥니다. 기체의 중지 응답을 기다린 뒤 종료 상태로 바뀝니다
6. 왼쪽 아래 **시뮬레이터 · 장애 주입**으로 서버 끊김, 기체(MQTT) 끊김을 일으켜 화면 반응을 확인할 수 있습니다

## 관제 화면 사용 팁

- 준비 목록의 **탐색 대상** 또는 **탐색 범위**를 누르면 입력창이나 그리기 도구로 바로 이동합니다.
- **지점 선택** 모드에서는 지도에 초점을 둔 뒤 방향키로 위치를 옮기고 Space로 지점을 추가합니다. Enter는 저장, Backspace는 마지막 지점 되돌리기, Esc는 취소입니다. 취소해도 기존 범위는 유지됩니다.
- 범위를 그리는 동안 기체 추적과 지도 확대·축소를 잠가 경계가 움직이지 않게 합니다.
- 탐지 결과는 **최신순 / 일치도 높은 순**, **전체 / 80% 이상**으로 골라볼 수 있습니다. 일치도는 AI 비교 점수이며 실제 발견을 확정하는 값이 아닙니다.
- 사진을 누르면 상세와 이전·다음 탐지 사진을 확인하고, **지도에서 보기**로 촬영 위치를 확인합니다. 좌표가 없는 결과는 사진만 볼 수 있습니다.
- 탭을 바꿔도 작성 중인 대상 설명과 첨부 사진은 유지됩니다. 브라우저를 새로고침하면 아직 보내지 않은 내용은 사라집니다.
- 탐색 종료 뒤에도 범위·탐지 결과·진행 시간·AI 처리 수를 확인할 수 있습니다. **이 범위로 다시 탐색**하거나 범위를 새로 지정합니다.
- 카메라의 회전 화살표는 영상 수동 재연결입니다. **모의 영상**은 시뮬레이션이며 실제 카메라 화면이 아닙니다. 실제 MJPEG의 **영상 연결** 표시는 연결 여부로, 프레임의 최신성을 보증하지는 않습니다.

## 화면 구성

| 영역 | 내용 |
|---|---|
| 상단 바 | 서버 연결(연결됨/지연/끊김), 기체 연결, 테마 |
| 지도 | 올가미 범위 그리기·지우기, 기체 위치와 지나온 길, 탐지 위치 |
| 카메라 | ESP 카메라 실시간 영상(MJPEG), 크게 보기, 전체 화면. 닫으면 연결을 끊는다 |
| 탐색 제어 | 눌러서 설정하는 준비 항목, 시작 전 재확인, 진행 시간·탐지 수·AI 확인 수, 종료 상태와 재탐색 |
| 탭 | 탐색 대상 채팅 / 탐지 결과 |

## 개발 중 실제 백엔드에 붙이기

`.env.example`을 `.env.local`로 복사하고 `VITE_API_MODE=http`, `BACKEND_URL=https://<백엔드 주소>`를 넣은 뒤 `npm run dev`. `VITE_API_BASE_URL`은 비워 둡니다. 개발 서버가 `/api`를 백엔드로 넘겨 주므로 CORS 설정 없이 붙어 봅니다.

## 배포 (프론트 따로, 백엔드와 HTTPS)

```
브라우저 ──HTTPS──▶ 프론트 (정적 파일 호스팅)
    └─────HTTPS──▶ Rocky 백엔드 (예: https://api.example.com)
```

1. `.env.example`을 `.env.production`으로 복사하고 다음 값을 넣습니다

   ```
   VITE_API_MODE=http
   VITE_API_BASE_URL=https://api.example.com
   ```

2. `npm run build` → `dist/` 폴더를 정적 호스팅(Vercel, Netlify, Cloudflare Pages, S3+CloudFront 등)에 올립니다. 호스팅 대시보드에서 빌드하면 위 두 값을 그쪽 환경 변수에 넣고, 루트 폴더 `web`, 빌드 명령 `npm run build`, 출력 폴더 `dist`로 설정합니다
3. 주소는 빌드할 때 JS에 박힙니다. 백엔드 주소가 바뀌면 다시 빌드해야 합니다

`VITE_API_BASE_URL`이 `https://`가 아니면 빌드가 멈춥니다. HTTPS 페이지에서 HTTP 백엔드를 부르면 브라우저가 요청과 영상을 모두 막기 때문입니다(mixed content). 내 컴퓨터에서 확인할 때만 `http://localhost`를 허용합니다.

### 백엔드 쪽에서 준비할 것

**HTTPS 인증서.** 브라우저가 믿는 인증서여야 합니다. Rocky 앞에 nginx나 Caddy를 두고 도메인에 Let's Encrypt 인증서를 받는 방법이 가장 쉽습니다(Caddy는 자동). 자체 서명 인증서는 사용자가 백엔드 주소에 직접 들어가 경고를 넘기기 전까지 모든 요청이 실패하므로 쓰지 마세요. 영상 `/api/stream`도 같은 HTTPS 주소로 나가야 합니다.

**CORS.** 프론트와 백엔드 주소(Origin)가 다르므로 백엔드가 허용해 줘야 합니다.

| 헤더 | 값 |
|---|---|
| `Access-Control-Allow-Origin` | 프론트 주소 그대로 (예: `https://drone-web.vercel.app`). `*` 대신 정확한 주소 |
| `Access-Control-Allow-Methods` | `GET, POST, DELETE, OPTIONS` |
| `Access-Control-Allow-Headers` | `Content-Type` |

- JSON 본문을 보내는 `POST /api/search/start`와 `DELETE /api/chat`은 브라우저가 먼저 `OPTIONS`를 보냅니다. `OPTIONS`에는 인증 없이 위 헤더와 204로 답하세요
- **4xx·5xx 응답에도 CORS 헤더를 붙여야** 웹이 `{ "message" }` 사유를 읽을 수 있습니다. 빠지면 웹에는 "서버에 연결할 수 없습니다"로만 보입니다
- 쿠키는 쓰지 않으므로 `Allow-Credentials`는 필요 없습니다
- 영상 `/api/stream`과 사진 `imageUrl`은 `<img>`로만 보여주므로 CORS가 없어도 되지만, HTTPS여야 합니다

FastAPI라면 `CORSMiddleware(allow_origins=["https://프론트주소"], allow_methods=["GET","POST","DELETE","OPTIONS"], allow_headers=["Content-Type"])`로 위 내용이 한 번에 됩니다.

## API 계약 (백엔드 담당자용)

데이터 형식은 [src/types.ts](src/types.ts)가 기준입니다. 시각은 모두 epoch 밀리초입니다. 실패하면 4xx 상태와 `{ "message": "사유" }`를 돌려주세요. 웹은 이 문구를 그대로 보여줍니다.

| 메서드 | 경로 | 요청 | 응답 | 설명 |
|---|---|---|---|---|
| GET | `/api/status` | | `BackendStatus` | 진행 중(또는 마지막) 세션, 기체 연결·위치, AI 처리 수. 1초마다 호출됨 |
| GET | `/api/chat` | | `ChatMessage[]` | 탐색 대상 채팅 전체, 오래된 순. 3초마다 호출됨 |
| POST | `/api/chat` | `multipart/form-data`: `text`, `image`(선택) | `ChatMessage[]` | 운영자 메시지를 저장하고, AI가 이해한 내용을 답한 메시지와 함께 돌려줌. 사진은 저장 후 `imageUrl`로 |
| DELETE | `/api/chat` | | 204 | 탐색 대상 초기화. 탐색 중이면 409 |
| POST | `/api/search/start` | `{ "area": LatLng[] }` | `SearchSession` | 지금 채팅의 대상과 이 범위로 탐색 시작. MQTT로 기체에 범위 전달 |
| POST | `/api/search/stop` | | `SearchSession` | MQTT로 기체에 중지 명령. 기체가 응답하기 전까지 `state: "stopping"` |
| GET | `/api/findings?since=` | | `Finding[]` | `ts > since`인 것만, 오래된 순. 2초마다 호출됨 |
| GET | `/api/stream` | | MJPEG | `multipart/x-mixed-replace` 스트림. ESP 카메라 프레임을 그대로 내보내면 됨 |

서버가 꼭 해야 하는 검사 (웹도 같은 검사를 하지만 우회할 수 있으므로 서버가 최종 판단):

- 시작: 이미 탐색 중이면 409, 범위 점이 3개 미만이거나 대상 메시지가 없으면 422, 기체가 MQTT로 연결돼 있지 않으면 409
- 중지: 진행 중인 세션이 없으면 409

알아 둘 것:

- `area`는 손으로 그린 다각형입니다. 첫 점을 끝에 반복하지 않으며, 선이 꼬여 있을 수도 있습니다. 기체 경로는 백엔드(또는 기체)가 이 다각형 안을 훑도록 만들어 주세요.
- `ChatMessage`에서 `role: "user"`인 메시지들이 탐색 조건입니다. 탐색 중에 새 메시지가 오면 이후 사진부터 새 조건으로 확인하면 됩니다.
- `BackendStatus.ai.processed / pending`은 이미지 폴더에서 업로드 순서대로 확인한 수와 아직 남은 수입니다. 탐색이 끝나도 남은 사진은 마저 확인하고, 그사이 나온 `Finding`도 계속 돌려주세요.
- 기체가 위치를 보내지 않으면 `device.position`, `Finding.position`은 `null`로 두세요. 지도 표시만 빠지고 나머지는 동작합니다.
- 연결 상태 판단: `/api/status` 응답이 3초 넘게 없으면 "지연", 9초 넘으면 "끊김"입니다.

> **이 화면에는 로그인이 없습니다.** 프론트를 공개 주소에 배포하면 백엔드 주소도 JS 안에 그대로 보이고, CORS는 브라우저만 막을 뿐 `curl` 같은 도구는 막지 못합니다. 지금 상태로는 주소를 아는 누구나 기체에 시작·중지를 보낼 수 있으니, 실제 기체를 연결하기 전에 백엔드 인증을 붙이세요.

## 폴더 구조

```
src/
  types.ts                 API 데이터 형식 (백엔드와 맞출 기준)
  config.ts                환경 변수
  api/httpApi.ts           Rocky 백엔드 호출
  api/mock/                모의 모드 가상 백엔드·기체·AI
  hooks/useSearchData.ts   주기 조회, 궤적, 연결 상태
  video/mockCamera.ts      모의 모드 가상 카메라
  components/MapView.tsx   지도와 올가미 범위 그리기
  components/TargetChat.tsx  탐색 대상 채팅 (글·사진)
  components/ControlPanel.tsx 시작·중지와 진행 상황
  components/VideoPanel.tsx   실시간 영상 (MJPEG)
  components/FoundPhotos.tsx  탐지 결과 목록·상세
  lib/                     좌표·다각형 계산, 한글 표기
```

지도 타일은 OpenStreetMap 공개 타일을 씁니다. 개발·시연용으로는 괜찮지만, 실제 운영에서 트래픽이 많아지면 별도 타일 서비스로 바꾸세요.
