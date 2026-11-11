// 관제 화면 단축키. 단축키 창과 도구 막대 안내가 이 목록을 그대로 쓴다.
// 키는 KeyboardEvent.code로 맞춘다 (한글 입력 상태에서도 D가 'ㅇ'로 바뀌지 않도록).
export type ShortcutId = 'stop' | 'videoMain' | 'mapMain' | 'draw' | 'fit' | 'follow' | 'reconnect' | 'hud' | 'help'

export interface Shortcut {
  id: ShortcutId
  keys: string[] // 화면에 보이는 키 이름
  codes: string[] // KeyboardEvent.code
  label: string
  note?: string
}

export const SHORTCUTS: Shortcut[] = [
  { id: 'stop', keys: ['Space'], codes: ['Space'], label: '탐색 중지', note: '탐색 중일 때만' },
  { id: 'videoMain', keys: ['1'], codes: ['Digit1', 'Numpad1'], label: '영상 크게' },
  { id: 'mapMain', keys: ['2'], codes: ['Digit2', 'Numpad2'], label: '지도 크게' },
  { id: 'draw', keys: ['D'], codes: ['KeyD'], label: '범위 그리기' },
  { id: 'fit', keys: ['F'], codes: ['KeyF'], label: '범위 맞춤' },
  { id: 'follow', keys: ['L'], codes: ['KeyL'], label: '기체 따라가기 켜기/끄기' },
  { id: 'reconnect', keys: ['R'], codes: ['KeyR'], label: '영상 다시 연결' },
  { id: 'hud', keys: ['H'], codes: ['KeyH'], label: 'HUD 켜기/끄기' },
  { id: 'help', keys: ['?'], codes: ['Slash'], label: '단축키 보기' },
]

// 지도 '지점 선택' 모드에서는 지도가 키보드를 쓴다. 이때는 위 단축키가 모두 꺼진다
export const POINT_MODE_KEYS: { keys: string[]; label: string }[] = [
  { keys: ['←', '↑', '→', '↓'], label: '지점 위치 옮기기 (Shift: 크게)' },
  { keys: ['Space'], label: '지점 추가' },
  { keys: ['Enter'], label: '범위 저장' },
  { keys: ['Backspace'], label: '마지막 지점 되돌리기' },
  { keys: ['Esc'], label: '그리기 취소 (기존 범위는 유지)' },
]

export function shortcutKey(id: ShortcutId) {
  return SHORTCUTS.find((s) => s.id === id)?.keys[0] ?? ''
}
