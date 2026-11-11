import data from './shots.json'

// 이 페이지의 모든 화면은 /console/?demo (모의 모드)를 캡처한 것이다.
// 현재 콘솔을 브라우저에서 확인하고 public/shots/console-*.png로 캡처한다.
// 항공 영상은 라이선스가 있는 예시이며 위치·점수는 가상 데이터다.

export interface Shot {
  src: string
  width: number
  height: number
}

export interface Callout {
  n: number
  x: number // 그림 왼쪽에서의 비율 (0~1)
  y: number // 그림 위쪽에서의 비율 (0~1)
}

interface Screenshots {
  overview: Shot
  overviewMap: Shot
  map: Shot
  chat: Shot
  hud: Shot
  findings: Shot
  mobileVideo: Shot
  mobileResults: Shot
}

export const shots: Screenshots = data.shots
export const callouts = data.callouts as Callout[]

export interface FindingShot extends Shot {
  time: string
  score: number
}

export const findings: FindingShot[] = data.findings ?? []
