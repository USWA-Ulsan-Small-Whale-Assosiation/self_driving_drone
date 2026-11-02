import { Drone, FlaskConical, Moon, Sun } from 'lucide-react'
import { config } from '../config'
import type { LinkState } from '../hooks/useSearchData'
import { useNow } from '../hooks/useNow'
import { formatTime } from '../lib/labels'
import type { BackendStatus } from '../types'
import { StatusIcon, type Status } from './ui'

const LINK: Record<LinkState, { status: Status; label: string }> = {
  connecting: { status: 'info', label: '서버 연결 중' },
  ok: { status: 'good', label: '서버 연결됨' },
  stale: { status: 'warning', label: '서버 지연' },
  down: { status: 'critical', label: '서버 끊김' },
}

export function TopBar({ link, ageMs, status, theme, onToggleTheme }: {
  link: LinkState
  ageMs: number | null
  status: BackendStatus | null
  theme: 'light' | 'dark'
  onToggleTheme: () => void
}) {
  const l = LINK[link]
  const showAge = (link === 'stale' || link === 'down') && ageMs !== null
  const now = useNow(1000)
  const device = status?.device
  return (
    <header className="topbar">
      <div className="brand"><Drone size={23} strokeWidth={1.65} aria-hidden="true" /><span>AI 탐색 관제</span></div>
      <div className="connection-group" aria-label="연결 상태">
        <span className="connection-item" role="status"><StatusIcon status={l.status} size={14} />{l.label}{showAge && ` ${Math.round(ageMs / 1000)}초`}</span>
        <span className="connection-item"><StatusIcon status={!device || link === 'down' ? 'info' : device.online ? 'good' : 'serious'} size={14} />{link === 'down' ? '기체 상태 미확인' : !device ? '기체 확인 중' : device.online ? '기체 연결됨' : '기체 끊김'}</span>
      </div>
      <div className="topbar-right">
        {config.apiMode === 'mock' && <span className="chip mock-chip" title="브라우저 시뮬레이터로 동작하는 모의 환경입니다"><FlaskConical size={13} aria-hidden="true" /><span className="chip-label">모의 모드</span></span>}
        <time className="console-clock mono" dateTime={new Date(now).toISOString()}>{formatTime(now)}</time>
        <button className="icon-btn theme-toggle" onClick={onToggleTheme} aria-label={theme === 'dark' ? '밝은 화면' : '어두운 화면'} title={theme === 'dark' ? '밝은 화면으로 전환' : '어두운 화면으로 전환'}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
      </div>
    </header>
  )
}
