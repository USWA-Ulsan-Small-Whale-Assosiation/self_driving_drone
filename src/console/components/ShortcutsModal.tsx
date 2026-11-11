import { POINT_MODE_KEYS, SHORTCUTS } from '../lib/shortcuts'
import { Modal } from './ui'

function Keys({ keys }: { keys: string[] }) {
  return (
    <span className="keys">
      {keys.map((k) => <kbd key={k} className="kbd">{k}</kbd>)}
    </span>
  )
}

// 단축키 목록. 글을 쓰는 중이거나 지도에서 범위를 그리는 중, 창이 열려 있을 때는 단축키가 꺼진다
export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="단축키">
      <div className="shortcuts">
        <section>
          <h3 className="shortcuts-title">관제 화면</h3>
          <dl className="shortcuts-list">
            {SHORTCUTS.map((s) => (
              <div key={s.id} className="shortcuts-row">
                <dt>{s.label}{s.note && <span className="shortcuts-note"> · {s.note}</span>}</dt>
                <dd><Keys keys={s.keys} /></dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h3 className="shortcuts-title">지도 · 지점 선택 모드</h3>
          <dl className="shortcuts-list">
            {POINT_MODE_KEYS.map((s) => (
              <div key={s.label} className="shortcuts-row">
                <dt>{s.label}</dt>
                <dd><Keys keys={s.keys} /></dd>
              </div>
            ))}
          </dl>
        </section>
        <p className="shortcuts-foot">글을 입력하는 중, 지도에서 범위를 그리는 중, 창이 열려 있을 때는 단축키가 동작하지 않습니다. Space는 버튼에 초점이 있으면 그 버튼을 누릅니다.</p>
      </div>
    </Modal>
  )
}
