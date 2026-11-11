import { LoaderCircle, Square } from 'lucide-react'
import type { StopButtonProps } from '../lib/contract'

// 공용 중지 버튼. 글자·꺼짐·대기 표시는 모두 StopState(lib/mission.ts)를 따른다.
// 보낼 수 없을 때도 disabled 대신 aria-disabled를 써서, 누른 뒤 대기 중으로 바뀌어도 키보드 초점이 버튼에 남는다.
// keyHint: 'Space' 키 표시 (탐색 중에만 의미가 있어 대기 중에는 감춘다)
export function StopButton({ stop, onStop, className = '', keyHint = false }: StopButtonProps) {
  const hint = keyHint && stop.running && !stop.waiting && !stop.disabled
  return (
    <button
      type="button"
      className={`btn danger stop-btn${stop.waiting ? ' is-waiting' : ''}${className ? ` ${className}` : ''}`}
      aria-disabled={stop.disabled || undefined}
      aria-description={stop.note ?? undefined}
      onClick={() => {
        if (!stop.disabled) onStop()
      }}
      aria-keyshortcuts={hint ? 'Space' : undefined}
      title={stop.note ?? undefined}
    >
      {stop.waiting ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <Square size={13} fill="currentColor" aria-hidden="true" />}
      <span className="stop-label">{stop.label}</span>
      {hint && <kbd className="kbd stop-kbd" aria-hidden="true">Space</kbd>}
    </button>
  )
}
