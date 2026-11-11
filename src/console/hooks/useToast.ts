import { useCallback, useEffect, useState } from 'react'
import type { Status } from '../components/ui'

export interface Toast {
  id: number
  text: string
  status: Status
  ms: number
}

// 짧게 떴다 사라지는 알림 한 줄 (예: Space로 중지 명령을 보냈을 때)
export function useToast() {
  const [toast, setToast] = useState<Toast | null>(null)
  const show = useCallback((text: string, status: Status = 'info', ms = 1200) => {
    setToast((prev) => ({ id: (prev?.id ?? 0) + 1, text, status, ms }))
  }, [])
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), toast.ms)
    return () => clearTimeout(id)
  }, [toast])
  return { toast, show }
}
