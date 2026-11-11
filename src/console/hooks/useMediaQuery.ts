import { useCallback, useSyncExternalStore } from 'react'

export function useMediaQuery(query: string) {
  const subscribe = useCallback((fn: () => void) => {
    const mq = window.matchMedia(query)
    mq.addEventListener('change', fn)
    return () => mq.removeEventListener('change', fn)
  }, [query])
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}
