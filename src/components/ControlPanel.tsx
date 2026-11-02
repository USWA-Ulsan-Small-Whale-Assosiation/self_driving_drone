import { ArrowUpRight, Check, Circle, LoaderCircle, Play, Square } from 'lucide-react'
import { useState } from 'react'
import { errorMessage } from '../api/types'
import type { LinkState } from '../hooks/useSearchData'
import { useNow } from '../hooks/useNow'
import { SESSION_STATE_LABEL, formatArea, formatDuration } from '../lib/labels'
import { polygonAreaM2 } from '../lib/polygon'
import type { BackendStatus, ChatMessage, LatLng } from '../types'
import { Modal, StatusIcon, type Status } from './ui'

export function ControlPanel({ status, link, area, chat, foundCount, onStart, onStop, onEditTarget, onDrawArea }: {
  status: BackendStatus | null
  link: LinkState
  area: LatLng[] | null
  chat: ChatMessage[]
  foundCount: number
  onStart: () => Promise<void>
  onStop: () => Promise<void>
  onEditTarget: () => void
  onDrawArea: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ status: Status; text: string } | null>(null)
  const now = useNow(1000)
  const session = status?.session ?? null
  const running = session?.state === 'running'
  const active = running || session?.state === 'stopping'
  const linkOk = link === 'ok' || link === 'stale'
  const deviceOnline = status?.device.online ?? false
  const targets = chat.filter((m) => m.role === 'user')
  const photos = targets.filter((m) => m.imageUrl).length
  const texts = targets.filter((m) => m.text.trim()).length
  const hasArea = !!area && area.length >= 3 && polygonAreaM2(area) >= 100
  const checks = [
    { name: '탐색 대상', ok: targets.length > 0, text: targets.length ? `설명 ${texts}개${photos ? ` · 사진 ${photos}장` : ''}` : '찾을 대상 설명하기', action: onEditTarget },
    { name: '탐색 범위', ok: hasArea, text: hasArea && area ? formatArea(polygonAreaM2(area)) : '지도에 범위 그리기', action: onDrawArea },
    { name: '기체 연결', ok: deviceOnline && linkOk, text: !linkOk ? '서버 연결 확인 중' : deviceOnline ? '연결 확인됨' : '기체 연결을 확인하세요', action: null },
  ]
  const readyCount = checks.filter((c) => c.ok).length
  const ready = linkOk && readyCount === checks.length && !active
  const elapsed = session ? formatDuration(((session.endedAt ?? now) - session.startedAt) / 1000) : '0:00'
  const processed = status?.ai.processed ?? 0
  const pending = status?.ai.pending ?? 0
  const title = active ? running ? '범위를 탐색하고 있습니다' : '기체 응답을 기다립니다' : session ? SESSION_STATE_LABEL[session.state] : ready ? '탐색할 준비가 되었습니다' : '탐색을 준비하세요'
  const nextStep = !linkOk ? '서버에 연결되면 탐색을 시작할 수 있습니다.' : !targets.length ? '아래에서 찾을 대상을 글이나 사진으로 알려주세요.' : !hasArea ? '지도에 탐색할 범위를 그려주세요.' : !deviceOnline ? '기체가 연결되면 탐색을 시작할 수 있습니다.' : '대상과 범위를 확인한 뒤 탐색을 시작하세요.'
  const Preparation = session ? 'details' : 'div'
  const PreparationHeading = session ? 'summary' : 'div'

  const run = async (fn: () => Promise<void>, okText: string) => {
    if (busy) return
    setBusy(true)
    setMessage(null)
    try {
      await fn()
      setMessage({ status: 'good', text: okText })
    } catch (e) {
      setMessage({ status: 'serious', text: errorMessage(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={`panel control${active ? ' is-active' : ''}`} aria-label="탐색 제어">
      <div className="control-kicker"><span>탐색 운영</span><span className={`phase-badge${active ? ' active' : ready ? ' ready' : ''}`}>{active && <span className="pulse" aria-hidden="true" />}{active && session ? SESSION_STATE_LABEL[session.state] : ready ? '준비 완료' : session ? '탐색 종료' : '준비 중'}</span></div>
      <div className="phase-head">
        <div>
          <h1 className="phase-title">{title}</h1>
          <p className="phase-sub">{active ? `지정한 ${formatArea(polygonAreaM2(session.area))} 범위의 사진을 확인합니다.` : session ? `지난 탐색 ${elapsed} 진행 · 결과 ${foundCount}건${pending ? ' · 남은 사진 확인 중' : ''}` : nextStep}</p>
        </div>
      </div>

      {active || session ? (
        <>
          <div className="mission-stats" aria-label="탐색 통계">
            <div><span>진행 시간</span><strong className="mono">{elapsed}</strong></div>
            <div><span>탐지 결과</span><strong>{foundCount}<small>건</small></strong></div>
            <div><span>AI 확인</span><strong>{processed}<small>장</small></strong></div>
          </div>
          <div className="processing-line"><span className={pending > 0 ? 'processing-dot working' : 'processing-dot'} /><span>{pending > 0 ? `사진 ${pending}장 확인 대기` : active ? '새 사진을 기다리고 있습니다' : '업로드된 사진 확인 완료'}</span></div>
        </>
      ) : null}

      {!active && (
        <Preparation className="preparation">
          <PreparationHeading className="preparation-label"><span>{session ? '다음 탐색 준비' : '시작 전 확인'}</span><span>{readyCount} / {checks.length}{session && <span className="preparation-toggle" aria-hidden="true">⌄</span>}</span></PreparationHeading>
          <ul className="readiness-list">
            {checks.map((c) => (
              <li key={c.name} className={c.ok ? 'complete' : ''}>
                {c.action ? <button className="readiness-row" onClick={c.action} disabled={busy}><span className="readiness-check">{c.ok ? <Check size={13} /> : <Circle size={13} />}</span><span className="readiness-copy"><span>{c.name}</span><small>{c.text}</small></span><ArrowUpRight size={15} className="readiness-arrow" aria-hidden="true" /></button> : <div className="readiness-row"><span className="readiness-check">{c.ok ? <Check size={13} /> : <Circle size={13} />}</span><span className="readiness-copy"><span>{c.name}</span><small>{c.text}</small></span><span className={`connection-dot${c.ok ? ' online' : ''}`} aria-hidden="true" /></div>}
              </li>
            ))}
          </ul>
        </Preparation>
      )}

      <div className="cmd-row">
        {active ? <button className="btn danger big block" disabled={!running || busy || !linkOk || !deviceOnline} onClick={() => void run(onStop, '중지 명령을 보냈습니다.')}>
          {busy || !running ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <Square size={15} fill="currentColor" aria-hidden="true" />}{busy ? '중지 명령 전송 중' : running ? '탐색 중지' : '중지 응답 대기 중'}
        </button> : <button className="btn primary big block" disabled={!ready || busy} onClick={() => { setMessage(null); setConfirm(true) }}>
          {busy ? <LoaderCircle size={17} className="spin" aria-hidden="true" /> : <Play size={16} fill="currentColor" aria-hidden="true" />}{busy ? '탐색 시작 중' : session ? '이 범위로 다시 탐색' : '탐색 시작'}
        </button>}
      </div>
      {active && (!linkOk || !deviceOnline) && <p className="cmd-note">{!linkOk ? '서버 연결이 끊겨 명령을 보낼 수 없습니다.' : '기체 연결이 끊겨 중지 명령을 보낼 수 없습니다.'}</p>}
      {session && !active && !ready && <p className="cmd-note">{nextStep}</p>}
      {message && <p className="form-msg" role="status"><StatusIcon status={message.status} size={14} />{message.text}</p>}

      <Modal open={confirm} onClose={() => setConfirm(false)} title="탐색 시작 전 확인">
        <p className="confirm-intro">아래 대상과 범위로 탐색을 시작합니다.</p>
        <dl className="kv confirm-details">
          <dt>탐색 대상</dt><dd>{targets.map((m) => m.text).filter(Boolean).join(' / ') || '참고 사진'}{photos > 0 && ` · 사진 ${photos}장`}</dd>
          <dt>탐색 범위</dt><dd>{area ? formatArea(polygonAreaM2(area)) : '지정되지 않음'}</dd>
          <dt>기체 상태</dt><dd>{deviceOnline && linkOk ? '연결 확인됨' : '연결을 확인하세요'}</dd>
        </dl>
        <p className="muted small">기체가 범위 안을 돌며 사진을 올리고 AI가 대상과 비교합니다. 주변이 안전한지 확인하세요.</p>
        {!ready && <p className="form-msg" role="alert"><StatusIcon status="warning" size={14} />준비 상태가 바뀌었습니다. 대상·범위·연결을 다시 확인하세요.</p>}
        <div className="modal-actions"><button className="btn" onClick={() => setConfirm(false)}>취소</button><button className="btn primary" disabled={!ready || busy} onClick={() => {
          if (!ready || busy) return
          setConfirm(false)
          void run(onStart, '탐색을 시작했습니다.')
        }}><Play size={15} aria-hidden="true" />탐색 시작</button></div>
      </Modal>
    </section>
  )
}
