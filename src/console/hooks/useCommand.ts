import { useCallback, useRef, useState } from 'react'
import { errorMessage } from '../api/types'
import type { Status } from '../components/ui'

export interface CommandMessage {
  status: Status
  text: string
}

export interface Command {
  busy: boolean
  message: CommandMessage | null
  clearMessage: () => void
  run: (fn: () => Promise<void>, okText: string) => Promise<void>
}

// 시작·중지 명령은 한 번에 하나만 보낸다. 제어 패널과 영상 위 중지 버튼이 같은 상태를 쓴다
export function useCommand(): Command {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<CommandMessage | null>(null)
  const busyRef = useRef(false)

  const run = useCallback(async (fn: () => Promise<void>, okText: string) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setMessage(null)
    try {
      await fn()
      setMessage({ status: 'good', text: okText })
    } catch (e) {
      setMessage({ status: 'serious', text: errorMessage(e) })
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }, [])

  const clearMessage = useCallback(() => setMessage(null), [])
  return { busy, message, clearMessage, run }
}
