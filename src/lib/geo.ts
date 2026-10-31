import type { LatLng } from '../types'

const M_PER_DEG_LAT = 111_320

function mPerDegLng(lat: number) {
  return M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180)
}

// 수백 m 범위에서는 평면 근사로 충분하다
export function distanceM(a: LatLng, b: LatLng) {
  const dy = (b.lat - a.lat) * M_PER_DEG_LAT
  const dx = (b.lng - a.lng) * mPerDegLng((a.lat + b.lat) / 2)
  return Math.hypot(dx, dy)
}

export function bearingDeg(a: LatLng, b: LatLng) {
  const dy = (b.lat - a.lat) * M_PER_DEG_LAT
  const dx = (b.lng - a.lng) * mPerDegLng((a.lat + b.lat) / 2)
  return ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360
}

// origin 기준 동쪽(x)·북쪽(y) 거리 (m)
export function toLocalM(origin: LatLng, p: LatLng) {
  return { x: (p.lng - origin.lng) * mPerDegLng(origin.lat), y: (p.lat - origin.lat) * M_PER_DEG_LAT }
}

// 동쪽 east m, 북쪽 north m 만큼 옮긴 좌표
export function offsetM(p: LatLng, east: number, north: number): LatLng {
  return { lat: p.lat + north / M_PER_DEG_LAT, lng: p.lng + east / mPerDegLng(p.lat) }
}

// from에서 to 방향으로 최대 stepM 만큼 이동. 도착하면 to를 돌려준다
export function stepToward(from: LatLng, to: LatLng, stepM: number): { pos: LatLng; arrived: boolean } {
  const d = distanceM(from, to)
  if (d <= stepM || d === 0) return { pos: { ...to }, arrived: true }
  const t = stepM / d
  return { pos: { lat: from.lat + (to.lat - from.lat) * t, lng: from.lng + (to.lng - from.lng) * t }, arrived: false }
}
