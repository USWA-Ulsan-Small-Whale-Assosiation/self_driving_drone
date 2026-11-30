import { ArrowBigLeft, ArrowBigRight, ArrowBigUp, MoveUp, OctagonPause } from 'lucide-react'
import { useState } from 'react'
import { isDemoMode } from '../api/demoApi'
import { useNow } from '../hooks/useNow'
import type { FlightHudProps } from '../lib/contract'
import { formatDuration, formatTime } from '../lib/labels'
import { formatDistance } from '../lib/mission'

// 나침반 눈금: 10°마다 짧은 눈금, 30°마다 숫자(방위는 글자)
const TICKS = Array.from({ length: 36 }, (_, i) => i * 10)
const LABELS = Array.from({ length: 12 }, (_, i) => {
  const deg = i * 30
  return { deg, text: deg % 90 === 0 ? 'NESW'[deg / 90] : String(deg / 10), cardinal: deg % 90 === 0 }
})

const NAMES = ['북', '북동', '동', '남동', '남', '남서', '서', '북서']
function compassName(deg: number) {
  return NAMES[Math.round(deg / 45) % 8]
}
// 방향 고르기 3×3 (위가 북, 가운데는 빈칸)
const PICKS = [315, 0, 45, 270, null, 90, 225, 180, 135]

// 판단 알고리즘의 제안: 행동마다 아이콘과 색조. 전방이 막혀 돌아가거나 넘어가는 제안은 주의색
const ADVICE = {
  AVOID_LEFT: { Icon: ArrowBigLeft, tone: 'avoid' },
  AVOID_RIGHT: { Icon: ArrowBigRight, tone: 'avoid' },
  CLIMB: { Icon: ArrowBigUp, tone: 'avoid' },
  MOVE_FORWARD: { Icon: MoveUp, tone: 'go' },
  HOLD: { Icon: OctagonPause, tone: 'hold' },
} as const

const BADGE = {
  off: '꺼짐',
  wait: '연결 대기',
  live: 'LIVE',
} as const

// 영상 위 비행 정보. 백엔드가 주는 위치와 거기서 계산한 값(방향·지상 속도·이동 거리)만 보여준다.
// 고도·배터리·풍속처럼 받지 않는 값은 자리도 만들지 않는다.
// 큰 화면(main)에서만 전체 HUD. 둘째 열은 배지만, 작은 창은 아무것도 (작은 창의 연결 상태는 가운데 표시가 알린다).
// HUD를 꺼도 배지와 출처 문구는 남는다. 넓은 화면에서는 배지·시계가 상단 바·원격 측정 줄과 겹치므로 전체 화면일 때만 보인다 (hud.css).
// 두 묶음은 같은 틀: 이름표 한 줄 → 큰 숫자 + 단위 → 작은 값 한 줄. 큰 숫자가 같은 줄에 놓여 기준선이 맞는다.
// compact(휴대폰 배치)라도 칸이 넉넉하면(≥600, 세로 태블릿) 넓은 화면과 같은 HUD를 쓴다. 줄이는 일은 hud.css 컨테이너 쿼리가 한다.
export function FlightHud({ video, telemetry, session, slot, compact, showHud, showReticle, onlineSince, onSetHeading, headingCalibrated, decision }: FlightHudProps) {
  const [picking, setPicking] = useState(false)
  const calibrated = headingCalibrated !== false
  const now = useNow(1000)
  const main = slot === 'main'
  const { headingDeg, speedMps, position, distanceM } = telemetry
  const running = session?.state === 'running' || session?.state === 'stopping'
  // 탐색 전에는 연결된 뒤 지난 시간을 보여 준다 (보내는 백엔드만)
  const since = session ? session.startedAt : onlineSince ?? null
  const elapsed = since === null ? null : formatDuration(Math.max(0, (session?.endedAt ?? now) - since) / 1000)
  const elapsedLabel = session || since === null ? '경과' : '연결 경과'
  let tone: 'off' | 'wait' | 'live' = 'live'
  if (!video.open) {
    tone = 'off'
  } else if (!video.live) {
    tone = 'wait'
  }
  const speed = speedMps === null ? null : speedMps.toFixed(1)

  return (
    <div className="hud" data-slot={slot} data-compact={compact || undefined}>
      {main && showReticle && video.live && <Reticle />}

      {slot !== 'pip' && (
        <div className="hud-corner">
          <span className="hud-badge" data-tone={tone}>
            {tone === 'live' && <span className="hud-badge-dot" aria-hidden="true" />}
            {tone === 'live' && isDemoMode() ? 'DEMO' : BADGE[tone]}
          </span>
          {main && !compact && (
            <time className="hud-clock mono" dateTime={new Date(now).toISOString()} aria-label={`현재 시각 ${formatTime(now)}`}>
              {formatTime(now)}
            </time>
          )}
        </div>
      )}

      {video.open && slot !== 'pip' && !isDemoMode() && <p className="hud-caption">{video.caption}</p>}

      {video.live && slot !== 'pip' && decision?.action && decision.label && (() => {
        const { Icon, tone } = ADVICE[decision.action]
        return (
          <p className="hud-advice" data-tone={tone} role="status" title="판단 알고리즘의 제안 · 기체에 보내지 않습니다">
            <Icon size={16} strokeWidth={2} aria-hidden="true" />
            <strong>{decision.label}</strong>
            {decision.reason && <span>{decision.reason}</span>}
          </p>
        )
      })()}

      {main && showHud && (
        <>
          <div className="hud-scrim" aria-hidden="true" />
          <div className="hud-dash" role="group" aria-label="비행 정보 · 위치로 계산한 추정값">
            <div className="hud-dash-in">
              <p className="hud-label hud-speed-l">
                <span><span className="hud-long">지상 </span>속도</span>
                <span className="hud-tag" title="받은 위치의 변화량으로 계산한 값">추정</span>
              </p>
              <p className="hud-read hud-speed-v" aria-label={speed === null ? '지상 속도 알 수 없음' : `지상 속도 ${speed} m/s (추정)`}>
                <strong className="hud-big" data-off={speed === null || undefined} data-idle={(speed !== null && !running) || undefined} aria-hidden="true">
                  {speed ?? '—'}
                </strong>
                <span className="hud-unit" aria-hidden="true">m/s</span>
              </p>
              <p className="hud-sub hud-speed-s">
                <span className="hud-k">이동 거리</span>
                <span className="hud-v">{distanceM === null ? '—' : formatDistance(distanceM)}</span>
              </p>

              <div className="hud-compass">
                {onSetHeading ? (
                  <>
                    <button
                      type="button"
                      className="hud-heading hud-heading-set"
                      data-off={headingDeg === null || !calibrated || undefined}
                      aria-expanded={picking}
                      aria-label={calibrated && headingDeg !== null ? `방향 ${headingDeg}도 ${compassName(headingDeg)} · 기준 다시 맞추기` : '북쪽 기준 맞추기: 웹캠이 지금 보는 방향 알려 주기'}
                      onClick={() => setPicking((open) => !open)}
                    >
                      {headingDeg === null && '방향 —'}
                      {headingDeg !== null && calibrated && <>{String(headingDeg).padStart(3, '0')}° {compassName(headingDeg)}</>}
                      {headingDeg !== null && !calibrated && <>회전 {String(headingDeg).padStart(3, '0')}° · 북쪽 맞추기</>}
                    </button>
                    {picking && (
                      <div className="hud-heading-pick" role="group" aria-label="웹캠이 지금 보는 방향">
                        <p className="hud-heading-pick-t">웹캠이 지금 보는 방향<br />한 번 고르면 회전을 따라갑니다</p>
                        <div className="hud-heading-pick-grid">
                          {PICKS.map((pick) => pick === null ? <span key="center" aria-hidden="true" /> : (
                            <button key={pick} type="button" onClick={() => { onSetHeading(pick); setPicking(false) }}>
                              {compassName(pick)}
                            </button>
                          ))}
                        </div>
                        {calibrated && <button type="button" className="hud-heading-pick-clear" onClick={() => { onSetHeading(null); setPicking(false) }}>기준 지우기</button>}
                      </div>
                    )}
                  </>
                ) : (
                  <span className="hud-heading" data-off={headingDeg === null || undefined} aria-label={headingDeg === null ? '진행 방향 알 수 없음' : `진행 방향 ${headingDeg}도`}>
                    {headingDeg === null ? '방향 —' : <>{String(headingDeg).padStart(3, '0')}°</>}
                  </span>
                )}
                <Compass heading={headingDeg} />
              </div>

              <p className="hud-label hud-mission-l"><span>{elapsedLabel}</span></p>
              <p className="hud-read hud-mission-v" aria-label={elapsed === null ? '경과 시간 없음' : `${elapsedLabel} ${elapsed}`}>
                <strong className="hud-big" data-off={elapsed === null || undefined} data-idle={(elapsed !== null && !running) || undefined} aria-hidden="true">
                  {elapsed ?? '—'}
                </strong>
              </p>
              <p className="hud-sub hud-mission-s mono">{position ? `${position.lat.toFixed(5)}, ${position.lng.toFixed(5)}` : '위치 없음'}</p>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

// 프레임 가운데 기준선: 가는 십자와 작은 원. 밝은 영상에서도 보이도록 어두운 테두리를 먼저 긋는다
function Reticle() {
  const arms = ['M0 -26V-9', 'M0 9V26', 'M-26 0H-9', 'M9 0H26']
  return (
    <svg className="hud-reticle" viewBox="-30 -30 60 60" aria-hidden="true">
      <g className="reticle-under">
        {arms.map((d) => <path key={d} d={d} />)}
        <circle r="3.5" />
      </g>
      <g className="reticle-over">
        {arms.map((d) => <path key={d} d={d} />)}
        <circle r="3.5" />
      </g>
    </svg>
  )
}

// 나침반: 눈금판이 진행 방향만큼 돌고, 기체 표시와 위쪽 기준 눈금은 고정한다 (위 = 진행 방향)
function Compass({ heading }: { heading: number | null }) {
  // 359° → 1°처럼 넘어갈 때 한 바퀴 거꾸로 돌지 않게 누적 각도를 쓴다.
  // 방향을 모르면 마지막 방향에 멈춰 있지 않고 북쪽(0°)으로 돌아간다 ('방향 —'과 어긋나지 않게)
  const target = heading ?? 0
  const [card, setCard] = useState({ src: heading, deg: target })
  if (heading !== card.src) {
    const delta = ((((target - card.deg) % 360) + 540) % 360) - 180
    setCard({ src: heading, deg: card.deg + delta })
  }

  return (
    <svg className={`compass${heading === null ? ' is-unknown' : ''}`} viewBox="-60 -60 120 120" aria-hidden="true">
      <circle r="59" className="compass-face" />
      <circle r="35" className="compass-core" />
      <circle r="24" className="compass-ring-in" />
      <circle r="12" className="compass-ring-in" />
      <g className="compass-card" style={{ transform: `rotate(${-card.deg}deg)` }}>
        {TICKS.map((d) => (
          <line key={d} x1="0" y1="-59" x2="0" y2={d % 30 === 0 ? -53 : -55.5} className={d % 30 === 0 ? 'compass-tick is-major' : 'compass-tick'} transform={`rotate(${d})`} />
        ))}
        {LABELS.map(({ deg, text, cardinal }) => (
          <text key={deg} className={cardinal ? 'compass-label is-cardinal' : 'compass-label'} x="0" y={cardinal ? -43 : -44} transform={`rotate(${deg})`}>
            {text}
          </text>
        ))}
      </g>
      <circle r="59" className="compass-rim" />
      <line x1="0" y1="-60" x2="0" y2="-51" className="compass-lubber" />
      <g className="compass-craft">
        <path d="M0 -11 L-7.5 9 L0 4.5 Z" className="craft-l" />
        <path d="M0 -11 L7.5 9 L0 4.5 Z" className="craft-r" />
      </g>
    </svg>
  )
}
