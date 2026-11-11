import type { ReactNode } from 'react'
import { useNow } from '../hooks/useNow'
import type { TelemetryStripProps } from '../lib/contract'
import { formatAgo } from '../lib/mission'
import { StatusIcon } from './ui'

// 이보다 느린 서버 왕복은 눈에 띄게 표시한다
const SLOW_RTT_MS = 1000
// 기체 마지막 수신이 이보다 오래되었을 때만 'n초 전'을 붙인다 (평소 0초 전·1초 전으로 깜박이지 않게)
const AGE_SHOWN_MS = 2000

// 큰 화면 위 원격 측정 줄 (40px). 백엔드가 주는 값과 이 브라우저가 잰 값만 보여준다.
// 값은 이상할 때만 색(주황·빨강)을 입히고, 그때는 아이콘과 글자도 함께 바뀐다.
// 경과 시간은 상단 바와 HUD에 있으므로 여기에는 두지 않는다.
// 좁으면(1280 화면의 552px) 덜 중요한 꼬리 글부터 감춘다 (컨테이너 쿼리, hud.css).
export function TelemetryStrip({ link, ageMs, rttMs, status, video, findings, session, demo = false }: TelemetryStripProps & { demo?: boolean }) {
  const now = useNow(1000)
  const device = status?.device
  const linkOk = link === 'ok' || link === 'stale'
  const processed = status?.ai.processed ?? 0
  const pending = status?.ai.pending ?? 0
  let best = 0
  for (const finding of findings) {
    best = Math.max(best, finding.score)
  }
  // 줄 아래 2px 진행선 (줄 전체 폭): 탐색 중에는 늘, 끝난 뒤에는 남은 사진을 마저 확인하는 동안만.
  // 탭 밑줄처럼 한 항목 아래에 두지 않는다 (그 항목이 '선택됨'으로 읽힌다)
  const sessionActive = session?.state === 'running' || session?.state === 'stopping'
  const showProgress = !!status && !!session && (sessionActive || pending > 0) && processed + pending > 0
  const progress = showProgress ? processed / (processed + pending) : null
  const slow = link === 'ok' && rttMs !== null && rttMs >= SLOW_RTT_MS

  // 서버 (Rocky, GET /api/status 왕복)
  let server: Cell = { tone: 'muted', value: '—' }
  if (link === 'down') {
    server = { tone: 'critical', value: '끊김' }
  } else if (link === 'stale') {
    const seconds = Math.round((ageMs ?? 0) / 1000)
    server = { tone: 'warning', value: <>지연 <Num>{seconds}</Num>초</> }
  } else if (link === 'connecting') {
    server = { tone: 'muted', value: '연결 중' }
  } else if (rttMs !== null) {
    server = { tone: slow ? 'warning' : undefined, value: <><Num>{rttMs}</Num> ms</> }
  }

  // 기체 (AWS IoT MQTT)
  const age = linkOk && device?.lastSeenAt ? now - device.lastSeenAt : null
  const ago = device?.lastSeenAt && age !== null ? formatAgo(device.lastSeenAt, now) : null
  let mqtt: Cell = { tone: 'muted', value: '미확인' }
  if (linkOk && device) {
    if (device.online) {
      mqtt = { value: '연결됨', tail: age !== null && age >= AGE_SHOWN_MS ? ago : null }
    } else {
      mqtt = { tone: 'critical', value: '끊김', tail: ago }
    }
  }

  // 영상 (MJPEG)
  const resolution = video.width && video.height ? `${video.width}×${video.height}` : null
  const kind = demo ? '예시 영상' : 'MJPEG'
  let videoCell: Cell = { tone: 'muted', value: `${kind} 연결 중` }
  if (video.state === 'live') {
    videoCell = { value: kind, detail: resolution, tail: video.fps !== null ? `${video.fps} fps` : null }
  } else if (video.state === 'off') {
    videoCell = { tone: 'muted', value: `${kind} 꺼짐` }
  } else if (video.state === 'retry') {
    videoCell = { tone: 'warning', value: `${kind} 끊김`, tail: video.retryInSec ? `${video.retryInSec}초 뒤 재연결` : null }
  }

  return (
    <div className="tstrip" role="group" aria-label="원격 측정">
      <dl className="ts-items">
        <Item label={demo ? '모드' : '서버'} cell={demo ? { value: '로컬 데모' } : server} hint={demo ? '브라우저 안에서만 동작하는 시뮬레이션' : 'Rocky 서버 응답 왕복 시간 (이 브라우저가 잰 값)'} />
        <Item className="ts-mqtt" label="기체" cell={demo ? { value: '시뮬레이션' } : mqtt} hint={demo ? '실제 기체에 연결하지 않은 예시 상태' : '기체 연결 (AWS IoT) · 마지막 수신'} />
        <Item className="ts-video" label="영상" cell={videoCell} hint={demo ? '녹화된 예시 영상 · 실시간 영상이 아닙니다' : 'MJPEG 스트림 · 프레임 크기'} />
        <Item
          className="ts-ai"
          label="AI 확인"
          short="AI"
          cell={status ? { value: <Num>{processed}</Num>, tail: <>대기 <Num>{pending}</Num></> } : { tone: 'muted', value: '—' }}
          hint="이번 탐색에서 AI가 확인한 사진 · 남은 사진 (줄 아래 초록 선이 진행 정도)"
        />
        <Item
          className="ts-found"
          label="탐지"
          cell={{ value: <Num>{findings.length}</Num>, tail: findings.length ? <>최고 <Num>{best.toFixed(2)}</Num></> : null }}
          hint="이번 탐색의 탐지 결과 수 · 가장 높은 일치도"
        />
      </dl>
      {progress !== null && (
        <span
          className="ts-progress"
          role="progressbar"
          aria-label="AI 확인 진행"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          aria-valuetext={`${processed}장 확인 · ${pending}장 남음`}
        >
          <span style={{ width: `${progress * 100}%` }} />
        </span>
      )}
    </div>
  )
}

interface Cell {
  tone?: 'warning' | 'serious' | 'critical' | 'muted'
  value: ReactNode
  detail?: ReactNode // 좁으면 먼저 감춘다 (해상도)
  tail?: ReactNode // ' · ' 뒤에 붙는 덧말 (좁으면 감춘다)
  live?: boolean
}

function Item({ label, short, cell, hint, className = '' }: { label: string; short?: string; cell: Cell; hint: string; className?: string }) {
  const { tone, value, detail, tail, live } = cell
  const alert = tone === 'warning' || tone === 'serious' || tone === 'critical'
  return (
    <div className={`ts-item ${className}`} data-tone={tone} title={hint}>
      <dt data-short={short}>{label}</dt>
      <dd data-live={live || undefined}>
        {alert && <StatusIcon status={tone} size={12} />}
        <span className="ts-value">{value}</span>
        {detail && <span className="ts-detail">{detail}</span>}
        {tail && (
          <span className="ts-tail">
            <span className="ts-dot" aria-hidden="true">·</span>
            {tail}
          </span>
        )}
      </dd>
    </div>
  )
}

function Num({ children }: { children: ReactNode }) {
  return <span className="num">{children}</span>
}
