import { Check, ChevronLeft, ChevronRight, Copy, Download, ImageOff, MapPin, MapPinOff } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FindingModalProps, FoundPhotosProps } from '../lib/contract'
import { findingsCsv } from '../lib/findingsCsv'
import { formatCoord, formatTime } from '../lib/labels'
import type { Finding } from '../types'
import { StopButton } from './StopButton'
import { Modal } from './ui'

type FindingSort = 'latest' | 'score'
type CopyState = 'idle' | 'copying' | 'copied' | 'failed'

const HIGH_MATCH = 0.8
// 목록을 누르는 동안 새 결과가 맨 위에 끼어들면 누른 자리의 사진이 바뀐다. 누른 뒤 이 시간 동안은 순서를 붙잡아 둔다
const HOLD_MS = 700
function pct(score: number) {
  return Math.round(score * 100)
}

function formatDate(timestamp: number) {
  const date = new Date(timestamp)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}.${month}.${day}`
}

// 탐지 결과: 사진·후보 번호·일치도·시각을 한 줄에, 위치 이동은 별도 버튼으로 둔다.
export function FoundPhotos({ findings, selectedId, onSelect, active, onLocate, onReviewOrderChange }: FoundPhotosProps) {
  const [sort, setSort] = useState<FindingSort>('latest')
  const [highMatchOnly, setHighMatchOnly] = useState(false)
  const [exportMessage, setExportMessage] = useState('')
  const highMatchCount = findings.filter((finding) => finding.score >= HIGH_MATCH).length
  const ordinals = useMemo(() => {
    const numbers = new Map<string, number>()
    findings.forEach((finding, index) => {
      numbers.set(finding.id, index + 1)
    })
    return numbers
  }, [findings])
  const visibleFindings = useMemo(() => {
    // 원래 순서(API 순서)는 그대로 두고 복사본만 정렬한다
    const matching: { finding: Finding; index: number }[] = []
    findings.forEach((finding, index) => {
      if (!highMatchOnly || finding.score >= HIGH_MATCH) {
        matching.push({ finding, index })
      }
    })

    matching.sort((first, second) => {
      if (sort === 'score') {
        const scoreDifference = second.finding.score - first.finding.score
        if (scoreDifference) {
          return scoreDifference
        }
      }

      const timeDifference = second.finding.ts - first.finding.ts
      if (timeDifference) {
        return timeDifference
      }
      // 점수와 시각이 같으면 API에서 뒤에 온 결과를 먼저 보여 준다.
      return second.index - first.index
    })

    return matching.map((item) => item.finding)
  }, [findings, sort, highMatchOnly])

  useEffect(() => {
    onReviewOrderChange(visibleFindings)
  }, [visibleFindings, onReviewOrderChange])

  // 누르기 시작한 순간의 목록을 잠깐 그대로 보여 준다 (그사이 들어온 결과는 손을 뗀 뒤에 나타난다)
  const [held, setHeld] = useState<Finding[] | null>(null)
  useEffect(() => {
    if (!held) {
      return
    }
    const id = window.setTimeout(() => setHeld(null), HOLD_MS)
    return () => clearTimeout(id)
  }, [held])
  let shown = visibleFindings
  if (held && held.every((finding) => ordinals.has(finding.id))) {
    shown = held
  }

  // 상세 창에서 이전·다음으로 넘기면 목록에서도 그 사진이 보이게 한다 (숨겨진 탭이면 아무 일도 없다)
  const listRef = useRef<HTMLUListElement>(null)
  useEffect(() => {
    if (!selectedId) {
      return
    }
    const el = listRef.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(selectedId)}"]`)
    if (el && el.offsetParent !== null) {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }, [selectedId])

  const filteredOut = highMatchOnly && findings.length > 0
  let emptyTitle = '탐지 결과 없음'
  let emptyDescription = '대상과 범위를 지정하고 탐색을 시작하세요.'
  if (filteredOut) {
    emptyTitle = '80% 이상인 결과 없음'
    emptyDescription = '전체 결과에서 다른 후보를 확인하세요.'
  } else if (active) {
    emptyTitle = '탐지 결과 대기 중'
    emptyDescription = '후보 사진이 발견되면 이곳에 표시됩니다.'
  }

  function exportVisible() {
    if (visibleFindings.length === 0) {
      return
    }
    const csv = findingsCsv(visibleFindings)
    const file = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(file)
    const anchor = document.createElement('a')
    const date = new Date().toISOString().slice(0, 10)
    anchor.href = url
    anchor.download = `USWA-findings-${highMatchOnly ? 'high-match' : 'all'}-${date}.csv`
    anchor.hidden = true
    document.body.append(anchor)
    anchor.click()
    anchor.remove()
    // 다운로드가 URL을 읽은 다음 해제한다.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setExportMessage(`${highMatchOnly ? '80% 이상' : '전체'} 결과 ${visibleFindings.length}건의 CSV 다운로드를 요청했습니다.`)
  }

  return (
    <section className="found" aria-label="탐지 결과 검토">
      {findings.length > 0 && (
        <div className="found-head">
          <div className="found-bar">
            <div className="found-seg" role="group" aria-label="일치도 필터">
              <button type="button" className="found-seg-btn" aria-pressed={!highMatchOnly} onClick={() => setHighMatchOnly(false)}>
                전체<span className="found-seg-count num">{findings.length}</span>
              </button>
              <button type="button" className="found-seg-btn" aria-pressed={highMatchOnly} onClick={() => setHighMatchOnly(true)}>
                80% 이상<span className="found-seg-count num">{highMatchCount}</span>
              </button>
            </div>
            {active && <span className="found-live" role="img" aria-label="실시간 갱신 중"><span className="found-live-dot" aria-hidden="true" /><span className="found-live-text" aria-hidden="true">실시간</span></span>}
            <label className="found-sort">
              <span className="sr-only">탐지 결과 정렬</span>
              <select value={sort} onChange={(event) => setSort(event.target.value as FindingSort)}>
                <option value="latest">최신순</option>
                <option value="score">일치도순</option>
              </select>
            </label>
            <button type="button" className="btn small ghost found-export" onClick={exportVisible} disabled={!visibleFindings.length} aria-label={`${highMatchOnly ? '80% 이상' : '전체'} 탐지 결과 ${visibleFindings.length}건 CSV로 저장`} data-tip="CSV 저장" data-tip-side="left">
              <Download size={14} aria-hidden="true" /><span className="found-export-label">{highMatchOnly ? '필터 결과 CSV' : '전체 CSV'}</span>
            </button>
          </div>
          <p className="sr-only" aria-live="polite">{highMatchOnly ? `전체 ${findings.length}건 중 ${visibleFindings.length}건 표시` : `${findings.length}건의 후보 사진`}</p>
          <p className="sr-only" aria-live="polite">{exportMessage}</p>
        </div>
      )}

      {visibleFindings.length === 0 ? (
        <div className="found-empty">
          <strong>{emptyTitle}</strong>
          <p>{emptyDescription}</p>
          {filteredOut && (
            <button type="button" className="btn small" onClick={() => setHighMatchOnly(false)}>전체 결과 보기</button>
          )}
        </div>
      ) : (
        <ul ref={listRef} className="film" onPointerDown={() => setHeld(visibleFindings)}>
          {shown.map((f) => {
            const selected = f.id === selectedId
            const ordinal = ordinals.get(f.id)
            return (
              <li key={f.id} className="film-item" data-id={f.id} data-selected={selected || undefined}>
                <button
                  type="button"
                  className="film-thumb"
                  onClick={() => onSelect(f)}
                  aria-label={`후보 ${ordinal}, ${formatTime(f.ts)} 탐지 사진, 일치도 ${pct(f.score)}%, 상세 보기`}
                  aria-current={selected || undefined}
                >
                  <Thumb src={f.imageUrl} alt={`${formatTime(f.ts)}에 촬영한 탐지 사진`} />
                  <span className="film-caption">
                    <span className="film-heading">
                      <span className="film-candidate">후보 <span className="num">{ordinal}</span></span>
                      <span className="film-score num" data-high={f.score >= HIGH_MATCH || undefined}>{pct(f.score)}%</span>
                    </span>
                    <time className="film-time num" dateTime={new Date(f.ts).toISOString()}>{formatTime(f.ts)}</time>
                  </span>
                </button>
                {/* 행의 상세 보기와 별개인 형제 버튼으로, 키보드·터치에서 항상 접근할 수 있다. */}
                {f.position ? (
                  <button
                    type="button"
                    className="film-locate"
                    onClick={() => onLocate(f)}
                    aria-label={`후보 ${ordinal} 촬영 위치 지도에서 보기`}
                    data-tip="지도에서 보기"
                    data-tip-side="left"
                  >
                    <MapPin size={14} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                ) : (
                  <span className="film-nopos" role="img" aria-label="위치 정보 없음" data-tip="위치 정보 없음" data-tip-side="left">
                    <MapPinOff size={14} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

// 사진이 없거나 깨졌을 때 빈 칸 대신 알린다
function Thumb({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <span className="film-img film-broken" role="img" aria-label={`${alt} (불러오지 못함)`}>
        <ImageOff size={18} strokeWidth={1.5} aria-hidden="true" />
      </span>
    )
  }
  return <img className="film-img" src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(true)} />
}

export function FindingModal({ finding, onClose, findings, onSelect, onLocate, stop, onStop }: FindingModalProps) {
  // 창이 영상 위 중지 버튼·FAB·명령 줄을 덮으므로 탐색 중에는 창 머리에도 중지 버튼을 둔다
  const head = stop.active ? <StopButton stop={stop} onStop={onStop} className="modal-stop" /> : undefined
  return (
    <Modal open={!!finding} onClose={onClose} title="탐지 결과" wide full head={head}>
      {finding && <FindingDetails finding={finding} findings={findings} onSelect={onSelect} onLocate={onLocate} />}
    </Modal>
  )
}

function FindingDetails({ finding: f, findings, onSelect, onLocate }: {
  finding: Finding
  findings: Finding[]
  onSelect: (f: Finding) => void
  onLocate: (f: Finding) => void
}) {
  const coords = f.position ? `${formatCoord(f.position.lat)}, ${formatCoord(f.position.lng)}` : null
  const currentIndex = findings.findIndex((item) => item.id === f.id)
  const previous = currentIndex > 0 ? findings[currentIndex - 1] : undefined
  const next = currentIndex >= 0 ? findings[currentIndex + 1] : undefined
  const score = pct(f.score)
  const reason = f.reason.trim()

  // ← → 로 이전·다음 (창 안에서만. 입력 칸에 있을 때는 그대로 둔다)
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return
      }
      const target = event.target as HTMLElement | null
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) {
        return
      }
      if (event.key === 'ArrowLeft' && previous) {
        event.preventDefault()
        onSelect(previous)
      }
      if (event.key === 'ArrowRight' && next) {
        event.preventDefault()
        onSelect(next)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [previous, next, onSelect])

  return (
    <div className="fd" data-actions={coords ? '' : undefined}>
      {/* 일치도·시각은 바로 옆(휴대폰은 바로 아래)에 있으므로 사진 위에 되풀이하지 않는다 */}
      <figure className="fd-figure">
        <DetailPhoto key={f.id} src={f.imageUrl} alt={`${formatTime(f.ts)}에 촬영한 탐지 사진 원본`} />
      </figure>

      <div className="fd-side">
        <div className="fd-score">
          <span className="fd-label">일치도</span>
          <strong className="fd-score-num" data-high={f.score >= HIGH_MATCH || undefined}>{score}<span className="fd-unit">%</span></strong>
          <span className="fd-bar" aria-hidden="true"><span style={{ width: `${score}%` }} /></span>
          <span className="fd-hint">AI 비교 점수이며 발견을 확정하는 값이 아닙니다.</span>
        </div>
        <dl className="fd-kv">
          <div>
            <dt>AI 판단</dt>
            <dd className={reason ? undefined : 'muted'}>{reason || '판단 근거가 제공되지 않았습니다.'}</dd>
          </div>
          <div>
            <dt>촬영 시각</dt>
            <dd><span className="num">{formatDate(f.ts)}</span> <span className="mono">{formatTime(f.ts)}</span></dd>
          </div>
          <div>
            <dt>촬영 위치</dt>
            <dd className={coords ? 'mono' : 'muted'}>{coords ?? '위치 정보 없음 · 사진만 볼 수 있습니다'}</dd>
          </div>
          {f.targetPosition && (
            <div>
              <dt>발견 위치 (추정)</dt>
              <dd className="mono">
                {formatCoord(f.targetPosition.lat)}, {formatCoord(f.targetPosition.lng)}
                {f.targetDistanceM != null && f.targetBearingDeg != null && ` · 촬영 지점에서 ${f.targetBearingDeg}° 방향 ${f.targetDistanceM.toFixed(1)} m`}
              </dd>
            </div>
          )}
        </dl>
      </div>

      {/* 좌표 복사·지도에서 보기: 정보 칸 아래 자기 줄 (가로 휴대폰에서 정보 칸만 스크롤하고 이 줄은 늘 보인다) */}
      {coords && <FindingActions key={f.id} finding={f} coords={coords} onLocate={onLocate} />}

      {findings.length > 0 && currentIndex >= 0 && (
        <nav className="fd-nav" aria-label="탐지 결과 넘기기">
          <button type="button" className="btn" disabled={!previous} onClick={() => previous && onSelect(previous)} aria-keyshortcuts="ArrowLeft" data-tip="이전 결과 ←" data-tip-side="top">
            <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />이전
          </button>
          <span className="fd-pos" aria-live="polite">
            <span className="num">{currentIndex + 1}</span>
            <span className="fd-pos-sep">/</span>
            <span className="num">{findings.length}</span>
            <span className="fd-keys" aria-hidden="true">← → 키로 이동</span>
          </span>
          <button type="button" className="btn" disabled={!next} onClick={() => next && onSelect(next)} aria-keyshortcuts="ArrowRight" data-tip="다음 결과 →" data-tip-side="top">
            다음<ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </nav>
      )}
    </div>
  )
}

// 사진을 불러오는 동안 4:3 검은 칸을 지켜 창 크기가 흔들리지 않게 한다
function DetailPhoto({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <span className="fd-photo fd-broken" role="img" aria-label={`${alt} (불러오지 못함)`}>
        <ImageOff size={24} strokeWidth={1.5} aria-hidden="true" />
        사진을 불러오지 못했습니다
      </span>
    )
  }
  return <img className="fd-photo" src={src} alt={alt} decoding="async" onError={() => setFailed(true)} />
}

function FindingActions({ finding, coords, onLocate }: {
  finding: Finding
  coords: string
  onLocate: (f: Finding) => void
}) {
  const [copyState, setCopyState] = useState<CopyState>('idle')
  const copyRequest = useRef(0)

  // 결과를 넘길 때 이 부분만 새로 그려 이전·다음 버튼의 키보드 초점을 지킨다
  useEffect(() => {
    return () => {
      copyRequest.current += 1
    }
  }, [])

  async function copyCoordinates() {
    const request = ++copyRequest.current
    setCopyState('copying')
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable')
      }
      await navigator.clipboard.writeText(coords)
      if (request === copyRequest.current) {
        setCopyState('copied')
      }
    } catch {
      if (request === copyRequest.current) {
        setCopyState('failed')
      }
    }
  }

  let copyLabel = '좌표 복사'
  if (copyState === 'copied') {
    copyLabel = '복사됨'
  } else if (copyState === 'copying') {
    copyLabel = '복사 중…'
  }

  return (
    <div className="fd-actions-wrap">
      <div className="fd-actions">
        <button type="button" className="btn" onClick={copyCoordinates} disabled={copyState === 'copying'}>
          {copyState === 'copied' ? <Check size={15} strokeWidth={2} aria-hidden="true" /> : <Copy size={15} strokeWidth={1.75} aria-hidden="true" />}
          {copyLabel}
        </button>
        <button type="button" className="btn primary" onClick={() => onLocate(finding)}>
          <MapPin size={15} strokeWidth={1.75} aria-hidden="true" />지도에서 보기
        </button>
      </div>
      <div className="fd-feedback" aria-live="polite">
        {copyState === 'copied' && <p className="muted" role="status">촬영 좌표를 복사했습니다.</p>}
        {copyState === 'failed' && <p className="error-text" role="alert">좌표를 복사하지 못했습니다. 위 좌표를 선택해 직접 복사해 주세요.</p>}
      </div>
    </div>
  )
}
