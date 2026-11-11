import assert from 'node:assert/strict'
import test from 'node:test'
import { findingsCsv } from '../src/console/lib/findingsCsv.ts'

const sample = {
  id: 'finding-1',
  sessionId: 'session-1',
  ts: Date.UTC(2026, 10, 10, 1, 2, 3),
  imageUrl: '/photos/1.jpg',
  score: 0.87,
  reason: '빨간 모자, 검은 배낭\n"특징" 확인',
  position: { lat: 35.55, lng: 129.25 },
}

test('exports Korean text, quotes, commas, and line breaks without losing fields', () => {
  const csv = findingsCsv([sample])
  assert.ok(csv.startsWith('\uFEFF'), 'Excel can detect Korean UTF-8 text')
  assert.ok(csv.includes('"빨간 모자, 검은 배낭\n""특징"" 확인"'))
  assert.ok(csv.includes('"2026-11-10T01:02:03.000Z","87"'))
  assert.ok(csv.includes('"35.55","129.25"'))
  assert.ok(csv.endsWith('\r\n'))
})

test('neutralizes spreadsheet formula prefixes in untrusted text', () => {
  for (const reason of ['=HYPERLINK("https://example.com")', '+SUM(1,1)', '-1+1', '@SUM(1,1)', '  =1+1', '\t=1+1', '\r=1+1']) {
    const csv = findingsCsv([{ ...sample, id: '=1+1', reason }])
    assert.ok(csv.includes('"\'=1+1"'), 'IDs are protected as text too')
    assert.ok(csv.includes(`"'${reason.replaceAll('"', '""')}"`), `formula prefix was protected: ${JSON.stringify(reason)}`)
  }
})

test('exports exactly the supplied filtered order and leaves unknown coordinates empty', () => {
  const csv = findingsCsv([{ ...sample, id: 'second', position: null }, { ...sample, id: 'first' }])
  assert.ok(csv.indexOf('"second"') < csv.indexOf('"first"'))
  assert.ok(csv.includes('"","","/photos/1.jpg"'))
  const headerOnly = findingsCsv([])
  assert.equal(headerOnly.split('\r\n').length, 2)
})
