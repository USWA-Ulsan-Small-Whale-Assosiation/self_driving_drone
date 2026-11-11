import { ScanSearch } from 'lucide-react'
import type { AiPanelProps } from '../lib/contract'

// 큰 영상 왼쪽 아래: AI 인식 현황 (명령 묶음과 대칭인 240px 판).
// 백엔드 상태(ai.processed · ai.pending)와 이번 세션 탐지 결과만 센다
export function AiPanel({ status, findings }: AiPanelProps) {
  const high = findings.filter((f) => f.score >= 0.8).length
  const items = [
    { label: '탐지', value: findings.length },
    { label: '80% 이상', value: high, hot: high > 0 },
    { label: '확인 대기', value: status ? status.ai.pending : null },
  ]
  return (
    <section className="ai-panel" aria-label="AI 인식">
      <header className="ai-head">
        <ScanSearch size={14} strokeWidth={1.75} aria-hidden="true" />
        <span>AI 인식</span>
        <span className="ai-processed num">{status ? `${status.ai.processed}장 확인` : '—'}</span>
      </header>
      <dl className="ai-counts">
        {items.map((item) => (
          <div key={item.label} data-hot={item.hot || undefined}>
            <dt>{item.label}</dt>
            <dd className="num">{item.value ?? '—'}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
