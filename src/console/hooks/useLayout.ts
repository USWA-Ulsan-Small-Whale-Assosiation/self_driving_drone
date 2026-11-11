import { useCallback, useState } from 'react'
import type { LayoutMode, ViewId } from '../lib/contract'

const KEY = 'console-layout'
const MODES: LayoutMode[] = ['video-main', 'map-main', 'video-only', 'map-only']

export const LAYOUT_LABEL: Record<LayoutMode, string> = {
  'video-main': '영상 크게',
  'map-main': '지도 크게',
  'video-only': '영상만',
  'map-only': '지도만',
}

export interface Layout {
  mode: LayoutMode
  main: ViewId
  other: ViewId
  single: boolean // …만 보기: 다른 화면(둘째 열 위쪽 / 작은 창)을 그리지 않는다. 결과·대상·로그 탭은 남는다
  chosen: boolean // 사용자가 직접 고른 적이 있는지
  setMode: (mode: LayoutMode) => void // 사용자가 고른 배치 (저장한다)
  setMain: (view: ViewId) => void // 사용자가 고른 큰 화면. …만 보기 상태는 유지한다 (저장한다)
  show: (view: ViewId) => void // 화면이 스스로 꺼내는 큰 화면 (범위 그리기·지도에서 보기·탐색 시작). 이번 접속에만 쓰고 저장하지 않는다
  swap: () => void
}

function read(): LayoutMode | null {
  try {
    const saved = localStorage.getItem(KEY)
    for (const mode of MODES) {
      if (saved === mode) {
        return mode
      }
    }
    return null
  } catch {
    return null
  }
}

function write(mode: LayoutMode) {
  try {
    localStorage.setItem(KEY, mode)
  } catch {
    // 무시
  }
}

// 큰 화면에 무엇을 둘지. 고른 적이 없으면 fallback을 따른다 (App이 화면 폭과 탐색 상태로 정한다).
// 화면이 스스로 바꾼 배치(show)는 저장하지 않으므로, 사용자가 고른 배치가 다음 접속에도 그대로 남는다.
export function useLayout(fallback: LayoutMode): Layout {
  const [chosen, setChosen] = useState<LayoutMode | null>(read)
  const [shown, setShown] = useState<LayoutMode | null>(null)
  const mode = shown ?? chosen ?? fallback
  const main: ViewId = mode.startsWith('video') ? 'video' : 'map'
  const single = mode.endsWith('-only')

  const setMode = useCallback((next: LayoutMode) => {
    setShown(null)
    setChosen(next)
    write(next)
  }, [])

  const setMain = useCallback((view: ViewId) => {
    if (single) {
      setMode(`${view}-only`)
    } else {
      setMode(`${view}-main`)
    }
  }, [single, setMode])

  const show = useCallback((view: ViewId) => {
    if (single) {
      setShown(`${view}-only`)
    } else {
      setShown(`${view}-main`)
    }
  }, [single])

  const swap = useCallback(() => {
    if (main === 'video') {
      setMain('map')
    } else {
      setMain('video')
    }
  }, [main, setMain])

  const other: ViewId = main === 'video' ? 'map' : 'video'
  return {
    mode,
    main,
    other,
    single,
    chosen: chosen !== null,
    setMode,
    setMain,
    show,
    swap,
  }
}
