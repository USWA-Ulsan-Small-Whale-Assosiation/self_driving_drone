import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Eraser, Lasso, LocateFixed, Scan } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { MapContainer, Marker, Polygon, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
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

// 지도 위를 누른 채로 끌어 탐색 범위(다각형)를 그린다. 마우스·터치·펜 모두 된다
function LassoLayer({ onDone, onCancel }: { onDone: (area: LatLng[] | null) => void; onCancel: () => void }) {
  const map = useMap()
  const [path, setPath] = useState<LatLng[]>([])
  const done = useRef(onDone)
  const cancel = useRef(onCancel)
  useEffect(() => {
    done.current = onDone
    cancel.current = onCancel
  }, [onDone, onCancel])

  useEffect(() => {
    const el = map.getContainer()
    map.dragging.disable()
    map.doubleClickZoom.disable()
    map.boxZoom.disable()
    el.classList.add('lassoing')

    let pts: L.Point[] = []
    let pointerId: number | null = null

    const down = (e: PointerEvent) => {
      if (pointerId !== null || (e.pointerType === 'mouse' && e.button !== 0)) return
      pointerId = e.pointerId
      // 지도 밖으로 끌고 나가도 계속 그리도록 포인터를 붙잡는다. 못 잡아도 그리기는 된다
      try {
        el.setPointerCapture(e.pointerId)
      } catch {
        // 무시
      }
      pts = [map.mouseEventToContainerPoint(e)]
      setPath([])
    }
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return
      const p = map.mouseEventToContainerPoint(e)
      if (p.distanceTo(pts[pts.length - 1]) < 3) return
      pts.push(p)
      setPath(pts.map((q) => toLatLng(map, q)))
    }
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return
      pointerId = null
      const simple = simplify(pts, SIMPLIFY_PX).map((q) => toLatLng(map, q))
      // 단순화하면 시작점과 끝점이 같이 남는다. 다각형은 닫힌 것으로 보므로 겹치는 끝점은 뺀다
      if (simple.length > 3 && map.latLngToContainerPoint(simple[0]).distanceTo(map.latLngToContainerPoint(simple[simple.length - 1])) < SIMPLIFY_PX * 2)
        simple.pop()
      setPath([])
      done.current(simple.length >= 3 && polygonAreaM2(simple) >= MIN_AREA_M2 ? simple : null)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancel.current()
    }

    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    window.addEventListener('keydown', key)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      window.removeEventListener('keydown', key)
      el.classList.remove('lassoing')
      map.dragging.enable()
      map.doubleClickZoom.enable()
      map.boxZoom.enable()
    }
  }, [map])

  return path.length > 1 ? <Polyline positions={path} pathOptions={{ className: 'lasso-path', weight: 2 }} interactive={false} /> : null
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
}) {
  const [map, setMap] = useState<L.Map | null>(null)
  const [drawing, setDrawing] = useState(false)
  const [hint, setHint] = useState<string | null>(null)

  // 기체가 방위를 보내지 않으므로 지나온 길로 진행 방향을 정한다
  const prev = track.length > 1 ? track[track.length - 2] : null
  const heading = prev && devicePos ? Math.round(bearingDeg(prev, devicePos) / 5) * 5 : 0
  const icon = useMemo(() => droneIcon(heading, flying), [heading, flying])

  const lat = devicePos?.lat
  const lng = devicePos?.lng
  useEffect(() => {
    if (map && follow && lat !== undefined && lng !== undefined) map.panTo([lat, lng], { animate: true })
  }, [map, follow, lat, lng])

  const selected = findings.find((f) => f.id === selectedFindingId)
  const selLat = selected?.position?.lat
  const selLng = selected?.position?.lng
  useEffect(() => {
    if (map && selLat !== undefined && selLng !== undefined) {
      onFollowChange(false)
      map.flyTo([selLat, selLng], Math.max(map.getZoom(), 18), { duration: 0.6 })
    }
  }, [map, selectedFindingId, selLat, selLng, onFollowChange])

  // 탐색이 시작되면 그리던 것은 버린다
  const lassoOn = drawing && !areaLocked

  useEffect(() => {
    if (!hint) return
    const id = setTimeout(() => setHint(null), 3000)
    return () => clearTimeout(id)
  }, [hint])

  const fitArea = () => {
    if (!map || !area) return
    onFollowChange(false)
    map.flyToBounds(L.latLngBounds(area.map((p) => [p.lat, p.lng])), { padding: [40, 40], duration: 0.6 })
  }

  const areaM2 = area ? polygonAreaM2(area) : 0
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
        {lassoOn && (
          <LassoLayer
            onDone={(a) => {
              setDrawing(false)
              if (a) onAreaChange(a)
              else setHint('범위가 너무 작습니다. 더 크게 그려 주세요.')
            }}
            onCancel={() => setDrawing(false)}
          />
        )}

        {track.length > 1 && <Polyline positions={track} pathOptions={{ className: 'track', weight: 3 }} interactive={false} />}

        {findings.map(
          (f) =>
            f.position && (
              <Marker
                key={f.id}
                position={[f.position.lat, f.position.lng]}
                icon={findingIcon(f.id === selectedFindingId)}
                eventHandlers={{ click: () => onSelectFinding(f) }}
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

      <div className="lasso-tools">
        <div className="lasso-row">
          <button
            className={`map-btn${lassoOn ? ' on' : ''}`}
            onClick={() => setDrawing(!lassoOn)}
            disabled={areaLocked}
            aria-pressed={lassoOn}
            title={areaLocked ? '탐색 중에는 범위를 바꿀 수 없습니다' : '지도 위를 누른 채로 끌어 탐색 범위를 그립니다'}
          >
            <Lasso size={16} aria-hidden="true" />
            {lassoOn ? '그리는 중 · 취소' : area ? '범위 다시 그리기' : '올가미로 범위 그리기'}
          </button>
          {area && !areaLocked && !lassoOn && (
            <button className="map-btn" onClick={() => onAreaChange(null)} title="탐색 범위 지우기">
              <Eraser size={16} aria-hidden="true" />
              지우기
            </button>
          )}
        </div>
        {lassoOn ? (
          <p className="map-hint">지도 위를 누른 채로 끌어 탐색할 곳을 둘러싸세요. 손을 떼면 닫힙니다. (Esc 취소)</p>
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

      <div className="map-controls">
        {extraControls}
        {area && (
          <button className="map-btn" onClick={fitArea} title="탐색 범위 전체 보기">
            <Scan size={16} aria-hidden="true" />
            범위 보기
          </button>
        )}
        <button
          className={`map-btn${follow ? ' on' : ''}`}
          onClick={() => onFollowChange(!follow)}
          disabled={!devicePos}
          aria-pressed={follow}
          title="기체를 화면 가운데에 두기"
        >
          <LocateFixed size={16} aria-hidden="true" />
          기체 따라가기
        </button>
      </div>
    </div>
  )
}
