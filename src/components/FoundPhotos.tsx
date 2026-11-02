import { Check, ChevronLeft, ChevronRight, Copy, Images, MapPin } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { formatCoord, formatTime } from '../lib/labels'
import type { Finding } from '../types'
import { Modal } from './ui'

type FindingSort = 'latest' | 'score'
type CopyState = 'idle' | 'copying' | 'copied' | 'failed'

export function FoundPhotos({
  findings,
  selectedId,
  onSelect,
  active,
  onLocate,
  onReviewOrderChange,
}: {
  findings: Finding[]
  selectedId: string | null
  onSelect: (f: Finding) => void
  active: boolean
  onLocate?: (f: Finding) => void
  onReviewOrderChange?: (findings: Finding[]) => void
}) {
  const [sort, setSort] = useState<FindingSort>('latest')
  const [highMatchOnly, setHighMatchOnly] = useState(false)
  const highMatchCount = findings.filter((f) => f.score >= 0.8).length
  const visibleFindings = useMemo(() => {
    // Sort a copy so review controls never change the API's source order.
    return findings
      .map((finding, index) => ({ finding, index }))
      .filter(({ finding }) => !highMatchOnly || finding.score >= 0.8)
      .sort((a, b) => (
        (sort === 'score' ? b.finding.score - a.finding.score : 0)
        || b.finding.ts - a.finding.ts
        || b.index - a.index
      ))
      .map(({ finding }) => finding)
  }, [findings, sort, highMatchOnly])

  useEffect(() => {
    onReviewOrderChange?.(visibleFindings)
  }, [visibleFindings, onReviewOrderChange])

  return (
    <section className="found-review" aria-label="탐지 결과 검토">
      <div className="found-toolbar">
        <div className="found-filters" role="group" aria-label="일치도 필터">
          <button
            type="button"
            className={`found-filter${!highMatchOnly ? ' active' : ''}`}
            aria-pressed={!highMatchOnly}
            onClick={() => setHighMatchOnly(false)}
          >
            전체 <span>{findings.length}</span>
          </button>
          <button
            type="button"
            className={`found-filter${highMatchOnly ? ' active' : ''}`}
            aria-pressed={highMatchOnly}
            onClick={() => setHighMatchOnly(true)}
          >
            80% 이상 <span>{highMatchCount}</span>
          </button>
        </div>
        <label className="found-sort">
          <span className="sr-only">탐지 결과 정렬</span>
          <select value={sort} onChange={(event) => setSort(event.target.value as FindingSort)}>
            <option value="latest">최신순</option>
            <option value="score">일치도 높은 순</option>
          </select>
        </label>
      </div>
      <p className="found-count muted small" aria-live="polite">
        {highMatchOnly ? `전체 ${findings.length}건 중 ${visibleFindings.length}건 표시` : `${findings.length}건의 탐지 결과`}
        {active && <span className="found-updating"> · 탐색 중</span>}
      </p>
      {visibleFindings.length === 0 ? (
        <div className="found-empty">
          <Images size={28} aria-hidden="true" />
          <strong>{highMatchOnly && findings.length > 0 ? '80% 이상인 사진이 없습니다' : '아직 탐지 결과가 없습니다'}</strong>
          <p className="muted small">
            {highMatchOnly && findings.length > 0
              ? '전체 결과에서 다른 사진의 일치도와 판단 근거를 확인해 보세요.'
              : active
                ? '대상과 비슷한 사진이 발견되면 이곳에 표시됩니다.'
                : '대상과 탐색 범위를 정한 뒤 탐색을 시작해 주세요.'}
          </p>
          {highMatchOnly && findings.length > 0 && (
            <button type="button" className="btn" onClick={() => setHighMatchOnly(false)}>전체 결과 보기</button>
          )}
        </div>
      ) : (
        <ul className="found-grid">
          {visibleFindings.map((f) => (
            <li key={f.id} className={`found-item${f.id === selectedId ? ' selected' : ''}`}>
              <button
                type="button"
                className={`found-card${f.id === selectedId ? ' selected' : ''}`}
                onClick={() => onSelect(f)}
                aria-label={`${formatTime(f.ts)} 탐지 사진, 일치도 ${Math.round(f.score * 100)}%, 상세 보기`}
              >
                <img src={f.imageUrl} alt={`${formatTime(f.ts)}에 촬영한 탐지 사진`} loading="lazy" />
                <span className="found-card-body">
                  <span className="found-info">
                    <span className="found-score">{Math.round(f.score * 100)}% <span>일치</span></span>
                    <time dateTime={new Date(f.ts).toISOString()}>{formatTime(f.ts)}</time>
                  </span>
                  <span className="found-reason">{f.reason.trim() || '판단 근거가 제공되지 않았습니다.'}</span>
                  <span className="found-detail-label">사진 자세히 보기</span>
                </span>
              </button>
              <div className="found-location">
                {f.position && onLocate ? (
                  <button type="button" className="found-locate" onClick={() => onLocate(f)} aria-label={`${formatTime(f.ts)} 탐지 사진의 촬영 위치 지도에서 보기`}>
                    <MapPin size={13} aria-hidden="true" /> 지도에서 보기
                  </button>
                ) : (
                  <span className="found-location-note muted small">
                    <MapPin size={13} aria-hidden="true" /> {f.position ? '촬영 위치 있음' : '위치 정보 없음'}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function FindingModal({
  finding,
  onClose,
  findings,
  onSelect,
  onLocate,
}: {
  finding: Finding | null
  onClose: () => void
  findings?: Finding[]
  onSelect?: (f: Finding) => void
  onLocate?: (f: Finding) => void
}) {
  return (
    <Modal open={!!finding} onClose={onClose} title="탐지 결과" wide>
      {finding && (
        <FindingDetails
          finding={finding}
          findings={findings}
          onSelect={onSelect}
          onLocate={onLocate}
        />
      )}
    </Modal>
  )
}

function FindingDetails({
  finding: f,
  findings,
  onSelect,
  onLocate,
}: {
  finding: Finding
  findings?: Finding[]
  onSelect?: (f: Finding) => void
  onLocate?: (f: Finding) => void
}) {
  const coords = f.position ? `${formatCoord(f.position.lat)}, ${formatCoord(f.position.lng)}` : null
  const currentIndex = findings?.findIndex((item) => item.id === f.id) ?? -1
  const previous = currentIndex > 0 ? findings?.[currentIndex - 1] : undefined
  const next = currentIndex >= 0 ? findings?.[currentIndex + 1] : undefined

  return (
    <>
      {findings && findings.length > 0 && currentIndex >= 0 && onSelect && (
        <nav className="finding-navigation" aria-label="탐지 결과 넘기기">
          <button type="button" className="btn" disabled={!previous} onClick={() => previous && onSelect(previous)}>
            <ChevronLeft size={16} aria-hidden="true" /> 이전
          </button>
          <span className="finding-position muted small" aria-live="polite">{currentIndex + 1} / {findings.length}</span>
          <button type="button" className="btn" disabled={!next} onClick={() => next && onSelect(next)}>
            다음 <ChevronRight size={16} aria-hidden="true" />
          </button>
        </nav>
      )}
      <img className="det-photo" src={f.imageUrl} alt={`${formatTime(f.ts)}에 촬영한 탐지 사진 원본`} />
      <dl className="kv finding-metadata">
        <dt>일치도</dt>
        <dd className="finding-match">{Math.round(f.score * 100)}%</dd>
        <dt>AI 판단</dt>
        <dd>{f.reason.trim() || '판단 근거가 제공되지 않았습니다.'}</dd>
        <dt>촬영 시각</dt>
        <dd>{new Date(f.ts).toLocaleString('ko-KR', { hour12: false })}</dd>
        <dt>촬영 위치</dt>
        <dd className={coords ? 'mono' : 'muted'}>{coords ?? '위치 정보 없음'}</dd>
      </dl>
      {coords && (
        <FindingActions key={f.id} finding={f} coords={coords} onLocate={onLocate} />
      )}
    </>
  )
}

function FindingActions({
  finding,
  coords,
  onLocate,
}: {
  finding: Finding
  coords: string
  onLocate?: (f: Finding) => void
}) {
  const [copyState, setCopyState] = useState<CopyState>('idle')
  const copyRequest = useRef(0)

  // Only the actions remount per result so navigation buttons keep keyboard focus.
  useEffect(() => () => { copyRequest.current += 1 }, [])

  async function copyCoordinates() {
    const request = ++copyRequest.current
    setCopyState('copying')
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(coords)
      if (request === copyRequest.current) setCopyState('copied')
    } catch {
      if (request === copyRequest.current) setCopyState('failed')
    }
  }

  return (
    <>
      <div className="modal-actions finding-actions">
        <button type="button" className="btn" onClick={copyCoordinates} disabled={copyState === 'copying'}>
          {copyState === 'copied' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          {copyState === 'copied' ? '복사됨' : copyState === 'copying' ? '복사 중…' : '좌표 복사'}
        </button>
        {onLocate && (
          <button type="button" className="btn primary" onClick={() => onLocate(finding)}>
            <MapPin size={16} aria-hidden="true" /> 지도에서 보기
          </button>
        )}
      </div>
      <div className="finding-copy-feedback" aria-live="polite">
        {copyState === 'copied' && <p className="muted small" role="status">촬영 좌표를 복사했습니다.</p>}
        {copyState === 'failed' && <p className="error-text small" role="alert">좌표를 복사하지 못했습니다. 위 좌표를 선택해 직접 복사해 주세요.</p>}
      </div>
    </>
  )
}
