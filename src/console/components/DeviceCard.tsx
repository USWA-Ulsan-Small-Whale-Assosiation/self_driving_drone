import { isDemoMode } from '../api/demoApi'
import { useNow } from '../hooks/useNow'
import type { DeviceCardProps } from '../lib/contract'
import { formatAgo, formatDistance } from '../lib/mission'

export function DeviceCard({ status, link, rttMs, distanceM, positionNote }: DeviceCardProps) {
  const demo = isDemoMode()
  const now = useNow(1000)
  const device = status?.device
  const known = link === 'ok' || link === 'stale'
  const online = known && device?.online
  const sessionState = status?.session?.state
  let operation = '대기'
  if (sessionState === 'running') {
    operation = '탐색 중'
  } else if (sessionState === 'stopping') {
    operation = '중지 중'
  }

  let connection = operation
  if (!known) {
    connection = link === 'connecting' ? '연결 확인 중' : '서버 끊김'
  } else if (!online) {
    connection = '기체 끊김'
  } else if (demo) {
    connection = `데모 · ${operation}`
  }

  let tone = 'unknown'
  if (!demo && online) {
    tone = 'connected'
  } else if (!demo && known) {
    tone = 'offline'
  }
  const pos = device?.position ?? null
  const seen = device?.lastSeenAt ? formatAgo(device.lastSeenAt, now) : '—'

  return (
    <section className="device-card" data-tone={tone} aria-label="기체 상태">
      <header className="dc-status">
        <h2 className="dc-name">{device?.name ?? '기체 01'}</h2>
        <span className="dc-state" role="status">{connection}</span>
        {link === 'stale' && <span className="dc-tag is-warning">수신 지연</span>}
        {positionNote && <span className="dc-tag is-warning">{positionNote}</span>}
      </header>
      <div className="dc-body">
        <dl className="dc-metrics">
          <div className="dc-metric">
            <dt>위도</dt>
            <dd className="mono">{pos ? pos.lat.toFixed(5) : '—'}</dd>
          </div>
          <div className="dc-metric">
            <dt>경도</dt>
            <dd className="mono">{pos ? pos.lng.toFixed(5) : '—'}</dd>
          </div>
          <div className="dc-metric">
            <dt>최근 수신</dt>
            <dd>{seen}</dd>
          </div>
          <div className="dc-metric">
            <dt>이동 거리</dt>
            <dd>{distanceM !== null ? formatDistance(distanceM) : '—'}</dd>
          </div>
          {!demo && <div className="dc-metric">
            <dt>서버 응답</dt>
            <dd>{rttMs !== null ? `${Math.round(rttMs)} ms` : '—'}</dd>
          </div>}
        </dl>
      </div>
    </section>
  )
}
