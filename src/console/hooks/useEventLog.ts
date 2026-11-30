import { useCallback, useEffect, useRef, useState } from 'react'
import { isDemoMode } from '../api/demoApi'
import type { Status } from '../components/ui'
import type { LogEntry, LogKind, VideoState } from '../lib/contract'
import type { BackendStatus, Finding } from '../types'
import type { LinkState } from './useSearchData'

const MAX_ENTRIES = 200

export interface EventLog {
  entries: LogEntry[] // 최신이 먼저
  push: (level: Status, kind: LogKind, text: string) => void
  clear: () => void
}

// 이 브라우저가 직접 본 일만 남긴다 (서버·기체 연결 변화, 탐색 상태, 새 탐지 결과, 운영자가 한 일).
// 새로고침하면 사라진다. 백엔드의 기록이 아니다.
export function useEventLog({ link, status, findings, video, videoHidden }: {
  link: LinkState
  status: BackendStatus | null
  findings: Finding[] // 현재 세션 것만
  video: VideoState
  videoHidden: boolean // 화면 배치(…만 보기)로 영상 칸이 빠져 연결을 끊었는지 (닫기 버튼과 구분)
}): EventLog {
  const demo = isDemoMode()
  const [entries, setEntries] = useState<LogEntry[]>([])
  const nextId = useRef(1)

  const push = useCallback((level: Status, kind: LogKind, text: string) => {
    const entry: LogEntry = { id: nextId.current++, ts: Date.now(), level, kind, text }
    setEntries((prev) => [entry, ...prev].slice(0, MAX_ENTRIES))
  }, [])
  const clear = useCallback(() => setEntries([]), [])

  // 서버 연결: 연결됨 → 지연(3초) → 끊김(9초)
  const prevLink = useRef<LinkState>('connecting')
  useEffect(() => {
    const prev = prevLink.current
    if (prev === link) return
    prevLink.current = link
    if (link === 'ok') push('good', 'link', demo ? '로컬 데모 준비 완료 · 실제 서버에 연결하지 않음' : prev === 'connecting' ? '서버 연결됨' : prev === 'down' ? '서버 다시 연결됨' : '서버 응답 회복')
    else if (link === 'stale') push('warning', 'link', '서버 응답 지연 · 3초 넘게 응답 없음')
    else if (link === 'down') push('critical', 'link', prev === 'connecting' ? '서버에 연결할 수 없음' : '서버 연결 끊김 · 9초 넘게 응답 없음')
  }, [link, push, demo])

  // 기체 연결 (MQTT). 서버가 끊긴 동안에는 알 수 없으므로 판단하지 않는다
  const online = link === 'ok' || link === 'stale' ? status?.device.online : undefined
  const prevOnline = useRef<boolean | undefined>(undefined)
  useEffect(() => {
    if (online === undefined) return
    const prev = prevOnline.current
    prevOnline.current = online
    if (prev === online) return
    if (online) push('good', 'device', demo ? '가상 기체 준비 완료' : prev === undefined ? '기체 연결 확인 (MQTT)' : '기체 다시 연결됨 (MQTT)')
    else push(prev === undefined ? 'warning' : 'critical', 'device', prev === undefined ? '기체 연결 안 됨 (MQTT)' : '기체 연결 끊김 (MQTT)')
  }, [online, push, demo])

  // 탐색 상태
  const hasStatus = status !== null
  const sessionId = status?.session?.id ?? null
  const sessionState = status?.session?.state ?? null
  const prevSession = useRef<{ id: string; state: string } | null | undefined>(undefined)
  useEffect(() => {
    if (!hasStatus) return
    const prev = prevSession.current
    const cur = sessionId && sessionState ? { id: sessionId, state: sessionState } : null
    prevSession.current = cur
    if (!cur || (prev && prev.id === cur.id && prev.state === cur.state)) return
    if (prev === undefined) {
      if (cur.state === 'running') push('info', 'session', '진행 중인 탐색을 이어서 표시')
      return
    }
    const fresh = !prev || prev.id !== cur.id
    if (cur.state === 'running' && fresh) push('good', 'session', '탐색 시작됨')
    else if (cur.state === 'stopping') push('warning', 'session', '중지 처리 중 · 기체 응답 대기')
    else if (cur.state === 'stopped') push('info', 'session', '탐색 중지됨')
    else if (cur.state === 'completed') push('good', 'session', '탐색 완료')
  }, [hasStatus, sessionId, sessionState, push])

  // 새 탐지 결과. 이 화면을 열기 전에 찍힌 결과(이미 있던 것)는 한 줄로 묶는다
  const [openedAt] = useState(() => Date.now())
  const seen = useRef(new Set<string>())
  useEffect(() => {
    const known = seen.current
    const fresh = findings.filter((f) => !known.has(f.id))
    if (!fresh.length) return
    fresh.forEach((f) => known.add(f.id))
    const old = fresh.filter((f) => f.ts < openedAt)
    if (old.length) push('info', 'finding', `이전 탐지 결과 ${old.length}건 불러옴`)
    for (const f of fresh) {
      if (f.ts < openedAt) continue
      const pct = Math.round(f.score * 100)
      push(f.score >= 0.8 ? 'good' : 'info', 'finding', `새 탐지 결과 · 일치도 ${pct}%${f.position ? '' : ' · 위치 없음'}`)
    }
  }, [findings, openedAt, push])

  // 판단 알고리즘: 판단(행동·이유)이 바뀔 때만 남긴다. 처음 본 판단도 한 줄 남긴다
  const decisionKey = status?.decision?.key ?? null
  const decisionLevel = status?.decision?.level ?? 'info'
  const decisionText = status?.decision?.text ?? ''
  const prevDecision = useRef<string | null>(null)
  useEffect(() => {
    if (decisionKey === null || prevDecision.current === decisionKey) return
    prevDecision.current = decisionKey
    push(decisionLevel, 'decision', decisionText)
    // 거리 숫자만 바뀐 문장으로는 다시 남기지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decisionKey, push])

  // 영상: 연결됨 ↔ 끊김만 남긴다 (연결 시도 중은 남기지 않는다)
  const prevVideo = useRef<VideoState>('off')
  const hiddenRef = useRef(videoHidden)
  useEffect(() => {
    hiddenRef.current = videoHidden
  })
  useEffect(() => {
    const prev = prevVideo.current
    if (video === 'connecting') return
    prevVideo.current = video
    if (prev === video) return
    if (video === 'live') push('good', 'video', demo ? '시뮬레이션 영상 재생 중' : prev === 'retry' ? '영상 다시 연결됨' : '영상 연결됨')
    else if (video === 'retry' && prev === 'live') push('warning', 'video', '영상 끊김 · 자동으로 다시 연결')
    else if (video === 'off' && prev !== 'off') push('info', 'video', demo ? '시뮬레이션 영상 일시 정지' : hiddenRef.current ? '영상 숨김 (화면 배치) · 연결 끊음' : '영상 연결 끊음 (카메라 닫음)')
  }, [video, push, demo])

  return { entries, push, clear }
}
