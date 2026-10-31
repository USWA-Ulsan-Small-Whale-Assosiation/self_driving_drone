import { getSimulator } from '../api/mock/mockApi'
import { toLocalM } from '../lib/geo'
import type { LatLng } from '../types'

// 모의 모드 카메라. 시뮬레이터의 위치·방위로 가상의 하향 카메라 화면을 캔버스에 그린다.
// 실제로는 ESP 카메라 프레임이 백엔드를 거쳐 MJPEG로 온다.

export const MOCK_W = 640
export const MOCK_H = 480
const FPS = 10
const ALT_M = 30 // 모의 비행 고도
const CELL = 24 // 가상 지형 한 칸 (m)
const ROAD_EVERY = 6 // 이 칸마다 도로

function hash(i: number, j: number, k = 0) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// onLive(true|false): 영상이 들어오는지. 기체 연결이 끊기면 false
export function startMockCamera(canvas: HTMLCanvasElement, onLive: (live: boolean) => void) {
  const sim = getSimulator()
  const home = sim.home
  canvas.width = MOCK_W
  canvas.height = MOCK_H
  const ctx = canvas.getContext('2d')!
  let live: boolean | null = null

  const draw = () => {
    const cam = sim.getCamera()
    if (live !== cam.online) {
      live = cam.online
      onLive(cam.online)
    }
    if (!cam.online) return

    const c = toLocalM(home, cam.position)
    const mpp = ALT_M / 360 // 화각 약 90°: 화면 가로가 고도의 2배 정도를 덮는다
    const hd = (cam.headingDeg * Math.PI) / 180
    const cos = Math.cos(hd)
    const sin = Math.sin(hd)
    // 월드(동·북, m) → 화면(px). 기체가 향한 방향이 화면 위쪽
    const a = cos / mpp
    const b = -sin / mpp
    const cc = -sin / mpp
    const d = -cos / mpp

    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#5e7d4a'
    ctx.fillRect(0, 0, MOCK_W, MOCK_H)
    ctx.setTransform(a, b, cc, d, MOCK_W / 2 - (a * c.x + cc * c.y), MOCK_H / 2 - (b * c.x + d * c.y))

    const reach = (Math.hypot(MOCK_W, MOCK_H) / 2) * mpp + CELL
    const i0 = Math.floor((c.x - reach) / CELL)
    const i1 = Math.floor((c.x + reach) / CELL)
    const j0 = Math.floor((c.y - reach) / CELL)
    const j1 = Math.floor((c.y + reach) / CELL)
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) drawCell(ctx, i, j)
    }
    drawPad(ctx)

    // AI가 찾은 대상은 그 자리에 남아 있다
    for (const f of sim.getFindings()) if (f.position) drawPerson(ctx, toLocalM(home, f.position), hash(f.ts, 7))

    ctx.setTransform(1, 0, 0, 1, 0, 0)
    drawOsd(ctx, cam.position)
  }

  const timer = window.setInterval(draw, 1000 / FPS)
  draw()
  return () => clearInterval(timer)
}

function drawCell(ctx: CanvasRenderingContext2D, i: number, j: number) {
  const x = i * CELL
  const y = j * CELL
  const isRoadX = i % ROAD_EVERY === 0
  const isRoadY = j % ROAD_EVERY === 0
  if (isRoadX || isRoadY) {
    // 잔디 위에 인도(11 m)와 2차선 도로(8 m)
    ctx.fillStyle = '#62824d'
    ctx.fillRect(x, y, CELL, CELL)
    for (const [width, color] of [
      [11, '#8d8e86'],
      [8, '#55585a'],
    ] as const) {
      ctx.fillStyle = color
      if (isRoadX) ctx.fillRect(x + (CELL - width) / 2, y, width, CELL)
      if (isRoadY) ctx.fillRect(x, y + (CELL - width) / 2, CELL, width)
    }
    ctx.fillStyle = '#d9d4c3'
    if (isRoadX && !isRoadY) for (let k = 0; k < CELL; k += 6) ctx.fillRect(x + CELL / 2 - 0.12, y + k, 0.24, 3)
    if (isRoadY && !isRoadX) for (let k = 0; k < CELL; k += 6) ctx.fillRect(x + k, y + CELL / 2 - 0.12, 3, 0.24)
    return
  }
  const r = hash(i, j)
  if (r < 0.5) {
    // 잔디와 나무
    ctx.fillStyle = r < 0.25 ? '#62824d' : '#58773f'
    ctx.fillRect(x, y, CELL, CELL)
    const trees = Math.floor(hash(i, j, 1) * 5)
    for (let k = 0; k < trees; k++) {
      const tx = x + 3 + hash(i, j, 10 + k) * (CELL - 6)
      const ty = y + 3 + hash(i, j, 20 + k) * (CELL - 6)
      const tr = 1.4 + hash(i, j, 30 + k) * 1.6
      ctx.fillStyle = 'rgba(0,0,0,0.25)'
      ctx.beginPath()
      ctx.arc(tx + 0.6, ty - 0.6, tr, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#3c5a2c'
      ctx.beginPath()
      ctx.arc(tx, ty, tr, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (r < 0.72) {
    // 밭
    const vertical = hash(i, j, 2) > 0.5
    ctx.fillStyle = '#8a8a52'
    ctx.fillRect(x, y, CELL, CELL)
    ctx.fillStyle = '#6f7a42'
    for (let k = 0; k < CELL; k += 2) {
      if (vertical) ctx.fillRect(x + k, y, 1, CELL)
      else ctx.fillRect(x, y + k, CELL, 1)
    }
  } else if (r < 0.9) {
    // 건물 지붕
    ctx.fillStyle = '#6b6f66'
    ctx.fillRect(x, y, CELL, CELL)
    const roof = ['#a65a45', '#8c8f94', '#c2b8a3', '#4f6d8a'][Math.floor(hash(i, j, 3) * 4)]
    ctx.fillStyle = 'rgba(0,0,0,0.3)'
    ctx.fillRect(x + 4, y + 2, CELL - 7, CELL - 7)
    ctx.fillStyle = roof
    ctx.fillRect(x + 3, y + 3, CELL - 7, CELL - 7)
  } else {
    // 주차장
    ctx.fillStyle = '#6a6c6e'
    ctx.fillRect(x, y, CELL, CELL)
    ctx.fillStyle = '#e8e4d8'
    for (let k = 2; k < CELL - 2; k += 2.6) ctx.fillRect(x + k, y + 2, 0.12, 5)
  }
}

// 이륙 지점 착륙 패드
function drawPad(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#2f3133'
  ctx.beginPath()
  ctx.arc(0, 0, 2, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#f2c230'
  ctx.lineWidth = 0.15
  ctx.beginPath()
  ctx.arc(0, 0, 1.7, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = '#f5f5f5'
  ctx.fillRect(-0.7, -0.8, 0.25, 1.6)
  ctx.fillRect(0.45, -0.8, 0.25, 1.6)
  ctx.fillRect(-0.7, -0.12, 1.4, 0.24)
}

// 위에서 내려다본 사람 (빨간 모자)
function drawPerson(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, seed: number) {
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.rotate(seed * Math.PI * 2)
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.beginPath()
  ctx.ellipse(0.25, -0.25, 0.32, 0.24, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#24324a'
  ctx.beginPath()
  ctx.ellipse(0, 0, 0.32, 0.24, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#c9332c'
  ctx.beginPath()
  ctx.arc(0, 0, 0.14, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

// 카메라 OSD (실제 카메라 화면처럼 영상에 박혀 있는 글자)
function drawOsd(ctx: CanvasRenderingContext2D, pos: LatLng) {
  const time = new Date().toISOString().slice(11, 19)
  const text = `MOCK ESP-CAM  ${time}Z  ${pos.lat.toFixed(5)},${pos.lng.toFixed(5)}`
  ctx.font = '600 13px Menlo, monospace'
  ctx.fillStyle = 'rgba(0,0,0,0.45)'
  ctx.fillRect(8, MOCK_H - 30, ctx.measureText(text).width + 12, 22)
  ctx.fillStyle = '#fff'
  ctx.fillText(text, 14, MOCK_H - 14)
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(MOCK_W / 2 - 12, MOCK_H / 2)
  ctx.lineTo(MOCK_W / 2 + 12, MOCK_H / 2)
  ctx.moveTo(MOCK_W / 2, MOCK_H / 2 - 12)
  ctx.lineTo(MOCK_W / 2, MOCK_H / 2 + 12)
  ctx.stroke()
}
