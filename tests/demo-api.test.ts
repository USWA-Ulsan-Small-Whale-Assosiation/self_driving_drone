import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DemoApi, isDemoMode } from '../src/console/api/demoApi.ts'

const CENTER = { lat: 37.5403, lng: 126.9663 }
const AREA = [
  { lat: 37.54, lng: 126.965 },
  { lat: 37.54, lng: 126.968 },
  { lat: 37.542, lng: 126.968 },
  { lat: 37.542, lng: 126.965 },
]

function fixture() {
  let time = 1_800_000_000_000
  return { api: new DemoApi({ center: CENTER, now: () => time }), advance: (ms: number) => { time += ms } }
}

test('demo mode requires the explicit query opt-in', () => {
  assert.equal(isDemoMode(''), false)
  assert.equal(isDemoMode('?demo=0'), false)
  assert.equal(isDemoMode('?demo=true'), false)
  assert.equal(isDemoMode('?mode=demo'), false)
  assert.equal(isDemoMode('?demo=1&view=map'), true)
})

test('the seeded mission has recent fictional evidence around the configured center', async () => {
  const { api } = fixture()
  const status = await api.getStatus()
  assert.equal(status.session?.state, 'running')
  assert.match(status.session!.id, /demo/)
  assert.ok(status.session!.area.every((p) => Math.abs(p.lat - CENTER.lat) < 0.005 && Math.abs(p.lng - CENTER.lng) < 0.005))
  const findings = await api.listFindings()
  assert.equal(findings.length, 3)
  assert.ok(findings.every((finding) => finding.sessionId === status.session?.id && finding.ts <= 1_800_000_000_000 && finding.ts > status.session.startedAt))
  assert.ok(findings.every((finding) => finding.imageUrl.startsWith('/shots/') && finding.reason.includes('데모')))
  assert.ok((await api.listChat()).some((message) => message.role === 'user'))
  assert.deepEqual(api.videoSource(), { kind: 'file', url: '/video/console-demo-city.mp4' })
})

test('demo evidence uses three distinct stock footage frames without generating duplicate examples', async () => {
  const { api, advance } = fixture()
  const expectedFrames = ['/shots/demo-frame-01.jpg', '/shots/demo-frame-02.jpg', '/shots/demo-frame-03.jpg']
  assert.deepEqual((await api.listFindings()).map((finding) => finding.imageUrl), expectedFrames)
  advance(600_000)
  const findings = await api.listFindings()
  assert.deepEqual(findings.map((finding) => finding.imageUrl), expectedFrames)
  assert.ok(findings.every((finding) => finding.reason.includes('예시 항공 영상') && finding.reason.includes('가상') && finding.reason.includes('일치하지 않습니다')))
})

test('stop freezes position, progress and elapsed time; a new session resets evidence', async () => {
  const { api, advance } = fixture()
  const stopped = await api.stopSearch()
  const frozen = await api.getStatus()
  const findings = await api.listFindings()
  advance(120_000)
  const later = await api.getStatus()
  assert.equal(later.session?.endedAt, stopped.endedAt)
  assert.deepEqual(later.device.position, frozen.device.position)
  assert.deepEqual(later.ai, frozen.ai)
  assert.deepEqual(await api.listFindings(), findings)

  const next = await api.startSearch(AREA)
  assert.notEqual(next.id, stopped.id)
  assert.equal(next.endedAt, null)
  assert.deepEqual((await api.getStatus()).ai, { processed: 0, pending: 0 })
  assert.deepEqual(await api.listFindings(), [])
  advance(60_000)
  const fresh = await api.listFindings()
  assert.ok(fresh.length > 0)
  assert.ok(fresh.every((finding) => finding.sessionId === next.id && finding.ts > next.startedAt))
  assert.ok((await api.listFindings(fresh[0].ts)).every((finding) => finding.ts > fresh[0].ts))
})

test('start rejects active sessions, missing target, and unusable polygons', async () => {
  const { api } = fixture()
  await assert.rejects(api.startSearch(AREA), { status: 409 })
  await assert.rejects(api.clearChat(), { status: 409 })
  await api.stopSearch()
  await api.clearChat()
  await assert.rejects(api.startSearch(AREA), { status: 400 })
  await api.sendChat('붉은색 구조용 가방', null)
  for (const area of [[], AREA.slice(0, 2), [AREA[0], AREA[0], AREA[0]], [{ lat: NaN, lng: 126 }, ...AREA.slice(1)], [AREA[0], AREA[2], AREA[1], AREA[3]]]) {
    await assert.rejects(api.startSearch(area), { status: 400 })
  }
  const started = await api.startSearch(AREA)
  assert.equal(started.state, 'running')
})

test('simulated positions stay inside a concave search area', async () => {
  const { api, advance } = fixture()
  await api.stopSearch()
  const concave = [
    { lat: 37.54, lng: 126.965 }, { lat: 37.54, lng: 126.969 },
    { lat: 37.541, lng: 126.969 }, { lat: 37.541, lng: 126.966 },
    { lat: 37.544, lng: 126.966 }, { lat: 37.544, lng: 126.965 },
  ]
  await api.startSearch(concave)
  for (let i = 0; i < 80; i++) {
    advance(4_000)
    const position = (await api.getStatus()).device.position!
    assert.ok(position.lat > 37.54 && position.lat < 37.544)
    assert.ok(position.lng > 126.965 && position.lng < 126.969)
    assert.ok(position.lat < 37.541 || position.lng < 126.966)
  }
})

test('chat images and commands stay local, and callers cannot mutate adapter state', async (context) => {
  const network = context.mock.method(globalThis, 'fetch', () => { throw new Error('A demo must never call the network') })
  const { api } = fixture()
  await api.stopSearch()
  await api.clearChat()
  await assert.rejects(api.sendChat('  ', null), { status: 400 })
  const image = new File(['sample image bytes'], 'target.png', { type: 'image/png' })
  const messages = await api.sendChat('', image)
  assert.equal(messages[0].role, 'user')
  assert.ok(messages[0].imageUrl?.startsWith('data:image/png;base64,'))
  assert.match(messages[1].text, /데모/)
  messages[0].text = 'external mutation'
  assert.notEqual((await api.listChat())[0].text, 'external mutation')
  const session = await api.startSearch(AREA)
  session.area[0].lat = 0
  assert.equal((await api.getStatus()).session?.area[0].lat, 37.54)
  await api.listFindings()
  assert.equal(network.mock.callCount(), 0)
})
