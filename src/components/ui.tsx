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

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  // body로 옮겨 그린다. 사이드 패널 안에 두면 열 때 패널 스크롤이 움직인다
  return createPortal(
    <dialog ref={ref} className={`modal${wide ? ' wide' : ''}`} aria-labelledby={titleId} onClose={onClose} onCancel={onClose}>
      <header className="modal-head">
        <h2 id={titleId}>{title}</h2>
        <button className="icon-btn" onClick={onClose} aria-label="닫기">
          <X size={18} />
        </button>
      </header>
      {open && <div className="modal-body">{children}</div>}
    </dialog>,
    document.body,
  )
}
