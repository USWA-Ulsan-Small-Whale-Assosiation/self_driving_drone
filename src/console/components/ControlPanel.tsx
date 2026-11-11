import { LoaderCircle, Play } from 'lucide-react'
import type { ControlPanelProps } from '../lib/contract'
import { formatArea } from '../lib/labels'
import { polygonAreaM2 } from '../lib/polygon'
import { StopButton } from './StopButton'

export function ControlPanel({ status, area, readiness, command, start, stop, onRequestStart, onStop, onEditTarget, onDrawArea, showCommand }: ControlPanelProps) {
  const session = status?.session ?? null
  const active = session?.state === 'running' || session?.state === 'stopping'
  const targetDescriptions: string[] = []
  for (const target of readiness.targets) {
    const description = target.text.trim()
    if (description) {
      targetDescriptions.push(description)
    }
  }
  const targetText = targetDescriptions.join(' · ')
  const currentArea = active ? session.area : area
  const areaText = currentArea ? formatArea(polygonAreaM2(currentArea)) : '지정 안 됨'

  let editLabel = '등록'
  if (active) {
    editLabel = '조건 추가'
  } else if (readiness.targets.length > 0) {
    editLabel = '수정'
  }

  function requestStart() {
    if (start.enabled) {
      onRequestStart()
    }
  }

  return (
    <section className="mission" data-active={active} aria-label="탐색 운영">
      <header className="ms-head">
        <h2 className="ms-target-label">탐색 대상</h2>
        <button type="button" className="ms-edit" onClick={onEditTarget} disabled={command.busy}>
          {editLabel}
        </button>
      </header>

      <p className="ms-target-text" data-empty={!readiness.targets.length || undefined}>
        {targetText || (readiness.photos ? '등록한 참고 사진' : '등록된 대상 없음')}
      </p>
      {readiness.photos > 0 && <p className="ms-target-photos">참고 사진 {readiness.photos}장</p>}

      <dl className="ms-summary">
        <div className="ms-summary-row">
          <dt>탐색 범위</dt>
          <dd><span className="num">{areaText}</span>{!active && <button type="button" className="ms-edit" onClick={onDrawArea} disabled={command.busy}>{currentArea ? '변경' : '지정'}</button>}</dd>
        </div>
        {session && <div className="ms-summary-row">
          <dt>{active ? 'AI 처리' : '지난 AI 처리'}</dt>
          <dd className="num">{status?.ai.processed ?? 0}장 확인 · {status?.ai.pending ?? 0}장 대기</dd>
        </div>}
      </dl>

      {!active && <ul className="ms-readiness" aria-label={`시작 준비 ${readiness.readyCount}/${readiness.checks.length}`}>
        {readiness.checks.map((check) => {
          let label = '기체'
          if (check.id === 'target') {
            label = '대상'
          } else if (check.id === 'area') {
            label = '범위'
          }

          let state = check.ok ? '등록됨' : '필요'
          if (check.id === 'device') {
            state = check.ok ? '연결됨' : '연결 대기'
          }

          return (
            <li key={check.id} data-ok={check.ok} data-check={check.id}>
              <span>{label}</span>
              <span>{state}</span>
            </li>
          )
        })}
      </ul>}

      {showCommand && (
        <div className="ms-cmd">
          {stop.active ? <StopButton stop={stop} onStop={onStop} className="big block cmd-primary" /> : (
            <button type="button" className="btn primary big block cmd-primary" aria-disabled={!start.enabled || undefined} aria-description={start.note ?? undefined} onClick={requestStart}>
              {start.busy ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <Play size={13} fill="currentColor" strokeWidth={0} aria-hidden="true" />}
              {start.label}
            </button>
          )}
        </div>
      )}
      {stop.active && stop.note && <p className="ms-note">{stop.note}</p>}
      {command.message && <p className="form-msg ms-msg" role="status" data-status={command.message.status}>{command.message.text}</p>}
    </section>
  )
}
