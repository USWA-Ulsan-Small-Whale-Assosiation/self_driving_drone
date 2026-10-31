import { Play, Square } from 'lucide-react'
import { useState } from 'react'
import { errorMessage } from '../api/types'
import type { LinkState } from '../hooks/useSearchData'
import { useNow } from '../hooks/useNow'
import { SESSION_STATE_LABEL, formatArea, formatDuration } from '../lib/labels'
import { polygonAreaM2 } from '../lib/polygon'
import type { BackendStatus, ChatMessage, LatLng } from '../types'
import { Modal, StatusIcon, type Status } from './ui'

interface Check {
  name: string
  ok: boolean
  text: string
}

// 시작·중지와 탐색 진행 상황. 최종 판단은 백엔드가 한다.
export function ControlPanel({
  status,
  link,
  area,
  chat,
  foundCount,
  onStart,
  onStop,
}: {
  status: BackendStatus | null
  link: LinkState
  area: LatLng[] | null
  chat: ChatMessage[]
  foundCount: number
  onStart: () => Promise<void>
  onStop: () => Promise<void>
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

  const checks: Check[] = [
    {
      name: '탐색 대상',
      ok: targets.length > 0,
      text: targets.length > 0 ? `글 ${targets.length - photos}개 · 사진 ${photos}장` : '채팅으로 알려 주세요',
    },
    { name: '탐색 범위', ok: !!area, text: area ? formatArea(polygonAreaM2(area)) : '지도에 올가미로 그려 주세요' },
    { name: '기체 연결', ok: deviceOnline, text: deviceOnline ? '연결됨 (MQTT)' : status ? '연결 안 됨' : '확인 중' },
  ]
  const ready = linkOk && checks.every((c) => c.ok) && !active

  const run = async (fn: () => Promise<void>, okText: string) => {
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

  let title = '대기'
  let sub = '대상과 범위를 정하고 시작하세요'
  if (session && active) {
    title = SESSION_STATE_LABEL[session.state]
    sub = `${formatDuration((now - session.startedAt) / 1000)} 경과 · 범위 ${formatArea(polygonAreaM2(session.area))}`
  } else if (session) {
    title = '대기'
    sub = `지난 탐색: ${SESSION_STATE_LABEL[session.state]} · 탐지 ${foundCount}건`
  }

  return (
    <section className="panel control" aria-label="탐색 제어">
      <div className="phase-head">
        <div>
          <div className="phase-title">
            {active && <span className="pulse" aria-hidden="true" />}
            {title}
          </div>
          <div className="phase-sub">{sub}</div>
        </div>
      </div>

      {active ? (
        <div className="tiles three">
          <div className="tile">
            <div className="tile-label">탐지 결과</div>
            <div className="tile-value">
              {foundCount}
              <span className="unit">장</span>
            </div>
          </div>
          <div className="tile">
            <div className="tile-label">AI 확인</div>
            <div className="tile-value">
              {status?.ai.processed ?? 0}
              <span className="unit">장</span>
            </div>
          </div>
          <div className="tile">
            <div className="tile-label">확인 대기</div>
            <div className="tile-value">
              {status?.ai.pending ?? 0}
              <span className="unit">장</span>
            </div>
          </div>
        </div>
      ) : (
        <ul className="health">
          {checks.map((c) => (
            <li key={c.name}>
              <StatusIcon status={c.ok ? 'good' : 'info'} />
              <span className="health-name">{c.name}</span>
              <span className="health-text">{c.text}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="cmd-row">
        <button className="btn primary big" disabled={!ready || busy} onClick={() => setConfirm(true)}>
          <Play size={18} aria-hidden="true" />
          시작
        </button>
        <button
          className="btn danger big"
          disabled={!running || busy || !linkOk}
          onClick={() => void run(onStop, '중지 명령을 보냈습니다.')}
        >
          <Square size={16} aria-hidden="true" />
          중지
        </button>
      </div>
      {!linkOk && <p className="cmd-note">서버에 연결되지 않아 시작·중지를 보낼 수 없습니다.</p>}
      {message && (
        <p className="form-msg" role="status">
          <StatusIcon status={message.status} size={14} />
          {message.text}
        </p>
      )}

      <Modal open={confirm} onClose={() => setConfirm(false)} title="탐색을 시작할까요?">
        <dl className="kv">
          <dt>탐색 대상</dt>
          <dd>
            {targets
              .map((m) => m.text)
              .filter(Boolean)
              .join(' / ') || '참고 사진'}
            {photos > 0 && ` (사진 ${photos}장)`}
          </dd>
          <dt>탐색 범위</dt>
          <dd>{area ? formatArea(polygonAreaM2(area)) : '-'}</dd>
        </dl>
        <p className="muted small">기체가 그린 범위 안을 돌며 사진을 올리고, AI가 올라온 순서대로 대상과 비교합니다. 주변이 안전한지 확인하세요.</p>
        <div className="modal-actions">
          <button className="btn" onClick={() => setConfirm(false)}>
            취소
          </button>
          <button
            className="btn primary"
            onClick={() => {
              setConfirm(false)
              void run(onStart, '탐색을 시작했습니다.')
            }}
          >
            <Play size={16} aria-hidden="true" />
            시작
          </button>
        </div>
      </Modal>
    </section>
  )
}
