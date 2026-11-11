import { ArrowUp, ImagePlus, LoaderCircle, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { errorMessage } from '../api/types'
import type { TargetChatProps } from '../lib/contract'
import { formatTime } from '../lib/labels'
import { StatusIcon } from './ui'

const MAX_IMAGE_MB = 10
const EXAMPLES = ['빨간 모자를 쓴 사람', '검은 배낭을 멘 사람', '흰색 승용차']

// 무엇을 찾을지 글이나 사진으로 알려 준다. 보낸 내용이 모두 탐색 조건이 된다.
export function TargetChat({ chat, onSend, onClear, canClear, disabled }: TargetChatProps) {
  const [text, setText] = useState('')
  const [image, setImage] = useState<{ file: File; url: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // 새 메시지가 오면 맨 아래로 (목록이 스스로 스크롤하는 넓은 화면에서만 효과가 있다)
  const count = chat.length
  useEffect(() => {
    const el = listRef.current
    if (el) {
      el.scrollTop = count > 0 ? el.scrollHeight : 0
    }
  }, [count])

  useEffect(() => {
    return () => {
      if (image) {
        URL.revokeObjectURL(image.url)
      }
    }
  }, [image])

  function pick(file: File | undefined) {
    if (!file || busy) {
      return
    }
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

  // 보내는 동안 입력 칸을 disabled로 잠그면 초점이 body로 빠져, 이어서 친 글자(Space, D …)가 관제 단축키로 간다.
  // 그래서 칸은 readOnly로만 잠그고 초점을 그대로 둔다. 보낸 뒤에도 칸에 있던 초점은 칸으로 돌려준다
  async function send() {
    if (busy || disabled || (!text.trim() && !image)) {
      return
    }
    const hadFocus = document.activeElement === inputRef.current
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
      if (hadFocus) {
        requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }))
      }
    }
  }

  async function clear() {
    if (busy || disabled || !canClear) {
      return
    }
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

  function onDrop(event: DragEvent) {
    event.preventDefault()
    setDragOver(false)
    pick(event.dataTransfer.files[0])
  }

  function chooseExample(example: string) {
    setText(example)
    document.getElementById('target-description')?.focus()
  }

  const targets = chat.filter((message) => message.role === 'user').length
  const hasTarget = targets > 0
  const canSend = !disabled && !busy && (!!text.trim() || !!image)
  let composerHint = 'Enter 전송 · Shift+Enter 줄바꿈'
  if (disabled) {
    composerHint = '연결 후 전송할 수 있습니다.'
  } else if (hasTarget) {
    composerHint = '추가 조건은 이후 사진부터 반영됩니다.'
  }

  return (
    <div className="chat">
      {chat.length > 0 && <div className="chat-head">
        <span className="chat-title">대상 설명</span>
        {hasTarget && <span className="chat-count num">조건 {targets}</span>}
        {hasTarget && (
          <button
            type="button"
            className="btn small ghost chat-clear"
            onClick={() => void clear()}
            disabled={!canClear || disabled || busy}
            title={canClear ? '탐색 대상을 처음부터 다시 정합니다' : '탐색 중에는 지울 수 없습니다'}
          >
            <Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
            대상 지우기
          </button>
        )}
      </div>}

      <ol ref={listRef} className="chat-list" aria-live="polite" aria-label="탐색 대상 대화">
        {chat.length === 0 && (
          <li className="chat-empty">
            <strong className="chat-empty-title">탐색 대상 등록</strong>
            <p>옷차림·색상 등 특징을 입력하거나 참고 사진을 붙이세요.</p>
            <div className="chat-examples" role="group" aria-label="예시 문장">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  className="chip-btn"
                  onClick={() => chooseExample(ex)}
                  disabled={busy}
                >
                  {ex}
                </button>
              ))}
            </div>
          </li>
        )}
        {chat.map((m) => (
          <li key={m.id} className={`msg msg-${m.role}`}>
            <div className="msg-meta">
              <span className="msg-who">{m.role === 'ai' ? 'AI 해석' : '운영자'}</span>
              <time className="msg-time mono" dateTime={new Date(m.ts).toISOString()}>{formatTime(m.ts)}</time>
            </div>
            <div className="msg-bubble">
              {m.imageUrl && <img src={m.imageUrl} alt="참고 사진" loading="lazy" decoding="async" />}
              {m.text && <p>{m.text}</p>}
            </div>
          </li>
        ))}
      </ol>

      <form
        className="composer"
        data-drag={dragOver || undefined}
        data-disabled={disabled || undefined}
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
        onDragOver={(e) => {
          e.preventDefault()
          if (!busy) {
            setDragOver(true)
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setDragOver(false)
          }
        }}
        onDrop={onDrop}
      >
        {dragOver && <div className="composer-drop" aria-hidden="true"><ImagePlus size={16} strokeWidth={1.75} />놓으면 참고 사진으로 붙습니다</div>}
        {image && (
          <div className="attach">
            <img src={image.url} alt="보낼 참고 사진" />
            <span className="attach-meta">
              <span className="attach-name">{image.file.name}</span>
              <span className="attach-size num">{formatSize(image.file.size)}</span>
            </span>
            <button type="button" className="icon-btn small" onClick={() => setImage(null)} disabled={busy} aria-label="사진 빼기">
              <X size={14} strokeWidth={1.75} />
            </button>
          </div>
        )}
        <div className="composer-row">
          <button
            type="button"
            className="icon-btn composer-attach"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            aria-label="참고 사진 올리기"
            data-tip="참고 사진 올리기"
            data-tip-side="top"
          >
            <ImagePlus size={17} strokeWidth={1.75} />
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
            ref={inputRef}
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
            placeholder={hasTarget ? '추가 특징을 적어주세요' : '예: 빨간 모자, 검은 배낭을 멘 사람'}
            readOnly={busy}
            aria-busy={busy || undefined}
            aria-label="찾을 대상 설명"
            enterKeyHint="send"
          />
          <button type="submit" className="composer-send" disabled={!canSend} aria-label="보내기">
            {busy ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <ArrowUp size={16} strokeWidth={2.25} aria-hidden="true" />}
          </button>
        </div>
        {error && (
          <p className="form-msg composer-error" role="alert">
            <StatusIcon status="serious" size={14} />
            {error}
          </p>
        )}
      </form>
      <p className="composer-hint">
        <span>{composerHint}</span>
        <span className="composer-keys" aria-hidden="true"><span className="kbd">Enter</span>전송<span className="kbd">Shift</span>+<span className="kbd">Enter</span>줄바꿈</span>
      </p>
    </div>
  )
}

function formatSize(bytes: number) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}
