import type { SessionState } from '../types'

export const SESSION_STATE_LABEL: Record<SessionState, string> = {
  running: '탐색 중',
  stopping: '중지하는 중',
  stopped: '중지됨',
  completed: '탐색 완료',
}

// 관제 화면에서는 짧은 24시간 표기(13:05:09)가 읽기 쉽다
export function formatTime(timestamp: number) {
  const date = new Date(timestamp)
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const seconds = String(date.getSeconds()).padStart(2, '0')
  return `${hours}:${minutes}:${seconds}`
}

export function formatDuration(seconds: number) {
  const totalSeconds = Math.max(0, Math.round(seconds))
  const minutes = Math.floor(totalSeconds / 60)
  const remainingSeconds = String(totalSeconds % 60).padStart(2, '0')
  return `${minutes}:${remainingSeconds}`
}

export function formatCoord(v: number) {
  return v.toFixed(6)
}

export function formatArea(m2: number) {
  if (m2 >= 1_000_000) return `${(m2 / 1_000_000).toFixed(2)} km²`
  if (m2 >= 10_000) return `${(m2 / 10_000).toFixed(1)} ha`
  return `${Math.round(m2).toLocaleString('ko-KR')} m²`
}
