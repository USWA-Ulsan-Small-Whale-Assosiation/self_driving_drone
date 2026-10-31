/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_MODE?: 'mock' | 'http'
  readonly VITE_API_BASE_URL?: string
  readonly VITE_POLL_MS?: string
  readonly VITE_MAP_CENTER?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
