import { Crosshair, Images, Video } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { ApiProvider, useApi } from './api/ApiContext'
import { ControlPanel } from './components/ControlPanel'
import { FindingModal, FoundPhotos } from './components/FoundPhotos'
import { MapView } from './components/MapView'
import { SimulatorPanel } from './components/SimulatorPanel'
import { TargetChat } from './components/TargetChat'
import { TopBar } from './components/TopBar'
import { StatusIcon } from './components/ui'
import { VideoPanel } from './components/VideoPanel'
import { config } from './config'
import { useSearchData, type LinkState } from './hooks/useSearchData'
import { useTheme } from './hooks/useTheme'
import { formatTime } from './lib/labels'
import type { Finding, LatLng } from './types'

export default function App() {
  return (
    <ApiProvider>
      <Console />
    </ApiProvider>
  )
}

type Tab = 'target' | 'found'

function Console() {
  const api = useApi()
  const { theme, toggle } = useTheme()
  const data = useSearchData(api)
  const video = useMemo(() => api.videoSource(), [api])

  const [draftArea, setDraftArea] = useState<LatLng[] | null | undefined>(undefined)
  const [tab, setTab] = useState<Tab>('target')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [modalId, setModalId] = useState<string | null>(null)
  const [follow, setFollow] = useState(true)
  const [videoOpen, setVideoOpen] = useState(true)
  const [videoExpanded, setVideoExpanded] = useState(false)
  const [seenFound, setSeenFound] = useState({ sessionId: '', count: 0 })
  const [drawRequest, setDrawRequest] = useState(0)
  const [locateRequest, setLocateRequest] = useState(0)
  const [reviewFindings, setReviewFindings] = useState<Finding[]>([])

  const session = data.status?.session ?? null
  const active = session?.state === 'running' || session?.state === 'stopping'
  // 탐색 중에는 백엔드가 가진 범위를, 아니면 지금 그린 범위를 보여준다
  const area = active ? session.area : draftArea === undefined ? session?.area ?? null : draftArea
  const findings = useMemo(() => data.findings.filter((f) => f.sessionId === session?.id), [data.findings, session?.id])
  const linkOk = data.link === 'ok' || data.link === 'stale'

  const changeTab = (next: Tab) => {
    if (tab === 'found') setSeenFound({ sessionId: session?.id ?? '', count: findings.length })
    setTab(next)
  }
  const newFound = tab === 'found' ? 0 : Math.max(0, findings.length - (seenFound.sessionId === session?.id ? seenFound.count : 0))

  const selectFinding = useCallback((f: Finding) => {
    setSelectedId(f.id)
    setModalId(f.id)
  }, [])

  const locateFinding = useCallback((f: Finding) => {
    setModalId(null)
    setSelectedId(f.id)
    setFollow(false)
    setLocateRequest((n) => n + 1)
    if (window.matchMedia('(max-width: 960px)').matches) document.getElementById('search-map')?.scrollIntoView({ block: 'start' })
  }, [])

  const editTarget = () => {
    changeTab('target')
    requestAnimationFrame(() => document.getElementById('target-description')?.focus())
  }

  const drawArea = () => {
    setDrawRequest((n) => n + 1)
    if (window.matchMedia('(max-width: 960px)').matches) document.getElementById('search-map')?.scrollIntoView({ block: 'start' })
  }

  const start = async () => {
    if (!area) throw new Error('지도에서 탐색 범위를 그려 주세요.')
    await api.startSearch(area)
    setDraftArea(area)
    await data.refresh()
    setSeenFound({ sessionId: '', count: 0 })
    setSelectedId(null)
    setModalId(null)
    setTab('found')
  }

  const stop = async () => {
    await api.stopSearch()
    await data.refresh()
  }

  const sendChat = async (text: string, image: File | null) => {
    await api.sendChat(text, image)
    await data.refresh()
  }

  const clearChat = async () => {
    await api.clearChat()
    await data.refresh()
  }

  return (
    <div className="app">
      <TopBar link={data.link} ageMs={data.ageMs} status={data.status} theme={theme} onToggleTheme={toggle} />
      <div className="main">
        <section className="map-area" id="search-map" aria-label="탐색 지도">
          <MapView
            center={config.mapCenter}
            devicePos={data.status?.device.position ?? null}
            flying={active}
            track={data.track}
            area={area}
            areaLocked={active}
            onAreaChange={setDraftArea}
            findings={findings}
            selectedFindingId={selectedId}
            onSelectFinding={selectFinding}
            follow={follow}
            onFollowChange={setFollow}
            drawRequest={drawRequest}
            locateRequest={locateRequest}
            extraControls={
              !videoOpen && (
                <button className="map-btn" onClick={() => setVideoOpen(true)} title="기체 카메라 영상 열기">
                  <Video size={16} aria-hidden="true" />
                  카메라
                </button>
              )
            }
          />
          {videoOpen && (
            <VideoPanel
              source={video}
              expanded={videoExpanded}
              onExpandedChange={setVideoExpanded}
              onClose={() => {
                setVideoOpen(false)
                setVideoExpanded(false)
              }}
            />
          )}
          <LinkBanner link={data.link} ageMs={data.ageMs} lastOkAt={data.lastOkAt} />
          {config.apiMode === 'mock' && <SimulatorPanel />}
        </section>

        <aside className="side">
          <ControlPanel
            status={data.status}
            link={data.link}
            area={area}
            chat={data.chat}
            foundCount={findings.length}
            onStart={start}
            onStop={stop}
            onEditTarget={editTarget}
            onDrawArea={drawArea}
          />

          <div className="tabs" role="tablist" aria-label="탐색 정보">
            <TabButton id="target" tab={tab} onSelect={changeTab} label="탐색 대상" />
            <TabButton id="found" tab={tab} onSelect={changeTab} label="탐지 결과" badge={newFound} />
          </div>
          <div className="tab-body" role="tabpanel" id="panel-target" aria-labelledby="tab-target" hidden={tab !== 'target'}>
              <TargetChat chat={data.chat} onSend={sendChat} onClear={clearChat} canClear={!active} disabled={!linkOk} />
          </div>
          <div className="tab-body" role="tabpanel" id="panel-found" aria-labelledby="tab-found" hidden={tab !== 'found'}>
            <FoundPhotos findings={findings} selectedId={selectedId} onSelect={selectFinding} onLocate={locateFinding} onReviewOrderChange={setReviewFindings} active={active} />
          </div>
        </aside>
      </div>
      <FindingModal finding={findings.find((f) => f.id === modalId) ?? null} findings={reviewFindings} onSelect={selectFinding} onLocate={locateFinding} onClose={() => setModalId(null)} />
    </div>
  )
}

function TabButton({ id, tab, onSelect, label, badge = 0 }: { id: Tab; tab: Tab; onSelect: (t: Tab) => void; label: string; badge?: number }) {
  return (
    <button
      className="tab"
      role="tab"
      id={`tab-${id}`}
      aria-selected={tab === id}
      aria-controls={`panel-${id}`}
      tabIndex={tab === id ? 0 : -1}
      onKeyDown={(e) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
        e.preventDefault()
        const next = e.key === 'Home' ? 'target' : e.key === 'End' ? 'found' : id === 'target' ? 'found' : 'target'
        onSelect(next)
        document.getElementById(`tab-${next}`)?.focus()
      }}
      onClick={() => onSelect(id)}
    >
      {id === 'target' ? <Crosshair size={15} aria-hidden="true" /> : <Images size={15} aria-hidden="true" />}{label}
      {badge > 0 && (
        <span className="badge" aria-label={`새 항목 ${badge}개`}>
          {badge}
        </span>
      )}
    </button>
  )
}

function LinkBanner({ link, ageMs, lastOkAt }: { link: LinkState; ageMs: number | null; lastOkAt: number | null }) {
  if (link === 'ok' || link === 'connecting') return null
  return (
    <div className={`link-banner ${link}`} role="alert">
      <StatusIcon status={link === 'down' ? 'critical' : 'warning'} />
      <span>
        {link === 'down'
          ? 'Rocky 서버와 연결이 끊겼습니다. 시작·중지를 보낼 수 없습니다.'
          : `서버 응답이 ${Math.round((ageMs ?? 0) / 1000)}초째 없습니다.`}
        {lastOkAt && ` 마지막 수신 ${formatTime(lastOkAt)}.`}
      </span>
    </div>
  )
}
