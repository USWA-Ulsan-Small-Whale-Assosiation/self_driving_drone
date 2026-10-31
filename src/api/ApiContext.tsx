import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { config } from '../config'
import { HttpApi } from './httpApi'
import { getSimulator, MockApi } from './mock/mockApi'
import type { SearchApi } from './types'

const ApiContext = createContext<SearchApi | null>(null)

export function ApiProvider({ children }: { children: ReactNode }) {
  const api = useMemo<SearchApi>(
    () => (config.apiMode === 'mock' ? new MockApi(getSimulator()) : new HttpApi(config.apiBaseUrl)),
    [],
  )
  return <ApiContext.Provider value={api}>{children}</ApiContext.Provider>
}

export function useApi() {
  const api = useContext(ApiContext)
  if (!api) throw new Error('useApi must be used inside ApiProvider')
  return api
}
