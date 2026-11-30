import { useMemo, useState } from 'react'
import { distanceM, bearingDeg } from '../lib/geo.ts'
import type { BackendStatus, LatLng } from '../types'
import { useNow } from './useNow.ts'

interface Sample {
  pos: LatLng
  t: number // 브라우저가 상태를 받은 시각
}

interface TelemetryState {
  sessionId: string | null
  at: number | null
  samples: Sample[]
}

// 속도는 이 시간 안의 위치 변화로 잰다
const WINDOW_MS = 5000
const MAX_SAMPLES = 8
// 이보다 오래 새 위치가 없으면 속도를 모른다고 본다
const STALE_MS = 3000
// 마지막 두 위치가 이만큼은 떨어져야 진행 방향으로 본다 (제자리 GPS 흔들림을 방향으로 읽지 않게)
const MIN_MOVE_M = 1

export interface Telemetry {
  position: LatLng | null
  headingDeg: number | null // 받은 위치의 마지막 이동(1 m 이상)으로 계산. 속도와 같은 표본
  speedMps: number | null // 받은 위치의 변화량 ÷ 실제 경과 시간 (추정)
  distanceM: number | null // 이번 세션에 지나온 길의 길이 (궤적 선분의 합). 세션이 없으면 null
}

// 기체는 방위·속도를 보내지 않는다. 받은 위치로만 계산하고, 모르면 null을 돌려준다
export function useTelemetry(status: BackendStatus | null, receivedAt: number | null, track: LatLng[]): Telemetry {
  const [state, setState] = useState<TelemetryState>({
    sessionId: null,
    at: null,
    samples: [],
  })
  const now = useNow(1000)
  const pos = status?.device.position ?? null
  const sessionId = status?.session?.id ?? null

  // 새 세션의 첫 위치를 이전 세션과 잇지 않는다. 같은 세션의 중지·복귀 중에는 표본을 유지한다.
  if (receivedAt !== state.at || sessionId !== state.sessionId) {
    let nextSamples: Sample[] = []

    if (pos && receivedAt !== null) {
      if (sessionId === state.sessionId) {
        nextSamples = state.samples.filter((sample) => {
          return receivedAt - sample.t <= WINDOW_MS
        })
      }
      nextSamples.push({ pos, t: receivedAt })
      nextSamples = nextSamples.slice(-MAX_SAMPLES)
    }

    setState({ sessionId, at: receivedAt, samples: nextSamples })
  }

  const { samples } = state
  const first = samples[0]
  const last = samples[samples.length - 1]
  let speedMps: number | null = null
  if (first && last && last !== first && now - last.t < STALE_MS) {
    const elapsedSeconds = (last.t - first.t) / 1000
    if (elapsedSeconds >= 0.5) {
      speedMps = distanceM(first.pos, last.pos) / elapsedSeconds
    }
  }

  // 진행 방향도 속도와 같은 표본(최근 5초)으로 잰다: 마지막 위치와 MIN_MOVE_M 이상 떨어진 가장 최근 표본에서 마지막 위치로.
  // 그래서 속도를 아는 동안에만 방향을 알고(탐색을 멈춘 뒤 돌아가는 동안에도 둘 다 보인다),
  // 위치가 끊기면 둘 다 모름, 5초 넘게 제자리면 0.0 m/s와 '방향 —'이 함께 보인다 (한쪽만 '—'이 되는 일이 없다)
  let headingDeg: number | null = null
  if (speedMps !== null && last) {
    for (let i = samples.length - 2; i >= 0; i--) {
      if (distanceM(samples[i].pos, last.pos) >= MIN_MOVE_M) {
        headingDeg = Math.round(bearingDeg(samples[i].pos, last.pos)) % 360
        break
      }
    }
  }

  const trackM = useMemo(() => {
    let totalDistance = 0
    for (let i = 1; i < track.length; i++) {
      totalDistance += distanceM(track[i - 1], track[i])
    }
    return totalDistance
  }, [track])
  const device = status?.device
  const distance = status?.session || (device?.positionSource === 'browser' && pos) ? trackM : null
  // 기체가 직접 잰 값을 보내면 그 값을 쓴다
  if (typeof device?.speedMps === 'number') speedMps = device.speedMps
  if (typeof device?.headingDeg === 'number') headingDeg = Math.round(device.headingDeg) % 360

  return { position: pos, headingDeg, speedMps, distanceM: distance }
}
