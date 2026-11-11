import { useMemo, type ReactNode } from 'react'
import { config } from '../config'
import { HttpApi } from './httpApi'
import { DemoApi, isDemoMode } from './demoApi'
import type { SearchApi } from './types'
import { ApiContext } from './useApi'

export function ApiProvider({ children }: { children: ReactNode }) {
  const api = useMemo<SearchApi>(
    () => isDemoMode() ? new DemoApi({ center: config.mapCenter }) : new HttpApi(config.apiBaseUrl),
    [],
  )
  return <ApiContext.Provider value={api}>{children}</ApiContext.Provider>
}
