import { type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import type { DockTab } from '../lib/contract'

export interface DockTabDef {
  id: DockTab
  label: string
  count?: number // 탭 이름 옆 숫자 (탐지 결과 수)
  badge?: number // 아직 보지 않은 새 항목 수 (강조색)
}

const PANELS = ['found', 'target', 'log'] as const

const DOCK_PANEL_ID: Record<DockTab, string> = {
  ops: 'panel-ops',
  found: 'panel-found',
  target: 'panel-target',
  log: 'panel-log',
}

// 아래쪽 탭: 탐지 결과 · 탐색 대상 · 이벤트 로그 (휴대폰은 앞에 운영 탭).
// 탭을 바꿔도 내용은 지우지 않고 hidden으로 숨긴다 (작성 중인 대상 설명을 지키기 위해).
// 운영 탭의 내용은 바깥(기체 열, id=panel-ops)에 있다.
export function Dock({ tabs, tab, onTab, panels }: {
  tabs: DockTabDef[]
  tab: DockTab
  onTab: (t: DockTab) => void
  panels: { found: ReactNode; target: ReactNode; log: ReactNode }
}) {
  function onKeyDown(event: ReactKeyboardEvent, id: DockTab) {
    const currentIndex = tabs.findIndex((item) => item.id === id)
    let next: number
    if (event.key === 'ArrowRight') {
      next = (currentIndex + 1) % tabs.length
    } else if (event.key === 'ArrowLeft') {
      next = (currentIndex - 1 + tabs.length) % tabs.length
    } else if (event.key === 'Home') {
      next = 0
    } else if (event.key === 'End') {
      next = tabs.length - 1
    } else {
      return
    }
    event.preventDefault()
    onTab(tabs[next].id)
    document.getElementById(`tab-${tabs[next].id}`)?.focus()
  }

  return (
    <div className="dock">
      <div className="dock-tabs" role="tablist" aria-label="탐색 정보">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            className="dock-tab"
            aria-selected={tab === t.id}
            aria-controls={DOCK_PANEL_ID[t.id]}
            tabIndex={tab === t.id ? 0 : -1}
            onKeyDown={(e) => onKeyDown(e, t.id)}
            onClick={() => onTab(t.id)}
          >
            <span className="dock-tab-label">{t.label}</span>
            {/* 아직 보지 않은 것이 있으면 수 대신 새 항목 수를 강조색으로. 둘을 나란히 두지 않는다 */}
            {t.badge ? (
              <span className="dock-badge num" aria-label={`${t.count !== undefined ? `${t.count}건 중 ` : ''}새 항목 ${t.badge}개`}>+{t.badge > 99 ? '99' : t.badge}</span>
            ) : (
              t.count !== undefined && <span className="dock-count num">{t.count}</span>
            )}
          </button>
        ))}
      </div>
      {PANELS.filter((id) => tabs.some((t) => t.id === id)).map((id) => (
        <div key={id} className="dock-panel" data-tab={id} role="tabpanel" id={DOCK_PANEL_ID[id]} aria-labelledby={`tab-${id}`} hidden={tab !== id}>
          {panels[id]}
        </div>
      ))}
    </div>
  )
}
