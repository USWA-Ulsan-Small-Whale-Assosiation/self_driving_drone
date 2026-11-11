import { useEffect, useState } from 'react'

// 이 브라우저에만 남기는 화면 설정 (배치, 배경 지도, HUD). 저장소를 못 쓰면 이번 화면에서만 유지한다
export function useStoredState<T extends string>(key: string, fallback: T, allowed: readonly T[]) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key)
      if (saved !== null && (allowed as readonly string[]).includes(saved)) return saved as T
    } catch {
      // 기본값
    }
    return fallback
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, value)
    } catch {
      // 무시
    }
  }, [key, value])
  return [value, setValue] as const
}
