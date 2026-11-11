import { LoaderCircle, RotateCw, VideoOff, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import type { VideoPanelProps, VideoState, VideoStats, ViewSlot } from '../lib/contract'

// 연결 상태. retry의 at은 다음 연결 시각(epoch ms), null이면 기체가 돌아오기를 기다린다
type Conn =
  | { kind: 'connecting' }
  | { kind: 'live' }
  | { kind: 'retry'; reason: string; delaySec: number | null; at: number | null }

interface Box {
  w: number
  h: number
  top: number // 보기 탭이 차지하는 높이 (--reserve-top-left)
  band: number // 프레임 아래에 비워 둘 HUD 띠 높이 (hud.css의 --hud-band). 0이면 HUD가 영상 위에 겹친다
}

// 띠를 비우면 프레임이 이보다 작아질 때는 띠를 포기하고 HUD를 영상 위에 겹친다 (낮은 창, 태블릿).
// 영상이 화면의 주인공이다: 띠 때문에 프레임이 눈에 띄게 줄면 받침(--scrim) 위에 겹치는 편이 낫다
const MIN_FRAME_SHARE = 0.8
// 높이에 맞춘 프레임 양옆에 이보다 좁은 검은 띠만 남으면(실수처럼 보인다) 폭에 맞추고,
// 프레임을 보기 탭 판 아래 끝까지(띠 위 여백 12px 안에서), 모자라면 탭 판 밑으로 SNAP_OVERLAP까지 올린다
const SNAP_SLACK = 48
const SNAP_OVERLAP = 32

// 첫 프레임이 이 시간 안에 오지 않으면 다시 연결한다
const FIRST_FRAME_TIMEOUT_MS = 8000
// 크기를 알기 전에는 ESP 카메라와 같은 4:3으로 자리를 잡는다
const DEFAULT_ASPECT = 4 / 3
const CONNECTING: Conn = { kind: 'connecting' }

// 기체 카메라 실시간 영상. ESP 카메라 → Rocky 백엔드 → MJPEG.
// 칸(.view-video)을 꽉 채우고, 프레임은 늘리거나 자르지 않고 4:3 그대로 놓는다.
// 넓은 화면의 큰 화면: 보기 탭 바로 아래에 붙이고, 아래에 HUD 띠(--hud-band)를 비워 비행 정보·명령 묶음을 검은 띠 위에 둔다.
// 띠 때문에 프레임이 눈에 띄게 작아지는 칸(태블릿·낮은 창)은 폭 가득 놓고 HUD를 받침 위에 겹친다.
// 휴대폰 배치·작은 칸은 가운데에 놓고 HUD가 받침 위에 겹친다.
// 닫으면 연결을 끊어 백엔드와 기체의 대역을 아낀다. hud는 이 칸 안에 그려 전체 화면에서도 함께 보인다.
export function VideoPanel({ source, open, onOpenChange, reconnectRequest, slot, onStats, hud }: VideoPanelProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const hudRef = useRef<HTMLDivElement>(null)
  const reopenRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const sampleRef = useRef<HTMLVideoElement>(null)
  const demo = source.kind === 'file'
  // 닫기·다시 열기를 누른 뒤 사라진 버튼 대신 맞은편 버튼으로 초점을 옮긴다 (키보드 사용자가 자리를 잃지 않게)
  const focusNext = useRef<'reopen' | 'close' | null>(null)
  const [conn, setConn] = useState<Conn>(CONNECTING)
  const [attempt, setAttempt] = useState(0)
  const [seen, setSeen] = useState({ request: reconnectRequest, open })
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const [box, setBox] = useState<Box | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const reconnect = useCallback(() => {
    if (demo && sampleRef.current) {
      setConn(CONNECTING)
      sampleRef.current.load()
      playSample(sampleRef.current, setConn)
      return
    }
    setAttempt((n) => n + 1)
    setConn(CONNECTING)
  }, [demo])

  // 다시 연결 요청(R 키, 도구 막대)과 다시 열기는 새 연결로 시작한다 (렌더링 중 상태 조정)
  if (reconnectRequest !== seen.request || open !== seen.open) {
    const fresh = (reconnectRequest !== seen.request && reconnectRequest !== 0) || (open && !seen.open)
    setSeen({ request: reconnectRequest, open })
    if (fresh) {
      // 일시 정지는 현재 프레임부터 이어 재생하고, 다시 연결은 처음부터 재생한다.
      if (!demo || reconnectRequest !== seen.request) {
        setAttempt((n) => n + 1)
      }
      setConn(CONNECTING)
    }
  }

  // 칸 크기를 재서 프레임 자리를 계산한다
  useLayoutEffect(() => {
    const el = rootRef.current
    if (!el) {
      return
    }
    const measure = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      const top = parseFloat(getComputedStyle(el).getPropertyValue('--reserve-top-left')) || 0
      // 띠 높이는 칸 폭에 따라 컨테이너 쿼리로 바뀌므로 칸 안쪽(.video-hud)에서 읽는다
      let band = 0
      if (hudRef.current) {
        const hudStyle = getComputedStyle(hudRef.current)
        band = parseFloat(hudStyle.getPropertyValue('--hud-band')) || 0
      }
      setBox((previous) => {
        const sameSize = previous && previous.w === w && previous.h === h
        const sameSpacing = previous && previous.top === top && previous.band === band
        if (sameSize && sameSpacing) {
          return previous
        }
        return { w, h, top, band }
      })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [slot])

  // 다시 연결까지 남은 초를 센다 (재시도 중에만)
  const retryAt = conn.kind === 'retry' ? conn.at : null
  useEffect(() => {
    if (retryAt === null) {
      return
    }
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [retryAt])

  const state: VideoState = open ? conn.kind : 'off'
  const live = state === 'live'
  let retryInSec: number | null = null
  if (open && conn.kind === 'retry' && conn.at !== null && conn.delaySec !== null) {
    const secondsRemaining = Math.ceil((conn.at - now) / 1000)
    retryInSec = Math.min(conn.delaySec, Math.max(0, secondsRemaining))
  }

  // App에 영상 상태를 알린다 (값이 바뀔 때만)
  const statW = open && size ? size.w : null
  const statH = open && size ? size.h : null
  useEffect(() => {
    const stats: VideoStats = { state, width: statW, height: statH, fps: null, retryInSec }
    onStats(stats)
  }, [onStats, state, statW, statH, retryInSec])

  const reportSize = useCallback((w: number, h: number) => {
    setSize((previous) => {
      if (previous && previous.w === w && previous.h === h) {
        return previous
      }
      return { w, h }
    })
  }, [])

  // 프레임 자리: 칸 안에 비율을 지켜 넣는다.
  // 띠가 있는 큰 화면은 보기 탭 아래에 붙이고 그 아래 HUD 띠를 비운다 (fit='band').
  // 띠를 비우면 프레임이 너무 작아지는 칸은 탭 아래에 폭 가득 놓고 HUD를 받침 위에 겹친다 (fit='overlay').
  // 휴대폰 배치·작은 칸은 가운데 (fit 없음)
  const aspect = size ? size.w / size.h : DEFAULT_ASPECT
  let frame: { x: number; y: number; w: number; h: number } | null = null
  let fit: 'band' | 'overlay' | undefined
  if (box && box.w > 0 && box.h > 0) {
    const band = slot === 'main' ? box.band : 0
    const fitW = box.w / aspect // 폭에 맞춘 높이
    let fh: number
    let y: number
    if (band > 0) {
      const full = Math.min(fitW, box.h - box.top) // 띠 없이 보기 탭 아래에 넣은 높이
      const banded = Math.min(fitW, box.h - box.top - band)
      if (banded < full * MIN_FRAME_SHARE) {
        fit = 'overlay'
        fh = full
        y = box.top
      } else {
        fit = 'band'
        fh = banded
        y = box.top + Math.max(0, (box.h - box.top - band - fh) / 2)
        const slack = box.w - banded * aspect
        if (slack > 0 && slack < SNAP_SLACK) {
          const tabsBottom = Math.max(0, box.top - 8) // 보기 탭 판의 아래 끝
          const yW = box.h - band - fitW // 프레임 아래 끝이 HUD 띠 위 끝에 닿는 자리
          if (yW >= tabsBottom) {
            fh = fitW
            y = Math.min(box.top, yW)
          } else if (tabsBottom - yW <= SNAP_OVERLAP) {
            // 띠 위 여백(12px)만 조금 쓰면 되면 탭 판 바로 아래에, 그보다 모자라면 프레임을 탭 판 밑으로 올린다
            // (탭 판은 제 받침이 있는 겹침이라 영상 위에 떠도 어색하지 않다. HUD가 영상 아래 끝에 걸치는 것보다 낫다)
            fh = fitW
            if (tabsBottom - yW <= 12) {
              y = tabsBottom
            } else {
              y = Math.max(0, yW)
            }
          }
        }
      }
    } else {
      fh = Math.min(fitW, box.h)
      y = (box.h - fh) / 2
    }
    const fw = fh * aspect
    frame = { x: Math.round((box.w - fw) / 2), y: Math.round(y), w: Math.round(fw), h: Math.round(fh) }
  }

  useEffect(() => {
    const target = focusNext.current
    if (target === 'reopen' && !open) {
      reopenRef.current?.focus()
    }
    if (target === 'close' && open) {
      closeRef.current?.focus()
    }
    focusNext.current = null
  }, [open])

  const caption = demo ? '예시 항공 영상 · 실제 임무 아님' : 'ESP 카메라 · MJPEG 스트림'
  const tools = open && slot !== 'pip'
  const vars = {
    '--fx': `${frame?.x ?? 0}px`,
    '--fy': `${frame?.y ?? 0}px`,
    '--fw': frame ? `${frame.w}px` : '100%',
    '--fh': frame ? `${frame.h}px` : '100%',
  } as CSSProperties

  let media: ReactNode = null
  if (demo) {
    media = <SampleVideo key={`${source.url}:${attempt}`} videoRef={sampleRef} url={source.url} open={open} onConn={setConn} onSize={reportSize} />
  } else if (open) {
    media = <MjpegView key={attempt} url={source.url} onConn={setConn} onSize={reportSize} />
  }

  function openVideo() {
    if (rootRef.current?.contains(document.activeElement)) {
      focusNext.current = 'close'
    }
    onOpenChange(true)
  }

  function closeVideo() {
    focusNext.current = 'reopen'
    onOpenChange(false)
  }

  return (
    <div ref={rootRef} className="video" data-slot={slot} data-state={state} data-demo={demo || undefined} data-fit={fit} data-tools={tools || undefined} style={vars}>
      <div className="video-frame" style={frame ? { left: frame.x, top: frame.y, width: frame.w, height: frame.h } : undefined}>
        {media}
        {demo && open && <span className="video-demo-label">예시 항공 영상 · 실제 임무 아님</span>}
        <VideoStateView
          state={state}
          conn={conn}
          retryInSec={retryInSec}
          slot={slot}
          demo={demo}
          onReconnect={reconnect}
          onOpen={openVideo}
          reopenRef={reopenRef}
        />
      </div>

      <div ref={hudRef} className="video-hud">{hud({ state, live, open, caption })}</div>

      {/* 휴대폰 배치에서는 닫기(✕)를 감춘다 (hud.css): 다시 연결 바로 옆이라 잘못 누르기 쉽고, 메뉴에 '영상 끄기'가 있다 */}
      {tools && (
        <div className="video-tools" role="group" aria-label="영상 연결">
          <button type="button" className="video-tool" onClick={reconnect} aria-label={demo ? '샘플 처음부터 재생' : '영상 다시 연결'} data-tip={demo ? '샘플 다시 재생 (R)' : '다시 연결 (R)'} data-tip-side="bottom-end">
            <RotateCw size={14} strokeWidth={2} aria-hidden="true" />
          </button>
          <span className="video-tools-sep" aria-hidden="true" />
          <button
            ref={closeRef}
            type="button"
            className="video-tool is-close"
            onClick={closeVideo}
            aria-label={demo ? '샘플 영상 일시 정지' : '영상 닫기 (연결 끊기)'}
            data-tip={demo ? '샘플 영상 일시 정지' : '영상 닫기 · 연결 끊기'}
            data-tip-side="bottom-end"
          >
            <X size={15} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  )
}

// 프레임 가운데에 놓이는 연결 상태: 연결 중 / 다시 연결 대기 / 꺼짐
function VideoStateView({ state, conn, retryInSec, slot, demo, onReconnect, onOpen, reopenRef }: {
  state: VideoState
  conn: Conn
  retryInSec: number | null
  slot: ViewSlot
  demo: boolean
  onReconnect: () => void
  onOpen: () => void
  reopenRef: RefObject<HTMLButtonElement | null>
}) {
  if (state === 'live') {
    return null
  }
  const small = slot === 'pip'

  if (state === 'off') {
    return (
      <div className="video-state" data-kind="off">
        <VideoOff className="video-state-icon" size={small ? 16 : 22} strokeWidth={1.5} aria-hidden="true" />
        <p className="video-state-title">{demo ? '샘플 영상 일시 정지' : '카메라 꺼짐'}</p>
        {!small && <p className="video-state-sub">{demo ? '데모 영상 재생을 잠시 멈췄습니다' : '영상 연결을 끊었습니다'}</p>}
        {!small && (
          <button ref={reopenRef} type="button" className="btn small video-state-btn" onClick={onOpen}>
            <RotateCw size={13} aria-hidden="true" />{demo ? '이어서 재생' : '다시 연결'}
          </button>
        )}
      </div>
    )
  }

  if (state === 'connecting') {
    return (
      <div className="video-state" data-kind="connecting" role="status">
        <LoaderCircle className="video-state-icon spin" size={small ? 16 : 20} strokeWidth={1.75} aria-hidden="true" />
        <p className="video-state-title">{demo ? '샘플 영상 준비 중' : '영상 연결 중'}</p>
      </div>
    )
  }

  const reason = conn.kind === 'retry' ? conn.reason : ''
  const waitingDrone = !demo && conn.kind === 'retry' && conn.at === null
  let retryMessage: ReactNode = '다시 연결하는 중'
  if (demo) {
    retryMessage = '아래 버튼으로 샘플 영상을 다시 재생해 주세요'
  } else if (waitingDrone) {
    retryMessage = '기체가 다시 연결되면 이어서 보여 줍니다'
  } else if (retryInSec !== null && retryInSec > 0) {
    retryMessage = <><span className="num">{retryInSec}</span>초 뒤 다시 연결</>
  }
  return (
    <div className="video-state" data-kind="retry" role="status">
      <VideoOff className="video-state-icon" size={small ? 16 : 22} strokeWidth={1.5} aria-hidden="true" />
      <p className="video-state-title">{demo ? '샘플 재생 대기' : '영상 없음'}</p>
      {!small && (
        <p className="video-state-sub">
          {reason}
          <br />
          {retryMessage}
        </p>
      )}
      {!small && !waitingDrone && (
        <button type="button" className="btn small video-state-btn" onClick={onReconnect}>
          <RotateCw size={13} aria-hidden="true" />{demo ? '샘플 재생' : '지금 다시 연결'}
        </button>
      )}
    </div>
  )
}

function playSample(video: HTMLVideoElement, onConn: (connection: Conn) => void) {
  void video.play().catch((error: unknown) => {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return
    }
    onConn({ kind: 'retry', reason: '샘플 영상을 재생할 수 없습니다.', delaySec: null, at: null })
  })
}

function SampleVideo({ videoRef, url, open, onConn, onSize }: {
  videoRef: RefObject<HTMLVideoElement | null>
  url: string
  open: boolean
  onConn: (connection: Conn) => void
  onSize: (width: number, height: number) => void
}) {
  useEffect(() => {
    const video = videoRef.current
    if (!video || !open) {
      return
    }
    let active = true
    let timeout: number | undefined
    function report(connection: Conn) {
      if (active) {
        onConn(connection)
      }
    }
    const loaded = () => {
      if (video.videoWidth && video.videoHeight) {
        onSize(video.videoWidth, video.videoHeight)
      }
    }
    const failed = () => {
      clearTimeout(timeout)
      report({ kind: 'retry', reason: '샘플 영상 파일을 불러오지 못했습니다.', delaySec: null, at: null })
    }
    const waiting = () => {
      clearTimeout(timeout)
      report(CONNECTING)
      timeout = window.setTimeout(failed, FIRST_FRAME_TIMEOUT_MS)
    }
    const playing = () => {
      clearTimeout(timeout)
      loaded()
      report({ kind: 'live' })
    }
    video.addEventListener('loadedmetadata', loaded)
    video.addEventListener('playing', playing)
    video.addEventListener('waiting', waiting)
    video.addEventListener('loadstart', waiting)
    video.addEventListener('error', failed)
    waiting()
    loaded()
    playSample(video, report)
    return () => {
      active = false
      clearTimeout(timeout)
      video.removeEventListener('loadedmetadata', loaded)
      video.removeEventListener('playing', playing)
      video.removeEventListener('waiting', waiting)
      video.removeEventListener('loadstart', waiting)
      video.removeEventListener('error', failed)
      video.pause()
    }
  }, [videoRef, url, open, onConn, onSize])

  return <video ref={videoRef} className="video-media" src={url} hidden={!open} style={open ? undefined : { display: 'none' }} muted loop playsInline preload="none" aria-label="예시 항공 영상 · 실제 임무 아님" />
}

// <img>는 multipart/x-mixed-replace(MJPEG)를 그대로 재생한다.
// 끊기면 2, 4, 8, 15초 간격으로 주소를 바꿔 다시 연결한다.
function MjpegView({ url, onConn, onSize }: { url: string; onConn: (c: Conn) => void; onSize: (w: number, h: number) => void }) {
  const imgRef = useRef<HTMLImageElement>(null)
  const [attempt, setAttempt] = useState(0)
  const failures = useRef(0)

  useEffect(() => {
    onConn(CONNECTING)
    let retryTimer: number | undefined
    const started = Date.now()
    let live = false
    let retrying = false

    const retry = (reason: string) => {
      if (retrying) {
        return
      }
      retrying = true
      clearInterval(check)
      failures.current += 1
      const delaySec = Math.min(15, 2 ** failures.current)
      onConn({ kind: 'retry', reason, delaySec, at: Date.now() + delaySec * 1000 })
      retryTimer = window.setTimeout(() => setAttempt((n) => n + 1), delaySec * 1000)
    }

    // MJPEG는 프레임마다 load 이벤트가 오지 않아서, 그림 크기가 생겼는지로 첫 프레임을 확인한다.
    // 연결된 뒤에도 프레임 크기가 바뀌면 알린다
    const check = window.setInterval(() => {
      const img = imgRef.current
      if (img && img.naturalWidth > 0) {
        onSize(img.naturalWidth, img.naturalHeight)
        if (!live) {
          live = true
          failures.current = 0
          onConn({ kind: 'live' })
        }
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
  }, [url, attempt, onConn, onSize])

  const sep = url.includes('?') ? '&' : '?'
  return <img key={`${url}:${attempt}`} ref={imgRef} className="video-media" src={`${url}${sep}t=${attempt}`} alt="기체 카메라 영상" />
}
