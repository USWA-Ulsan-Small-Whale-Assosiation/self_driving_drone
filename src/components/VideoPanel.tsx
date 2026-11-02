import { Expand, Maximize2, Minimize2, RotateCw, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { VideoSource } from '../types'
import { startMockCamera } from '../video/mockCamera'

type State = { kind: 'connecting' } | { kind: 'live' } | { kind: 'retry'; delaySec: number; reason: string }

// 첫 프레임이 이 시간 안에 오지 않으면 다시 연결한다
const FIRST_FRAME_TIMEOUT_MS = 8000

// 기체 카메라 실시간 영상. ESP 카메라 → Rocky 백엔드 → MJPEG.
// 패널을 닫으면 연결을 끊어 백엔드와 기체의 대역을 아낀다.
export function VideoPanel({
  source,
  expanded,
  onExpandedChange,
  onClose,
}: {
  source: VideoSource
  expanded: boolean
  onExpandedChange: (v: boolean) => void
  onClose: () => void
}) {
  const rootRef = useRef<HTMLElement>(null)
  const [state, setState] = useState<State>({ kind: 'connecting' })
  const [reconnect, setReconnect] = useState(0)
  const [fullscreenError, setFullscreenError] = useState(false)

  // 크게 보기 상태에서 Esc로 되돌린다
  useEffect(() => {
    if (!expanded) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) onExpandedChange(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [expanded, onExpandedChange])

  const live = state.kind === 'live'
  return (
    <section ref={rootRef} className={`video-panel${expanded ? ' expanded' : ''}`} aria-label="기체 카메라 영상">
      {source.kind === 'mjpeg' ? <MjpegView key={reconnect} url={source.url} onState={setState} /> : <MockView key={reconnect} onState={setState} />}

      {!live && (
        <div className="video-state" role="status">
          {state.kind === 'connecting' ? (
            <span>영상 연결 중…</span>
          ) : (
            <>
              <span>영상 없음</span>
              <small>
                {state.reason}
                {state.delaySec > 0 && ` · ${state.delaySec}초 뒤 다시 연결`}
              </small>
            </>
          )}
        </div>
      )}

      <div className="video-bar">
        <span className={`live-badge${live ? ' on' : ''}`}>{live ? source.kind === 'mock' ? '모의 영상' : '영상 연결' : '연결 대기'}</span>
        <span className="video-stats">기체 카메라</span>
        <span className="video-tools">
          <button className="vbtn" onClick={() => { setState({ kind: 'connecting' }); setReconnect((n) => n + 1) }} title="영상 다시 연결" aria-label="영상 다시 연결"><RotateCw size={14} /></button>
          <button
            className="vbtn"
            onClick={() => onExpandedChange(!expanded)}
            title={expanded ? '작게 보기' : '크게 보기'}
            aria-label={expanded ? '작게 보기' : '크게 보기'}
          >
            {expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
          <button
            className="vbtn"
            onClick={() => {
              setFullscreenError(false)
              const request = rootRef.current?.requestFullscreen?.()
              if (request) void request.catch(() => setFullscreenError(true))
              else setFullscreenError(true)
            }}
            title="전체 화면"
            aria-label="전체 화면"
          >
            <Expand size={15} />
          </button>
          <button className="vbtn" onClick={onClose} title="영상 닫기 (연결 끊기)" aria-label="영상 닫기">
            <X size={15} />
          </button>
        </span>
      </div>
      <div className="video-caption">{fullscreenError ? <span role="status">전체 화면을 사용할 수 없습니다. 크게 보기를 이용하세요.</span> : source.kind === 'mock' ? '시뮬레이션 화면 · 실제 카메라 영상 아님' : 'ESP 카메라 · MJPEG 스트림'}</div>
    </section>
  )
}

// <img>는 multipart/x-mixed-replace(MJPEG)를 그대로 재생한다.
// 끊기면 2, 4, 8, 15초 간격으로 주소를 바꿔 다시 연결한다.
function MjpegView({ url, onState }: { url: string; onState: (s: State) => void }) {
  const imgRef = useRef<HTMLImageElement>(null)
  const [attempt, setAttempt] = useState(0)
  const failures = useRef(0)

  useEffect(() => {
    onState({ kind: 'connecting' })
    let retryTimer: number | undefined
    const started = Date.now()
    let live = false
    let retrying = false

    const retry = (reason: string) => {
      if (retrying) return
      retrying = true
      clearInterval(check)
      failures.current += 1
      const delaySec = Math.min(15, 2 ** failures.current)
      onState({ kind: 'retry', delaySec, reason })
      retryTimer = window.setTimeout(() => setAttempt((n) => n + 1), delaySec * 1000)
    }

    // MJPEG는 프레임마다 load 이벤트가 오지 않아서, 그림 크기가 생겼는지로 첫 프레임을 확인한다
    const check = window.setInterval(() => {
      const img = imgRef.current
      if (!live && img && img.naturalWidth > 0) {
        live = true
        failures.current = 0
        onState({ kind: 'live' })
      } else if (!live && Date.now() - started > FIRST_FRAME_TIMEOUT_MS) {
        retry('첫 프레임이 오지 않습니다')
      }
    }, 300)

    const img = imgRef.current
    const onError = () => retry('스트림 연결 실패')
    img?.addEventListener('error', onError)
    return () => {
      clearInterval(check)
      clearTimeout(retryTimer)
      img?.removeEventListener('error', onError)
    }
  }, [url, attempt, onState])

  const sep = url.includes('?') ? '&' : '?'
  return <img key={`${url}:${attempt}`} ref={imgRef} className="video-frame" src={`${url}${sep}t=${attempt}`} alt="기체 카메라 영상" />
}

function MockView({ onState }: { onState: (s: State) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    return startMockCamera(canvas, (live) =>
      onState(live ? { kind: 'live' } : { kind: 'retry', delaySec: 0, reason: '기체 연결이 끊겼습니다 (MQTT)' }),
    )
  }, [onState])
  return <canvas ref={canvasRef} className="video-frame" />
}
