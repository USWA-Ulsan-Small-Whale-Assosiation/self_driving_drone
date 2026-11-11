import { ArrowUpRight, Check, Crosshair, EllipsisVertical, Gauge, Keyboard, LayoutPanelLeft, Maximize, Moon, RadioTower, Server, Sun, Video, VideoOff } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { LAYOUT_LABEL } from '../hooks/useLayout'
import { useNow } from '../hooks/useNow'
import type { LinkState } from '../hooks/useSearchData'
import type { Breakpoint, LayoutMode } from '../lib/contract'
import { formatDuration, formatTime } from '../lib/labels'
import type { MissionTone, StopState } from '../lib/mission'
import type { BackendStatus } from '../types'
import { StopButton } from './StopButton'
import { Modal } from './ui'

const MODES: LayoutMode[] = ['video-main', 'map-main', 'video-only', 'map-only']

export function LogoMark({ size = 18 }: { size?: number }) {
  return (
    <svg className="logo-mark" viewBox="0 0 20 20" width={size} height={size} aria-hidden="true">
      <path d="M10 1.75 18.25 10 10 18.25 1.75 10Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10 6.75 13.25 10 10 13.25 6.75 10Z" fill="currentColor" />
    </svg>
  )
}

export interface TopBarProps {
  demo: boolean
  inspectorOpen: boolean
  onToggleInspector: () => void
  onFullscreen: () => void
  hud: boolean
  onHud: () => void
  reticle: boolean
  onReticle: () => void
  bp: Breakpoint
  status: BackendStatus | null
  link: LinkState
  rttMs: number | null
  phase: { tone: MissionTone; label: string }
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  layoutMode: LayoutMode
  onLayoutMode: (mode: LayoutMode) => void
  onOpenShortcuts: () => void
  stop: StopState // 휴대폰 메뉴 창이 중지 버튼을 덮으므로 창 머리에도 둔다
  onStop: () => void
  videoOpen: boolean // 휴대폰: 영상 끄기·켜기는 영상 위 대신 메뉴에 둔다 (다시 연결 버튼 옆에서 잘못 누르지 않게)
  onVideoOpen: (open: boolean) => void
}

// 이보다 느린 서버 왕복은 주의 색으로 (기체 카드와 같은 기준)
const SLOW_RTT_MS = 500

// 바깥을 누르거나 Esc를 누르면 닫히는 작은 창. 닫힐 때 여는 버튼으로 초점을 돌려준다
function usePopover() {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) {
      return
    }
    function down(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    function key(event: KeyboardEvent) {
      if (event.key !== 'Escape') {
        return
      }
      event.stopPropagation()
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', down)
    window.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', down)
      window.removeEventListener('keydown', key)
    }
  }, [open])
  function close(refocus = true) {
    setOpen(false)
    if (refocus) {
      buttonRef.current?.focus()
    }
  }
  return { open, setOpen, close, rootRef, buttonRef }
}

// 상단 바. 넓은 화면은 44px 도구 바, 휴대폰은 48px 상태 줄 + 메뉴
export function TopBar(props: TopBarProps) {
  const { bp, status, link, phase } = props
  const now = useNow(1000)
  const session = status?.session ?? null
  const elapsed = session ? formatDuration(((session.endedAt ?? now) - session.startedAt) / 1000) : null
  const phone = bp === 'mobile' || bp === 'landscape'

  const title = (
    // 상태 글자만 알린다. 매초 바뀌는 진행 시간은 화면 낭독기가 읽지 않게 따로 둔다 (제품 이름은 문서 제목에 있다).
    // 넓은 화면: '● 탐색 관제 · 탐색 중 2:12' (화면 이름이 상단 바의 기준을 잡는다). 휴대폰 상태 줄: '● 탐색 중 · 2:12'
    <div className="tb-mission" data-tone={phase.tone}>
      <span className="tb-dot" aria-hidden="true" />


      <span className="tb-state" role="status"><span className="sr-only">탐색 상태 </span>{phase.label}</span>
      {elapsed && phone && <span className="tb-sep" aria-hidden="true">·</span>}
      {elapsed && <span className="tb-elapsed mono"><span className="sr-only">진행 시간 </span>{elapsed}</span>}
    </div>
  )

  if (phone) {
    return (
      <header className="topbar is-phone">
        <div className="tb-phone-brand"><a href="../" className="console-brand" aria-label="USWA 소개 페이지"><strong>USWA</strong></a>{title}</div>
        <div className="tb-right">
          <a className="tb-mode" data-demo={props.demo || undefined} href={props.demo ? '?' : '?demo=1'}>{props.demo ? 'DEMO' : '데모 체험'}</a>
          <PhoneMenu {...props} />
        </div>
      </header>
    )
  }

  return (
    <header className="topbar">
      <div className="tb-tools" role="toolbar" aria-label="관제 도구">
        <a className="console-brand" href="../" aria-label="USWA 소개 페이지"><strong>USWA</strong></a>
        <span className="tb-divider" aria-hidden="true" />
        <span className="tb-workspace-label">탐색 관제</span>
        {bp === 'desktop' && <button type="button" className="tb-tool fleet-toggle" onClick={props.onToggleInspector} aria-label="기체 및 임무 패널" aria-expanded={props.inspectorOpen} aria-controls="panel-ops" data-tip="기체 및 임무" data-tip-side="bottom-start"><RadioTower size={16} strokeWidth={1.75} aria-hidden="true" /></button>}
        <LayoutMenu mode={props.layoutMode} onChange={props.onLayoutMode} />
      </div>

      {title}

      <div className="tb-right">
        <a className="tb-mode" data-demo={props.demo || undefined} href={props.demo ? '?' : '?demo=1'} title={props.demo ? '실제 관제로 전환 · 데모 데이터는 저장되지 않습니다' : '예시 데이터로 관제 기능 체험'}>{props.demo ? 'DEMO' : '데모 체험'}<ArrowUpRight size={12} aria-hidden="true" /></a>
        {/* 768–1023은 원격 측정 줄이 없다: 휴대폰 상태 줄처럼 서버·기체 연결을 여기서 늘 보여 준다 */}
        {!props.demo && <LinkChip link={link} rttMs={props.rttMs} />}
        {bp === 'compact' && !props.demo && <DeviceChip link={link} status={status} />}
        <time className="tb-clock mono" dateTime={new Date(now).toISOString()} aria-label={`현재 시각 ${formatTime(now)}`}>{formatTime(now)}</time>
        <span className="tb-divider" aria-hidden="true" />
        <button type="button" className="tb-tool" onClick={props.onFullscreen} aria-label="현재 화면 전체 화면" data-tip="전체 화면" data-tip-side="bottom-end"><Maximize size={17} strokeWidth={1.75} aria-hidden="true" /></button>
        <PhoneMenu {...props} />
      </div>
    </header>
  )
}

// 휴대폰 상태 줄의 서버 연결: 무엇의 값인지 '서버'를 앞에 붙이고, 느리면 주의 색 (글자도 함께 바뀐다)
function LinkChip({ link, rttMs }: { link: LinkState; rttMs: number | null }) {
  const slow = link === 'ok' && rttMs !== null && rttMs >= SLOW_RTT_MS
  let value = '—'
  if (link === 'down') {
    value = '끊김'
  } else if (link === 'stale') {
    value = '지연'
  } else if (link === 'connecting') {
    value = '연결 중'
  } else if (rttMs !== null) {
    value = `${rttMs}ms`
  }

  let description = value
  if (link === 'ok') {
    description = `연결됨 ${rttMs ?? ''}ms`
    if (slow) {
      description += ' (느림)'
    }
  }
  return (
    <span className="tb-link-chip" data-link={link} data-slow={slow || undefined} aria-label={`서버 ${description}`}>
      <Server size={12} strokeWidth={2} aria-hidden="true" />
      <span className="tb-link-k" aria-hidden="true">서버</span>
      <span className="num" aria-hidden="true">{value}</span>
    </span>
  )
}

// 기체(MQTT) 연결: 서버가 끊기면 기체 상태를 알 수 없다 (그때는 '—')
function DeviceChip({ link, status }: { link: LinkState; status: BackendStatus | null }) {
  const known = (link === 'ok' || link === 'stale') && !!status
  const online = known && status.device.online
  let value = '—'
  let deviceLink = 'connecting'
  if (known && online) {
    value = '연결됨'
    deviceLink = 'ok'
  } else if (known) {
    value = '끊김'
    deviceLink = 'down'
  }
  return (
    <span className="tb-link-chip" data-link={deviceLink} aria-label={`기체 ${!known ? '알 수 없음' : value}`}>
      <RadioTower size={12} strokeWidth={2} aria-hidden="true" />
      <span className="tb-link-k" aria-hidden="true">기체</span>
      <span aria-hidden="true">{value}</span>
    </span>
  )
}

function LayoutMenu({ mode, onChange }: { mode: LayoutMode; onChange: (m: LayoutMode) => void }) {
  const { open, setOpen, close, rootRef, buttonRef } = usePopover()
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) {
      return
    }
    listRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
  }, [open])

  function onKeyDown(event: ReactKeyboardEvent) {
    const items = Array.from(listRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])
    const currentIndex = items.indexOf(document.activeElement as HTMLElement)
    let next = -1
    if (event.key === 'ArrowDown') {
      next = (currentIndex + 1) % items.length
    } else if (event.key === 'ArrowUp') {
      next = (currentIndex - 1 + items.length) % items.length
    } else if (event.key === 'Home') {
      next = 0
    } else if (event.key === 'End') {
      next = items.length - 1
    } else if (event.key === 'Tab') {
      close(false)
    }
    if (next < 0) {
      return
    }
    event.preventDefault()
    items[next]?.focus()
  }

  return (
    <div className="tb-pop-anchor" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="tb-tool"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="layout-menu"
        aria-label={`화면 배치: ${LAYOUT_LABEL[mode]}`}
        data-tip={open ? undefined : '화면 배치'}
        data-tip-side="bottom-start"
        onClick={() => setOpen((v) => !v)}
      >
        <LayoutPanelLeft size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
      {open && (
        <div className="menu" id="layout-menu" role="menu" aria-label="화면 배치" ref={listRef} onKeyDown={onKeyDown}>
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              role="menuitemradio"
              aria-checked={mode === m}
              tabIndex={-1}
              className="menu-item"
              onClick={() => {
                onChange(m)
                close()
              }}
            >
              <LayoutGlyph mode={m} />
              <span>{LAYOUT_LABEL[m]}</span>
              {mode === m && <Check size={14} strokeWidth={2} className="menu-check" aria-hidden="true" />}
            </button>
          ))}
          <p className="menu-note">영상만·지도만에서도 결과·대상·로그 탭은 그대로 보입니다.</p>
        </div>
      )}
    </div>
  )
}

// 배치 모양을 작은 도식으로 보여준다 (큰 칸 = 큰 화면)
function LayoutGlyph({ mode }: { mode: LayoutMode }) {
  const single = mode.endsWith('-only')
  const video = mode.startsWith('video')
  return (
    <svg className="layout-glyph" viewBox="0 0 20 14" width="20" height="14" aria-hidden="true">
      <rect x="0.5" y="0.5" width="19" height="13" rx="1.5" fill="none" stroke="currentColor" />
      {!single && <rect x="2" y="2" width="5" height="6" rx="0.5" fill="currentColor" opacity=".45" />}
      <rect x={single ? 2 : 8.5} y="2" width={single ? 16 : 9.5} height="10" rx="0.5" fill="currentColor" opacity={video ? 0.9 : 0.6} />
      {!video && <path d={single ? 'M4 10l4-5 3 3 2-2 4 4' : 'M10 10l2.5-3 2 2 1.5-1.5 1.5 2.5'} fill="none" stroke="var(--bg-col)" strokeWidth="1" />}
    </svg>
  )
}

function MenuSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="sheet-section">
      <h3 className="sheet-title">{title}</h3>
      {children}
    </section>
  )
}

// 휴대폰: 배치·테마·소개를 아래에서 올라오는 창에 모은다
function PhoneMenu(props: TopBarProps) {
  const [open, setOpen] = useState(false)

  function changeLayout(mode: LayoutMode) {
    props.onLayoutMode(mode)
    setOpen(false)
  }

  function showShortcuts() {
    setOpen(false)
    props.onOpenShortcuts()
  }

  function toggleVideo() {
    props.onVideoOpen(!props.videoOpen)
    setOpen(false)
  }

  return (
    <>
      <button type="button" className="tb-tool" aria-haspopup="dialog" aria-label="메뉴" onClick={() => setOpen(true)}>
        <EllipsisVertical size={20} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="메뉴" head={props.stop.active ? <StopButton stop={props.stop} onStop={props.onStop} className="modal-stop" /> : undefined}>
        <div className="menu-sheet">
          <MenuSection title="화면 배치">
            <div className="sheet-options" role="radiogroup" aria-label="화면 배치">
              {MODES.map((m) => (
                <button key={m} type="button" role="radio" aria-checked={props.layoutMode === m} className="sheet-option" onClick={() => changeLayout(m)}>
                  <LayoutGlyph mode={m} />
                  <span>{LAYOUT_LABEL[m]}</span>
                </button>
              ))}
            </div>
          </MenuSection>
          <MenuSection title="화면">
            <button type="button" className="sheet-row" aria-pressed={props.hud} onClick={props.onHud}><Gauge size={18} aria-hidden="true" /><span>비행 정보 {props.hud ? '켜짐' : '꺼짐'}</span></button>
            <button type="button" className="sheet-row" aria-pressed={props.reticle} onClick={props.onReticle}><Crosshair size={18} aria-hidden="true" /><span>중앙 십자선 {props.reticle ? '켜짐' : '꺼짐'}</span></button>
            <button type="button" className="sheet-row" onClick={showShortcuts}><Keyboard size={18} aria-hidden="true" /><span>단축키 보기</span></button>
            <button type="button" className="sheet-row" onClick={toggleVideo}>
              {props.videoOpen ? <VideoOff size={18} strokeWidth={1.75} aria-hidden="true" /> : <Video size={18} strokeWidth={1.75} aria-hidden="true" />}
              <span>{props.videoOpen ? '영상 끄기 · 연결 끊기' : '영상 켜기 · 다시 연결'}</span>
            </button>
            <button type="button" className="sheet-row" onClick={props.onToggleTheme}>
              {props.theme === 'dark' ? <Sun size={18} strokeWidth={1.75} aria-hidden="true" /> : <Moon size={18} strokeWidth={1.75} aria-hidden="true" />}
              <span>{props.theme === 'dark' ? '밝은 화면으로 전환' : '어두운 화면으로 전환'}</span>
            </button>
            <a className="sheet-row" href="../">
              <ArrowUpRight size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>제품 소개 페이지</span>
            </a>
          </MenuSection>
        </div>
      </Modal>
    </>
  )
}
