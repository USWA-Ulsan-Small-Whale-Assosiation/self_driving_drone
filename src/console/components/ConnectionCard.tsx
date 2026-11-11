import { ArrowUpRight, LoaderCircle, RefreshCw, Server } from 'lucide-react'
import { useState } from 'react'
import type { LinkState } from '../hooks/useSearchData'

export function ConnectionCard({ link, onRetry }: { link: LinkState; onRetry: () => Promise<void> }) {
  const [retrying, setRetrying] = useState(false)
  const [retried, setRetried] = useState(false)
  const waiting = link === 'connecting' || retrying
  async function retry() {
    if (retrying) {
      return
    }
    setRetrying(true)
    try {
      await onRetry()
    } finally {
      setRetrying(false)
      setRetried(true)
    }
  }
  return (
    <section className="connection-card" aria-label="서버 연결 안내">
      <div className="connection-title"><Server size={16} aria-hidden="true" /><strong>{waiting ? '관제 서버 연결 중' : '서버 연결이 필요합니다'}</strong></div>
      <p>{waiting ? '기체와 수색 정보를 불러오고 있습니다.' : '연결 상태를 확인해 주세요. 연결 전에도 대상 설명과 지도 범위를 준비할 수 있습니다.'}</p>
      {retried && !waiting && <p className="connection-result" role="status">아직 응답이 없습니다. 자동으로 다시 연결합니다.</p>}
      <div className="connection-actions">
        <button type="button" className="btn small" onClick={() => void retry()} disabled={waiting}>{waiting ? <LoaderCircle size={13} className="spin" aria-hidden="true" /> : <RefreshCw size={13} aria-hidden="true" />}다시 확인</button>
        <a href="?demo=1">데모 체험<ArrowUpRight size={13} aria-hidden="true" /></a>
      </div>
    </section>
  )
}
