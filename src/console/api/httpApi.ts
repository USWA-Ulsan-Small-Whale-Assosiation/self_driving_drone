import type { BackendStatus, ChatMessage, Finding, LatLng, SearchSession } from '../types'
import { ApiError, type SearchApi } from './types'

const TIMEOUT_MS = 8000
// 사진 업로드는 LTE·와이파이 상태에 따라 오래 걸릴 수 있다
const UPLOAD_TIMEOUT_MS = 30000

// Rocky 제어 백엔드 REST API
export class HttpApi implements SearchApi {
  private readonly baseUrl: string

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl
  }

  private async request<T>(method: string, path: string, body?: unknown, timeoutMs = TIMEOUT_MS): Promise<T> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    const headers: Record<string, string> = { Accept: 'application/json' }
    // FormData는 브라우저가 boundary를 붙여 Content-Type을 정한다
    const isForm = body instanceof FormData
    if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json'

    let res: Response
    try {
      res = await fetch(this.baseUrl + path, {
        method,
        headers,
        body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
        signal: controller.signal,
      })
    } catch {
      throw new ApiError(0, 'network')
    } finally {
      clearTimeout(timer)
    }

    if (!res.ok) {
      // 백엔드는 { "message": "..." } 형태로 거부 사유를 돌려준다
      let message = `요청 실패 (${res.status})`
      try {
        const data = await res.json()
        if (typeof data?.message === 'string') message = data.message
      } catch {
        // 본문이 JSON이 아니면 상태 코드만 보여준다
      }
      throw new ApiError(res.status, message)
    }
    if (res.status === 204) return undefined as T
    return (await res.json()) as T
  }

  getStatus() {
    return this.request<BackendStatus>('GET', '/api/status')
  }

  listChat() {
    return this.request<ChatMessage[]>('GET', '/api/chat')
  }

  sendChat(text: string, image: File | null) {
    const form = new FormData()
    form.append('text', text)
    if (image) form.append('image', image)
    return this.request<ChatMessage[]>('POST', '/api/chat', form, UPLOAD_TIMEOUT_MS)
  }

  clearChat() {
    return this.request<void>('DELETE', '/api/chat')
  }

  startSearch(area: LatLng[]) {
    return this.request<SearchSession>('POST', '/api/search/start', { area })
  }

  stopSearch() {
    return this.request<SearchSession>('POST', '/api/search/stop')
  }

  listFindings(since?: number) {
    const q = since ? `?since=${since}` : ''
    return this.request<Finding[]>('GET', `/api/findings${q}`)
  }

  async sendDevicePosition(position: LatLng, accuracyM: number, heading: number | null, speed: number | null) {
    await this.request('POST', '/api/device/position', { lat: position.lat, lng: position.lng, accuracy: accuracyM, heading, speed })
  }

  async setDeviceHeading(headingDeg: number | null) {
    await this.request('POST', '/api/device/heading', { heading: headingDeg })
  }

  videoSource() {
    return { kind: 'mjpeg' as const, url: `${this.baseUrl}/api/stream` }
  }
}
