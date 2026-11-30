import { useEffect, useState } from 'react'
import type { SearchApi } from '../api/types'

export type BrowserPositionState = 'off' | 'asking' | 'ok' | 'denied' | 'unavailable'

// 기체가 이 컴퓨터일 때(노트북 웹캠 백엔드) 브라우저가 아는 위치를 백엔드에 보낸다.
// 백엔드가 그 위치를 status.device.position으로 돌려주므로 지도·궤적은 실제 기체와 같은 길로 그려진다
export function useBrowserPosition(api: SearchApi, enabled: boolean): BrowserPositionState {
  const [state, setState] = useState<BrowserPositionState>(() => ('geolocation' in navigator ? 'asking' : 'unavailable'))

  useEffect(() => {
    if (!enabled || !api.sendDevicePosition || !('geolocation' in navigator)) return
    const id = navigator.geolocation.watchPosition(
      (fix) => {
        setState('ok')
        // 한 번 실패해도 다음 측위 때 다시 보낸다
        const { latitude, longitude, accuracy, heading, speed } = fix.coords
        // 멈춰 있으면 heading은 NaN이나 null로 온다
        api.sendDevicePosition?.({ lat: latitude, lng: longitude }, accuracy, Number.isFinite(heading) ? heading : null, Number.isFinite(speed) ? speed : null).catch(() => {})
      },
      (error) => setState(error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { enableHighAccuracy: true, maximumAge: 5000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [api, enabled])

  return enabled ? state : 'off'
}
