import { Video } from 'lucide-react'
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

  const [draftArea, setDraftArea] = useState<LatLng[] | null>(null)
  const [tab, setTab] = useState<Tab>('target')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [modalId, setModalId] = useState<string | null>(null)
  const [follow, setFollow] = useState(true)
  const [videoOpen, setVideoOpen] = useState(true)
  const [videoExpanded, setVideoExpanded] = useState(false)
  const [seenFound, setSeenFound] = useState(0)

  const session = data.status?.session ?? null
  const active = session?.state === 'running' || session?.state === 'stopping'
  // 탐색 중에는 백엔드가 가진 범위를, 아니면 지금 그린 범위를 보여준다
  const area = active ? session.area : draftArea
  const findings = useMemo(() => data.findings.filter((f) => f.sessionId === session?.id), [data.findings, session?.id])
  const linkOk = data.link === 'ok' || data.link === 'stale'

  const changeTab = (next: Tab) => {
    if (tab === 'found') setSeenFound(findings.length)
    setTab(next)
  }
  const newFound = tab === 'found' ? 0 : Math.max(0, findings.length - seenFound)

  const selectFinding = useCallback((f: Finding) => {
    setSelectedId(f.id)
    setModalId(f.id)
  }, [])

  const start = async () => {
    if (!draftArea) return
    await api.startSearch(draftArea)
    data.refresh()
    setSeenFound(0)
    setTab('found')
  }

  const stop = async () => {
    await api.stopSearch()
    data.refresh()
  }

  const sendChat = async (text: string, image: File | null) => {
    await api.sendChat(text, image)
    data.refresh()
  }

  const clearChat = async () => {
    await api.clearChat()
    data.refresh()
  }

  return (
    <div className="app">
      <TopBar link={data.link} ageMs={data.ageMs} status={data.status} theme={theme} onToggleTheme={toggle} />
      <div className="main">
        <div className="map-area">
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
        </div>

        <aside className="side">
          <ControlPanel
            status={data.status}
            link={data.link}
            area={area}
            chat={data.chat}
            foundCount={findings.length}
            onStart={start}
            onStop={stop}
          />

          <div className="tabs" role="tablist">
            <TabButton id="target" tab={tab} onSelect={changeTab} label="탐색 대상" />
            <TabButton id="found" tab={tab} onSelect={changeTab} label="탐지 결과" badge={newFound} />
          </div>
          <div className="tab-body" role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
            {tab === 'target' && (
              <TargetChat chat={data.chat} onSend={sendChat} onClear={clearChat} canClear={!active} disabled={!linkOk} />
            )}
            {tab === 'found' && <FoundPhotos findings={findings} selectedId={selectedId} onSelect={selectFinding} active={active} />}
          </div>
        </aside>
      </div>
      <FindingModal finding={findings.find((f) => f.id === modalId) ?? null} onClose={() => setModalId(null)} />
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
      onClick={() => onSelect(id)}
    >
      {label}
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
