import { Camera, ChevronRight, ListChecks, Trash2 } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { EventLogProps, LogEntry, LogKind } from '../lib/contract'
import { formatTime } from '../lib/labels'
import { StatusIcon, type Status } from './ui'

const LEVEL_LABEL: Record<Status, string> = { good: '정상', info: '정보', warning: '주의', serious: '경고', critical: '오류' }

const KIND_LABEL: Record<LogKind, string> = {
  link: '서버',
  device: '기체',
  session: '탐색',
  command: '명령',
  finding: '탐지',
  chat: '대상',
  area: '범위',
  video: '영상',
  decision: '판단',
}

// 최근 이벤트 카드에 보이는 최대 줄 수 (36 + 6 × 28 = 204px)
const COMPACT_ROWS = 6

// 줄 머리 표시: 상태 아이콘. 탐지 결과는 성공·정보가 아니라 지도 핀과 같은 노란 카메라 (일치도는 글에 있다)
function RowMark({ e }: { e: LogEntry }) {
  if (e.kind === 'finding') {
    return <span className="elog-pin" aria-hidden="true"><Camera size={9} strokeWidth={2.5} /></span>
  }
  return <StatusIcon status={e.level} size={13} />
}

// 이 브라우저가 본 일의 기록 (최신이 위, 최대 200개). 데이터는 useEventLog가 모은다.
// compact: 넓은 화면 기체 열 맨 아래 '최근 이벤트'. 최근 6줄까지, 열이 낮으면 들어가는 줄만 (넘치는 줄은 통째로 숨고
// 남는 높이는 보이는 줄이 나눠 가진다), 전체 기록은 '전체 보기'로 이벤트 로그 탭에서 본다
export function EventLog({ entries, onClear, compact, onShowAll }: EventLogProps) {
  if (compact) {
    const shown = entries.slice(0, COMPACT_ROWS)
    return (
      <section className="elog is-compact" aria-label="최근 이벤트" style={{ '--rows': shown.length } as CSSProperties}>
        <div className="elog-head">
          <h2 className="elog-title">최근 이벤트</h2>
          {onShowAll && (
            <button type="button" className="btn small ghost elog-all" onClick={onShowAll}>
              전체 보기<ChevronRight size={13} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>
        {entries.length === 0 ? (
          <p className="elog-none">아직 기록이 없습니다</p>
        ) : (
          <ol className="elog-list">
            {shown.map((e) => (
              <li key={e.id} className="elog-row" data-level={e.level} data-kind={e.kind}>
                <time className="elog-time mono" dateTime={new Date(e.ts).toISOString()}>{formatTime(e.ts)}</time>
                <RowMark e={e} />
                <span className="sr-only">{e.kind === 'finding' ? KIND_LABEL.finding : `${LEVEL_LABEL[e.level]} · ${KIND_LABEL[e.kind]}`}</span>
                <span className="elog-text" title={e.text}>{e.text}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    )
  }

  return (
    <section className="elog" aria-label="이벤트 로그">
      <div className="elog-head">
        <p className="elog-note">이 브라우저가 본 일만 기록합니다 · 새로고침하면 지워집니다</p>
        {entries.length > 0 && <span className="elog-count"><span className="num">{entries.length}</span>건</span>}
        <button type="button" className="btn small ghost" onClick={onClear} disabled={entries.length === 0}>
          <Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />지우기
        </button>
      </div>
      {entries.length === 0 ? (
        <div className="elog-empty">
          <span className="found-empty-icon" aria-hidden="true"><ListChecks size={20} strokeWidth={1.5} /></span>
          <strong>아직 기록이 없습니다</strong>
          <p>서버·기체 연결 변화, 탐색 시작·중지, 새 탐지 결과가 시각과 함께 쌓입니다.</p>
        </div>
      ) : (
        <ol className="elog-list">
          {entries.map((e) => (
            <li key={e.id} className="elog-row" data-level={e.level} data-kind={e.kind}>
              <time className="elog-time mono" dateTime={new Date(e.ts).toISOString()}>{formatTime(e.ts)}</time>
              <RowMark e={e} />
              <span className="sr-only">{e.kind === 'finding' ? '' : LEVEL_LABEL[e.level]}</span>
              <span className="elog-kind">{KIND_LABEL[e.kind]}</span>
              <span className="elog-text">{e.text}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
