import { Copy, MapPin } from 'lucide-react'
import { useState } from 'react'
import { formatCoord, formatTime } from '../lib/labels'
import type { Finding } from '../types'
import { Modal } from './ui'

export function FoundPhotos({
  findings,
  selectedId,
  onSelect,
  active,
}: {
  findings: Finding[]
  selectedId: string | null
  onSelect: (f: Finding) => void
  active: boolean
}) {
  if (findings.length === 0) {
    return (
      <p className="muted small empty">
        {active ? 'AI가 기체 사진을 올라온 순서대로 확인하고 있습니다. 대상과 비슷한 사진이 나오면 여기에 쌓입니다.' : '아직 탐지 결과가 없습니다.'}
      </p>
    )
  }
  return (
    <ul className="found-grid">
      {[...findings].reverse().map((f) => (
        <li key={f.id}>
          <button className={`found-card${f.id === selectedId ? ' selected' : ''}`} onClick={() => onSelect(f)}>
            <img src={f.imageUrl} alt={`탐지 사진 ${formatTime(f.ts)}`} loading="lazy" />
            <span className="found-info">
              <span className="found-score">{Math.round(f.score * 100)}%</span>
              <time>{formatTime(f.ts)}</time>
              {f.position && <MapPin size={12} aria-label="위치 있음" />}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export function FindingModal({ finding, onClose }: { finding: Finding | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const f = finding
  const coords = f?.position ? `${formatCoord(f.position.lat)}, ${formatCoord(f.position.lng)}` : null
  return (
    <Modal open={!!f} onClose={onClose} title="탐지 결과" wide>
      {f && (
        <>
          <img className="det-photo" src={f.imageUrl} alt="탐지 사진 원본" />
          <dl className="kv">
            <dt>일치도</dt>
            <dd>{Math.round(f.score * 100)}%</dd>
            <dt>AI 판단</dt>
            <dd>{f.reason}</dd>
            <dt>촬영 시각</dt>
            <dd>{new Date(f.ts).toLocaleString('ko-KR', { hour12: false })}</dd>
            <dt>촬영 위치</dt>
            <dd className={coords ? 'mono' : 'muted'}>{coords ?? '위치 정보 없음'}</dd>
          </dl>
          {coords && (
            <div className="modal-actions">
              <button
                className="btn"
                onClick={() => {
                  navigator.clipboard.writeText(coords).then(
                    () => {
                      setCopied(true)
                      setTimeout(() => setCopied(false), 1500)
                    },
                    () => {},
                  )
                }}
              >
                <Copy size={16} aria-hidden="true" />
                {copied ? '복사됨' : '좌표 복사'}
              </button>
            </div>
          )}
        </>
      )}
    </Modal>
  )
}
