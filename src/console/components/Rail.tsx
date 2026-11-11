import { ArrowLeftRight, Crosshair, Expand, Gauge, RotateCw, type LucideIcon } from 'lucide-react'
import { shortcutKey, type ShortcutId } from '../lib/shortcuts'

export interface RailProps {
  onSwap: () => void
  onReconnect: () => void
  onFullscreen: () => void
  reticle: boolean
  onReticle: () => void
  videoMain: boolean // 기준선·HUD는 큰 화면이 영상일 때만 뜻이 있다
  hud: boolean
  onHud: () => void

}

interface Tool {
  label: string
  Icon: LucideIcon
  onClick: () => void
  shortcut?: ShortcutId
  pressed?: boolean
  mode?: boolean // 켜면 화면이 다른 상태로 바뀌는 도구(그리기). 켜짐을 면으로 채운다. 나머지 켜고 끄는 도구는 왼쪽 막대로만
  disabled?: boolean
  note?: string
}

// 둘째 열과 큰 화면 사이의 세로 도구 막대 (48px). 보기 · 지도 묶음, 맨 아래에 전체 화면.
// 단축키 창은 상단 바에 하나만 둔다
export function Rail(p: RailProps) {
  const videoNote = p.videoMain ? undefined : '큰 화면이 영상일 때 씁니다'
  const view: Tool[] = [
    { label: '보기 바꾸기', Icon: ArrowLeftRight, onClick: p.onSwap, note: '큰 화면과 작은 화면을 바꿉니다 (1 · 2)' },
    { label: '영상 다시 연결', Icon: RotateCw, onClick: p.onReconnect, shortcut: 'reconnect' },
    { label: '기준선', Icon: Crosshair, onClick: p.onReticle, pressed: p.reticle, disabled: !p.videoMain, note: videoNote },
    { label: 'HUD', Icon: Gauge, onClick: p.onHud, shortcut: 'hud', pressed: p.hud, disabled: !p.videoMain, note: videoNote },
  ]


  return (
    <nav className="rail" aria-label="보기 도구">
      <div className="rail-group" role="group" aria-label="보기">
        {view.map((t) => <RailButton key={t.label} {...t} />)}
      </div>
      <div className="rail-group rail-end">
        <RailButton label="전체 화면" Icon={Expand} onClick={p.onFullscreen} note="큰 화면을 전체 화면으로 · Esc로 나가기" />
      </div>
    </nav>
  )
}

function RailButton({ label, Icon, onClick, shortcut, pressed, mode, disabled, note }: Tool) {
  const key = shortcut ? shortcutKey(shortcut) : null
  let tip = label
  if (key) {
    tip += ` ${key}`
  }
  if (note) {
    tip += ` — ${note}`
  }

  let keyShortcut = key ?? undefined
  if (key === '?') {
    keyShortcut = 'Shift+/'
  }
  return (
    <button
      type="button"
      className={`rail-btn${mode ? ' is-mode' : ''}`}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      aria-label={label}
      aria-keyshortcuts={keyShortcut}
      aria-description={note}
      data-tip={tip}
      data-tip-side="left"
    >
      <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
  )
}
