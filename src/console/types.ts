// 웹 ↔ Rocky 제어 백엔드 사이에서 주고받는 데이터 형식.
// 백엔드와 이 파일의 형식을 맞추면 프론트는 그대로 동작한다. 시각은 모두 epoch 밀리초.

export interface LatLng {
  lat: number
  lng: number
}

// 탐색 대상은 채팅으로 정한다. 운영자가 보낸 글·사진(user)이 대상 조건이 되고,
// AI는 받은 조건을 어떻게 이해했는지 답한다(ai).
export interface ChatMessage {
  id: string
  ts: number
  role: 'user' | 'ai'
  text: string // 사진만 보낸 경우 빈 문자열
  imageUrl: string | null // 참고 사진
}

export type SessionState = 'running' | 'stopping' | 'stopped' | 'completed'

export interface SearchSession {
  id: string
  state: SessionState
  area: LatLng[] // 지도에서 올가미로 그린 탐색 범위 (닫힌 다각형, 첫 점을 끝에 반복하지 않는다)
  startedAt: number
  endedAt: number | null
}

export interface BackendStatus {
  session: SearchSession | null // 진행 중이거나 가장 최근 세션
  device: {
    online: boolean // AWS IoT(MQTT)로 기체가 연결돼 있는지
    lastSeenAt: number | null
    position: LatLng | null // 기체가 위치를 보내지 않으면 null
    name?: string // 기체 이름. 없으면 '기체 01'
    // 'browser': 기체가 이 화면을 연 컴퓨터다(노트북 웹캠 백엔드). 브라우저 위치를 POST /api/device/position으로 보내 준다
    positionSource?: 'browser'
    accuracyM?: number | null // 위치 오차 반경 (m)
    // 아래 셋은 보내는 백엔드만. 없거나 null이면 화면이 위치 변화로 계산하거나 비워 둔다
    headingDeg?: number | null // 기체가 잰 방향 (0 = 북). 노트북 백엔드는 영상으로 잰 웹캠 방향
    // false면 headingDeg는 북쪽 기준이 아니라 시작할 때 보던 쪽을 0°로 둔 상대 각도다 (노트북 백엔드: 기준을 아직 못 받음)
    headingCalibrated?: boolean
    speedMps?: number | null // 기체가 잰 속도
    onlineSince?: number | null // 지금 연결이 시작된 시각
  }
  ai: {
    processed: number // 이미지 폴더에서 업로드 순서대로 확인한 사진 수 (현재 세션)
    pending: number // 아직 확인하지 않은 사진 수
  }
  // 판단 알고리즘의 최신 결과. 보내지 않는 백엔드도 있다
  decision?: {
    key: string // 판단이 바뀌었는지 비교하는 값 (행동 + 이유)
    level: 'good' | 'info' | 'warning'
    text: string // 이벤트 로그에 그대로 쓰는 문장
    // 아래 셋은 보내는 백엔드만. 영상 위 판단 표시에 쓴다
    action?: 'HOLD' | 'MOVE_FORWARD' | 'AVOID_LEFT' | 'AVOID_RIGHT' | 'CLIMB' // 제안일 뿐 기체에 보내지 않는다
    label?: string // 행동 이름 (예: '왼쪽 회피 제안')
    reason?: string // 이유 (예: '전방 장애물')
  } | null
}

// AI가 대상과 비슷하다고 판단한 사진
export interface Finding {
  id: string
  sessionId: string
  ts: number // 기체 카메라가 사진을 올린 시각
  imageUrl: string
  score: number // 0 ~ 1
  reason: string // AI가 그렇게 판단한 근거
  position: LatLng | null // 촬영 위치. 모르면 null
  // 아래 셋은 보내는 백엔드만: 대상이 있는 곳의 추정 위치 (촬영 위치 + 카메라 방향 + 추정 거리). 지도 핀은 이 자리에 꽂는다
  targetPosition?: LatLng | null
  targetDistanceM?: number | null // 촬영 위치에서 대상까지 거리
  targetBearingDeg?: number | null // 촬영 위치에서 본 대상 방향 (0 = 북)
}

// 실시간 영상. 실제 백엔드는 ESP 카메라 프레임을 MJPEG로 내보낸다.
export type VideoSource = { kind: 'mjpeg'; url: string } | { kind: 'file'; url: string }

// 탐지 결과를 지도에 꽂는 자리: 대상의 추정 위치를 알면 그곳, 모르면 촬영 위치
export function findingPin(f: Finding): LatLng | null {
  return f.targetPosition ?? f.position
}
