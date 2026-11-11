import { createContext, useContext } from 'react'
import type { SearchApi } from './types'

export const ApiContext = createContext<SearchApi | null>(null)

export function useApi() {
  const api = useContext(ApiContext)
  if (!api) throw new Error('useApi must be used inside ApiProvider')
  return api
}
