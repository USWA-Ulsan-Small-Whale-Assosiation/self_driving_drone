import type { LatLng } from '../types'
import { toLocalM } from './geo'

interface XY {
  x: number
  y: number
}

// 다각형 넓이 (m²). 신발끈 공식
export function polygonAreaM2(poly: LatLng[]) {
  if (poly.length < 3) return 0
  const pts = poly.map((p) => toLocalM(poly[0], p))
  let sum = 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    sum += a.x * b.y - b.x * a.y
  }
  return Math.abs(sum) / 2
}

export function centroid(poly: LatLng[]): LatLng {
  let totalLat = 0
  let totalLng = 0
  for (const point of poly) {
    totalLat += point.lat
    totalLng += point.lng
  }
  const pointCount = poly.length || 1
  return {
    lat: totalLat / pointCount,
    lng: totalLng / pointCount,
  }
}

function segDist(p: XY, a: XY, b: XY) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSquared = dx * dx + dy * dy
  let ratio = 0
  if (lengthSquared !== 0) {
    const projection = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared
    ratio = Math.max(0, Math.min(1, projection))
  }
  const closestX = a.x + ratio * dx
  const closestY = a.y + ratio * dy
  return Math.hypot(p.x - closestX, p.y - closestY)
}

// 손으로 그린 선의 점을 줄인다 (Ramer–Douglas–Peucker). tol은 점 좌표와 같은 단위
export function simplify<T extends XY>(pts: T[], tol: number): T[] {
  if (pts.length <= 2) return pts
  let maxD = 0
  let idx = 0
  for (let i = 1; i < pts.length - 1; i++) {
    const d = segDist(pts[i], pts[0], pts[pts.length - 1])
    if (d > maxD) {
      maxD = d
      idx = i
    }
  }
  if (maxD <= tol) return [pts[0], pts[pts.length - 1]]
  const left = simplify(pts.slice(0, idx + 1), tol)
  const right = simplify(pts.slice(idx), tol)
  return [...left.slice(0, -1), ...right]
}
