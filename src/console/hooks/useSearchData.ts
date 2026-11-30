import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage, type SearchApi } from '../api/types'
import { config, STALE_AFTER_MS } from '../config'
import { distanceM } from '../lib/geo'
import type { BackendStatus, ChatMessage, Finding, LatLng } from '../types'
import { useNow } from './useNow'

export type LinkState = 'connecting' | 'ok' | 'stale' | 'down'

export interface SearchData {
  status: BackendStatus | null
  chat: ChatMessage[]
  findings: Finding[]
  track: LatLng[] // 현재 세션 동안 기체가 지나간 길
  link: LinkState
  lastOkAt: number | null // 마지막으로 상태를 받은 시각 (브라우저 시계)
  ageMs: number | null
  rttMs: number | null // GET /api/status 왕복 시간 (브라우저 performance.now()로 잰 값). 연결 전·끊김이면 null
  error: string | null
  refresh: () => Promise<void>
}

const MAX_TRACK = 3000

function mergeById<T extends { id: string; ts: number }>(prev: T[], next: T[]) {
  if (next.length === 0) return prev
  const seen = new Set(prev.map((x) => x.id))
  const added = next.filter((x) => !seen.has(x.id))
  if (added.length === 0) return prev
  return [...prev, ...added].sort((a, b) => a.ts - b.ts)
}

// Rocky 백엔드를 주기적으로 조회한다. 탐지 결과는 since 이후 것만 받아 이어 붙인다.
export function useSearchData(api: SearchApi): SearchData {
  const [status, setStatus] = useState<BackendStatus | null>(null)
  const [chat, setChat] = useState<ChatMessage[]>([])
  const [findings, setFindings] = useState<Finding[]>([])
  const [track, setTrack] = useState<LatLng[]>([])
  const [lastOkAt, setLastOkAt] = useState<number | null>(null)
  const [rtt, setRtt] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const refreshRef = useRef<(() => Promise<void>) | null>(null)
  const now = useNow(1000)

  useEffect(() => {
    let alive = true
    const timers = new Set<number>()
    let findingsSince = 0
    let sessionId: string | null = null

    // 응답 뒤에 다음 주기 조회를 예약해 주기 조회끼리는 겹치지 않게 한다
    const loop = (fn: () => Promise<void>, ms: number) => {
      const run = async () => {
        await fn()
        if (!alive) return
        const id = window.setTimeout(() => {
          timers.delete(id)
          void run()
        }, ms)
        timers.add(id)
      }
      void run()
    }

    // 명령 직후에는 이전 요청이 끝난 뒤 새로 조회한다.
    // 주기 조회는 대기 중인 요청을 함께 기다려 명령 응답을 밀어내지 않는다.
    const serialReader = (read: () => Promise<void>) => {
      let pending: Promise<void> | null = null
      const refresh = () => {
        const run = async () => {
          if (alive) await read()
        }
        const next = pending ? pending.then(run, run) : run()
        pending = next
        const clear = () => {
          if (pending === next) pending = null
        }
        void next.then(clear, clear)
        return next
      }
      return { refresh, poll: () => pending ?? refresh() }
    }

    // 명령 직후 조회와 주기 조회는 같은 경로로 반영한다.
    const readStatus = async () => {
      try {
        const t0 = performance.now()
        const s = await api.getStatus()
        if (!alive) return
        setRtt(Math.round(performance.now() - t0))
        setStatus(s)
        setLastOkAt(Date.now())
        setError(null)
        const sid = s.session?.id ?? null
        if (sid !== sessionId) setTrack([]) // 새 탐색이 시작되면 궤적을 비운다
        sessionId = sid
        const pos = s.device.position
        const flying = s.session?.state === 'running' || s.session?.state === 'stopping'
        // 기체가 이 컴퓨터면 탐색 전에도 지나온 길을 잰다 (비행 구간이 따로 없다)
        if (pos && (flying || s.device.positionSource === 'browser')) {
          setTrack((prev) => {
            const last = prev[prev.length - 1]
            if (last && distanceM(last, pos) < 1) return prev
            const next = [...prev, pos]
            return next.length > MAX_TRACK ? next.slice(-MAX_TRACK) : next
          })
        }
      } catch (e) {
        if (alive) setError(errorMessage(e))
      }
    }

    const readChat = async () => {
      try {
        const list = await api.listChat()
        if (alive) setChat(list)
      } catch {
        // 연결 상태는 상태 조회가 대표해서 보여준다
      }
    }

    const statusReader = serialReader(readStatus)
    const chatReader = serialReader(readChat)
    refreshRef.current = async () => {
      await Promise.all([statusReader.refresh(), chatReader.refresh()])
    }

    loop(statusReader.poll, config.pollMs)

    loop(async () => {
      try {
        const list = await api.listFindings(findingsSince || undefined)
        if (!alive) return
        if (list.length) findingsSince = Math.max(findingsSince, ...list.map((f) => f.ts))
        setFindings((prev) => mergeById(prev, list))
      } catch {
        // 연결 상태는 상태 조회가 대표해서 보여준다
      }
    }, config.pollMs * 2)

    // 다른 화면에서 보낸 메시지도 보이도록 채팅도 주기적으로 받는다
    loop(chatReader.poll, 3000)

    return () => {
      alive = false
      refreshRef.current = null
      timers.forEach((id) => clearTimeout(id))
    }
  }, [api])

  // 시작·중지·채팅 직후 주기 조회를 기다리지 않고 다시 받는다
  const refresh = useCallback(() => refreshRef.current?.() ?? Promise.resolve(), [])

  const age = lastOkAt === null ? null : Math.max(0, now - lastOkAt)
  let link: LinkState
  if (age === null) link = error ? 'down' : 'connecting'
  else if (age < STALE_AFTER_MS) link = 'ok'
  else if (age < STALE_AFTER_MS * 3) link = 'stale'
  else link = 'down'

  const rttMs = link === 'ok' || link === 'stale' ? rtt : null

  return { status, chat, findings, track, link, lastOkAt, ageMs: age, rttMs, error, refresh }
}
