import { bearingDeg, distanceM, offsetM, stepToward } from '../../lib/geo'
import { sweepPath } from '../../lib/polygon'
import type { BackendStatus, ChatMessage, Finding, LatLng, SearchSession } from '../../types'

// 백엔드 없이 화면을 개발·시연하기 위한 가상 Rocky 백엔드 + 기체.
// 웹 → 백엔드 → AWS IoT(MQTT) → ESP 제어 / ESP 카메라 → 백엔드 이미지 폴더 → AI 확인 흐름을 흉내 낸다.

const TICK_MS = 200
const SPEED_MS = 6
const SWEEP_SPACING_M = 20
const UPLOAD_EVERY_SEC = 1 // ESP 카메라가 사진을 올리는 간격
const AI_SEC_PER_IMAGE = [0.6, 1.4] // AI가 사진 한 장을 확인하는 데 걸리는 시간 범위
const MATCH_CHANCE = 1 / 18 // 확인한 사진이 대상과 비슷할 확률
const STOP_ACK_SEC = 1 // 중지 명령이 MQTT로 기체에 닿아 응답하기까지

const HOME: LatLng = { lat: 37.5403, lng: 126.9663 }

type Leg = 'idle' | 'transit' | 'sweep' | 'return'

interface Frame {
  ts: number
  position: LatLng
}

export interface Faults {
  serverDown: boolean // 웹 ↔ Rocky 단절
  deviceOffline: boolean // Rocky ↔ 기체(MQTT) 단절
}

export class SearchSimulator {
  readonly home = HOME
  faults: Faults = { serverDown: false, deviceOffline: false }

  private position: LatLng = { ...HOME }
  private reported: LatLng = { ...HOME } // 백엔드가 마지막으로 받은 위치
  private headingDeg = 0
  private lastSeenAt = Date.now()
  private chat: ChatMessage[] = []
  private session: SearchSession | null = null
  private findings: Finding[] = []
  private leg: Leg = 'idle'
  private route: LatLng[] = []
  private routeIdx = 0
  private uploadTimer = 0
  private aiTimer = 0
  private stopTimer = 0
  private queue: Frame[] = []
  private processed = 0
  private listeners = new Set<() => void>()
  private lastTick = Date.now()

  constructor() {
    setInterval(() => this.tick(), TICK_MS)
  }

  // ── 조회 ──────────────────────────────────────────────

  getStatus(): BackendStatus {
    const online = !this.faults.deviceOffline
    return {
      session: this.session,
      device: { online, lastSeenAt: this.lastSeenAt, position: this.reported },
      ai: { processed: this.processed, pending: this.queue.length },
    }
  }

  getChat() {
    return this.chat
  }

  getFindings(since = 0) {
    return this.findings.filter((f) => f.ts > since)
  }

  // 모의 카메라용
  getCamera() {
    return { position: this.position, headingDeg: this.headingDeg, flying: this.leg !== 'idle', online: !this.faults.deviceOffline }
  }

  // ── 채팅·탐색 (백엔드가 하는 검증을 똑같이 한다) ─────────

  addChat(text: string, imageUrl: string | null): ChatMessage[] {
    const trimmed = text.trim()
    if (!trimmed && !imageUrl) throw new Error('글이나 사진을 보내 주세요')
    const now = Date.now()
    const user: ChatMessage = { id: newId('c'), ts: now, role: 'user', text: trimmed, imageUrl }
    let reply: string
    if (imageUrl && trimmed) reply = `참고 사진과 "${trimmed}" 조건으로 찾겠습니다.`
    else if (imageUrl) reply = '참고 사진을 받았습니다. 사진 속 대상과 비슷한 것을 찾겠습니다.'
    else reply = `"${trimmed}" 조건으로 찾겠습니다.`
    if (this.session?.state === 'running') reply += ' 진행 중인 탐색에 바로 반영합니다.'
    const ai: ChatMessage = { id: newId('c'), ts: now + 1, role: 'ai', text: reply, imageUrl: null }
    this.chat.push(user, ai)
    return [user, ai]
  }

  clearChat() {
    if (this.isActive()) throw new Error('탐색 중에는 대상을 지울 수 없습니다. 먼저 중지하세요')
    this.chat = []
  }

  start(area: LatLng[]): SearchSession {
    if (this.isActive()) throw new Error('이미 탐색 중입니다')
    if (area.length < 3) throw new Error('지도에서 탐색 범위를 그려 주세요')
    if (!this.chat.some((m) => m.role === 'user')) throw new Error('무엇을 찾을지 채팅으로 알려 주세요')
    if (this.faults.deviceOffline) throw new Error('기체가 연결되어 있지 않습니다 (MQTT)')

    this.session = { id: newId('s'), state: 'running', area, startedAt: Date.now(), endedAt: null }
    this.route = sweepPath(area, SWEEP_SPACING_M)
    if (this.route.length === 0) this.route = [...area]
    this.routeIdx = 0
    this.leg = 'transit'
    this.queue = []
    this.processed = 0
    this.uploadTimer = 0
    return this.session
  }

  stop(): SearchSession {
    const s = this.session
    if (!s || !this.isActive()) throw new Error('진행 중인 탐색이 없습니다')
    if (this.faults.deviceOffline) throw new Error('기체가 연결되어 있지 않아 중지 명령을 보낼 수 없습니다')
    s.state = 'stopping'
    this.stopTimer = STOP_ACK_SEC
    return s
  }

  // ── 장애 주입 (시뮬레이터 패널) ───────────────────────────

  subscribe(fn: () => void) {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }

  setServerDown(down: boolean) {
    this.faults = { ...this.faults, serverDown: down }
    this.emit()
  }

  setDeviceOffline(off: boolean) {
    this.faults = { ...this.faults, deviceOffline: off }
    this.emit()
  }

  // ── 시뮬레이션 루프 ──────────────────────────────────────

  private isActive() {
    return this.session?.state === 'running' || this.session?.state === 'stopping'
  }

  private tick() {
    const now = Date.now()
    const dt = Math.min(1, (now - this.lastTick) / 1000)
    this.lastTick = now
    const online = !this.faults.deviceOffline
    const s = this.session

    // 연결이 끊기면 기체 소식(위치·사진)이 백엔드에 오지 않는다. 기체는 마지막 명령대로 계속 움직인다
    if (s?.state === 'stopping' && online && (this.stopTimer -= dt) <= 0) {
      this.endSession('stopped')
    }

    switch (this.leg) {
      case 'transit':
        if (this.fly(this.route[0], dt)) this.leg = 'sweep'
        break
      case 'sweep':
        if (this.fly(this.route[this.routeIdx], dt) && ++this.routeIdx >= this.route.length) this.endSession('completed')
        break
      case 'return':
        if (this.fly(this.home, dt)) this.leg = 'idle'
        break
      case 'idle':
        break
    }
    if (online) {
      this.lastSeenAt = now
      this.reported = { ...this.position }
    }

    // ESP 카메라 → 백엔드 이미지 폴더
    if (s?.state === 'running' && online && this.leg !== 'idle' && (this.uploadTimer -= dt) <= 0) {
      this.uploadTimer = UPLOAD_EVERY_SEC
      this.queue.push({ ts: now, position: { ...this.position } })
    }

    // AI는 폴더에 올라온 순서대로 한 장씩 확인한다. 탐색이 끝나도 남은 사진은 마저 본다
    if (this.queue.length > 0 && (this.aiTimer -= dt) <= 0) {
      const [lo, hi] = AI_SEC_PER_IMAGE
      this.aiTimer = lo + Math.random() * (hi - lo)
      const frame = this.queue.shift()!
      this.processed += 1
      if (s && Math.random() < MATCH_CHANCE) this.recordFinding(s, frame)
    }
  }

  private endSession(state: 'stopped' | 'completed') {
    const s = this.session
    if (!s) return
    s.state = state
    s.endedAt = Date.now()
    this.leg = 'return'
  }

  private recordFinding(s: SearchSession, frame: Frame) {
    const score = 0.62 + Math.random() * 0.34
    const target = describeTarget(this.chat)
    const position = offsetM(frame.position, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16)
    this.findings.push({
      id: newId('f'),
      sessionId: s.id,
      ts: frame.ts,
      imageUrl: mockImage(target, score, frame.ts),
      score,
      reason: `${target}와(과) 비슷한 대상 · 색과 형태가 맞음`,
      position,
    })
  }

  // 목표 좌표로 수평 이동. 도착하면 true
  private fly(to: LatLng, dt: number) {
    if (distanceM(this.position, to) > 0.5) this.headingDeg = bearingDeg(this.position, to)
    const { pos, arrived } = stepToward(this.position, to, SPEED_MS * dt)
    this.position = pos
    return arrived
  }

  private emit() {
    for (const fn of this.listeners) fn()
  }
}

function newId(prefix: string) {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
}

// 채팅에서 운영자가 마지막으로 말한 조건을 짧게 줄인다
function describeTarget(chat: ChatMessage[]) {
  const texts = chat.filter((m) => m.role === 'user' && m.text).map((m) => m.text)
  const last = texts[texts.length - 1]
  if (!last) return '참고 사진'
  return `"${last.length > 18 ? `${last.slice(0, 18)}…` : last}"`
}

// 카메라 사진 대신 쓰는 SVG 이미지
function mockImage(label: string, score: number, ts: number) {
  const x = 170 + (ts % 180)
  const y = 90 + (ts % 90)
  const tag = `${Math.round(score * 100)}%`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
<defs><pattern id="g" width="36" height="36" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="36" height="36" fill="#5d7b4b"/><rect width="18" height="36" fill="#668553"/></pattern></defs>
<rect width="640" height="400" fill="url(#g)"/>
<path d="M0 310 C180 270 430 350 640 300 L640 360 C430 410 180 330 0 370Z" fill="#9a9c8c"/>
<ellipse cx="${x + 40}" cy="${y + 64}" rx="20" ry="32" fill="#2a2a28"/>
<circle cx="${x + 40}" cy="${y + 26}" r="12" fill="#c9332c"/>
<rect x="${x}" y="${y}" width="80" height="120" fill="none" stroke="#ffd400" stroke-width="3"/>
<rect x="${x - 1.5}" y="${y - 24}" width="${tag.length * 8.6 + 12}" height="24" fill="#ffd400"/>
<text x="${x + 5}" y="${y - 7}" font-family="Menlo,monospace" font-size="14" fill="#111">${tag}</text>
<text x="12" y="390" font-family="Menlo,monospace" font-size="12" fill="#fff">MOCK ESP-CAM · ${new Date(ts).toISOString()} · ${escapeXml(label)}</text>
</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

function escapeXml(s: string) {
  return s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`)
}
