import type { BackendStatus, ChatMessage, Finding, LatLng, SearchSession, VideoSource } from '../types'
import { ApiError, type SearchApi } from './types.ts'

const FINDING_EVERY_MS = 18_000
const DEMO_FRAMES = [1, 2, 3] as const
const METERS_PER_DEGREE = 111_320

interface DemoOptions {
  center: LatLng
  now?: () => number
}

interface Point { x: number; y: number }
interface Patrol { origin: LatLng; lngScale: number; center: Point; radius: number }

/** The demo is opt-in. Failed real requests must never enable it. */
export function isDemoMode(search = typeof window === 'undefined' ? '' : window.location.search) {
  return new URLSearchParams(search).get('demo') === '1'
}

/** An isolated, in-memory scenario. It never contacts a backend or controls a device. */
export class DemoApi implements SearchApi {
  private readonly now: () => number
  private session: SearchSession
  private chat: ChatMessage[]
  private patrol: Patrol
  private sequence = 1
  private messageSequence = 2

  constructor({ center, now = Date.now }: DemoOptions) {
    this.now = now
    const startedAt = now() - 124_000
    const area = [
      { lat: center.lat - 0.00115, lng: center.lng - 0.0016 },
      { lat: center.lat - 0.0014, lng: center.lng + 0.0009 },
      { lat: center.lat + 0.00045, lng: center.lng + 0.0018 },
      { lat: center.lat + 0.00135, lng: center.lng + 0.00065 },
      { lat: center.lat + 0.0011, lng: center.lng - 0.0014 },
    ]
    this.session = { id: 'demo-session-1', state: 'running', area, startedAt, endedAt: null }
    this.patrol = makePatrol(area)
    this.chat = [
      { id: 'demo-chat-1', ts: startedAt - 32_000, role: 'user', text: '붉은색 상의, 검은색 배낭을 멘 사람', imageUrl: null },
      { id: 'demo-chat-2', ts: startedAt - 30_000, role: 'ai', text: '데모 탐색 대상이 설정되었습니다. 영상과 이미지는 사용 허가된 예시 항공 영상이며 실제 임무 기록이 아닙니다. 위치와 점수는 영상 촬영 장소와 관계없는 가상 데이터입니다. 실제 인물 탐지나 AI 분석은 수행하지 않습니다.', imageUrl: null },
    ]
  }

  async getStatus(): Promise<BackendStatus> {
    const elapsed = this.elapsed()
    const active = this.session.state === 'running'
    return {
      session: structuredClone(this.session),
      device: { online: true, lastSeenAt: this.now(), position: this.positionAt(elapsed) },
      ai: { processed: Math.floor(elapsed / 1700), pending: active && elapsed > 0 ? Math.floor(elapsed / 900) % 4 : 0 },
    }
  }

  async listChat() {
    return structuredClone(this.chat)
  }

  async sendChat(text: string, image: File | null) {
    const content = text.trim()
    if (!content && !image) throw new ApiError(400, '대상 설명이나 참고 사진을 추가해 주세요.')
    if (image && (!/^image\/(png|jpeg|webp|gif)$/.test(image.type) || image.size > 10 * 1024 * 1024)) {
      throw new ApiError(400, '10MB 이하의 PNG, JPEG, WebP 또는 GIF 사진을 선택해 주세요.')
    }
    let imageUrl: string | null = null
    if (image) {
      const bytes = new Uint8Array(await image.arrayBuffer())
      let binary = ''
      for (let offset = 0; offset < bytes.length; offset += 8192) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192))
      }
      imageUrl = `data:${image.type};base64,${btoa(binary)}`
    }
    const ts = this.now()
    const messages: ChatMessage[] = [
      { id: `demo-chat-${++this.messageSequence}`, ts, role: 'user', text: content, imageUrl },
      { id: `demo-chat-${++this.messageSequence}`, ts: ts + 1, role: 'ai', text: `데모 대상 조건에 ${image ? '참고 사진과 설명을' : '설명을'} 저장했습니다. 이 응답은 로컬 시뮬레이션이며 실제 AI 분석은 수행하지 않습니다.`, imageUrl: null },
    ]
    this.chat.push(...messages)
    return structuredClone(messages)
  }

  async clearChat() {
    if (this.session.state === 'running' || this.session.state === 'stopping') {
      throw new ApiError(409, '탐색을 중지한 뒤 대상 조건을 초기화해 주세요.')
    }
    this.chat = []
  }

  async startSearch(area: LatLng[]) {
    if (this.session.state === 'running' || this.session.state === 'stopping') {
      throw new ApiError(409, '이미 진행 중인 데모 탐색이 있습니다.')
    }
    if (!this.chat.some((message) => message.role === 'user' && (message.text.trim() || message.imageUrl))) {
      throw new ApiError(400, '먼저 탐색 대상을 설명해 주세요.')
    }
    const patrol = makePatrol(area)
    this.session = { id: `demo-session-${++this.sequence}`, state: 'running', area: structuredClone(area), startedAt: this.now(), endedAt: null }
    this.patrol = patrol
    return structuredClone(this.session)
  }

  async stopSearch() {
    if (this.session.state === 'running' || this.session.state === 'stopping') {
      this.session = { ...this.session, state: 'stopped', endedAt: Math.max(this.session.startedAt, this.now()) }
    }
    return structuredClone(this.session)
  }

  async listFindings(since = 0): Promise<Finding[]> {
    const count = Math.min(DEMO_FRAMES.length, Math.floor(this.elapsed() / FINDING_EVERY_MS))
    return Array.from({ length: count }, (_, index) => {
      const elapsed = (index + 1) * FINDING_EVERY_MS
      return {
        id: `${this.session.id}-finding-${index + 1}`,
        sessionId: this.session.id,
        ts: this.session.startedAt + elapsed,
        imageUrl: `/shots/demo-frame-${String(DEMO_FRAMES[index]).padStart(2, '0')}.jpg`,
        score: [0.94, 0.87, 0.79][index],
        reason: `[데모] 예시 항공 영상 프레임 ${index + 1}입니다. 점수와 위치는 가상 데이터이며 영상의 실제 촬영 장소와 일치하지 않습니다. 실제 탐지 결과가 아닙니다.`,
        position: this.positionAt(elapsed),
      }
    }).filter((finding) => finding.ts > since)
  }

  videoSource(): VideoSource {
    return { kind: 'file', url: '/video/console-demo-city.mp4' }
  }

  private elapsed() {
    return Math.max(0, (this.session.endedAt ?? this.now()) - this.session.startedAt)
  }

  private positionAt(elapsed: number): LatLng {
    const { origin, center, radius, lngScale } = this.patrol
    const angle = elapsed / 1000 * 2.4 / Math.max(radius, 1)
    return {
      lat: origin.lat + (center.y + Math.sin(angle) * radius) / METERS_PER_DEGREE,
      lng: origin.lng + (center.x + Math.cos(angle) * radius) / lngScale,
    }
  }
}

function cross(a: Point, b: Point, c: Point) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

function segmentDistance(point: Point, a: Point, b: Point) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = dx * dx + dy * dy
  const t = length ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length)) : 0
  return Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy)
}

/** Fit a circular patrol inside a simple polygon, including concave polygons. */
function makePatrol(area: LatLng[]): Patrol {
  const invalid = () => new ApiError(400, '겹치지 않는 점 3개 이상으로 100m² 이상의 탐색 범위를 그려 주세요.')
  if (area.length < 3 || area.some((p) => !Number.isFinite(p.lat) || !Number.isFinite(p.lng) || Math.abs(p.lat) > 85 || Math.abs(p.lng) > 180)) throw invalid()
  const origin = { ...area[0] }
  const lngScale = METERS_PER_DEGREE * Math.cos(origin.lat * Math.PI / 180)
  const points = area.map((point) => ({ x: (point.lng - origin.lng) * lngScale, y: (point.lat - origin.lat) * METERS_PER_DEGREE }))
  let twiceArea = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    if (Math.hypot(a.x - b.x, a.y - b.y) < 0.01) throw invalid()
    twiceArea += a.x * b.y - b.x * a.y
    for (let j = i + 2; j < points.length; j++) {
      if (i === 0 && j === points.length - 1) continue
      const c = points[j]
      const d = points[(j + 1) % points.length]
      const intersects = cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0
      const overlaps = Math.max(Math.min(a.x, b.x), Math.min(c.x, d.x)) <= Math.min(Math.max(a.x, b.x), Math.max(c.x, d.x)) && Math.max(Math.min(a.y, b.y), Math.min(c.y, d.y)) <= Math.min(Math.max(a.y, b.y), Math.max(c.y, d.y))
      if (intersects && overlaps) throw invalid()
    }
  }
  if (Math.abs(twiceArea) / 2 < 100) throw invalid()

  const low = Math.min(...points.map((point) => point.y))
  const high = Math.max(...points.map((point) => point.y))
  let center = points[0]
  let radius = 0
  for (let row = 1; row < 20; row++) {
    const y = low + (high - low) * row / 20
    const crossings: number[] = []
    points.forEach((a, index) => {
      const b = points[(index + 1) % points.length]
      if ((a.y > y) !== (b.y > y)) crossings.push(a.x + (y - a.y) * (b.x - a.x) / (b.y - a.y))
    })
    crossings.sort((a, b) => a - b)
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const candidate = { x: (crossings[i] + crossings[i + 1]) / 2, y }
      const clearance = Math.min(...points.map((a, index) => segmentDistance(candidate, a, points[(index + 1) % points.length])))
      if (clearance > radius) { center = candidate; radius = clearance }
    }
  }
  if (radius <= 0) throw invalid()
  return { origin, lngScale, center, radius: radius * 0.65 }
}
