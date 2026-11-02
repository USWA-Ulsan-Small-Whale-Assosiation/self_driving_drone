import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Check, Eraser, Lasso, LocateFixed, Minus, Plus, Scan, Undo2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CircleMarker, MapContainer, Marker, Polygon, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import { bearingDeg } from '../lib/geo'
import { formatArea } from '../lib/labels'
import { polygonAreaM2, simplify } from '../lib/polygon'
import type { Finding, LatLng } from '../types'

const CAMERA_SVG =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>'

// 이보다 작은 범위는 손이 미끄러진 것으로 보고 버린다
const MIN_AREA_M2 = 100
// 손으로 그린 선을 이 픽셀 오차 안에서 단순하게 만든다
const SIMPLIFY_PX = 3

function findingIcon(selected: boolean) {
  return L.divIcon({
    className: 'map-icon',
    html: `<div class="pin pin-det${selected ? ' selected' : ''}">${CAMERA_SVG}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  })
}

function droneIcon(heading: number, flying: boolean) {
  return L.divIcon({
    className: 'map-icon',
    html: `<div class="drone-marker${flying ? ' armed' : ''}" style="transform:rotate(${heading}deg)"><svg viewBox="0 0 40 40" width="40" height="40"><circle cx="20" cy="20" r="17" class="halo"/><path d="M20 7 L29 29 L20 24 L11 29 Z" class="arrow"/></svg></div>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  })
}

function MapEvents({ onDrag }: { onDrag: () => void }) {
  useMapEvents({ dragstart: onDrag })
  return null
}

type DrawingMode = 'drag' | 'points'
type DrawingState = { request: number; locked: boolean; active: boolean; mode: DrawingMode; points: LatLng[] }

function isTextEntry(target: EventTarget | null) {
  return target instanceof HTMLElement && Boolean(target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'))
}

function useDrawingLock(map: L.Map) {
  useEffect(() => {
    const el = map.getContainer()
    // 원래 꺼져 있던 조작을 그리기가 끝날 때 켜지 않는다.
    const handlers = [map.dragging, map.doubleClickZoom, map.boxZoom, map.scrollWheelZoom, map.touchZoom, map.keyboard, map.tapHold]
      .filter((handler): handler is L.Handler => Boolean(handler))
      .map((handler) => ({ handler, enabled: handler.enabled() }))
    handlers.forEach(({ handler }) => handler.disable())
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
      handlers.forEach(({ handler, enabled }) => {
        if (enabled) handler.enable()
      })
    }
  }, [map])
}

// 지도 위를 누른 채로 끌어 탐색 범위(다각형)를 그린다. 마우스·터치·펜 모두 된다
function LassoLayer({ onDone, onCancel }: { onDone: (area: LatLng[] | null) => void; onCancel: () => void }) {
  const map = useMap()
  useDrawingLock(map)
  const [path, setPath] = useState<LatLng[]>([])
  const done = useRef(onDone)
  const cancel = useRef(onCancel)
  useEffect(() => {
    done.current = onDone
    cancel.current = onCancel
  }, [onDone, onCancel])

  useEffect(() => {
    const el = map.getContainer()

    let pts: L.Point[] = []
    let pointerId: number | null = null
    let finished = false

    const release = () => {
      const id = pointerId
      pointerId = null
      if (id !== null && el.hasPointerCapture(id)) el.releasePointerCapture(id)
    }
    const discard = () => {
      if (finished) return
      finished = true
      release()
      pts = []
      setPath([])
      cancel.current()
    }
    const block = (e: Event) => {
      e.preventDefault()
      e.stopPropagation()
    }
    const down = (e: PointerEvent) => {
      block(e)
      if (finished || pointerId !== null || (e.pointerType === 'mouse' && e.button !== 0)) return
      pointerId = e.pointerId
      // 지도 밖으로 끌고 나가도 계속 그리도록 포인터를 붙잡는다.
      try {
        el.setPointerCapture(e.pointerId)
      } catch {
        // 캡처를 지원하지 않아도 지도 안에서는 그릴 수 있다.
      }
      pts = [map.mouseEventToContainerPoint(e)]
      setPath([])
    }
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return
      block(e)
      const p = map.mouseEventToContainerPoint(e)
      if (p.distanceTo(pts[pts.length - 1]) < 3) return
      pts.push(p)
      setPath(pts.map((q) => toLatLng(map, q)))
    }
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId || finished) return
      block(e)
      const finalPoint = map.mouseEventToContainerPoint(e)
      if (finalPoint.distanceTo(pts[pts.length - 1]) > 0) pts.push(finalPoint)
      finished = true
      release()
      const simple = simplify(pts, SIMPLIFY_PX).map((q) => toLatLng(map, q))
      // 다각형은 닫힌 것으로 보므로 겹치는 끝점은 뺀다.
      if (simple.length > 3 && map.latLngToContainerPoint(simple[0]).distanceTo(map.latLngToContainerPoint(simple[simple.length - 1])) < SIMPLIFY_PX * 2)
        simple.pop()
      setPath([])
      done.current(simple.length >= 3 && polygonAreaM2(simple) >= MIN_AREA_M2 ? simple : null)
    }
    const interrupted = (e: PointerEvent) => {
      if (e.pointerId === pointerId) discard()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isTextEntry(e.target)) {
        e.preventDefault()
        discard()
      }
    }
    const hidden = () => {
      if (document.hidden) discard()
    }

    el.addEventListener('pointerdown', down, true)
    el.addEventListener('pointermove', move, true)
    el.addEventListener('pointerup', up, true)
    el.addEventListener('pointercancel', interrupted, true)
    el.addEventListener('lostpointercapture', interrupted)
    el.addEventListener('click', block, true)
    el.addEventListener('dblclick', block, true)
    el.addEventListener('contextmenu', block, true)
    window.addEventListener('keydown', key)
    window.addEventListener('blur', discard)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      finished = true
      release()
      el.removeEventListener('pointerdown', down, true)
      el.removeEventListener('pointermove', move, true)
      el.removeEventListener('pointerup', up, true)
      el.removeEventListener('pointercancel', interrupted, true)
      el.removeEventListener('lostpointercapture', interrupted)
      el.removeEventListener('click', block, true)
      el.removeEventListener('dblclick', block, true)
      el.removeEventListener('contextmenu', block, true)
      window.removeEventListener('keydown', key)
      window.removeEventListener('blur', discard)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [map])

  return path.length > 1 ? <Polyline positions={path} pathOptions={{ className: 'lasso-path', weight: 2 }} interactive={false} /> : null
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
    const updateCursor = (point: LatLng) => {
      cursorRef.current = point
      setCursor(point)
    }
    const click = (event: MouseEvent) => {
      event.preventDefault()
      event.stopPropagation()
      const point = toLatLng(map, map.mouseEventToContainerPoint(event))
      updateCursor(point)
      actions.current.onAdd(point)
      el.focus({ preventScroll: true })
    }
    const move = (event: PointerEvent) => updateCursor(toLatLng(map, map.mouseEventToContainerPoint(event)))
    const block = (event: Event) => {
      event.preventDefault()
      event.stopPropagation()
    }
    const key = (event: KeyboardEvent) => {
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
      const step = event.shiftKey ? 40 : 10
      const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
      const offset = delta[event.key]
      if (!offset) return
      event.preventDefault()
      const at = map.latLngToContainerPoint(cursorRef.current)
      const size = map.getSize()
      updateCursor(toLatLng(map, L.point(Math.max(0, Math.min(size.x, at.x + offset[0])), Math.max(0, Math.min(size.y, at.y + offset[1])))))
    }
    const hidden = () => {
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

  return <>
    {points.length >= 3 ? (
      <Polygon positions={points} pathOptions={{ className: 'area area-draft point-draft-area', weight: 2 }} interactive={false} />
    ) : points.length > 1 ? (
      <Polyline positions={points} pathOptions={{ className: 'lasso-path', weight: 2 }} interactive={false} />
    ) : null}
    {points.length > 0 && <Polyline positions={[points[points.length - 1], cursor]} pathOptions={{ className: 'lasso-path', weight: 1, dashArray: '4 5' }} interactive={false} />}
    {points.map((point, index) => (
      <CircleMarker key={index} center={point} radius={4} pathOptions={{ className: 'point-draft-vertex', weight: 2, fillOpacity: 1 }} interactive={false}>
        <Tooltip permanent direction="top" offset={[0, -5]} className="point-draft-label">{index + 1}</Tooltip>
      </CircleMarker>
    ))}
    <CircleMarker center={cursor} radius={8} pathOptions={{ className: 'point-draft-cursor', weight: 2, fillOpacity: 0, dashArray: '3 3' }} interactive={false} />
  </>
}

function toLatLng(map: L.Map, p: L.Point): LatLng {
  const ll = map.containerPointToLatLng(p)
  return { lat: ll.lat, lng: ll.lng }
}

export function MapView({
  center,
  devicePos,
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
  extraControls,
  drawRequest = 0,
  locateRequest = 0,
}: {
  center: LatLng
  devicePos: LatLng | null
  flying: boolean
  track: LatLng[]
  area: LatLng[] | null
  areaLocked: boolean // 탐색 중에는 범위를 바꿀 수 없다
  onAreaChange: (area: LatLng[] | null) => void
  findings: Finding[]
  selectedFindingId: string | null
  onSelectFinding: (f: Finding) => void
  follow: boolean
  onFollowChange: (v: boolean) => void
  extraControls?: ReactNode
  drawRequest?: number
  locateRequest?: number
}) {
  const [map, setMap] = useState<L.Map | null>(null)
  const [drawState, setDrawState] = useState<DrawingState>({ request: drawRequest, locked: areaLocked, active: drawRequest !== 0 && !areaLocked, mode: 'drag', points: [] })
  // 요청은 한 번만 소비하며, 잠긴 동안 들어온 요청은 나중에 다시 실행하지 않는다.
  if (drawState.request !== drawRequest || drawState.locked !== areaLocked) {
    const requested = drawRequest !== 0 && drawRequest !== drawState.request
    setDrawState({ request: drawRequest, locked: areaLocked, active: !areaLocked && (requested || drawState.active), mode: requested ? 'drag' : drawState.mode, points: requested || areaLocked ? [] : drawState.points })
  }
  const setDrawing = (active: boolean) => setDrawState({ request: drawRequest, locked: areaLocked, active, mode: 'drag', points: [] })
  const [hint, setHint] = useState<string | null>(null)
  const [viewport, setViewport] = useState({ center, zoom: 17 })
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const lastLocated = useRef<{ map: L.Map; target: string } | null>(null)
  const lassoOn = drawState.active && !areaLocked
  const pointMode = lassoOn && drawState.mode === 'points'
  const pointsAreaM2 = polygonAreaM2(drawState.points)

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
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => map.invalidateSize({ pan: false, animate: false, debounceMoveend: true }))
    })
    observer.observe(map.getContainer())
    return () => {
      map.off('moveend zoomend', update)
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [map])

  useEffect(() => {
    if (!lassoOn) return
    map?.stop()
    onFollowChange(false)
  }, [lassoOn, map, onFollowChange])

  const beginDrawing = () => {
    map?.stop()
    onFollowChange(false)
    setHint(null)
    setDrawing(true)
  }
  const cancelDrawing = () => {
    setDrawing(false)
    setHint('범위 그리기를 취소했습니다.')
  }

  const chooseDrawMode = (mode: DrawingMode) => {
    if (drawState.mode === mode) return
    setHint(null)
    setDrawState((current) => ({ ...current, mode, points: [] }))
  }
  const addPoint = (point: LatLng) => {
    setHint(null)
    setDrawState((current) => {
      const last = current.points[current.points.length - 1]
      if (map && last && map.latLngToContainerPoint(last).distanceTo(map.latLngToContainerPoint(point)) < SIMPLIFY_PX) return current
      return { ...current, points: [...current.points, point] }
    })
  }
  const undoPoint = () => {
    setHint(null)
    setDrawState((current) => ({ ...current, points: current.points.slice(0, -1) }))
  }
  const savePoints = () => {
    if (drawState.points.length < 3) {
      setHint('지점을 3개 이상 선택해 주세요.')
      return
    }
    if (pointsAreaM2 < MIN_AREA_M2) {
      setHint('범위가 너무 작습니다. 100 m² 이상으로 지정해 주세요.')
      return
    }
    onAreaChange(drawState.points)
    setHint(null)
    setDrawing(false)
  }

  // 기체가 방위를 보내지 않으므로 지나온 길로 진행 방향을 정한다
  const prev = track.length > 1 ? track[track.length - 2] : null
  const heading = prev && devicePos ? Math.round(bearingDeg(prev, devicePos) / 5) * 5 : 0
  const icon = useMemo(() => droneIcon(heading, flying), [heading, flying])

  const lat = devicePos?.lat
  const lng = devicePos?.lng
  useEffect(() => {
    if (map && follow && !lassoOn && lat !== undefined && lng !== undefined) map.panTo([lat, lng], { animate: !reducedMotion })
  }, [map, follow, lassoOn, lat, lng, reducedMotion])

  const selected = findings.find((f) => f.id === selectedFindingId)
  const selLat = selected?.position?.lat
  const selLng = selected?.position?.lng
  useEffect(() => {
    if (!map || lassoOn || selLat === undefined || selLng === undefined) return
    const target = `${selectedFindingId}:${selLat}:${selLng}:${locateRequest}`
    // 그리기 종료나 부모 재렌더링만으로 이전 결과에 다시 이동하지 않는다.
    if (lastLocated.current?.map === map && lastLocated.current.target === target) return
    lastLocated.current = { map, target }
    onFollowChange(false)
    map.flyTo([selLat, selLng], Math.max(map.getZoom(), 18), { animate: !reducedMotion, duration: 0.6 })
  }, [map, selectedFindingId, selLat, selLng, onFollowChange, locateRequest, reducedMotion, lassoOn])

  useEffect(() => {
    if (!hint) return
    const id = setTimeout(() => setHint(null), 3000)
    return () => clearTimeout(id)
  }, [hint])

  const fitArea = () => {
    if (!map || !area) return
    onFollowChange(false)
    map.flyToBounds(L.latLngBounds(area.map((p) => [p.lat, p.lng])), { padding: [40, 40], animate: !reducedMotion, duration: 0.6 })
  }

  const areaM2 = area ? polygonAreaM2(area) : 0
  const coordinates = devicePos ?? viewport.center
  const mapStatus = lassoOn ? '범위 지정 중' : areaLocked ? '탐색 범위 잠김' : area ? '범위 지정됨' : '범위 지정 대기'
  const zoomBy = (amount: number) => {
    if (!map || lassoOn) return
    onFollowChange(false)
    map.stop()
    map.setZoom(Math.round(map.getZoom()) + amount, { animate: !reducedMotion })
  }
  return (
    <div className="map-wrap">
      <MapContainer ref={setMap} center={[center.lat, center.lng]} zoom={17} maxZoom={19} zoomControl={false} className="map">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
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
            onDone={(a) => {
              setDrawing(false)
              if (a) {
                setHint(null)
                onAreaChange(a)
              }
              else setHint('범위가 너무 작습니다. 더 크게 그려 주세요.')
            }}
            onCancel={cancelDrawing}
          />
        )}

        {pointMode && <PointLayer points={drawState.points} onAdd={addPoint} onUndo={undoPoint} onSave={savePoints} onCancel={cancelDrawing} />}

        {track.length > 1 && <Polyline positions={track} pathOptions={{ className: 'track', weight: 3 }} interactive={false} />}

        {findings.map(
          (f) =>
            f.position && (
              <Marker
                key={f.id}
                position={[f.position.lat, f.position.lng]}
                icon={findingIcon(f.id === selectedFindingId)}
                eventHandlers={{ click: () => { if (!lassoOn) onSelectFinding(f) } }}
                zIndexOffset={500}
              >
                <Tooltip direction="top" offset={[0, -12]}>
                  탐지 결과 · 일치도 {Math.round(f.score * 100)}%
                </Tooltip>
              </Marker>
            ),
        )}

        {devicePos && <Marker position={[devicePos.lat, devicePos.lng]} icon={icon} zIndexOffset={1000} interactive={false} />}
      </MapContainer>

      <div className="map-tools lasso-tools" role="group" aria-label="탐색 범위 도구">
        <div className="lasso-row">
          <button
            className={`map-btn${lassoOn ? ' on' : ''}`}
            onClick={lassoOn ? cancelDrawing : beginDrawing}
            disabled={areaLocked}
            aria-pressed={lassoOn}
            title={areaLocked ? '탐색 중에는 범위를 바꿀 수 없습니다' : '지도 위를 누른 채로 끌어 탐색 범위를 그립니다'}
          >
            {lassoOn ? <X size={16} aria-hidden="true" /> : <Lasso size={16} aria-hidden="true" />}
            {lassoOn ? '그리기 취소' : area ? '범위 다시 그리기' : '범위 그리기'}
          </button>
          {area && !lassoOn && (
            <button className="map-btn map-fit" onClick={fitArea} title="탐색 범위 전체 보기">
              <Scan size={16} aria-hidden="true" />
              <span>범위 보기</span>
            </button>
          )}
          {area && !areaLocked && !lassoOn && (
            <button className="map-btn" onClick={() => onAreaChange(null)} title="탐색 범위 지우기">
              <Eraser size={16} aria-hidden="true" />
              지우기
            </button>
          )}
        </div>
        {lassoOn && (
          <div className="map-draw-modes" role="group" aria-label="범위 입력 방식">
            <button className="map-btn map-draw-mode" aria-pressed={drawState.mode === 'drag'} onClick={() => chooseDrawMode('drag')}>드래그</button>
            <button className="map-btn map-draw-mode" aria-pressed={pointMode} onClick={() => chooseDrawMode('points')}>지점 선택</button>
          </div>
        )}
        {pointMode && (
          <div className="map-point-actions" role="group" aria-label="범위 지점 편집">
            <span className="map-point-count" role="status">{drawState.points.length}개 지점{drawState.points.length >= 3 ? ` · ${formatArea(pointsAreaM2)}` : ''}</span>
            <button className="map-btn" onClick={undoPoint} disabled={drawState.points.length === 0} title="마지막 지점 되돌리기 · Backspace"><Undo2 size={14} aria-hidden="true" />되돌리기</button>
            <button className="map-btn on" onClick={savePoints} disabled={drawState.points.length < 3 || pointsAreaM2 < MIN_AREA_M2} title="선택한 지점으로 범위 저장 · Enter"><Check size={14} aria-hidden="true" />범위 저장</button>
          </div>
        )}
        {lassoOn ? (
          <p className="map-hint" role="status">
            {pointMode ? (hint ?? '지점을 차례로 클릭 · 방향키 이동 / Space 추가 · Enter 저장 · Esc 취소') : '누른 채로 끌어 범위를 둘러싸세요. 손을 떼면 완료 · Esc 취소'}
          </p>
        ) : hint ? (
          <p className="map-hint" role="status">
            {hint}
          </p>
        ) : area ? (
          <p className="map-hint">
            {areaLocked ? '탐색 중인 범위' : '탐색 범위'} · {formatArea(areaM2)}
          </p>
        ) : null}
      </div>

      <div className="map-controls" role="group" aria-label="지도 보기 도구">
        {extraControls}
        <button
          className={`map-btn map-follow${follow ? ' on' : ''}`}
          onClick={() => onFollowChange(!follow)}
          disabled={!devicePos || lassoOn}
          aria-pressed={follow}
          title={lassoOn ? '범위 그리기를 마친 뒤 기체를 따라갈 수 있습니다' : '기체를 화면 가운데에 두기'}
        >
          <LocateFixed size={16} aria-hidden="true" />
          <span>기체 따라가기</span>
        </button>
      </div>

      <div className="map-zoom" role="group" aria-label="지도 배율">
        <button className="map-btn" onClick={() => zoomBy(1)} disabled={!map || lassoOn || viewport.zoom >= 19} aria-label="지도 확대" title="지도 확대">
          <Plus size={18} aria-hidden="true" />
        </button>
        <span className="map-zoom-level" aria-label={`지도 배율 ${Math.round(viewport.zoom)}`}>{Math.round(viewport.zoom)}</span>
        <button className="map-btn" onClick={() => zoomBy(-1)} disabled={!map || lassoOn || viewport.zoom <= (map?.getMinZoom() ?? 0)} aria-label="지도 축소" title="지도 축소">
          <Minus size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="map-meta">
        <div className="map-legend" aria-label="지도 범례">
          <span><i className="legend-area" aria-hidden="true" />탐색 범위</span>
          <span><i className="legend-track" aria-hidden="true" />비행 경로</span>
          <span><i className="legend-finding" aria-hidden="true" />탐지 위치</span>
        </div>
        <div className="map-coordinates"><span>{devicePos ? '기체 좌표' : '지도 중심'}</span> {coordinates.lat.toFixed(5)}, {coordinates.lng.toFixed(5)}</div>
        <span className="map-status" data-state={lassoOn ? 'drawing' : areaLocked ? 'active' : area ? 'ready' : 'idle'}>{mapStatus}</span>
      </div>
    </div>
  )
}
