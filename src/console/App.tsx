import { ArrowLeftRight, Play } from 'lucide-react'
import { useCallback, useMemo, useRef, useState } from 'react'
import { ApiProvider } from './api/ApiContext'
import { errorMessage } from './api/types'
import { useApi } from './api/useApi'
import { isDemoMode } from './api/demoApi'
import { ControlPanel } from './components/ControlPanel'
import { ConnectionCard } from './components/ConnectionCard'
import { DeviceCard } from './components/DeviceCard'
import { Dock, type DockTabDef } from './components/Dock'
import { EventLog } from './components/EventLog'
import { FlightHud } from './components/FlightHud'
import { FindingModal, FoundPhotos } from './components/FoundPhotos'
import { MapView } from './components/MapView'
import { Rail } from './components/Rail'
import { ViewportStatus } from './components/ViewportStatus'
import { CommandBar, StopFab } from './components/MobileBar'
import { ShortcutsModal } from './components/ShortcutsModal'
import { StopButton } from './components/StopButton'
import { TargetChat } from './components/TargetChat'
import { TopBar } from './components/TopBar'
import { Modal, StatusIcon } from './components/ui'
import { VideoPanel } from './components/VideoPanel'
import { config } from './config'
import { isStacked, useBreakpoint } from './hooks/useBreakpoint'
import { useBrowserPosition } from './hooks/useBrowserPosition'
import { useCommand } from './hooks/useCommand'
import { useEventLog } from './hooks/useEventLog'
import { useLayout } from './hooks/useLayout'
import { useSearchData, type LinkState } from './hooks/useSearchData'
import { useShortcuts } from './hooks/useShortcuts'
import { useStoredState } from './hooks/useStoredState'
import { useTelemetry } from './hooks/useTelemetry'
import { useTheme } from './hooks/useTheme'
import { useToast } from './hooks/useToast'
import {
  VIDEO_STATS_OFF,
  type ControlPanelProps,
  type DeviceCardProps,
  type DockTab,
  type DrawMode,
  type EventLogProps,
  type FindingModalProps,
  type FlightHudProps,
  type FoundPhotosProps,
  type LayoutMode,
  type MapLayer,
  type MapViewProps,
  type TargetChatProps,
  type VideoHudState,
  type VideoPanelProps,
  type VideoStats,
  type ViewId,
  type ViewSlot,
} from './lib/contract'
import { formatArea, formatTime } from './lib/labels'
import { getReadiness, missionPhase, startState, stopState, type Readiness } from './lib/mission'
import { polygonAreaM2 } from './lib/polygon'
import type { Finding, LatLng } from './types'

export default function App() {
  return (
    <ApiProvider>
      <Console />
    </ApiProvider>
  )
}

const LAYERS: MapLayer[] = ['satellite', 'street']
const ON_OFF = ['on', 'off'] as const

function Console() {
  const api = useApi()
  const demo = isDemoMode()
  const { theme, toggle } = useTheme()
  const data = useSearchData(api)
  const source = useMemo(() => api.videoSource(), [api])
  const command = useCommand()
  const telemetry = useTelemetry(data.status, data.lastOkAt, data.track)
  const bp = useBreakpoint()
  const stacked = isStacked(bp)
  const toast = useToast()

  const [draftArea, setDraftArea] = useState<LatLng[] | null | undefined>(undefined)
  const [chosenTab, setChosenTab] = useState<DockTab | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [modalId, setModalId] = useState<string | null>(null)
  const [follow, setFollow] = useState(false)
  const [videoOpen, setVideoOpen] = useState(true)
  const [seenFound, setSeenFound] = useState({ sessionId: '', count: 0 })
  const [drawRequest, setDrawRequest] = useState(0)
  const [fitRequest, setFitRequest] = useState(0)
  const [locateRequest, setLocateRequest] = useState(0)
  const [reconnectRequest, setReconnectRequest] = useState(0)
  const [drawMode, setDrawMode] = useState<DrawMode>('off')
  const [reviewFindings, setReviewFindings] = useState<Finding[]>([])
  const [videoStats, setVideoStats] = useState<VideoStats>(VIDEO_STATS_OFF)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [inspectorOpen, setInspectorOpen] = useState(!demo)
  const [hud, setHud] = useStoredState('console-hud', 'on', ON_OFF)
  const [reticle, setReticle] = useStoredState('console-reticle', 'on', ON_OFF)
  const [layer, setLayer] = useStoredState<MapLayer>('map-base', 'satellite', LAYERS)
  const videoViewRef = useRef<HTMLElement>(null)
  const mapViewRef = useRef<HTMLElement>(null)

  const status = data.status
  const session = status?.session ?? null
  const active = session?.state === 'running' || session?.state === 'stopping'
  // 탐색 중에는 백엔드가 가진 범위를, 아니면 지금 그린 범위를 보여준다
  let area = session?.area ?? null
  if (active) {
    area = session.area
  } else if (draftArea !== undefined) {
    area = draftArea
  }
  const findings = useMemo(() => {
    return data.findings.filter((finding) => finding.sessionId === session?.id)
  }, [data.findings, session?.id])
  const devicePos = status?.device.position ?? null
  // 기체가 이 컴퓨터면(노트북 웹캠 백엔드) 브라우저 위치를 기체 위치로 보낸다
  const laptop = status?.device.positionSource === 'browser'
  const browserPosition = useBrowserPosition(api, laptop)
  let positionNote: string | null = null
  // 다른 창이 이미 위치를 보내고 있으면 이 창의 권한은 문제가 아니다
  if (devicePos === null && browserPosition === 'denied') positionNote = '위치 권한 필요'
  else if (devicePos === null && browserPosition === 'unavailable') positionNote = '위치 확인 불가'
  const linkOk = data.link === 'ok' || data.link === 'stale'
  const readiness = getReadiness(status, data.link, area, data.chat)
  const start = startState(status, readiness, command.busy)
  const stop = stopState(status, data.link, command.busy)
  const phase = missionPhase(status, data.link, readiness)

  // 기체가 중지를 확인하면(중지하는 중 → 중지됨·완료) '중지 명령을 보냈습니다.'는 지난 단계라 지운다.
  // 그대로 두면 '탐색을 멈췄습니다' 아래에 겹쳐 기록처럼 읽힌다 (실패 문구는 남긴다)
  const sessionState = session?.state
  const [seenState, setSeenState] = useState(sessionState)
  if (sessionState !== seenState) {
    setSeenState(sessionState)
    if (seenState === 'stopping' && command.message?.status === 'good') {
      command.clearMessage()
    }
  }

  // 수색 범위와 발견 위치를 먼저 보여 준다. 사용자가 고른 배치는 그대로 유지한다.
  const layout = useLayout('video-main')
  function slotOf(view: ViewId): ViewSlot {
    if (view === layout.main) {
      return 'main'
    }
    if (layout.single) {
      return 'hidden'
    }
    if (bp === 'desktop') {
      return 'secondary'
    }
    return 'pip'
  }
  const videoSlot = slotOf('video')
  const mapSlot = slotOf('map')
  const log = useEventLog({ link: data.link, status, findings, video: videoStats.state, videoHidden: videoOpen && videoSlot === 'hidden' })

  // 아래 탭. 휴대폰 배치에서만 '운영' 탭이 있다. 고른 적이 없으면 탐색 전에는 대상, 탐색 뒤에는 결과
  let fallbackTab: DockTab = 'target'
  if (stacked) {
    fallbackTab = 'ops'
  } else if (session) {
    fallbackTab = 'found'
  }
  let dockTab = chosenTab ?? fallbackTab
  if (chosenTab === 'ops' && !stacked) {
    dockTab = fallbackTab
  }
  function changeTab(next: DockTab) {
    if (dockTab === 'found') {
      setSeenFound({ sessionId: session?.id ?? '', count: findings.length })
    }
    setChosenTab(next)
  }
  let seenCount = 0
  if (seenFound.sessionId === session?.id) {
    seenCount = seenFound.count
  }
  let newFound = 0
  if (dockTab !== 'found') {
    newFound = Math.max(0, findings.length - seenCount)
  }

  // 휴대폰 배치: 큰 화면이 위로 스크롤되어 사라졌으면 다시 보이게 한다.
  // 창(탐지 상세)을 닫으면 브라우저가 원래 버튼으로 초점과 스크롤을 돌리므로, 그 뒤 프레임에 옮긴다
  function revealStage() {
    if (!stacked) {
      return
    }
    // 창이 열려 있는 동안은 문서 스크롤이 잠겨 있으므로 창이 닫힌 뒤에 옮긴다 (최대 약 0.5초 기다림)
    let frames = 0
    function go() {
      if (document.querySelector('dialog[open]') && frames++ < 30) {
        requestAnimationFrame(go)
        return
      }
      document.getElementById('stage')?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    }
    requestAnimationFrame(go)
  }
  // 지도를 써야 하는 동작(범위 그리기, 지도에서 보기, 기체 위치)은 지도를 화면에 꺼낸다. 화면이 스스로 바꾼 배치라 저장하지 않는다
  function showMap() {
    if (mapSlot !== 'main' && mapSlot !== 'secondary') {
      layout.show('map')
    }
    revealStage()
  }
  // [영상 크게]는 사용자가 고른 배치다
  function showVideo() {
    layout.setMain('video')
    revealStage()
  }

  const selectFinding = useCallback((f: Finding) => {
    setSelectedId(f.id)
    setModalId(f.id)
  }, [])

  function locateFinding(f: Finding) {
    setModalId(null)
    setSelectedId(f.id)
    setFollow(false)
    setLocateRequest((n) => n + 1)
    showMap()
  }

  function locateDevice() {
    setFollow(true)
    showMap()
  }

  function editTarget() {
    changeTab('target')
    requestAnimationFrame(() => document.getElementById('target-description')?.focus())
  }

  // 도구 막대에서는 못 쓰는 도구가 꺼져 보이지만 단축키는 그렇지 않으므로, 왜 안 되는지 짧게 알린다
  function drawArea() {
    if (active) {
      toast.show('탐색 중에는 범위를 바꿀 수 없습니다', 'warning', 2400)
      return
    }
    setDrawRequest((n) => n + 1)
    showMap()
  }

  function fitArea() {
    if (!area) {
      toast.show('범위를 먼저 그리세요', 'warning', 2400)
      return
    }
    setFitRequest((n) => n + 1)
    showMap()
  }

  // 범위를 그리는 동안에는 기체 추적을 잠근다 (경계가 움직이지 않게)
  function toggleFollow() {
    if (drawMode !== 'off') {
      return
    }
    if (!devicePos) {
      toast.show('기체 위치를 받으면 따라갈 수 있습니다', 'warning', 2400)
      return
    }
    setFollow((f) => !f)
  }

  async function setHeading(headingDeg: number | null) {
    try {
      await api.setDeviceHeading?.(headingDeg)
      await data.refresh()
    } catch (e) {
      toast.show(errorMessage(e), 'warning', 2400)
    }
  }

  function reconnectVideo() {
    if (videoSlot === 'hidden') {
      toast.show('영상이 숨겨져 있습니다 · 1 키로 영상을 크게 보세요', 'warning', 3000)
      return
    }
    setVideoOpen(true)
    setReconnectRequest((n) => n + 1)
    toast.show('영상 다시 연결')
  }

  function fullscreen() {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.()
      return
    }
    let view = mapViewRef.current
    if (layout.main === 'video') {
      view = videoViewRef.current
    }
    function showFullscreenError() {
      toast.show('전체 화면을 사용할 수 없습니다. 화면 배치에서 ‘…만’ 보기를 쓰세요.', 'warning', 4000)
    }
    const request = view?.requestFullscreen?.()
    if (request) {
      request.catch(showFullscreenError)
    } else {
      showFullscreenError()
    }
  }

  function changeArea(next: LatLng[] | null) {
    setDraftArea(next)
    let message = '범위 지움'
    if (next) {
      message = `범위 지정 · ${formatArea(polygonAreaM2(next))}`
    }
    log.push('info', 'area', message)
  }

  async function startSearch() {
    if (!area) {
      throw new Error('지도에서 탐색 범위를 그려 주세요.')
    }
    log.push('info', 'command', '탐색 시작 요청 보냄')
    try {
      await api.startSearch(area)
    } catch (e) {
      log.push('critical', 'command', `탐색 시작 실패 · ${errorMessage(e)}`)
      throw e
    }
    setDraftArea(area)
    await data.refresh()
    setSeenFound({ sessionId: '', count: 0 })
    setSelectedId(null)
    setModalId(null)
    // 탐색이 시작되면 한 번 영상을 크게 꺼낸다. 저장하지 않으므로 사용자가 고른 배치는 그대로 남고, 이후에는 사용자의 선택을 따른다
  }

  function requestStart() {
    if (!start.enabled) {
      return
    }
    command.clearMessage()
    setConfirmOpen(true)
  }

  function confirmStart() {
    if (!readiness.ready || command.busy) {
      return
    }
    setConfirmOpen(false)
    void command.run(startSearch, '탐색을 시작했습니다.')
  }

  function requestStop() {
    if (stop.disabled) {
      return
    }
    log.push('info', 'command', '중지 명령 보냄')
    void command.run(async () => {
      try {
        await api.stopSearch()
      } catch (e) {
        log.push('critical', 'command', `중지 명령 실패 · ${errorMessage(e)}`)
        throw e
      }
      await data.refresh()
    }, '중지 명령을 보냈습니다.')
  }

  async function sendChat(text: string, image: File | null) {
    await api.sendChat(text, image)
    let message = '대상 설명 보냄'
    if (image && text.trim()) {
      message = '대상 설명·사진 보냄'
    } else if (image) {
      message = '대상 사진 보냄'
    }
    log.push('info', 'chat', message)
    await data.refresh()
  }

  async function clearChat() {
    await api.clearChat()
    log.push('info', 'chat', '탐색 대상 초기화')
    await data.refresh()
  }

  function toggleHud() {
    setHud((current) => {
      if (current === 'on') {
        return 'off'
      }
      return 'on'
    })
  }

  function toggleReticle() {
    setReticle((current) => {
      if (current === 'on') {
        return 'off'
      }
      return 'on'
    })
  }

  useShortcuts(
    {
      stop: () => {
        if (!stop.running) {
          return
        }
        if (stop.disabled) {
          toast.show(stop.note ?? stop.label, 'warning', 2400)
          return
        }
        requestStop()
        toast.show('중지 명령 전송', 'info', 1200)
      },
      videoMain: () => layout.setMain('video'),
      mapMain: () => layout.setMain('map'),
      draw: drawArea,
      fit: fitArea,
      follow: toggleFollow,
      reconnect: reconnectVideo,
      hud: toggleHud,
      help: () => setShortcutsOpen(true),
    },
    !confirmOpen && !shortcutsOpen && modalId === null,
    drawMode !== 'off',
  )

  // ── 부품에 넘기는 값 (lib/contract.ts) ──────────────────────────────
  function hudProps(video: VideoHudState): FlightHudProps {
    return {
      // 기체가 이 컴퓨터면 영상 출처도 웹캠으로 적는다
      video: laptop && !demo ? { ...video, caption: '노트북 웹캠 · MJPEG 스트림' } : video,
      onlineSince: status?.device.online ? status.device.onlineSince : null,
      onSetHeading: laptop && api.setDeviceHeading ? setHeading : undefined,
      headingCalibrated: status?.device.headingCalibrated,
      decision: status?.device.online ? status.decision : null,
      telemetry,
      session,
      slot: videoSlot,
      compact: stacked,
      showHud: hud === 'on',
      showReticle: reticle === 'on',
    }
  }

  const videoProps: VideoPanelProps = {
    source,
    // 화면에서 빠진 영상(…만 보기)은 연결을 끊어 대역을 아낀다. 사용자가 닫았는지는 videoOpen에 따로 남긴다
    open: videoOpen && videoSlot !== 'hidden',
    onOpenChange: setVideoOpen,
    reconnectRequest,
    slot: videoSlot,
    onStats: setVideoStats,
    hud: (video) => <FlightHud {...hudProps(video)} />,
  }

  const mapProps: MapViewProps = {
    center: config.mapCenter,
    devicePos,
    // 북쪽 기준을 모르는 상대 각도는 지도에 그리지 않는다
    headingDeg: status?.device.headingCalibrated === false ? null : status?.device.headingDeg,
    flying: active,
    track: data.track,
    area,
    areaLocked: active,
    onAreaChange: changeArea,
    findings,
    selectedFindingId: selectedId,
    onSelectFinding: selectFinding,
    follow,
    onFollowChange: setFollow,
    layer,
    onLayerChange: setLayer,
    drawRequest,
    fitRequest,
    locateRequest,
    onDrawingChange: setDrawMode,
    slot: mapSlot,
    compact: stacked,
  }

  const deviceProps: DeviceCardProps = {
    status,
    link: data.link,
    rttMs: data.rttMs,
    distanceM: telemetry.distanceM,
    stop,
    onStop: requestStop,
    onShowVideo: showVideo,
    onLocateDevice: locateDevice,
    canLocate: devicePos !== null,
    positionNote,
  }

  const controlProps: ControlPanelProps = {
    status,
    link: data.link,
    area,
    readiness,
    foundCount: findings.length,
    command,
    start,
    stop,
    onRequestStart: requestStart,
    onStop: requestStop,
    onEditTarget: editTarget,
    onDrawArea: drawArea,
    showCommand: bp === 'landscape',
  }

  const foundProps: FoundPhotosProps = {
    findings,
    selectedId,
    onSelect: selectFinding,
    active,
    onLocate: locateFinding,
    onReviewOrderChange: setReviewFindings,
  }
  const chatProps: TargetChatProps = {
    chat: data.chat,
    onSend: sendChat,
    onClear: clearChat,
    canClear: !active,
    disabled: !linkOk,
  }
  const logProps: EventLogProps = { entries: log.entries, onClear: log.clear }
  const modalProps: FindingModalProps = {
    finding: findings.find((finding) => finding.id === modalId) ?? null,
    findings: reviewFindings,
    onSelect: selectFinding,
    onLocate: locateFinding,
    onClose: () => setModalId(null),
    stop,
    onStop: requestStop,
  }

  let tabs: DockTabDef[] = [
    { id: 'found', label: '탐지 결과', count: findings.length, badge: newFound },
    { id: 'target', label: '탐색 대상' },
    { id: 'log', label: '이벤트 로그' },
  ]
  if (stacked) {
    tabs = [
      { id: 'ops', label: '운영' },
      { id: 'found', label: '결과', count: findings.length, badge: newFound },
      { id: 'target', label: '대상' },
      { id: 'log', label: '로그' },
    ]
  }

  let devicesHidden = bp === 'desktop' && !inspectorOpen
  if (stacked) {
    devicesHidden = dockTab !== 'ops'
  }

  const fab = stacked && stop.active

  return (
    <div className="app" data-bp={bp} data-inspector={inspectorOpen} data-active={active} data-main={layout.main} data-dock={dockTab} data-single={layout.single} data-demo={demo || undefined} data-drawing={drawMode !== 'off' || undefined}>
      <TopBar
        bp={bp}
        status={status}
        link={data.link}
        rttMs={data.rttMs}
        phase={phase}
        theme={theme}
        onToggleTheme={toggle}
        layoutMode={layout.mode}
        onLayoutMode={(m: LayoutMode) => layout.setMode(m)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        inspectorOpen={inspectorOpen}
        onToggleInspector={() => setInspectorOpen((open) => !open)}
        stop={stop}
        onStop={requestStop}
        videoOpen={videoOpen}
        onVideoOpen={setVideoOpen}
        demo={demo}
        onFullscreen={fullscreen}
        hud={hud === 'on'}
        onHud={toggleHud}
        reticle={reticle === 'on'}
        onReticle={toggleReticle}
      />

      {status && <LinkBanner link={data.link} ageMs={data.ageMs} lastOkAt={data.lastOkAt} />}

      {/* 기체 열 + 아래 탭 + 명령 줄. 넓은 화면에서는 이 묶음이 사라지고(display: contents) 각자 격자 칸에 놓인다 */}
      <div className="col1">
        <aside
          className="devices"
          id="panel-ops"
          aria-label="기체"
          role={stacked ? 'tabpanel' : undefined}
          aria-labelledby={stacked ? 'tab-ops' : undefined}
          hidden={devicesHidden}
        >
          {!stacked && <div className="col-head"><h2 className="col-title">기체 목록</h2><span className="col-count">1</span></div>}
          <div className="devices-body">
            {!status && <ConnectionCard link={data.link} onRetry={data.refresh} />}
            <DeviceCard {...deviceProps} />
            <ControlPanel {...controlProps} />
            {bp === 'desktop' && <EventLog {...logProps} compact onShowAll={() => changeTab('log')} />}
          </div>
        </aside>

        <Dock
          tabs={tabs}
          tab={dockTab}
          onTab={changeTab}
          panels={{
            found: <FoundPhotos {...foundProps} />,
            target: <TargetChat {...chatProps} />,
            log: <EventLog {...logProps} />,
          }}
        />

        {bp !== 'landscape' && (
          <CommandBar
            variant={stacked ? 'mobile' : 'column'}
            showReason={!(stacked && dockTab === 'ops')}
            start={start}
            stop={stop}
            onRequestStart={requestStart}
            onStop={requestStop}
            onShowVideo={showVideo}
            onLocateDevice={locateDevice}
            canLocate={devicePos !== null}
          />
        )}
      </div>

      {bp === 'desktop' && <ViewportStatus main={layout.main} demo={demo} video={videoStats} online={status?.device.online ?? false} link={data.link} />}
      {bp === 'desktop' && <Rail
        onSwap={layout.swap} onReconnect={reconnectVideo} onFullscreen={fullscreen}
        reticle={reticle === 'on'} onReticle={toggleReticle}
        videoMain={layout.main === 'video'} hud={hud === 'on'} onHud={toggleHud}
      />}

      {/* 지도와 영상은 늘 같은 자리에 그리고 CSS로 칸만 옮긴다 (바꿔도 지도·영상 연결이 다시 시작되지 않게) */}
      <div className="stage" id="stage" data-fab={fab || undefined} data-pip={!layout.single || undefined}>
        <section ref={mapViewRef} className="view view-map" data-slot={mapSlot} aria-label="탐색 지도">
          <MapView {...mapProps} />
          {stop.active && <div className="fullscreen-command"><StopButton stop={stop} onStop={requestStop} keyHint /></div>}
          {demo && mapSlot !== 'pip' && <span className="map-demo-tag">시뮬레이션 위치</span>}
          {mapSlot === 'pip' && <PipHit label="지도 크게 보기" onOpen={() => layout.setMain('map')} />}
        </section>

        <section ref={videoViewRef} className="view view-video" data-slot={videoSlot} aria-label="기체 카메라 영상">
          <VideoPanel {...videoProps} />
          {stop.active && <div className="fullscreen-command"><StopButton stop={stop} onStop={requestStop} keyHint /></div>}
          {videoSlot === 'pip' && <PipHit label="영상 크게 보기" onOpen={() => layout.setMain('video')} />}
        </section>

        <ViewTabs main={layout.main} onMain={layout.setMain} />
        {fab && <StopFab stop={stop} onStop={requestStop} />}
      </div>

      {toast.toast && (
        <p key={toast.toast.id} className="toast" role="status" data-status={toast.toast.status}>
          <StatusIcon status={toast.toast.status} size={14} />
          {toast.toast.text}
        </p>
      )}

      <FindingModal {...modalProps} />
      <StartConfirm open={confirmOpen} onClose={() => setConfirmOpen(false)} onConfirm={confirmStart} readiness={readiness} area={area} busy={command.busy} />
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  )
}

// 큰 화면 왼쪽 위: 무엇을 크게 볼지 (1 · 2 키와 같다)
function ViewTabs({ main, onMain }: { main: ViewId; onMain: (v: ViewId) => void }) {
  const views: { id: ViewId; label: string; key: string }[] = [
    { id: 'video', label: '영상', key: '1' },
    { id: 'map', label: '지도', key: '2' },
  ]
  return (
    <div className="view-tabs" role="group" aria-label="큰 화면">
      {views.map((v) => (
        <button key={v.id} type="button" className="view-tab" aria-pressed={main === v.id} aria-keyshortcuts={v.key} onClick={() => onMain(v.id)}>
          {v.label}
          <span className="view-tab-key" aria-hidden="true">{v.key}</span>
        </button>
      ))}
    </div>
  )
}

// 작은 창 전체를 덮는 버튼. 누르거나 Enter로 큰 화면과 바꾼다. 작은 창의 내용을 가리지 않게 모서리에 바꾸기 표시만 둔다
function PipHit({ label, onOpen }: { label: string; onOpen: () => void }) {
  return (
    <button type="button" className="pip-hit" onClick={onOpen} aria-label={label} data-tip={label} data-tip-side="top">
      <span className="pip-label" aria-hidden="true"><ArrowLeftRight size={12} strokeWidth={2} /></span>
    </button>
  )
}

function LinkBanner({ link, ageMs, lastOkAt }: { link: LinkState; ageMs: number | null; lastOkAt: number | null }) {
  if (link === 'ok' || link === 'connecting') {
    return null
  }
  const secondsWithoutReply = Math.round((ageMs ?? 0) / 1000)
  let main = `서버 응답이 ${secondsWithoutReply}초째 없습니다`
  if (link === 'down') {
    main = 'Rocky 서버 연결 끊김 · 시작·중지를 보낼 수 없습니다'
  }
  const last = lastOkAt ? `마지막 수신 ${formatTime(lastOkAt)}` : null
  return (
    <div className={`link-banner is-${link}`} role="alert" title={last ? `${main} · ${last}` : main}>
      <StatusIcon status={link === 'down' ? 'critical' : 'warning'} size={14} />
      <span className="link-banner-text">
        {main}
        {last && <span className="link-banner-time"> · {last}</span>}
      </span>
    </div>
  )
}

// 시작 전 재확인. 시작 버튼이 여러 곳(하단 명령 줄, 영상 위, 휴대폰 명령 줄)에 있어도 이 창은 하나다
function StartConfirm({ open, onClose, onConfirm, readiness, area, busy }: {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  readiness: Readiness
  area: LatLng[] | null
  busy: boolean
}) {
  const { targets, photos, ready, linkOk, deviceOnline } = readiness
  const targetDescriptions: string[] = []
  for (const target of targets) {
    if (target.text) {
      targetDescriptions.push(target.text)
    }
  }
  const targetText = targetDescriptions.join(' / ') || '참고 사진'

  let introduction = '아래 대상과 범위로 탐색을 시작합니다.'
  let note = '기체가 범위 안을 돌며 사진을 올리고 AI가 대상과 비교합니다. 주변이 안전한지 확인하세요.'
  if (isDemoMode()) {
    introduction = '아래 대상과 범위로 가상 수색을 시작합니다.'
    note = '데모 모드입니다. 실제 기체에 명령을 보내지 않으며 위치와 탐지 결과는 예시 데이터입니다.'
  }

  return (
    <Modal open={open} onClose={onClose} title="탐색 시작 전 확인">
      <p className="confirm-intro">{introduction}</p>
      <dl className="kv confirm-details">
        <dt>탐색 대상</dt>
        <dd>{targetText}{photos > 0 && ` · 사진 ${photos}장`}</dd>
        <dt>탐색 범위</dt>
        <dd>{area ? formatArea(polygonAreaM2(area)) : '지정되지 않음'}</dd>
        <dt>기체 상태</dt>
        <dd>{deviceOnline && linkOk ? '연결 확인됨' : '연결을 확인하세요'}</dd>
      </dl>
      <p className="confirm-note">{note}</p>
      {!ready && <p className="form-msg" role="alert"><StatusIcon status="warning" size={14} />준비 상태가 바뀌었습니다. 대상·범위·연결을 다시 확인하세요.</p>}
      <div className="modal-actions">
        <button type="button" className="btn" onClick={onClose}>취소</button>
        <button type="button" className="btn primary" disabled={!ready || busy} onClick={onConfirm}><Play size={14} fill="currentColor" aria-hidden="true" />탐색 시작</button>
      </div>
    </Modal>
  )
}
