// 관제 화면 골격(App)과 각 화면 부품 사이의 약속. App은 아래 모양 그대로 값을 넘긴다.
// 부품은 `export function X(props: XProps)`처럼 이 타입을 그대로 받는다. 바꿀 일이 생기면 골격 담당과 먼저 맞춘다.
import type { ReactNode } from 'react'
import type { Status } from '../components/ui'
import type { Command, CommandMessage } from '../hooks/useCommand'
import type { LinkState } from '../hooks/useSearchData'
import type { Telemetry } from '../hooks/useTelemetry'
import type { BackendStatus, ChatMessage, Finding, LatLng, SearchSession, VideoSource } from '../types'
import type { Readiness, StartState, StopState } from './mission'

// ── 배치 ─────────────────────────────────────────────────────────────
// desktop ≥1280 · tablet 1024–1279 · compact 768–1023 · mobile <768 · landscape = 가로 휴대폰(높이 ≤500)
export type Breakpoint = 'desktop' | 'tablet' | 'compact' | 'mobile' | 'landscape'
export type ViewId = 'video' | 'map'
// main: 큰 화면 · secondary: 둘째 열 위쪽(데스크톱) · pip: 큰 화면 안의 작은 창(태블릿 이하) · hidden: 그리지 않음(…만 보기)
export type ViewSlot = 'main' | 'secondary' | 'pip' | 'hidden'
export type LayoutMode = 'video-main' | 'map-main' | 'video-only' | 'map-only'
export type DockTab = 'ops' | 'found' | 'target' | 'log'
export type DrawMode = 'off' | 'drag' | 'points'
export type MapLayer = 'satellite' | 'street'

// ── 영상 ─────────────────────────────────────────────────────────────
export type VideoState = 'off' | 'connecting' | 'live' | 'retry'

// VideoPanel이 App에 알려 주는 영상 상태. 원격 측정 줄과 이벤트 기록이 쓴다
export interface VideoStats {
  state: VideoState
  width: number | null // 실제 프레임 크기 (MJPEG naturalWidth). 모르면 null
  height: number | null
  fps: number | null // MJPEG는 프레임 수를 알 수 없어 늘 null
  retryInSec: number | null // state === 'retry'일 때 다음 연결까지 남은 초. 모르면 null
}

export const VIDEO_STATS_OFF: VideoStats = { state: 'off', width: null, height: null, fps: null, retryInSec: null }

// VideoPanel이 hud 렌더 함수에 넘기는 값
export interface VideoHudState {
  state: VideoState
  live: boolean // open && state === 'live'
  open: boolean
  caption: string // '시뮬레이션 화면 · 실제 카메라 영상 아님' | 'ESP 카메라 · MJPEG 스트림'
}

export interface VideoPanelProps {
  source: VideoSource
  open: boolean // false면 연결을 끊고 '카메라 꺼짐 · 다시 연결' 자리 표시를 그린다
  onOpenChange: (open: boolean) => void
  reconnectRequest: number // 값이 바뀔 때마다 다시 연결한다 (R 키, 도구 막대). 0은 요청 없음
  slot: ViewSlot
  onStats: (stats: VideoStats) => void // 값이 실제로 바뀔 때만 부른다 (fps는 1초에 한 번까지)
  hud: (video: VideoHudState) => ReactNode // 영상 위에 겹쳐 그린다. 전체 화면에서도 함께 보인다
}

export interface FlightHudProps {
  video: VideoHudState
  telemetry: Telemetry // position · headingDeg · speedMps · distanceM (모두 추정·계산값, 모르면 null)
  session: SearchSession | null
  slot: ViewSlot // main일 때만 전체 HUD. secondary/pip에서는 배지 정도만
  compact: boolean // 휴대폰·좁은 화면: 속도 · 72px 나침반 · 경과만
  showHud: boolean // H 키 / 도구 막대. 꺼도 실제 영상인지 알리는 배지와 문구는 남긴다
  showReticle: boolean // 도구 막대 '기준선'. 영상이 main일 때만 그린다
  onlineSince?: number | null // 세션이 없을 때 '경과' 자리에 보여 줄 연결 시작 시각
  // 나침반이 없는 기체(노트북)일 때만 넘긴다: 지금 보는 방향을 한 번 알려 주면 그 뒤로는 회전을 따라간다. null이면 기준을 지운다
  onSetHeading?: (headingDeg: number | null) => void
  headingCalibrated?: boolean // false면 headingDeg는 시작 방향 기준 상대 각도
  decision?: BackendStatus['decision'] // 판단 알고리즘의 최신 제안 (회피·상승·전진·정지). 영상 위에 표시한다
}

export interface TelemetryStripProps {
  link: LinkState
  ageMs: number | null // 마지막 상태 응답 뒤 지난 시간
  rttMs: number | null // GET /api/status 왕복 시간. 연결 전·끊김이면 null
  status: BackendStatus | null
  video: VideoStats
  findings: Finding[] // 현재 세션 것만
  session: SearchSession | null
}

export interface ActionStackProps {
  start: StartState
  stop: StopState
  onRequestStart: () => void // 하나뿐인 시작 확인 창을 연다
  onStop: () => void // 공용 중지 흐름 (useCommand)
  message: CommandMessage | null // 마지막 명령 결과
  onLocate: () => void // 지도를 기체 위치로
  canLocate: boolean
  onReconnect: () => void // 영상 다시 연결 (R 키와 같다)
}

export interface AiPanelProps {
  status: BackendStatus | null
  findings: Finding[] // 현재 세션 것만
}

export interface StopButtonProps {
  stop: StopState
  onStop: () => void
  className?: string
  keyHint?: boolean // 'Space' 키 표시
}

// ── 지도 ─────────────────────────────────────────────────────────────
export interface MapViewProps {
  center: LatLng
  devicePos: LatLng | null
  flying: boolean
  track: LatLng[]
  headingDeg?: number | null // 알려진 기체 방향. 없으면 궤적의 마지막 이동으로 계산한다
  area: LatLng[] | null
  areaLocked: boolean // 탐색 중에는 범위를 바꿀 수 없다
  onAreaChange: (area: LatLng[] | null) => void
  findings: Finding[]
  selectedFindingId: string | null
  onSelectFinding: (f: Finding) => void
  follow: boolean
  onFollowChange: (v: boolean) => void
  layer: MapLayer // 배경 지도 (App이 저장한다)
  onLayerChange: (layer: MapLayer) => void
  drawRequest: number // 바뀔 때마다 범위 그리기를 시작한다 (D 키, 도구 막대, 준비 목록)
  fitRequest: number // 바뀔 때마다 범위 전체 보기 (F 키, 도구 막대)
  locateRequest: number // 바뀔 때마다 선택한 탐지 결과 위치로 이동 (지도에서 보기)
  onDrawingChange: (mode: DrawMode) => void // 그리기 시작·방식 변경·끝날 때
  slot: ViewSlot // pip/hidden이면 도구를 그리지 않는다
  compact: boolean // 휴대폰·좁은 화면: 오른쪽 아래 2열 도구 묶음
}

// ── 패널 ─────────────────────────────────────────────────────────────
export interface DeviceCardProps {
  status: BackendStatus | null
  link: LinkState
  rttMs: number | null
  distanceM: number | null // 이번 세션 이동 거리. 세션이 없으면 null
  stop: StopState
  onStop: () => void
  onShowVideo: () => void // [영상 크게]
  onLocateDevice: () => void // [기체 위치로]
  canLocate: boolean // 기체 위치를 알 때만
  positionNote?: string | null // 이 컴퓨터의 위치를 못 받을 때의 짧은 사유
}

export interface ControlPanelProps {
  status: BackendStatus | null
  link: LinkState
  area: LatLng[] | null
  readiness: Readiness
  foundCount: number
  command: Command
  start: StartState
  stop: StopState
  onRequestStart: () => void
  onStop: () => void
  onEditTarget: () => void
  onDrawArea: () => void
  showCommand: boolean // 자기 시작·중지 버튼을 그릴지 (하단 명령 줄이 없는 가로 휴대폰에서만 true)
}

export interface FoundPhotosProps {
  findings: Finding[]
  selectedId: string | null
  onSelect: (f: Finding) => void
  active: boolean
  onLocate: (f: Finding) => void
  onReviewOrderChange: (findings: Finding[]) => void
}

export interface FindingModalProps {
  finding: Finding | null
  findings: Finding[] // 검토 순서(필터·정렬 반영)
  onSelect: (f: Finding) => void
  onLocate: (f: Finding) => void
  onClose: () => void
  stop: StopState // 창이 영상·중지 버튼을 덮으므로 탐색 중에는 창 머리에도 중지 버튼을 둔다
  onStop: () => void
}

export interface TargetChatProps {
  chat: ChatMessage[]
  onSend: (text: string, image: File | null) => Promise<void>
  onClear: () => Promise<void>
  canClear: boolean
  disabled: boolean
}

// ── 이벤트 기록 ───────────────────────────────────────────────────────
export type LogKind = 'link' | 'device' | 'session' | 'command' | 'finding' | 'chat' | 'area' | 'video' | 'decision'

export interface LogEntry {
  id: number
  ts: number // 이 브라우저가 본 시각
  level: Status
  kind: LogKind
  text: string
}

export interface EventLogProps {
  entries: LogEntry[] // 최신이 먼저, 최대 200개
  onClear: () => void
  compact?: boolean // 기체 열 아래 '최근 이벤트': 머리 글 없이 들어가는 만큼만, 한 줄씩
  onShowAll?: () => void // compact일 때 '전체 보기' (이벤트 로그 탭으로)
}
