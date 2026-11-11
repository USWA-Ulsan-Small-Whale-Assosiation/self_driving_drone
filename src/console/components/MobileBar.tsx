import { LoaderCircle, LocateFixed, Play, Square, Video } from 'lucide-react'
import type { StartState, StopState } from '../lib/mission'

export interface CommandBarProps {
  variant: 'column' | 'mobile'
  showReason: boolean // 휴대폰: 운영 탭이 열려 있으면 같은 안내가 바로 위에 있으므로 감춘다
  start: StartState
  stop: StopState
  onRequestStart: () => void
  onStop: () => void
  onShowVideo: () => void
  onLocateDevice: () => void
  canLocate: boolean
}

// 시작·중지 주 버튼. 탐색 중에는 빨간 중지, 아니면 파란 시작(확인 창을 연다).
// 두 경우 모두 같은 <button>이라 상태가 바뀌어도 키보드 초점이 남는다. 대기 중에는 disabled 대신 aria-disabled로 초점을 지킨다
function PrimaryCommand({ start, stop, onRequestStart, onStop }: Pick<CommandBarProps, 'start' | 'stop' | 'onRequestStart' | 'onStop'>) {
  if (stop.active) {
    return (
      <button
        type="button"
        className={`btn danger cmd-primary stop-btn${stop.waiting ? ' is-waiting' : ''}`}
        aria-disabled={stop.disabled || undefined}
        aria-description={stop.note ?? undefined}
        onClick={() => { if (!stop.disabled) onStop() }}
      >
        {stop.waiting ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <Square size={13} fill="currentColor" aria-hidden="true" />}
        {stop.label}
      </button>
    )
  }
  return (
    <button
      type="button"
      className="btn primary cmd-primary"
      aria-disabled={!start.enabled || undefined}
      aria-description={start.note ?? undefined}
      onClick={() => { if (start.enabled) onRequestStart() }}
    >
      {start.busy ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <Play size={13} fill="currentColor" aria-hidden="true" />}
      {start.label}
    </button>
  )
}

// 기체 열 아래 명령 줄(52px, 세 칸) / 휴대폰 아래 고정 명령 줄(주 버튼 하나)
export function CommandBar(p: CommandBarProps) {
  const reason = p.stop.active ? p.stop.note : p.start.note
  return (
    <div className={`cmdbar is-${p.variant}`} role="group" aria-label="탐색 명령">
      {p.variant === 'column' && (
        <>
          <button type="button" className="btn cmd-aux" onClick={p.onShowVideo} aria-label="영상 크게 보기">
            <Video size={16} strokeWidth={1.75} aria-hidden="true" /><span>영상</span>
          </button>
          <button type="button" className="btn cmd-aux" onClick={p.onLocateDevice} disabled={!p.canLocate} aria-label="지도에서 기체 위치로 이동">
            <LocateFixed size={16} strokeWidth={1.75} aria-hidden="true" /><span>위치</span>
          </button>
        </>
      )}
      <PrimaryCommand {...p} />
      {p.variant === 'mobile' && p.showReason && reason && <p className="cmd-reason">{reason}</p>}
    </div>
  )
}

// 휴대폰에서 큰 화면 오른쪽 아래에 늘 떠 있는 중지 버튼 (탐색 중에만)
export function StopFab({ stop, onStop }: { stop: StopState; onStop: () => void }) {
  if (!stop.active) return null
  return (
    <button type="button" className={`stop-fab${stop.waiting ? ' is-waiting' : ''}`} aria-disabled={stop.disabled || undefined} onClick={() => { if (!stop.disabled) onStop() }} aria-label={stop.note ? `${stop.label} · ${stop.note}` : stop.label}>
      {stop.waiting ? <LoaderCircle size={22} className="spin" aria-hidden="true" /> : <Square size={18} fill="currentColor" aria-hidden="true" />}
      {/* '대기'는 기체 카드·상단 바에서 쉬는 상태라는 뜻이라 쓰지 않는다: 아직 멈추는 중이다 */}
      <span className="stop-fab-label">{stop.waiting ? '중지 중' : '중지'}</span>
    </button>
  )
}
