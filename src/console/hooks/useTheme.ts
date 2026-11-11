import { useEffect, useState } from 'react'

type Theme = 'light' | 'dark'
const KEY = 'theme'

// 관제 화면은 어두운 화면이 기본이다. 저장한 선택이 있으면 그것을 따른다
function initial(): Theme {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // 저장소를 못 쓰면 기본값
  }
  return 'dark'
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(initial)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem(KEY, theme)
    } catch {
      // 무시
    }
  }, [theme])
  function toggle() {
    setTheme((currentTheme) => {
      if (currentTheme === 'dark') {
        return 'light'
      }
      return 'dark'
    })
  }

  return { theme, toggle }
}
