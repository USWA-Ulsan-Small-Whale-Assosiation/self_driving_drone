import { Bot, ImagePlus, LoaderCircle, SendHorizontal, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { errorMessage } from '../api/types'
import { formatTime } from '../lib/labels'
import type { ChatMessage } from '../types'
import { StatusIcon } from './ui'

const MAX_IMAGE_MB = 10
const EXAMPLES = ['빨간 모자를 쓴 사람', '검은 배낭을 멘 사람', '흰색 승용차']

// 무엇을 찾을지 글이나 사진으로 알려 준다. 보낸 내용이 모두 탐색 조건이 된다.
export function TargetChat({
  chat,
  onSend,
  onClear,
  canClear,
  disabled,
}: {
  chat: ChatMessage[]
  onSend: (text: string, image: File | null) => Promise<void>
  onClear: () => Promise<void>
  canClear: boolean
  disabled: boolean
}) {
  const [text, setText] = useState('')
  const [image, setImage] = useState<{ file: File; url: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLOListElement>(null)

  // 새 메시지가 오면 맨 아래로
  const count = chat.length
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [count])

  useEffect(() => () => {
    if (image) URL.revokeObjectURL(image.url)
  }, [image])

  const pick = (file: File | undefined) => {
    if (!file || busy || disabled) return
    if (!file.type.startsWith('image/')) {
      setError('사진 파일만 올릴 수 있습니다.')
      return
    }
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
      setError(`사진은 ${MAX_IMAGE_MB} MB까지 올릴 수 있습니다.`)
      return
    }
    setError(null)
    setImage({ file, url: URL.createObjectURL(file) })
  }

  const send = async () => {
    if (busy || disabled || (!text.trim() && !image)) return
    setBusy(true)
    setError(null)
    try {
      await onSend(text.trim(), image?.file ?? null)
      setText('')
      setImage(null)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const clear = async () => {
    if (busy || disabled || !canClear) return
    setBusy(true)
    setError(null)
    try {
      await onClear()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    pick(e.dataTransfer.files[0])
  }

  const hasTarget = chat.some((m) => m.role === 'user')
  return (
    <div className="chat">
      <div className="chat-head">
        <span className="section-label">대상 설명</span>
        {hasTarget && (
          <button
            className="btn small ghost"
            onClick={() => void clear()}
            disabled={!canClear || disabled || busy}
            title={canClear ? '탐색 대상을 처음부터 다시 정합니다' : '탐색 중에는 지울 수 없습니다'}
          >
            <Trash2 size={14} aria-hidden="true" />
            대상 지우기
          </button>
        )}
      </div>

      <ol ref={listRef} className="chat-list" aria-live="polite">
        {chat.length === 0 && (
          <li className="chat-empty">
            <h2>찾을 대상</h2>
            <p>옷차림·색상·모양을 입력하거나 참고 사진을 첨부하세요.</p>
            <div className="chat-examples">
              {EXAMPLES.map((ex) => (
                <button key={ex} className="chip-btn" onClick={() => { setText(ex); document.getElementById('target-description')?.focus() }} disabled={disabled || busy}>
                  {ex}
                </button>
              ))}
            </div>
          </li>
        )}
        {chat.map((m) => (
          <li key={m.id} className={`msg msg-${m.role}`}>
            {m.role === 'ai' && (
              <span className="msg-avatar" aria-hidden="true">
                <Bot size={15} />
              </span>
            )}
            <div className="msg-bubble">
              {m.imageUrl && <img src={m.imageUrl} alt="참고 사진" />}
              {m.text && <p>{m.text}</p>}
              <time>{formatTime(m.ts)}</time>
            </div>
          </li>
        ))}
      </ol>

      <form
        className={`composer${dragOver ? ' drag' : ''}`}
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
      >
        {image && (
          <div className="attach">
            <img src={image.url} alt="보낼 참고 사진" />
            <span className="attach-name">{image.file.name}</span>
            <button type="button" className="icon-btn small" onClick={() => setImage(null)} disabled={busy} aria-label="사진 빼기">
              <X size={14} />
            </button>
          </div>
        )}
        <div className="composer-row">
          <button
            type="button"
            className="icon-btn"
            onClick={() => fileRef.current?.click()}
            disabled={disabled || busy}
            aria-label="참고 사진 올리기"
            title="참고 사진 올리기"
          >
            <ImagePlus size={18} />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              pick(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <textarea
            id="target-description"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // 한글 조합 중 Enter는 글자 확정이므로 보내지 않는다
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                void send()
              }
            }}
            onPaste={(e) => {
              const file = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'))
              if (file) {
                e.preventDefault()
                pick(file)
              }
            }}
            rows={1}
            placeholder={disabled ? '서버에 연결되면 보낼 수 있습니다' : '예: 빨간 모자를 쓴 사람'}
            disabled={disabled || busy}
            aria-label="찾을 대상 설명"
          />
          <button type="submit" className="icon-btn send" disabled={disabled || busy || (!text.trim() && !image)} aria-label="보내기">
            {busy ? <LoaderCircle size={18} className="spin" /> : <SendHorizontal size={18} />}
          </button>
        </div>
        {error && (
          <p className="form-msg" role="alert">
            <StatusIcon status="serious" size={14} />
            {error}
          </p>
        )}
      </form>
      <p className="composer-hint">{hasTarget ? '추가로 보내면 탐색 조건에 반영됩니다.' : '글·사진으로 조건을 추가할 수 있습니다.'}<span>Enter 전송 · Shift+Enter 줄바꿈</span></p>
    </div>
  )
}
