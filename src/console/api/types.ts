import type { BackendStatus, ChatMessage, Finding, LatLng, SearchSession, VideoSource } from '../types'

// 웹이 쓰는 API. HttpApi(Rocky 백엔드)가 구현한다.
export interface SearchApi {
  getStatus(): Promise<BackendStatus>
  listChat(): Promise<ChatMessage[]>
  // 돌려주는 값: 이번에 추가된 메시지 (운영자 메시지 + AI 답변)
  sendChat(text: string, image: File | null): Promise<ChatMessage[]>
  clearChat(): Promise<void>
  startSearch(area: LatLng[]): Promise<SearchSession>
  stopSearch(): Promise<SearchSession>
  listFindings(since?: number): Promise<Finding[]>
  videoSource(): VideoSource
  // 기체가 이 컴퓨터일 때(status.device.positionSource === 'browser') 브라우저 위치를 알려 준다
  // heading(°)·speed(m/s)는 측위가 함께 줄 때만 (노트북은 대개 null)
  // 나침반이 없는 기체(노트북)에 카메라가 지금 보는 방향을 한 번 알려 준다. 그 뒤로는 백엔드가 회전을 따라간다. null이면 기준을 지운다
  setDeviceHeading?(headingDeg: number | null): Promise<void>
  sendDevicePosition?(position: LatLng, accuracyM: number, heading: number | null, speed: number | null): Promise<void>
}

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

// 네트워크 단절·타임아웃 (status 0)
export function isNetworkError(e: unknown) {
  return e instanceof ApiError && e.status === 0
}

export function errorMessage(e: unknown) {
  if (e instanceof ApiError) return e.status === 0 ? '서버에 연결할 수 없습니다' : e.message
  return e instanceof Error ? e.message : String(e)
}
