import { useEffect, useRef } from 'react'

// 첫 화면 배경: 울산 장생포 일대 위성 영상(Esri World Imagery)을 천천히 지나가는 장면.
// 기체가 찍은 영상이 아니라 위성 영상이며, 화면에도 그렇게 적는다.

const TILE_SIZE = 256
const START = { lat: 35.5032, lng: 129.3808 }
const SPEED = 3 // 화면 px/s (CSS 픽셀). 범위가 오른쪽에 오래 머물도록 천천히
const DIRECTION = { x: 0.82, y: 0.57 } // 남동쪽 바다로

// 첫 화면 위에 관제 화면과 같은 표식을 그린다: 청록 탐색 범위, 지그재그 비행 경로, 노란 탐지 위치.
// 위치는 위성 영상과 함께 움직이도록 위경도로 정한다 (START 기준 동·북 m)
const AREA_METERS: [number, number][] = [
  [118, 132],
  [212, 166],
  [330, 150],
  [372, 64],
  [338, -46],
  [226, -86],
  [120, -54],
  [86, 40],
]
const PINS = [
  { east: 178, north: 92, score: 87 },
  { east: 296, north: 28, score: 91 },
  { east: 214, north: -40, score: 68 },
]
const SWEEP_METERS = 24 / 0.55 // 비행 줄 간격 (축소 전 기준)
const CYAN = '#22d3ee'
const YELLOW = '#ffd400'

// 범위의 가운데를 START에 맞춘다. 화면 어디에 보일지는 anchor로 정한다
const SHIFT = { east: -172, north: -30 }
const SCALE = 0.75 // 범위 크기

type Position = { lat: number; lng: number }
type CanvasPoint = { x: number; y: number }
type TileEntry = HTMLImageElement | 'loading' | 'error'
type FlyoverProps = {
  className?: string
  onPosition?: (position: Position) => void
  still?: boolean
  overlay?: boolean
  anchor?: CanvasPoint
}

function tileUrl(zoom: number, x: number, y: number) {
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${y}/${x}`
}

function offsetPosition(east: number, north: number): Position {
  const shiftedEast = east * SCALE + SHIFT.east
  const shiftedNorth = north * SCALE + SHIFT.north
  return {
    lat: START.lat + shiftedNorth / 111320,
    lng: START.lng + shiftedEast / (111320 * Math.cos((START.lat * Math.PI) / 180)),
  }
}

function drawOverlay(context: CanvasRenderingContext2D, zoom: number, left: number, top: number, pixelRatio: number, progress: number) {
  function screenPoint(east: number, north: number): CanvasPoint {
    const position = offsetPosition(east, north)
    const point = worldPixels(position.lat, position.lng, zoom)
    return { x: point.x - left, y: point.y - top }
  }

  const polygon = AREA_METERS.map(([east, north]) => screenPoint(east, north))
  context.save()
  context.lineJoin = 'round'
  context.lineCap = 'round'
  // 범위
  context.beginPath()
  for (let index = 0; index < polygon.length; index++) {
    const point = polygon[index]
    if (index === 0) {
      context.moveTo(point.x, point.y)
    } else {
      context.lineTo(point.x, point.y)
    }
  }
  context.closePath()
  context.fillStyle = 'rgba(34, 211, 238, 0.10)'
  context.fill()
  context.strokeStyle = CYAN
  context.lineWidth = 1.6 * pixelRatio
  context.stroke()

  // 비행 경로: 범위 안을 남북으로 훑는 줄. progress(0~1)만큼만 그린다
  context.save()
  context.clip()
  const eastPositions = AREA_METERS.map(([east]) => east)
  const northPositions = AREA_METERS.map(([, north]) => north)
  const minEast = Math.min(...eastPositions)
  const maxEast = Math.max(...eastPositions)
  const minNorth = Math.min(...northPositions)
  const maxNorth = Math.max(...northPositions)
  const laneCount = Math.floor((maxEast - minEast) / SWEEP_METERS)
  const totalLanes = laneCount + 1
  const completedLanes = progress * totalLanes
  context.strokeStyle = 'rgba(255,255,255,0.85)'
  context.lineWidth = 1.2 * pixelRatio
  context.setLineDash([4 * pixelRatio, 4 * pixelRatio])
  context.beginPath()
  let head = screenPoint(minEast + SWEEP_METERS / 2, maxNorth)
  for (let index = 0; index < totalLanes && index < completedLanes; index++) {
    const east = minEast + SWEEP_METERS / 2 + index * SWEEP_METERS
    let fromNorth = maxNorth
    let toNorth = minNorth
    if (index % 2 === 1) {
      fromNorth = minNorth
      toNorth = maxNorth
    }
    const laneProgress = Math.min(1, completedLanes - index)
    const start = screenPoint(east, fromNorth)
    const end = screenPoint(east, fromNorth + (toNorth - fromNorth) * laneProgress)
    if (index === 0) {
      context.moveTo(start.x, start.y)
    } else {
      context.lineTo(start.x, start.y)
    }
    context.lineTo(end.x, end.y)
    head = end
  }
  context.stroke()
  context.restore()
  context.setLineDash([])

  // 드론: 경로 끝이 범위 안일 때만 (범위 밖 이동 구간에는 그리지 않는다)
  const area = new Path2D()
  for (let index = 0; index < polygon.length; index++) {
    const point = polygon[index]
    if (index === 0) {
      area.moveTo(point.x, point.y)
    } else {
      area.lineTo(point.x, point.y)
    }
  }
  area.closePath()
  if (context.isPointInPath(area, head.x, head.y)) {
    context.beginPath()
    context.arc(head.x, head.y, 9 * pixelRatio, 0, Math.PI * 2)
    context.strokeStyle = CYAN
    context.lineWidth = 1.5 * pixelRatio
    context.stroke()
    context.beginPath()
    context.arc(head.x, head.y, 3.5 * pixelRatio, 0, Math.PI * 2)
    context.fillStyle = '#fff'
    context.fill()
  }

  // 탐지 위치와 일치도
  context.font = `500 ${12 * pixelRatio}px 'Inter Variable', 'Pretendard Variable', sans-serif`
  context.textBaseline = 'middle'
  for (const pin of PINS) {
    const point = screenPoint(pin.east, pin.north)
    context.beginPath()
    context.arc(point.x, point.y, 5 * pixelRatio, 0, Math.PI * 2)
    context.fillStyle = YELLOW
    context.fill()
    context.lineWidth = 2 * pixelRatio
    context.strokeStyle = 'rgba(0,0,0,0.55)'
    context.stroke()
    const label = `${pin.score}%`
    const labelWidth = context.measureText(label).width + 10 * pixelRatio
    context.fillStyle = 'rgba(0,0,0,0.7)'
    context.fillRect(point.x + 9 * pixelRatio, point.y - 9 * pixelRatio, labelWidth, 18 * pixelRatio)
    context.fillStyle = YELLOW
    context.fillText(label, point.x + 14 * pixelRatio, point.y)
  }

  // 범위에서 가장 위에 있는 꼭짓점 옆에 이름을 쓴다.
  let topPoint = polygon[0]
  for (const point of polygon) {
    if (point.y < topPoint.y) {
      topPoint = point
    }
  }
  context.fillStyle = CYAN
  context.font = `500 ${12 * pixelRatio}px 'Inter Variable', 'Pretendard Variable', sans-serif`
  context.fillText('탐색 범위', topPoint.x - 4 * pixelRatio, topPoint.y - 14 * pixelRatio)
  context.restore()
}

// 이미 요청한 타일은 다시 받지 않는다. 로딩·실패 상태도 함께 기억한다.
const tileCache = new Map<string, TileEntry>()

function tileImage(zoom: number, x: number, y: number): TileEntry {
  const key = `${zoom}/${x}/${y}`
  const cachedImage = tileCache.get(key)
  if (cachedImage) {
    return cachedImage
  }

  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.decoding = 'async'
  tileCache.set(key, 'loading')
  image.onload = function () {
    tileCache.set(key, image)
  }
  image.onerror = function () {
    tileCache.set(key, 'error')
  }
  image.src = tileUrl(zoom, x, y)
  return 'loading'
}

// 위경도와 위성 타일의 픽셀 좌표를 서로 바꾸는 지도 투영 공식이다.
function worldPixels(lat: number, lng: number, zoom: number): CanvasPoint {
  const worldSize = TILE_SIZE * 2 ** zoom
  const latitudeSine = Math.sin((lat * Math.PI) / 180)
  return {
    x: ((lng + 180) / 360) * worldSize,
    y: (0.5 - Math.log((1 + latitudeSine) / (1 - latitudeSine)) / (4 * Math.PI)) * worldSize,
  }
}

function toLatLng(x: number, y: number, zoom: number): Position {
  const worldSize = TILE_SIZE * 2 ** zoom
  const lng = (x / worldSize) * 360 - 180
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / worldSize))) * 180) / Math.PI
  return { lat, lng }
}

// anchor: 처음 위치(START)를 화면의 어디에 둘지 (0~1 비율). 기본은 한가운데
export function Flyover({ className, onPosition, still = false, overlay = false, anchor = { x: 0.5, y: 0.5 } }: FlyoverProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const positionCallback = useRef(onPosition)
  // 콜백이 바뀌어도 애니메이션은 처음부터 다시 시작하지 않는다.
  useEffect(() => {
    positionCallback.current = onPosition
  }, [onPosition])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches || still
    const pixelRatio = Math.min(2, window.devicePixelRatio || 1)
    // 레티나에서는 한 단계 위 타일을 원래 크기로 그려 흐려지지 않게 한다
    let zoom = 18
    if (pixelRatio > 1.5) {
      zoom = 19
    }
    const origin = worldPixels(START.lat, START.lng, zoom)
    let width = 0
    let height = 0
    let frame = 0
    let visible = true
    let lastFrameTime = performance.now()
    const startTime = lastFrameTime
    let travelled = 0
    let lastReportTime = 0

    const resize = function () {
      width = Math.round(canvas.clientWidth * pixelRatio)
      height = Math.round(canvas.clientHeight * pixelRatio)
      canvas.width = width
      canvas.height = height
    }

    const draw = function (now: number) {
      // 한 프레임이 늦어져도 갑자기 멀리 이동하지 않도록 시간을 제한한다.
      const elapsedSeconds = Math.min(0.1, (now - lastFrameTime) / 1000)
      lastFrameTime = now
      if (!reduceMotion) {
        travelled += SPEED * pixelRatio * elapsedSeconds
      }
      const centerX = origin.x + DIRECTION.x * travelled
      const centerY = origin.y + DIRECTION.y * travelled
      const left = Math.round(centerX - width * anchor.x)
      const top = Math.round(centerY - height * anchor.y)
      context.fillStyle = '#0c1416'
      context.fillRect(0, 0, width, height)
      const firstTileX = Math.floor(left / TILE_SIZE)
      const lastTileX = Math.floor((left + width) / TILE_SIZE)
      const firstTileY = Math.floor(top / TILE_SIZE)
      const lastTileY = Math.floor((top + height) / TILE_SIZE)
      for (let tileX = firstTileX; tileX <= lastTileX; tileX++) {
        for (let tileY = firstTileY; tileY <= lastTileY; tileY++) {
          const image = tileImage(zoom, tileX, tileY)
          if (image instanceof HTMLImageElement) {
            context.drawImage(image, tileX * TILE_SIZE - left, tileY * TILE_SIZE - top)
          }
        }
      }
      // 위성 영상은 채도를 빼고 어둡게 눌러, 위에 그리는 신호색(청록·노랑)만 살아나게 한다
      context.globalCompositeOperation = 'saturation'
      context.fillStyle = 'hsla(0, 0%, 50%, 0.12)'
      context.fillRect(0, 0, width, height)
      context.globalCompositeOperation = 'source-over'
      context.fillStyle = 'rgba(4, 6, 8, 0.18)'
      context.fillRect(0, 0, width, height)
      if (overlay) {
        let progress = 0.6
        if (!reduceMotion) {
          progress = 0.42 + Math.min(0.55, (now - startTime) / 1000 / 90)
        }
        drawOverlay(context, zoom, left, top, pixelRatio, progress)
      }
      // 진행 방향 앞쪽 타일을 미리 받는다
      const aheadX = centerX + DIRECTION.x * (width / 2 + TILE_SIZE)
      const aheadY = centerY + DIRECTION.y * (height / 2 + TILE_SIZE)
      tileImage(zoom, Math.floor(aheadX / TILE_SIZE), Math.floor(aheadY / TILE_SIZE))
      if (now - lastReportTime > 250) {
        lastReportTime = now
        positionCallback.current?.(toLatLng(centerX, centerY, zoom))
      }
      if (!reduceMotion && visible) {
        frame = requestAnimationFrame(draw)
      } else if (reduceMotion) {
        frame = window.setTimeout(() => requestAnimationFrame(draw), 500) as unknown as number
      }
    }

    resize()
    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(canvas)
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      const wasVisible = visible
      visible = entry.isIntersecting
      if (visible && !wasVisible && !reduceMotion) {
        lastFrameTime = performance.now()
        frame = requestAnimationFrame(draw)
      }
    })
    visibilityObserver.observe(canvas)
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(frame)
      resizeObserver.disconnect()
      visibilityObserver.disconnect()
    }
  }, [still, overlay, anchor.x, anchor.y])

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />
}
