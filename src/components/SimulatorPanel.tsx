import { ChevronDown, ChevronUp, FlaskConical } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { getSimulator } from '../api/mock/mockApi'

// 모의 모드에서 연결 끊김을 직접 일으켜 화면 반응을 확인한다
export function SimulatorPanel() {
  const sim = getSimulator()
  const faults = useSyncExternalStore(
    (fn) => sim.subscribe(fn),
    () => sim.faults,
  )
  const [open, setOpen] = useState(false)

  return (
    <div className={`sim-panel${open ? ' open' : ''}`}>
      <button className="sim-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <FlaskConical size={15} aria-hidden="true" />
        시뮬레이터 · 장애 주입
        {open ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronUp size={15} aria-hidden="true" />}
      </button>
      {open && (
        <div className="sim-body">
          <label className="switch">
            <input type="checkbox" checked={faults.serverDown} onChange={(e) => sim.setServerDown(e.target.checked)} />
            웹 ↔ Rocky 서버 끊김
          </label>
          <label className="switch">
            <input type="checkbox" checked={faults.deviceOffline} onChange={(e) => sim.setDeviceOffline(e.target.checked)} />
            Rocky ↔ 기체 (MQTT) 끊김
          </label>
          <p className="muted small">기체가 끊기면 영상과 사진이 멈추고, AI는 이미 올라온 사진만 마저 확인합니다.</p>
        </div>
      )}
    </div>
  )
}
