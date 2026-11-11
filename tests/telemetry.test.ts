import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement, useState } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { useTelemetry, type Telemetry } from '../src/console/hooks/useTelemetry.ts'
import type { BackendStatus, LatLng, SessionState } from '../src/console/types.ts'

function status(id: string, lat: number, state: SessionState = 'running'): BackendStatus {
  return {
    session: { id, state, area: [], startedAt: 0, endedAt: null },
    device: { online: true, lastSeenAt: null, position: { lat, lng: 0 } },
    ai: { processed: 0, pending: 0 },
  }
}

// Drive successive inputs through one real React hook instance. Each input gets
// a settling render so the hook's render-phase sample update has been applied.
function observe(inputs: { status: BackendStatus; at: number }[]): Telemetry[] {
  const snapshots: Telemetry[] = []
  const track: LatLng[] = []
  function Probe() {
    const [step, setStep] = useState(0)
    const [settledStep, setSettledStep] = useState(-1)
    const input = inputs[step]
    const telemetry = useTelemetry(input.status, input.at, track)
    if (settledStep !== step) {
      setSettledStep(step)
    } else {
      snapshots[step] = telemetry
      if (step + 1 < inputs.length) setStep(step + 1)
    }
    return null
  }
  renderToStaticMarkup(createElement(Probe))
  return snapshots
}

test('a restarted session discards the previous flight before estimating speed and heading', () => {
  const now = Date.now()
  const samples = observe([
    { status: status('first', 0), at: now },
    { status: status('first', 0.00002158), at: now + 1000 },
    { status: status('first', 0.00002158, 'stopped'), at: now + 1500 },
    { status: status('second', 0.001), at: now + 2000 },
    { status: status('second', 0.00102158), at: now + 3000 },
  ])
  assert.ok(Math.abs(samples[1].speedMps! - 2.4) < 0.01)
  assert.equal(samples[3].speedMps, null, 'one position in a new session cannot establish speed')
  assert.equal(samples[3].headingDeg, null, 'the previous session cannot establish the new heading')
  assert.ok(Math.abs(samples[4].speedMps! - 2.4) < 0.01)
  assert.equal(samples[4].headingDeg, 0)
})

test('session identity resets telemetry even when two responses share a timestamp', () => {
  const now = Date.now()
  const samples = observe([
    { status: status('first', 0), at: now },
    { status: status('first', 0.00002158), at: now + 1000 },
    { status: status('second', 0.001), at: now + 1000 },
    { status: status('second', 0.00102158), at: now + 2000 },
  ])
  assert.equal(samples[2].speedMps, null)
  assert.equal(samples[2].headingDeg, null)
  assert.ok(Math.abs(samples[3].speedMps! - 2.4) < 0.01)
})

test('stopping the same session preserves telemetry for the return journey', () => {
  const now = Date.now()
  const samples = observe([
    { status: status('first', 0), at: now },
    { status: status('first', 0.00002158), at: now + 1000 },
    { status: status('first', 0.00004316, 'stopping'), at: now + 2000 },
  ])
  assert.ok(Math.abs(samples[2].speedMps! - 2.4) < 0.01)
  assert.equal(samples[2].headingDeg, 0)
})
