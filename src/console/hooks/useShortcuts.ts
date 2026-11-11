import { useEffect, useRef } from 'react'
import { SHORTCUTS, type ShortcutId } from '../lib/shortcuts'

export type ShortcutHandlers = Record<ShortcutId, () => void>

// 글을 쓰는 중이면 단축키를 쓰지 않는다
function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && Boolean(target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'))
}

// Space는 버튼·링크·탭을 누르는 키이기도 하다. 그 위에서는 원래 동작을 둔다
function isActivatable(target: EventTarget | null) {
  return target instanceof HTMLElement && Boolean(target.closest('button, a[href], summary, [role="button"], [role="tab"], [role="menuitem"], [role="menuitemradio"], [role="checkbox"], [role="switch"], [role="option"]'))
}

// 지도에서 범위를 그리는 동안(드래그·지점 선택)에는 지도가 키보드를 쓴다
export function isMapDrawing() {
  return document.querySelector('.leaflet-container.lassoing') !== null
}

function modalOpen() {
  return document.querySelector('dialog[open], [data-modal-open="true"]') !== null
}

// 입력 칸이 막 초점을 잃었는지 (예: 보내는 동안 칸이 잠겨 초점이 body로 빠진 경우).
// 그 직후 이어서 친 Space가 중지 명령으로 바뀌지 않게 1초 동안은 Space를 받지 않는다
const TYPING_GRACE_MS = 1000
let typingLeftAt = 0
if (typeof document !== 'undefined') {
  document.addEventListener('focusout', (e) => {
    if (isTyping(e.target)) typingLeftAt = performance.now()
  }, true)
}
function justTyped() {
  const active = document.activeElement
  return (!active || active === document.body) && performance.now() - typingLeftAt < TYPING_GRACE_MS
}

// 화면 어디서나 쓰는 단축키. 입력 중, 지도 그리기 중, 창(모달)이 열려 있을 때는 쓰지 않는다
export function useShortcuts(handlers: ShortcutHandlers, enabled: boolean, drawing: boolean) {
  const ref = useRef({ handlers, drawing })
  useEffect(() => {
    ref.current = { handlers, drawing }
  })

  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (isTyping(e.target) || modalOpen() || ref.current.drawing || isMapDrawing()) return
      const help = e.key === '?' || (e.code === 'Slash' && e.shiftKey)
      const hit = SHORTCUTS.find((shortcut) => {
        if (help) {
          return shortcut.id === 'help'
        }
        if (e.shiftKey) {
          return false
        }
        return shortcut.codes.includes(e.code)
      })
      if (!hit || (hit.id === 'help' && !help)) return
      if (hit.id === 'stop' && (isActivatable(e.target) || justTyped())) return
      e.preventDefault()
      ref.current.handlers[hit.id]()
    }
    // 지도·목록 같은 부품의 키 처리보다 먼저 받아야 그리기 중인지 정확히 본다
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [enabled])
}
