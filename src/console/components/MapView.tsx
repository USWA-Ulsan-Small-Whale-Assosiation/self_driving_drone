import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Check, Eraser, Keyboard, LassoSelect, Layers, LocateFixed, MapPin, Minus, Plus, Scan, Undo2, VectorSquare, X, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CircleMarker, MapContainer, Marker, Polygon, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import { useMediaQuery } from '../hooks/useMediaQuery'
import type { DrawMode, MapLayer, MapViewProps } from '../lib/contract'
import { bearingDeg } from '../lib/geo'
import { formatArea, formatTime } from '../lib/labels'
import { polygonAreaM2, simplify } from '../lib/polygon'
import { POINT_MODE_KEYS, shortcutKey, type ShortcutId } from '../lib/shortcuts'
import { findingPin, type LatLng } from '../types'

// 이보다 작은 범위는 손이 미끄러진 것으로 보고 버린다
const MIN_AREA_M2 = 100
// 손으로 그린 선을 이 픽셀 오차 안에서 단순하게 만든다
const SIMPLIFY_PX = 3

// 발견 위치 핀: 물방울 모양이고 뾰족한 끝이 그 지점을 가리킨다 (기체 표시와 같은 자리여도 위로 솟아 가려지지 않는다).
// 핀은 26–30px로 보이지만 누르는 자리는 44px (손가락 크기). 남는 자리는 투명하다
function findingIcon(ordinal: number, selected: boolean) {
  let pinClassName = 'pin pin-number pin-drop'
  if (selected) {
    pinClassName += ' is-selected'
  }
  return L.divIcon({
    className: 'map-icon',
    html: `<div class="${pinClassName}" aria-hidden="true"><span>${ordinal}</span></div>`,
    iconSize: [44, 44],
    iconAnchor: [22, 44],
  })
}

// 배경 지도 출처. 지도 아래 정보 줄 오른쪽에 짧게, 전체 문구는 툴팁과 낭독기로
const ATTRIBUTION: Record<MapLayer, { short: string; full: string; href: string }> = {
  satellite: {
    short: '© Esri, Maxar',
    full: 'Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community · 지도 표시 Leaflet',
    href: 'https://www.esri.com/en-us/legal/terms/full-master-agreement',
  },
  street: {
    short: '© OpenStreetMap',
    full: '© OpenStreetMap contributors · 지도 표시 Leaflet',
    href: 'https://www.openstreetmap.org/copyright',
  },
}
function droneIcon(heading: number, known: boolean, flying: boolean) {
  let arrow = `<circle cx="22" cy="22" r="6" class="drone-arrow"/>`
  let rotation = 0
  if (known) {
    arrow = `<path d="M22 8.5 31 33 22 27.5 13 33Z" class="drone-arrow"/>`
    rotation = heading
  }
  let markerClassName = 'drone-marker'
  if (flying) {
    markerClassName += ' is-flying'
  }
  return L.divIcon({
    className: 'map-icon',
    html: `<div class="${markerClassName}" style="transform:rotate(${rotation}deg)"><svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true"><circle cx="22" cy="22" r="17" class="drone-halo"/>${arrow}</svg></div>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  })
}

// Leaflet 축척을 그대로 쓰되, 숫자를 막대 왼쪽에 따로 적는다 (data-label → CSS)
const MetricScale = L.Control.Scale.extend({
  _updateScale(this: { options: L.Control.ScaleOptions }, scale: HTMLElement, text: string, ratio: number) {
    scale.style.width = `${Math.round((this.options.maxWidth ?? 100) * ratio)}px`
    const box = scale.parentElement
    if (!box) return
    box.dataset.label = text
    box.setAttribute('aria-label', `축척 ${text}`)
  },
}) as new (options: L.Control.ScaleOptions) => L.Control.Scale

function MapEvents({ onDrag }: { onDrag: () => void }) {
  useMapEvents({ dragstart: onDrag })
  return null
}

type DrawingMode = 'drag' | 'points'
type DrawingState = {
  request: number
  locked: boolean
  active: boolean
  mode: DrawingMode
  points: LatLng[]
}

function isTextEntry(target: EventTarget | null) {
  return target instanceof HTMLElement && Boolean(target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'))
}

function useDrawingLock(map: L.Map) {
  useEffect(() => {
    const el = map.getContainer()
    // 원래 꺼져 있던 조작을 그리기가 끝날 때 켜지 않는다.
    const mapHandlers = [map.dragging, map.doubleClickZoom, map.boxZoom, map.scrollWheelZoom, map.touchZoom, map.keyboard, map.tapHold]
    const savedHandlers: { handler: L.Handler; enabled: boolean }[] = []
    for (const handler of mapHandlers) {
      if (handler) {
        savedHandlers.push({ handler, enabled: handler.enabled() })
      }
    }
    for (const saved of savedHandlers) {
      saved.handler.disable()
    }
    map.stop()
    el.classList.add('lassoing')
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      event.stopPropagation()
    }
    el.addEventListener('wheel', wheel, { capture: true, passive: false })
    return () => {
      el.removeEventListener('wheel', wheel, true)
      el.classList.remove('lassoing')
      for (const saved of savedHandlers) {
        if (saved.enabled) {
          saved.handler.enable()
        }
      }
    }
  }, [map])
}

// 지도 위를 누른 채로 끌어 탐색 범위(다각형)를 그린다. 마우스·터치·펜 모두 된다
function LassoLayer({ onDone, onCancel }: { onDone: (area: LatLng[] | null) => void; onCancel: () => void }) {
  const map = useMap()
  useDrawingLock(map)
  const [path, setPath] = useState<LatLng[]>([])
  const onDoneRef = useRef(onDone)
  const onCancelRef = useRef(onCancel)
  useEffect(() => {
    onDoneRef.current = onDone
    onCancelRef.current = onCancel
  }, [onDone, onCancel])

  useEffect(() => {
    const container = map.getContainer()

    let screenPoints: L.Point[] = []
    let activePointerId: number | null = null
    let finished = false

    function release() {
      const id = activePointerId
      activePointerId = null
      if (id !== null && container.hasPointerCapture(id)) container.releasePointerCapture(id)
    }
    function discard() {
      if (finished) return
      finished = true
      release()
      screenPoints = []
      setPath([])
      onCancelRef.current()
    }
    function block(event: Event) {
      event.preventDefault()
      event.stopPropagation()
    }
    function handlePointerDown(event: PointerEvent) {
      block(event)
      if (finished || activePointerId !== null || (event.pointerType === 'mouse' && event.button !== 0)) return
      activePointerId = event.pointerId
      // 지도 밖으로 끌고 나가도 계속 그리도록 포인터를 붙잡는다.
      try {
        container.setPointerCapture(event.pointerId)
      } catch {
        // 캡처를 지원하지 않아도 지도 안에서는 그릴 수 있다.
      }
      screenPoints = [map.mouseEventToContainerPoint(event)]
      setPath([])
    }
    function handlePointerMove(event: PointerEvent) {
      if (event.pointerId !== activePointerId) return
      block(event)
      const point = map.mouseEventToContainerPoint(event)
      if (point.distanceTo(screenPoints[screenPoints.length - 1]) < 3) return
      screenPoints.push(point)
      setPath(screenPoints.map((point) => toLatLng(map, point)))
    }
    function handlePointerUp(event: PointerEvent) {
      if (event.pointerId !== activePointerId || finished) return
      block(event)
      const finalPoint = map.mouseEventToContainerPoint(event)
      if (finalPoint.distanceTo(screenPoints[screenPoints.length - 1]) > 0) screenPoints.push(finalPoint)
      finished = true
      release()
      const areaPoints = simplify(screenPoints, SIMPLIFY_PX).map((point) => toLatLng(map, point))
      // 다각형은 닫힌 것으로 보므로 겹치는 끝점은 뺀다.
      if (areaPoints.length > 3) {
        const firstPoint = map.latLngToContainerPoint(areaPoints[0])
        const lastPoint = map.latLngToContainerPoint(areaPoints[areaPoints.length - 1])
        if (firstPoint.distanceTo(lastPoint) < SIMPLIFY_PX * 2) {
          areaPoints.pop()
        }
      }
      setPath([])
      if (areaPoints.length >= 3 && polygonAreaM2(areaPoints) >= MIN_AREA_M2) {
        onDoneRef.current(areaPoints)
      } else {
        onDoneRef.current(null)
      }
    }
    function handleInterrupted(event: PointerEvent) {
      if (event.pointerId === activePointerId) discard()
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isTextEntry(event.target)) {
        event.preventDefault()
        discard()
      }
    }
    function handleHidden() {
      if (document.hidden) discard()
    }

    container.addEventListener('pointerdown', handlePointerDown, true)
    container.addEventListener('pointermove', handlePointerMove, true)
    container.addEventListener('pointerup', handlePointerUp, true)
    container.addEventListener('pointercancel', handleInterrupted, true)
    container.addEventListener('lostpointercapture', handleInterrupted)
    container.addEventListener('click', block, true)
    container.addEventListener('dblclick', block, true)
    container.addEventListener('contextmenu', block, true)
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('blur', discard)
    document.addEventListener('visibilitychange', handleHidden)
    return () => {
      finished = true
      release()
      container.removeEventListener('pointerdown', handlePointerDown, true)
      container.removeEventListener('pointermove', handlePointerMove, true)
      container.removeEventListener('pointerup', handlePointerUp, true)
      container.removeEventListener('pointercancel', handleInterrupted, true)
      container.removeEventListener('lostpointercapture', handleInterrupted)
      container.removeEventListener('click', block, true)
      container.removeEventListener('dblclick', block, true)
      container.removeEventListener('contextmenu', block, true)
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('blur', discard)
      document.removeEventListener('visibilitychange', handleHidden)
    }
  }, [map])

  if (path.length <= 1) {
    return null
  }
  return <Polyline positions={path} pathOptions={{ className: 'lasso-path', weight: 2 }} interactive={false} />
}

function PointLayer({ points, onAdd, onUndo, onSave, onCancel }: {
  points: LatLng[]
  onAdd: (point: LatLng) => void
  onUndo: () => void
  onSave: () => void
  onCancel: () => void
}) {
  const map = useMap()
  useDrawingLock(map)
  const [cursor, setCursor] = useState(() => toLatLng(map, map.getSize().divideBy(2)))
  const cursorRef = useRef(cursor)
  const actions = useRef({ onAdd, onUndo, onSave, onCancel })
  useEffect(() => {
    actions.current = { onAdd, onUndo, onSave, onCancel }
  }, [onAdd, onUndo, onSave, onCancel])

  useEffect(() => {
    const el = map.getContainer()
    const oldLabel = el.getAttribute('aria-label')
    el.setAttribute('aria-label', '탐색 범위 지점 선택. 방향키로 위치 이동, Space로 지점 추가, Enter로 저장, Backspace로 되돌리기, Escape로 취소')
    el.focus({ preventScroll: true })
    function updateCursor(point: LatLng) {
      cursorRef.current = point
      setCursor(point)
    }
    function click(event: MouseEvent) {
      event.preventDefault()
      event.stopPropagation()
      const point = toLatLng(map, map.mouseEventToContainerPoint(event))
      updateCursor(point)
      actions.current.onAdd(point)
      el.focus({ preventScroll: true })
    }
    const move = (event: PointerEvent) => updateCursor(toLatLng(map, map.mouseEventToContainerPoint(event)))
    function block(event: Event) {
      event.preventDefault()
      event.stopPropagation()
    }
    function key(event: KeyboardEvent) {
      if (isTextEntry(event.target) || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === 'Escape') {
        event.preventDefault()
        actions.current.onCancel()
        return
      }
      if (event.key === 'Backspace') {
        event.preventDefault()
        actions.current.onUndo()
        return
      }
      // Enter를 누른 버튼은 원래 동작을 유지한다.
      const onButton = event.target instanceof HTMLElement && event.target.closest('button, a, [role="button"]')
      if (event.key === 'Enter' && !onButton) {
        event.preventDefault()
        actions.current.onSave()
        return
      }
      if (event.target !== el && !(event.target instanceof Node && el.contains(event.target))) return
      if (event.key === ' ' || event.code === 'Space') {
        event.preventDefault()
        actions.current.onAdd(cursorRef.current)
        return
      }
      let step = 10
      if (event.shiftKey) {
        step = 40
      }
      let horizontalStep = 0
      let verticalStep = 0
      if (event.key === 'ArrowLeft') {
        horizontalStep = -step
      } else if (event.key === 'ArrowRight') {
        horizontalStep = step
      } else if (event.key === 'ArrowUp') {
        verticalStep = -step
      } else if (event.key === 'ArrowDown') {
        verticalStep = step
      } else {
        return
      }
      event.preventDefault()
      const currentPoint = map.latLngToContainerPoint(cursorRef.current)
      const size = map.getSize()
      // 커서는 지도 바깥으로 나가지 않게 한다.
      const nextX = Math.max(0, Math.min(size.x, currentPoint.x + horizontalStep))
      const nextY = Math.max(0, Math.min(size.y, currentPoint.y + verticalStep))
      updateCursor(toLatLng(map, L.point(nextX, nextY)))
    }
    function hidden() {
      if (document.hidden) actions.current.onCancel()
    }
    const blur = () => actions.current.onCancel()
    el.addEventListener('click', click, true)
    el.addEventListener('pointermove', move)
    el.addEventListener('dblclick', block, true)
    el.addEventListener('contextmenu', block, true)
    window.addEventListener('keydown', key)
    window.addEventListener('blur', blur)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      el.removeEventListener('click', click, true)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('dblclick', block, true)
      el.removeEventListener('contextmenu', block, true)
      window.removeEventListener('keydown', key)
      window.removeEventListener('blur', blur)
      document.removeEventListener('visibilitychange', hidden)
      if (oldLabel === null) el.removeAttribute('aria-label')
      else el.setAttribute('aria-label', oldLabel)
    }
  }, [map])

  let draftShape = null
  if (points.length >= 3) {
    draftShape = <Polygon positions={points} pathOptions={{ className: 'area area-draft point-draft-area', weight: 2 }} interactive={false} />
  } else if (points.length > 1) {
    draftShape = <Polyline positions={points} pathOptions={{ className: 'lasso-path', weight: 2 }} interactive={false} />
  }

  return <>
    {draftShape}
    {points.length > 0 && <Polyline positions={[points[points.length - 1], cursor]} pathOptions={{ className: 'lasso-path', weight: 1, dashArray: '4 5' }} interactive={false} />}
    {points.map((point, index) => (
      <CircleMarker key={index} center={point} radius={4} pathOptions={{ className: 'point-draft-vertex', weight: 2, fillOpacity: 1 }} interactive={false}>
        <Tooltip permanent direction="top" offset={[0, -5]} className="point-draft-label">{index + 1}</Tooltip>
      </CircleMarker>
    ))}
    <CircleMarker center={cursor} radius={8} pathOptions={{ className: 'point-draft-cursor', weight: 2, fillOpacity: 0, dashArray: '3 3' }} interactive={false} />
  </>
}

// 배치를 바꾸면 지도 창 크기가 바뀌는데, Leaflet은 크기를 기억해 두고 쓴다.
// 이동하기 전에 크기를 다시 읽고, 창이 숨겨져 있으면(0×0) false를 돌려준다.
function measure(map: L.Map) {
  map.invalidateSize({ pan: false, animate: false })
  const size = map.getSize()
  return size.x > 0 && size.y > 0
}

function toLatLng(map: L.Map, p: L.Point): LatLng {
  const ll = map.containerPointToLatLng(p)
  return { lat: ll.lat, lng: ll.lng }
}

// 범위 맞춤 여백: 오른쪽 도구 줄과 아래 정보 줄에 범위가 가리지 않게 한다.
// 좁은 화면: 위 보기 탭(52px), 한쪽 가장자리의 44px 도구 묶음(8 + 44 + 8), 아래 정보 줄(24px)을 비운다
function fitPadding(compact: boolean): L.FitBoundsOptions {
  if (compact) {
    return { paddingTopLeft: [60, 60], paddingBottomRight: [60, 40] }
  }
  return { paddingTopLeft: [40, 40], paddingBottomRight: [72, 48] }
}

export function MapView({
  center,
  devicePos,
  headingDeg,
  flying,
  track,
  area,
  areaLocked,
  onAreaChange,
  findings,
  selectedFindingId,
  onSelectFinding,
  follow,
  onFollowChange,
  layer,
  onLayerChange,
  drawRequest,
  fitRequest,
  locateRequest,
  onDrawingChange,
  slot,
  compact,
}: MapViewProps) {
  const [map, setMap] = useState<L.Map | null>(null)
  const [drawState, setDrawState] = useState<DrawingState>({
    request: drawRequest,
    locked: areaLocked,
    active: drawRequest !== 0 && !areaLocked,
    mode: 'drag',
    points: [],
  })
  // 요청은 한 번만 소비하며, 잠긴 동안 들어온 요청은 나중에 다시 실행하지 않는다.
  if (drawState.request !== drawRequest || drawState.locked !== areaLocked) {
    const requested = drawRequest !== 0 && drawRequest !== drawState.request
    let nextMode = drawState.mode
    let nextPoints = drawState.points
    if (requested) {
      nextMode = 'drag'
    }
    if (requested || areaLocked) {
      nextPoints = []
    }
    setDrawState({
      request: drawRequest,
      locked: areaLocked,
      active: !areaLocked && (requested || drawState.active),
      mode: nextMode,
      points: nextPoints,
    })
  }
  // 작은 창(pip)·숨김 칸에서는 도구도 키보드도 쓰지 않는다. 그리던 중이면 그리기를 끝낸다 (화면에서 사라진 것과 같다)
  const chrome = slot === 'main' || slot === 'secondary'
  if (!chrome && drawState.active) {
    setDrawState({ ...drawState, active: false, mode: 'drag', points: [] })
  }
  function setDrawing(active: boolean) {
    setDrawState({ request: drawRequest, locked: areaLocked, active, mode: 'drag', points: [] })
  }
  const [hint, setHint] = useState<string | null>(null)
  // 손가락으로 쓰는 기기에는 마우스·키보드 안내 대신 터치 안내를 보여 준다
  const touch = useMediaQuery('(pointer: coarse)')
  const [viewport, setViewport] = useState({ center, zoom: 17 })
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [scaleSlot, setScaleSlot] = useState<HTMLSpanElement | null>(null)
  const lastLocated = useRef<{ map: L.Map; target: string } | null>(null)
  const handledFit = useRef(fitRequest)
  const initialAreaFitted = useRef(false)
  const initialDeviceCentered = useRef(false)
  // 좁은 화면은 그리는 동안 지도를 키웠다가(shell.css) 저장하면 되돌린다. 그때 새 범위가 보기 탭·정보 줄 밑에 숨지 않게 다시 맞춘다
  const fitAfterSave = useRef(false)
  const lassoOn = drawState.active && !areaLocked
  const pointMode = lassoOn && drawState.mode === 'points'
  const pointsAreaM2 = polygonAreaM2(drawState.points)
  let drawMode: DrawMode = 'off'
  if (lassoOn) {
    drawMode = drawState.mode
  }

  useEffect(() => {
    onDrawingChange(drawMode)
  }, [drawMode, onDrawingChange])

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    if (!map) return
    const update = () => setViewport({ center: toLatLng(map, map.getSize().divideBy(2)), zoom: map.getZoom() })
    update()
    map.on('moveend zoomend', update)
    let frame = 0
    // 숨겨진 동안(0×0)은 크기를 갱신하지 않고, 크기가 바뀌어도 보던 곳을 가운데에 둔다
    const observer = new ResizeObserver((entries) => {
      const box = entries[entries.length - 1]?.contentRect
      if (!box || box.width === 0 || box.height === 0) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => map.invalidateSize({ animate: false, debounceMoveend: true }))
    })
    observer.observe(map.getContainer())
    return () => {
      map.off('moveend zoomend', update)
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [map])

  // 실제 Leaflet 축척(미터만)을 아래 정보 줄 안에 둔다
  useEffect(() => {
    if (!map || !scaleSlot) return
    const control = new MetricScale({ metric: true, imperial: false, maxWidth: 80 })
    control.addTo(map)
    const box = control.getContainer()
    if (box) {
      box.setAttribute('role', 'img')
      scaleSlot.appendChild(box)
    }
    return () => {
      control.remove()
    }
  }, [map, scaleSlot])

  useEffect(() => {
    if (!lassoOn) return
    map?.stop()
    onFollowChange(false)
  }, [lassoOn, map, onFollowChange])

  function beginDrawing(mode: DrawingMode = 'drag') {
    map?.stop()
    onFollowChange(false)
    setHint(null)
    setDrawState({ request: drawRequest, locked: areaLocked, active: true, mode, points: [] })
  }
  function cancelDrawing() {
    setDrawing(false)
    setHint('범위 그리기를 취소했습니다.')
  }

  function chooseDrawMode(mode: DrawingMode) {
    if (drawState.mode === mode) return
    setHint(null)
    setDrawState((current) => ({ ...current, mode, points: [] }))
  }
  function addPoint(point: LatLng) {
    setHint(null)
    setDrawState((current) => {
      const last = current.points[current.points.length - 1]
      if (map && last) {
        const previousPoint = map.latLngToContainerPoint(last)
        const nextPoint = map.latLngToContainerPoint(point)
        if (previousPoint.distanceTo(nextPoint) < SIMPLIFY_PX) {
          return current
        }
      }
      return { ...current, points: [...current.points, point] }
    })
  }
  function undoPoint() {
    setHint(null)
    setDrawState((current) => ({ ...current, points: current.points.slice(0, -1) }))
  }
  function savePoints() {
    if (drawState.points.length < 3) {
      setHint('지점을 3개 이상 선택해 주세요.')
      return
    }
    if (pointsAreaM2 < MIN_AREA_M2) {
      setHint('범위가 너무 작습니다. 100 m² 이상으로 지정해 주세요.')
      return
    }
    onAreaChange(drawState.points)
    fitAfterSave.current = compact
    setHint(null)
    setDrawing(false)
  }

  // 기체가 방위를 보내지 않으므로 지나온 길로 진행 방향을 정한다
  let previousPosition: LatLng | null = null
  if (track.length > 1) {
    previousPosition = track[track.length - 2]
  }
  const headingKnown = typeof headingDeg === 'number' || Boolean(previousPosition && devicePos)
  let heading = 0
  if (typeof headingDeg === 'number') {
    heading = headingDeg
  } else if (previousPosition && devicePos) {
    heading = Math.round(bearingDeg(previousPosition, devicePos) / 5) * 5
  }
  const icon = useMemo(() => droneIcon(heading, headingKnown, flying), [heading, headingKnown, flying])
  // 정렬·필터된 결과 목록과 무관하게 원래 findings 순서의 번호를 쓴다.
  // 아이콘을 매번 새로 만들면 Leaflet 표식도 불필요하게 갱신되므로 useMemo를 유지한다.
  const findingMarkers = useMemo(() => {
    return findings.map((finding, index) => {
      const ordinal = index + 1
      return {
        finding,
        ordinal,
        icon: findingIcon(ordinal, finding.id === selectedFindingId),
      }
    })
  }, [findings, selectedFindingId])

  const lat = devicePos?.lat
  const lng = devicePos?.lng
  useEffect(() => {
    if (!map || !follow || lassoOn || lat === undefined || lng === undefined) return
    if (measure(map)) map.panTo([lat, lng], { animate: !reducedMotion })
  }, [map, follow, lassoOn, lat, lng, reducedMotion])

  // 기체 위치를 처음 받으면 지도를 한 번 그곳으로 옮긴다(시작 중심은 설정값일 뿐이다). 저장된 범위가 있으면 범위 맞춤이 우선이다.
  const hasArea = Boolean(area && area.length >= 3)
  useEffect(() => {
    if (!map || initialDeviceCentered.current || lat === undefined || lng === undefined || lassoOn) return
    initialDeviceCentered.current = true
    if (!hasArea && measure(map)) map.setView([lat, lng], map.getZoom(), { animate: false })
  }, [map, lat, lng, lassoOn, hasArea])

  // 처음 받은 저장 범위는 현재 지도 칸에 한 번만 맞춘다. 이후 조회·이동·배치 변경은 사용자의 보기를 유지한다.
  useEffect(() => {
    // PIP는 범위 맞춤 여백보다 작을 수 있으므로, 처음 큰 지도로 꺼냈을 때 맞춤을 소비한다.
    if ((slot !== 'main' && slot !== 'secondary') || !map || initialAreaFitted.current || !area || area.length < 3 || lassoOn) return
    // 기체 위치 버튼으로 들어온 경우 사용자의 추적 선택을 우선한다.
    if (follow) {
      initialAreaFitted.current = true
      return
    }
    const bounds = L.latLngBounds(area.map((point) => [point.lat, point.lng]))
    const fitInitialArea = () => {
      if (!measure(map)) return false
      if (initialAreaFitted.current) return true
      initialAreaFitted.current = true
      map.stop()
      onFollowChange(false)
      map.fitBounds(bounds, { ...fitPadding(compact), animate: false })
      return true
    }
    if (fitInitialArea()) return
    const retry = () => {
      if (fitInitialArea()) map.off('resize', retry)
    }
    map.on('resize', retry)
    return () => { map.off('resize', retry) }
  }, [map, area, lassoOn, onFollowChange, compact, slot, follow])

  const selected = findings.find((f) => f.id === selectedFindingId)
  const selPin = selected ? findingPin(selected) : null
  const selLat = selPin?.lat
  const selLng = selPin?.lng
  useEffect(() => {
    if (!map || lassoOn || selLat === undefined || selLng === undefined) return
    const target = `${selectedFindingId}:${selLat}:${selLng}:${locateRequest}`
    // 그리기 종료나 부모 재렌더링만으로 이전 결과에 다시 이동하지 않는다.
    if (lastLocated.current?.map === map && lastLocated.current.target === target) return
    onFollowChange(false)
    const go = () => {
      // 지도가 막 화면에 나온 경우에도 새 크기로 가운데를 계산한다. 아직 숨겨져 있으면 크기가 생길 때까지 기다린다
      if (!measure(map)) return false
      lastLocated.current = { map, target }
      map.flyTo([selLat, selLng], Math.max(map.getZoom(), 18), { animate: !reducedMotion, duration: 0.6 })
      return true
    }
    if (go()) return
    const retry = () => {
      if (go()) map.off('resize', retry)
    }
    map.on('resize', retry)
    return () => {
      map.off('resize', retry)
    }
  }, [map, selectedFindingId, selLat, selLng, onFollowChange, locateRequest, reducedMotion, lassoOn])

  // F 키·도구 막대의 범위 맞춤. 요청마다 한 번, 지도가 화면에 나와 크기가 생긴 뒤에 맞춘다
  useEffect(() => {
    if (!map || fitRequest === handledFit.current) return
    if (!area || lassoOn) {
      handledFit.current = fitRequest
      return
    }
    const bounds = L.latLngBounds(area.map((p) => [p.lat, p.lng]))
    const go = () => {
      if (!measure(map)) return false
      handledFit.current = fitRequest
      onFollowChange(false)
      map.flyToBounds(bounds, { ...fitPadding(compact), animate: !reducedMotion, duration: 0.6 })
      return true
    }
    if (go()) return
    const retry = () => {
      if (go()) map.off('resize', retry)
    }
    map.on('resize', retry)
    return () => {
      map.off('resize', retry)
    }
  }, [map, fitRequest, area, lassoOn, onFollowChange, reducedMotion, compact])

  // 저장 직후(좁은 화면): 칸이 원래 크기로 돌아온 다음 프레임에 크기를 다시 읽고 새 범위를 맞춘다. 그리기 규칙과는 상관없는 화면 맞춤이다
  useEffect(() => {
    if (!map || lassoOn || !area || !fitAfterSave.current) return
    fitAfterSave.current = false
    const bounds = L.latLngBounds(area.map((p) => [p.lat, p.lng]))
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (measure(map)) map.fitBounds(bounds, { ...fitPadding(true), animate: !reducedMotion })
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [map, lassoOn, area, reducedMotion])

  useEffect(() => {
    if (!hint) return
    const id = setTimeout(() => setHint(null), 3000)
    return () => clearTimeout(id)
  }, [hint])

  function fitArea() {
    if (!map || !area || !measure(map)) return
    onFollowChange(false)
    map.flyToBounds(L.latLngBounds(area.map((p) => [p.lat, p.lng])), { ...fitPadding(compact), animate: !reducedMotion, duration: 0.6 })
  }

  // 결과 위치: 고른 탐지 결과가 있으면 그곳으로, 없으면 위치가 있는 탐지 결과를 모두 보이게 한다
  const located: LatLng[] = []
  for (const finding of findings) {
    const pin = findingPin(finding)
    if (pin) {
      located.push(pin)
    }
  }
  const canShowResults = selLat !== undefined || located.length > 0
  function showResults() {
    if (!map || lassoOn || !measure(map)) return
    onFollowChange(false)
    if (selLat !== undefined && selLng !== undefined) {
      map.flyTo([selLat, selLng], Math.max(map.getZoom(), 18), { animate: !reducedMotion, duration: 0.6 })
      return
    }
    if (located.length === 0) return
    const bounds = L.latLngBounds(located.map((p) => [p.lat, p.lng]))
    map.flyToBounds(bounds, { ...fitPadding(compact), maxZoom: 18, animate: !reducedMotion, duration: 0.6 })
  }

  function zoomBy(amount: number) {
    if (!map || lassoOn) return
    onFollowChange(false)
    map.stop()
    map.setZoom(Math.round(map.getZoom()) + amount, { animate: !reducedMotion })
  }

  let mapState = 'idle'
  let mapStatus = '범위 지정 대기'
  if (lassoOn) {
    mapState = 'drawing'
    mapStatus = '범위 지정 중'
  } else if (areaLocked) {
    mapState = 'active'
    mapStatus = '탐색 범위 잠김'
  } else if (area) {
    mapState = 'ready'
    mapStatus = '범위 지정됨'
  }
  let areaText = null
  if (area && !lassoOn) {
    areaText = formatArea(polygonAreaM2(area))
  }
  const canZoomIn = Boolean(map) && !lassoOn && viewport.zoom < 19
  const canZoomOut = Boolean(map) && !lassoOn && viewport.zoom > (map?.getMinZoom() ?? 0)
  // 다음 배경 + 조사: '일반 지도로' / '위성 사진으로'
  const nextLayer = layer === 'satellite' ? '일반 지도로' : '위성 사진으로'
  const pointCount = (
    <>
      <b>{drawState.points.length}</b>개 지점
      {drawState.points.length >= 3 && <span className="map-points-area"> · {formatArea(pointsAreaM2)}</span>}
    </>
  )

  let drawNote = '지도 위를 누른 채로 끌어 둘러쌉니다'
  let pointNote = '경계를 차례로 찍어 범위를 만듭니다'
  if (areaLocked) {
    drawNote = '탐색 중에는 범위를 바꿀 수 없습니다'
    pointNote = '탐색 중에는 범위를 바꿀 수 없습니다'
  } else {
    if (lassoOn && !pointMode) {
      drawNote = '누르면 그리기를 취소합니다'
    }
    if (pointMode) {
      pointNote = '누르면 그리기를 취소합니다'
    }
  }

  function handleDrawTool() {
    if (!lassoOn) {
      beginDrawing('drag')
    } else if (pointMode) {
      chooseDrawMode('drag')
    } else {
      cancelDrawing()
    }
  }

  function handlePointTool() {
    if (!lassoOn) {
      beginDrawing('points')
    } else if (pointMode) {
      cancelDrawing()
    } else {
      chooseDrawMode('points')
    }
  }

  function handleCompactDrawTool() {
    if (lassoOn) {
      cancelDrawing()
    } else {
      beginDrawing('drag')
    }
  }

  const drawTool: Tool = {
    label: area ? '범위 다시 그리기' : '범위 그리기',
    Icon: LassoSelect,
    mode: true,
    shortcut: 'draw',
    pressed: lassoOn && !pointMode,
    disabled: areaLocked,
    note: drawNote,
    onClick: handleDrawTool,
  }
  const pointTool: Tool = {
    label: '지점 선택',
    Icon: VectorSquare,
    mode: true,
    pressed: pointMode,
    disabled: areaLocked,
    note: pointNote,
    onClick: handlePointTool,
  }
  const fitTool: Tool = {
    label: '범위 맞춤',
    Icon: Scan,
    shortcut: 'fit',
    disabled: !area || lassoOn,
    note: area ? undefined : '범위를 먼저 그리세요',
    onClick: fitArea,
  }
  const clearTool: Tool = {
    label: '범위 지우기',
    Icon: Eraser,
    disabled: !area || areaLocked || lassoOn,
    note: areaLocked && area ? '탐색 중에는 범위를 바꿀 수 없습니다' : undefined,
    onClick: () => onAreaChange(null),
  }
  let followNote: string | undefined
  if (lassoOn) {
    followNote = '범위 그리기를 마친 뒤 기체를 따라갈 수 있습니다'
  } else if (!devicePos) {
    followNote = '기체 위치를 받으면 쓸 수 있습니다'
  }
  const followTool: Tool = {
    label: '기체 따라가기',
    Icon: LocateFixed,
    shortcut: 'follow',
    pressed: follow && Boolean(devicePos),
    disabled: !devicePos || lassoOn,
    note: followNote,
    onClick: () => onFollowChange(!follow),
  }
  let resultNote = '위치가 있는 탐지 결과가 아직 없습니다'
  if (selLat !== undefined) {
    resultNote = '고른 탐지 결과로 이동'
  } else if (located.length > 0) {
    resultNote = '탐지 위치를 모두 보기'
  }
  const resultTool: Tool = {
    label: '결과 위치',
    Icon: MapPin,
    disabled: !canShowResults || lassoOn,
    note: resultNote,
    onClick: showResults,
  }
  const layerTool: Tool = {
    label: `${nextLayer} 바꾸기`,
    Icon: Layers,
    note: `지금 ${layer === 'satellite' ? '위성 사진' : '일반 지도'}`,
    onClick: () => onLayerChange(layer === 'satellite' ? 'street' : 'satellite'),
  }
  const zoomInTool: Tool = {
    label: '지도 확대',
    Icon: Plus,
    disabled: !canZoomIn,
    onClick: () => zoomBy(1),
    className: 'map-zoom',
  }
  const zoomOutTool: Tool = {
    label: '지도 축소',
    Icon: Minus,
    disabled: !canZoomOut,
    onClick: () => zoomBy(-1),
    className: 'map-zoom',
  }
  const attribution = ATTRIBUTION[layer]
  let drawHint = '누른 채로 끌어 범위를 둘러싸세요. 손을 떼면 완료 · Esc 취소'
  if (pointMode) {
    if (hint !== null) {
      drawHint = hint
    } else if (touch) {
      drawHint = '지도를 눌러 지점을 찍고 범위 저장을 누르세요 (3개 이상)'
    } else {
      drawHint = '지점을 차례로 클릭 · 방향키 이동 / Space 추가 · Enter 저장 · Esc 취소'
    }
  } else if (touch) {
    drawHint = '손가락으로 범위를 둘러싸세요 · ✕로 취소'
  }

  function finishLasso(nextArea: LatLng[] | null) {
    setDrawing(false)
    if (nextArea) {
      setHint(null)
      onAreaChange(nextArea)
      fitAfterSave.current = compact
    } else {
      setHint('범위가 너무 작습니다. 더 크게 그려 주세요.')
    }
  }

  return (
    <div className="map-wrap" data-slot={slot} data-layer={layer} data-compact={compact || undefined} data-drawing={lassoOn ? drawState.mode : undefined} inert={!chrome}>
      <MapContainer ref={setMap} center={[center.lat, center.lng]} zoom={17} maxZoom={19} zoomControl={false} attributionControl={false} className="map">
        {/* 출처는 Leaflet 출처 줄 대신 아래 정보 줄에 직접 적는다 (ATTRIBUTION) */}
        {layer === 'satellite' ? (
          <TileLayer
            key="satellite"
            className="tiles-satellite"
            attribution="Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            maxNativeZoom={19}
            maxZoom={19}
          />
        ) : (
          <TileLayer
            key="street"
            className="tiles-street"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
          />
        )}
        <MapEvents onDrag={() => onFollowChange(false)} />

        {area && (
          <Polygon
            positions={area.map((p) => [p.lat, p.lng])}
            pathOptions={{ className: areaLocked ? 'area area-active' : 'area area-draft', weight: 2 }}
            interactive={false}
          />
        )}
        {lassoOn && drawState.mode === 'drag' && (
          <LassoLayer
            onDone={finishLasso}
            onCancel={cancelDrawing}
          />
        )}

        {pointMode && <PointLayer points={drawState.points} onAdd={addPoint} onUndo={undoPoint} onSave={savePoints} onCancel={cancelDrawing} />}

        {track.length > 1 && <Polyline positions={track} pathOptions={{ className: 'track-casing', weight: 6 }} interactive={false} />}
        {track.length > 1 && <Polyline positions={track} pathOptions={{ className: 'track', weight: 2.5 }} interactive={false} />}

        {findingMarkers.map(({ finding, ordinal, icon: markerIcon }) => {
          const pin = findingPin(finding)
          if (!pin) {
            return null
          }
          function selectMarker() {
            if (!lassoOn) {
              onSelectFinding(finding)
            }
          }
          const estimated = Boolean(finding.targetPosition)
          return (
            <Marker
              key={finding.id}
              position={[pin.lat, pin.lng]}
              icon={markerIcon}
              alt={`후보 ${ordinal} ${estimated ? '발견 위치(추정)' : '촬영 위치'}, 일치도 ${Math.round(finding.score * 100)}%`}
              title={`후보 ${ordinal}`}
              eventHandlers={{ click: selectMarker }}
              zIndexOffset={finding.id === selectedFindingId ? 1200 : 1100}
            >
              <Tooltip direction="top" offset={[0, -38]} className="map-tip">
                <span className="map-tip-k">후보 {ordinal}</span>
                <b className="map-tip-v">일치도 {Math.round(finding.score * 100)}%</b>
                <span className="map-tip-k">
                  {estimated
                    ? `발견 위치(추정)${finding.targetDistanceM != null ? ` · 촬영 지점에서 ${finding.targetDistanceM.toFixed(1)} m` : ''}`
                    : '촬영 위치'}
                </span>
                <span className="map-tip-t">{formatTime(finding.ts)}</span>
              </Tooltip>
            </Marker>
          )
        })}

        {/* 고른 결과: 촬영 지점에서 대상의 추정 위치까지 선으로 잇는다 */}
        {selected?.position && selected.targetPosition && (
          <Polyline positions={[selected.position, selected.targetPosition]} pathOptions={{ className: 'finding-ray', weight: 2, dashArray: '4 4' }} interactive={false} />
        )}

        {devicePos && <Marker position={[devicePos.lat, devicePos.lng]} icon={icon} zIndexOffset={1000} interactive={false} />}
      </MapContainer>

      {chrome && (
        <>
          {lassoOn && (
            <div className="map-draw" role="group" aria-label="범위 그리기">
              <div className="map-draw-row">
                <div className="map-plate map-seg" role="group" aria-label="범위 입력 방식">
                  <button type="button" className="map-seg-btn" aria-pressed={!pointMode} onClick={() => chooseDrawMode('drag')}>
                    <LassoSelect size={14} strokeWidth={1.75} aria-hidden="true" />드래그
                  </button>
                  <button type="button" className="map-seg-btn" aria-pressed={pointMode} onClick={() => chooseDrawMode('points')}>
                    <VectorSquare size={14} strokeWidth={1.75} aria-hidden="true" />지점 선택
                  </button>
                </div>
                {pointMode && (
                  <div className="map-plate map-points" role="group" aria-label="범위 지점 편집">
                    {!compact && <span className="map-points-count" role="status">{pointCount}</span>}
                    <button
                      type="button"
                      className="map-draw-btn"
                      onClick={undoPoint}
                      disabled={drawState.points.length === 0}
                      aria-label="마지막 지점 되돌리기"
                      aria-keyshortcuts="Backspace"
                      data-tip="마지막 지점 되돌리기 · Backspace"
                      data-tip-side="bottom"
                    >
                      <Undo2 size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span className="map-draw-btn-text">되돌리기</span>
                    </button>
                    <button
                      type="button"
                      className="map-draw-btn is-primary"
                      onClick={savePoints}
                      disabled={drawState.points.length < 3 || pointsAreaM2 < MIN_AREA_M2}
                      aria-keyshortcuts="Enter"
                      data-tip="선택한 지점으로 범위 저장 · Enter"
                      data-tip-side="bottom"
                    >
                      <Check size={14} strokeWidth={2} aria-hidden="true" />{compact ? '저장' : '범위 저장'}
                    </button>
                  </div>
                )}
                <div className="map-plate map-cancel">
                  <button
                    type="button"
                    className="map-draw-btn is-icon"
                    onClick={cancelDrawing}
                    aria-label="그리기 취소"
                    aria-keyshortcuts="Escape"
                    data-tip="그리기 취소 · Esc (기존 범위는 유지)"
                    data-tip-side="bottom"
                  >
                    <X size={16} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              </div>
              {!compact && (
                <p className="map-draw-hint" role="status">
                  <span className="map-draw-hint-text">{drawHint}</span>
                </p>
              )}
            </div>
          )}
          {!lassoOn && hint && <p className="map-note" role="status">{hint}</p>}
          {/* 좁은 화면에서는 안내를 도구 줄 아래가 아니라 지도 아래쪽(정보 줄 위)에 두어 그리는 범위를 가리지 않는다.
              지점 수·넓이도 도구 줄 대신 안내 앞에 둔다 */}
          {lassoOn && compact && (
            <p className="map-draw-hint" role="status">
              {pointMode && <span className="map-points-count">{pointCount}</span>}
              <span className="map-draw-hint-text">{drawHint}</span>
            </p>
          )}

          {compact ? (
            // 좁은 화면: 44px 도구를 한쪽 가장자리에 한 줄로 (map.css). 터치 기기는 확대·축소를 두 손가락으로 하므로 그리지 않는다
            <div className="map-pad" role="group" aria-label="지도 도구">
              <ToolButton {...drawTool} pressed={lassoOn} note={areaLocked ? drawTool.note : undefined} onClick={handleCompactDrawTool} label={lassoOn ? '그리기 취소' : drawTool.label} />
              <ToolButton {...fitTool} />
              <ToolButton {...followTool} />
              <ToolButton {...layerTool} />
              {!touch && <ToolButton {...zoomInTool} />}
              {!touch && <ToolButton {...zoomOutTool} />}
            </div>
          ) : (
            // 오른쪽 세로 도구 줄 하나: 범위 | 북쪽 표시 | 위치 | 보기. 칸이 낮으면 덜 중요한 칸부터 감춘다 (map.css)
            <div className="map-tools" role="group" aria-label="지도 도구">
              <div className="map-plate map-strip">
                <div className="map-strip-group" role="group" aria-label="탐색 범위">
                  <ToolButton {...drawTool} />
                  <ToolButton {...pointTool} />
                  <ToolButton {...fitTool} />
                  <ToolButton {...clearTool} />
                </div>
                <span className="map-strip-sep is-north" aria-hidden="true" />
                <NorthDisc />
                <span className="map-strip-sep is-place" aria-hidden="true" />
                <div className="map-strip-group is-place" role="group" aria-label="위치">
                  <ToolButton {...followTool} />
                  <ToolButton {...resultTool} />
                </div>
                <span className="map-strip-sep" aria-hidden="true" />
                <div className="map-strip-group" role="group" aria-label="보기">
                  <ToolButton {...layerTool} />
                  <ToolButton {...zoomInTool} />
                  <ToolButton {...zoomOutTool} />
                </div>
              </div>
            </div>
          )}

          <div className="map-foot">
            {!compact && <KeyHelp />}
            <span className="map-scale" ref={setScaleSlot} />
            <MapCoords map={map} fallback={devicePos ?? viewport.center} fallbackLabel={devicePos ? '기체' : '중심'} />
            <span className="map-state" data-state={mapState}>
              <i className="map-state-dot" aria-hidden="true" />
              {mapStatus}
              {areaText && <span className="map-state-area"> · {areaText}</span>}
            </span>
            <a className="map-attrib" href={attribution.href} target="_blank" rel="noreferrer" title={attribution.full} aria-label={`지도 출처: ${attribution.full}`}>
              {attribution.short}
            </a>
          </div>
        </>
      )}
    </div>
  )
}

interface Tool {
  label: string
  className?: string
  mode?: boolean // 켜면 지도가 다른 상태(그리기)로 바뀌는 도구: 켜짐을 면으로 채운다. 켜고 끄는 도구(따라가기)는 왼쪽 막대만
  Icon: LucideIcon
  onClick: () => void
  shortcut?: ShortcutId
  pressed?: boolean
  disabled?: boolean
  note?: string
}

function ToolButton({ label, className, mode, Icon, onClick, shortcut, pressed, disabled, note }: Tool) {
  let key = null
  if (shortcut) {
    key = shortcutKey(shortcut)
  }
  let buttonClassName = 'map-tool'
  if (mode) {
    buttonClassName += ' is-mode'
  }
  if (className) {
    buttonClassName += ` ${className}`
  }
  let tooltip = label
  if (key) {
    tooltip += ` ${key}`
  }
  if (note) {
    tooltip += ` — ${note}`
  }
  return (
    <button
      type="button"
      className={buttonClassName}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      aria-label={label}
      aria-keyshortcuts={key ?? undefined}
      aria-description={note}
      data-tip={tooltip}
      data-tip-side="left"
    >
      <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
    </button>
  )
}

// 지도는 돌리지 않으므로 늘 북쪽이 위(000°)다. 그 사실을 계기처럼 그대로 적는다: N 위에 방위 표시, 아래에 000°.
// 도구 줄 안의 32×40 칸
function NorthDisc() {
  return (
    <div className="map-north" role="img" aria-label="지도 방향 북쪽 위, 000도" data-tip="북쪽 위 · 000° (지도는 돌지 않습니다)" data-tip-side="left">
      <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
        <circle cx="16" cy="16" r="15.5" className="map-north-face" />
        {[90, 180, 270].map((deg) => (
          <line key={deg} x1="16" y1="1.5" x2="16" y2="4" className="map-north-tick" transform={`rotate(${deg} 16 16)`} />
        ))}
        <path d="M16 0.5 18.6 4.5H13.4Z" className="map-north-pointer" />
        <text x="16" y="14.5" className="map-north-n">N</text>
        <text x="16" y="23.5" className="map-north-deg">000°</text>
      </svg>
    </div>
  )
}

// 지점 선택 때 쓰는 키. 마우스를 올리거나 누르면 보인다
function KeyHelp() {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key === 'Escape') {
          setOpen(false)
        }
      } else if (!box.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('keydown', close)
    }
  }, [open])
  return (
    <span className="map-keys" ref={box} data-open={open || undefined}>
      <button type="button" className="map-keys-btn" aria-label="지점 선택 키 보기" aria-expanded={open} aria-controls="map-keys-pop" onClick={() => setOpen((o) => !o)}>
        <Keyboard size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <span className="map-keys-pop" id="map-keys-pop" role="note" aria-label="지점 선택 키">
        <span className="map-keys-title">지점 선택 키</span>
        <span className="map-keys-sub">지도에 초점을 둔 채로</span>
        <dl className="map-keys-list">
          {POINT_MODE_KEYS.map((row) => (
            <div key={row.label} className="map-keys-row">
              <dt className="keys">{row.keys.map((k) => <kbd key={k} className="kbd">{k}</kbd>)}</dt>
              <dd>{row.label}</dd>
            </div>
          ))}
        </dl>
      </span>
    </span>
  )
}

// 마우스가 지도 위에 있으면 커서 좌표, 아니면 기체(없으면 지도 중심) 좌표. 지도 전체를 다시 그리지 않도록 따로 둔다
function MapCoords({ map, fallback, fallbackLabel }: { map: L.Map | null; fallback: LatLng; fallbackLabel: string }) {
  const [cursor, setCursor] = useState<LatLng | null>(null)
  useEffect(() => {
    if (!map) return
    let frame = 0
    let next: LatLng | null = null
    const flush = () => {
      frame = 0
      setCursor(next)
    }
    const queue = (value: LatLng | null) => {
      next = value
      if (!frame) frame = requestAnimationFrame(flush)
    }
    const move = (event: L.LeafletMouseEvent) => queue({ lat: event.latlng.lat, lng: event.latlng.lng })
    const out = () => queue(null)
    map.on('mousemove', move)
    map.on('mouseout', out)
    return () => {
      map.off('mousemove', move)
      map.off('mouseout', out)
      cancelAnimationFrame(frame)
    }
  }, [map])
  const at = cursor ?? fallback
  return (
    <span className="map-coords">
      <span className="map-coords-k">{cursor ? '커서' : fallbackLabel}</span>
      <span className="map-coords-v">{at.lat.toFixed(5)}, {at.lng.toFixed(5)}</span>
    </span>
  )
}
