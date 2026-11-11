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
  }
  ai: {
    processed: number // 이미지 폴더에서 업로드 순서대로 확인한 사진 수 (현재 세션)
    pending: number // 아직 확인하지 않은 사진 수
  }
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
}

// 실시간 영상. 실제 백엔드는 ESP 카메라 프레임을 MJPEG로 내보낸다.
export type VideoSource = { kind: 'mjpeg'; url: string } | { kind: 'file'; url: string }
