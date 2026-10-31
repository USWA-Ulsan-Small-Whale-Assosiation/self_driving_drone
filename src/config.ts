const env = import.meta.env

export type ApiMode = 'mock' | 'http'

export const config = {
  // mock: 브라우저 안의 시뮬레이터, http: Rocky 제어 백엔드
  apiMode: (env.VITE_API_MODE === 'http' ? 'http' : 'mock') as ApiMode,
  // 배포할 때는 https 백엔드 주소 (빌드에서 검사한다).
  // 개발 중에는 비워 두면 같은 주소(/api)로 요청하고, vite.config.ts의 프록시가 백엔드로 넘긴다
  apiBaseUrl: (env.VITE_API_BASE_URL ?? '').replace(/\/$/, ''),
  pollMs: Number(env.VITE_POLL_MS ?? 1000),
  // 처음 지도를 열 때의 가운데 "위도,경도". 기체 위치가 오면 그쪽으로 따라간다
  mapCenter: parseLatLng(env.VITE_MAP_CENTER) ?? { lat: 37.5403, lng: 126.9663 },
}

function parseLatLng(s: string | undefined) {
  const [lat, lng] = (s ?? '').split(',').map(Number)
  return Number.isFinite(lat) && Number.isFinite(lng) && s ? { lat, lng } : null
}

// 이 시간 동안 상태 응답이 없으면 지연, 세 배면 끊김으로 본다
export const STALE_AFTER_MS = 3000
