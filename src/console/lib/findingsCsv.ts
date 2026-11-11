import type { Finding } from '../types'

// 인용부호만으로는 스프레드시트 수식을 막을 수 없으므로 외부 텍스트를 먼저 중립화한다.
function cell(value: string | number | null): string {
  const text = value === null ? '' : String(value)
  const safe = typeof value === 'string' && (/^\s*[=+@-]/u.test(text) || /^[\t\r\n]/u.test(text)) ? `'${text}` : text
  return `"${safe.replaceAll('"', '""')}"`
}

export function findingsCsv(findings: readonly Finding[]): string {
  const rows: (string | number | null)[][] = [
    ['탐지 ID', '탐색 ID', '촬영 시각 (UTC)', '일치도 (%)', '판단 근거', '위도', '경도', '사진 주소'],
    ...findings.map((finding) => [
      finding.id,
      finding.sessionId,
      new Date(finding.ts).toISOString(),
      Math.round(finding.score * 100),
      finding.reason,
      finding.position?.lat ?? null,
      finding.position?.lng ?? null,
      finding.imageUrl,
    ]),
  ]
  return `\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`
}
