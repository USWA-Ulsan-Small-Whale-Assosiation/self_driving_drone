import type { LatLng } from '../types'
import { offsetM, toLocalM } from './geo'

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
  const n = poly.length || 1
  return {
    lat: poly.reduce((s, p) => s + p.lat, 0) / n,
    lng: poly.reduce((s, p) => s + p.lng, 0) / n,
  }
}

function segDist(p: XY, a: XY, b: XY) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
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

// 다각형 안을 spacingM 간격으로 지그재그로 훑는 경로 (모의 기체용)
export function sweepPath(poly: LatLng[], spacingM: number): LatLng[] {
  if (poly.length < 3) return []
  const origin = poly[0]
  const pts = poly.map((p) => toLocalM(origin, p))
  const minY = Math.min(...pts.map((p) => p.y))
  const maxY = Math.max(...pts.map((p) => p.y))
  const path: LatLng[] = []
  let flip = false
  for (let y = minY + spacingM / 2; y < maxY; y += spacingM) {
    // 가로줄이 다각형 변과 만나는 x들을 구해 짝지으면 안쪽 구간이 된다
    const xs: number[] = []
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % pts.length]
      if (a.y <= y !== b.y <= y) xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x))
    }
    xs.sort((m, n) => m - n)
    const segs: [number, number][] = []
    for (let i = 0; i + 1 < xs.length; i += 2) segs.push([xs[i], xs[i + 1]])
    if (flip) segs.reverse()
    for (const [x0, x1] of segs) {
      const [s, e] = flip ? [x1, x0] : [x0, x1]
      path.push(offsetM(origin, s, y), offsetM(origin, e, y))
    }
    flip = !flip
  }
  return path
}
