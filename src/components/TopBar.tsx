import { Drone as DroneIcon, FlaskConical, Moon, Sun } from 'lucide-react'
import { config } from '../config'
import type { LinkState } from '../hooks/useSearchData'
import type { BackendStatus } from '../types'
import { StatusIcon, type Status } from './ui'

const LINK: Record<LinkState, { status: Status; label: string }> = {
  connecting: { status: 'info', label: '서버 연결 중' },
  ok: { status: 'good', label: '서버 연결됨' },
  stale: { status: 'warning', label: '서버 지연' },
  down: { status: 'critical', label: '서버 끊김' },
}

export function TopBar({
  link,
  ageMs,
  status,
  theme,
  onToggleTheme,
}: {
  link: LinkState
  ageMs: number | null
  status: BackendStatus | null
  theme: 'light' | 'dark'
  onToggleTheme: () => void
}) {
  const l = LINK[link]
  const showAge = (link === 'stale' || link === 'down') && ageMs !== null
  const device = status?.device
  return (
    <header className="topbar">
      <div className="brand">
        <DroneIcon size={20} aria-hidden="true" />
        <span>AI 탐색 관제</span>
      </div>

      <span className="chip" role="status" aria-live="polite">
        <StatusIcon status={l.status} size={14} />
        {l.label}
        {showAge && ` ${Math.round(ageMs / 1000)}초`}
      </span>

      {device && link !== 'down' && (
        <span className="chip">
          <StatusIcon status={device.online ? 'good' : 'serious'} size={14} />
          {device.online ? '기체 연결됨' : '기체 끊김'}
        </span>
      )}

      {config.apiMode === 'mock' && (
        <span className="chip mock-chip" title="백엔드 없이 브라우저 안의 시뮬레이터로 동작합니다">
          <FlaskConical size={14} aria-hidden="true" />
          <span className="chip-label">모의 모드</span>
        </span>
      )}

      <div className="topbar-right">
        <button className="icon-btn" onClick={onToggleTheme} aria-label={theme === 'dark' ? '밝은 화면' : '어두운 화면'}>
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>
    </header>
  )
}
