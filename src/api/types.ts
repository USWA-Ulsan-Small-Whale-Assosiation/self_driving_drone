import type { BackendStatus, ChatMessage, Finding, LatLng, SearchSession, VideoSource } from '../types'

// 웹이 쓰는 API. HttpApi(Rocky 백엔드)와 MockApi(시뮬레이터)가 같은 모양을 구현한다.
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
