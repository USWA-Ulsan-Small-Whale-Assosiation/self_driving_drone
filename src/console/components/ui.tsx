import { CircleCheck, CircleX, Info, OctagonAlert, TriangleAlert, X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export type Status = 'good' | 'info' | 'warning' | 'serious' | 'critical'

const STATUS_ICON = {
  good: CircleCheck,
  info: Info,
  warning: TriangleAlert,
  serious: OctagonAlert,
  critical: CircleX,
}

// 상태 색은 항상 아이콘과 글자를 함께 쓴다 (색만으로 뜻을 전하지 않는다)
export function StatusIcon({ status, size = 16 }: { status: Status; size?: number }) {
  const Icon = STATUS_ICON[status]
  return <Icon className={`status-icon s-${status}`} size={size} aria-hidden="true" />
}

// <dialog class="modal"> · 머리(.modal-head) · 본문(.modal-body). 휴대폰에서는 아래에서 올라오는 시트가 된다.
// full: 휴대폰에서 화면 전체를 덮는 시트 (사진처럼 내용이 큰 창)
// head: 닫기 버튼 왼쪽에 두는 것 (창이 덮어 버린 중지 버튼 등)
export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
  full,
  head,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  wide?: boolean
  full?: boolean
  head?: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const pressedOutside = useRef(false)
  const titleId = useId()
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  // 바깥(배경)을 눌렀다 뗀 경우에만 닫는다. 창 안에서 글자를 고르다 밖에서 놓은 경우는 닫지 않는다
  const isBackdrop = (e: { target: EventTarget; clientX: number; clientY: number }) => {
    const d = ref.current
    if (!d || e.target !== d) return false
    const r = d.getBoundingClientRect()
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
  }
  // body로 옮겨 그린다. 사이드 패널 안에 두면 열 때 패널 스크롤이 움직인다
  return createPortal(
    <dialog
      ref={ref}
      className={`modal${wide ? ' wide' : ''}${full ? ' full' : ''}`}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={onClose}
      onPointerDown={(e) => { pressedOutside.current = isBackdrop(e) }}
      onClick={(e) => {
        if (pressedOutside.current && isBackdrop(e)) onClose()
        pressedOutside.current = false
      }}
    >
      <header className="modal-head">
        <h2 id={titleId}>{title}</h2>
        {head && open && <div className="modal-head-extra">{head}</div>}
        <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="닫기">
          <X size={18} strokeWidth={1.75} />
        </button>
      </header>
      {open && <div className="modal-body">{children}</div>}
    </dialog>,
    document.body,
  )
}
