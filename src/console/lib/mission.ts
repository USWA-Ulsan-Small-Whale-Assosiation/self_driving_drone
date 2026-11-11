import type { LinkState } from '../hooks/useSearchData'
import type { BackendStatus, ChatMessage, LatLng } from '../types'
import { formatArea, SESSION_STATE_LABEL } from './labels'
import { polygonAreaM2 } from './polygon'

// 이보다 작은 범위로는 시작하지 않는다 (지도 그리기 규칙과 같다)
export const MIN_AREA_M2 = 100

export interface StopState {
  active: boolean // 탐색 중이거나 중지하는 중
  running: boolean
  disabled: boolean
  waiting: boolean // 명령 전송 중이거나 기체 응답 대기 중
  label: string
  note: string | null // 명령을 보낼 수 없는 이유
}

// 모든 중지 버튼(기체 카드, 하단 명령 줄, 영상 위, 휴대폰 FAB)이 같은 규칙으로 켜지고 꺼진다
export function stopState(status: BackendStatus | null, link: LinkState, busy: boolean): StopState {
  const state = status?.session?.state
  const running = state === 'running'
  const active = running || state === 'stopping'
  const linkOk = link === 'ok' || link === 'stale'
  const deviceOnline = status?.device.online ?? false

  let label = '중지 응답 대기 중'
  if (busy) {
    label = '중지 명령 전송 중'
  } else if (running) {
    label = '탐색 중지'
  }

  let note: string | null = null
  if (active) {
    if (!linkOk) {
      note = '서버 연결이 끊겨 명령을 보낼 수 없습니다.'
    } else if (!deviceOnline) {
      note = '기체 연결이 끊겨 중지 명령을 보낼 수 없습니다.'
    }
  }

  return {
    active,
    running,
    disabled: !running || busy || !linkOk || !deviceOnline,
    waiting: busy || !running,
    label,
    note,
  }
}

export interface ReadinessCheck {
  id: 'target' | 'area' | 'device'
  name: string
  ok: boolean
  text: string
}

export interface Readiness {
  checks: ReadinessCheck[]
  readyCount: number
  ready: boolean // 세 가지가 모두 됐고 진행 중인 탐색이 없다
  nextStep: string // 다음에 할 일 (모두 됐으면 확인 안내)
  targets: ChatMessage[] // 운영자가 보낸 대상 메시지
  texts: number
  photos: number
  hasArea: boolean
  areaM2: number
  linkOk: boolean
  deviceOnline: boolean
}

// 시작 전 확인 세 가지. 제어 패널·시작 확인 창·시작 버튼이 모두 이 값을 쓴다
export function getReadiness(status: BackendStatus | null, link: LinkState, area: LatLng[] | null, chat: ChatMessage[]): Readiness {
  const session = status?.session ?? null
  const active = session?.state === 'running' || session?.state === 'stopping'
  const linkOk = link === 'ok' || link === 'stale'
  const deviceOnline = status?.device.online ?? false
  const targets = chat.filter((m) => m.role === 'user')
  const photos = targets.filter((m) => m.imageUrl).length
  const texts = targets.filter((m) => m.text.trim()).length
  const areaM2 = area && area.length >= 3 ? polygonAreaM2(area) : 0
  const hasArea = areaM2 >= MIN_AREA_M2

  let targetText = '찾을 대상 설명하기'
  if (targets.length > 0) {
    targetText = `설명 ${texts}개`
    if (photos > 0) {
      targetText += ` · 사진 ${photos}장`
    }
  }

  let deviceText = '기체 연결을 확인하세요'
  if (!linkOk) {
    deviceText = '서버 연결 확인 중'
  } else if (deviceOnline) {
    deviceText = '연결 확인됨'
  }

  const checks: ReadinessCheck[] = [
    { id: 'target', name: '탐색 대상', ok: targets.length > 0, text: targetText },
    { id: 'area', name: '탐색 범위', ok: hasArea, text: hasArea ? formatArea(areaM2) : '지도에 범위 그리기' },
    { id: 'device', name: '기체 연결', ok: deviceOnline && linkOk, text: deviceText },
  ]
  const readyCount = checks.filter((c) => c.ok).length
  let nextStep = '대상과 범위를 확인한 뒤 탐색을 시작하세요.'
  if (!linkOk) {
    nextStep = '서버에 연결되면 탐색을 시작할 수 있습니다.'
  } else if (targets.length === 0) {
    nextStep = '탐색 대상에서 찾을 대상을 글이나 사진으로 알려 주세요.'
  } else if (!hasArea) {
    nextStep = '지도에 탐색할 범위를 그려 주세요.'
  } else if (!deviceOnline) {
    nextStep = '기체가 연결되면 탐색을 시작할 수 있습니다.'
  }
  return { checks, readyCount, ready: linkOk && readyCount === checks.length && !active, nextStep, targets, texts, photos, hasArea, areaM2, linkOk, deviceOnline }
}

export interface StartState {
  available: boolean // 진행 중인 탐색이 없어 시작 버튼을 보여 준다
  enabled: boolean // 준비가 끝났고 보내는 중인 명령이 없다
  busy: boolean
  label: string // '탐색 시작' | '이 범위로 다시 탐색' | '탐색 시작 중'
  note: string | null // 시작할 수 없을 때 다음에 할 일
}

export function startState(status: BackendStatus | null, readiness: Readiness, busy: boolean): StartState {
  const session = status?.session ?? null
  const active = session?.state === 'running' || session?.state === 'stopping'

  let label = '탐색 시작'
  if (busy && !active) {
    label = '탐색 시작 중'
  } else if (session) {
    label = '이 범위로 다시 탐색'
  }

  return {
    available: !active,
    enabled: !active && readiness.ready && !busy,
    busy: !active && busy,
    label,
    note: active || readiness.ready ? null : readiness.nextStep,
  }
}

// 상단 가운데 상태 표시. 점 색: 대기·준비 amber, 탐색 중 green, 중지하는 중 amber 깜박임, 종료 grey, 끊김 red
export type MissionTone = 'idle' | 'ready' | 'running' | 'stopping' | 'ended' | 'down'

export function missionPhase(status: BackendStatus | null, link: LinkState, readiness: Readiness): { tone: MissionTone; label: string } {
  const state = status?.session?.state
  if (link === 'down') return { tone: 'down', label: '연결 끊김' }
  if (state === 'running') return { tone: 'running', label: SESSION_STATE_LABEL.running }
  if (state === 'stopping') return { tone: 'stopping', label: SESSION_STATE_LABEL.stopping }
  if (state === 'stopped' || state === 'completed') return { tone: 'ended', label: SESSION_STATE_LABEL[state] }
  if (readiness.ready) return { tone: 'ready', label: '준비 완료' }
  return { tone: 'idle', label: link === 'connecting' ? '연결 중' : '대기' }
}

// "n초 전" 표기. 기체 시계와 브라우저 시계가 조금 달라도 음수는 보이지 않게 한다
export function formatAgo(ts: number, now: number) {
  const sec = Math.max(0, Math.round((now - ts) / 1000))
  if (sec < 60) return `${sec}초 전`
  if (sec < 3600) return `${Math.floor(sec / 60)}분 전`
  return `${Math.floor(sec / 3600)}시간 전`
}

// 이동 거리 표기: 1000 m 미만은 m, 이상은 km 두 자리
export function formatDistance(m: number) {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(2)} km`
}
