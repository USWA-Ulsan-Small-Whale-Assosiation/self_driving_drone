import type { Breakpoint } from '../lib/contract'
import { useMediaQuery } from './useMediaQuery'

// CSS는 이 값을 .app[data-bp]로 받는다. 미디어 쿼리를 따로 쓰면 아래와 똑같이 맞춘다
export const BREAKPOINT_QUERIES = {
  landscape: '(orientation: landscape) and (max-height: 500px)',
  desktop: '(min-width: 1280px)',
  tablet: '(min-width: 1024px)',
  compact: '(min-width: 768px)',
} as const

export function useBreakpoint(): Breakpoint {
  const landscape = useMediaQuery(BREAKPOINT_QUERIES.landscape)
  const desktop = useMediaQuery(BREAKPOINT_QUERIES.desktop)
  const tablet = useMediaQuery(BREAKPOINT_QUERIES.tablet)
  const compact = useMediaQuery(BREAKPOINT_QUERIES.compact)
  if (landscape) return 'landscape'
  if (desktop) return 'desktop'
  if (tablet) return 'tablet'
  if (compact) return 'compact'
  return 'mobile'
}

// 기체 열·둘째 열이 따로 있는 넓은 배치인지 (아니면 큰 화면 + 작은 창 + 탭)
export function isStacked(bp: Breakpoint) {
  return bp === 'compact' || bp === 'mobile' || bp === 'landscape'
}
