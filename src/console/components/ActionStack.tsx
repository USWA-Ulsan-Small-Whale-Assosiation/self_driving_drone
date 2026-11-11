import { LoaderCircle, LocateFixed, Play, RefreshCw, Square } from 'lucide-react'
import type { ActionStackProps } from '../lib/contract'
import { StatusIcon, type Status } from './ui'

// 큰 영상 오른쪽 아래 명령 묶음 (240px, 전체 화면에서도 보인다).
// 탐색 중: 빨간 '탐색 중지' + Space · 중지하는 중: 대기 표시 · 준비됨: 파란 시작(하나뿐인 확인 창을 연다)
// · 준비 전: 꺼진 시작과 그 위에 다음에 할 일.
// 안내는 한 번에 하나, 두 줄까지만 (hud.css가 줄 높이를 고정해 위의 비행 정보가 움직이지 않는다).
// 시작·중지는 같은 <button> 하나라 상태가 바뀌어도 키보드 초점이 남는다 (못 누를 때는 aria-disabled).
export function ActionStack({ start, stop, onRequestStart, onStop, message, onLocate, canLocate, onReconnect }: ActionStackProps) {
  let note: { status: Status; text: string; live: boolean } | null = null
  if (stop.active && stop.note) {
    note = { status: 'warning', text: stop.note, live: true }
  } else if (message && message.status !== 'good') {
    note = { status: message.status, text: message.text, live: true }
  } else if (!stop.active && start.note) {
    note = { status: 'info', text: start.note, live: false }
  }

  let mode = 'idle'
  if (stop.active) {
    mode = stop.running ? 'running' : 'stopping'
  } else if (start.enabled) {
    mode = 'ready'
  }
  const disabled = stop.active ? stop.disabled : !start.enabled
  const waiting = stop.active ? stop.waiting : start.busy
  const hint = stop.running && !stop.waiting && !stop.disabled

  function locateDevice() {
    if (canLocate) {
      onLocate()
    }
  }

  function runCommand() {
    if (disabled) {
      return
    }
    if (stop.active) {
      onStop()
    } else {
      onRequestStart()
    }
  }

  let commandIcon = <Play size={13} fill="currentColor" aria-hidden="true" />
  if (waiting) {
    commandIcon = <LoaderCircle size={16} className="spin" aria-hidden="true" />
  } else if (stop.active) {
    commandIcon = <Square size={13} fill="currentColor" aria-hidden="true" />
  }

  return (
    <div className="action-stack" role="group" aria-label="탐색 명령" data-mode={mode}>
      {note && (
        <p className="action-note" data-status={note.status} role={note.live ? 'status' : undefined} title={note.text}>
          <StatusIcon status={note.status} size={12} />
          <span className="action-note-text">{note.text}</span>
        </p>
      )}
      {/* 보조 명령: 영상 칸이 넓을 때만 보인다 (hud.css) */}
      <button type="button" className="action-sub" onClick={locateDevice} aria-disabled={!canLocate || undefined} aria-label="지도를 기체 위치로">
        <LocateFixed size={16} strokeWidth={1.75} aria-hidden="true" />
        <span>기체 위치</span>
      </button>
      <button type="button" className="action-sub" onClick={onReconnect} aria-keyshortcuts="R">
        <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" />
        <span>영상 다시 연결</span>
        <kbd className="kbd action-sub-kbd" aria-hidden="true">R</kbd>
      </button>
      <button
        type="button"
        className={`btn action-btn ${stop.active ? 'danger stop-btn' : 'primary action-start'}${waiting ? ' is-waiting' : ''}`}
        aria-disabled={disabled || undefined}
        aria-keyshortcuts={hint ? 'Space' : undefined}
        aria-description={note && !note.live ? note.text : undefined}
        onClick={runCommand}
      >
        {commandIcon}
        <span className="stop-label">{stop.active ? stop.label : start.label}</span>
        {hint && <kbd className="kbd stop-kbd" aria-hidden="true">Space</kbd>}
      </button>
    </div>
  )
}
