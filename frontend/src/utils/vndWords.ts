// Đọc số tiền VND thành chữ tiếng Việt: 20000000 → "Hai mươi triệu đồng chẵn".
const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín']
const UNITS = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ']

function readTriple(n: number, full: boolean): string {
  const h = Math.floor(n / 100)
  const t = Math.floor((n % 100) / 10)
  const u = n % 10
  const out: string[] = []
  if (full || h > 0) out.push(`${DIGITS[h]} trăm`)
  if (t > 1) {
    out.push(`${DIGITS[t]} mươi`)
    if (u === 1) out.push('mốt')
    else if (u === 4) out.push('tư')
    else if (u === 5) out.push('lăm')
    else if (u > 0) out.push(DIGITS[u])
  } else if (t === 1) {
    out.push('mười')
    if (u === 5) out.push('lăm')
    else if (u > 0) out.push(DIGITS[u])
  } else if (u > 0) {
    if (full || h > 0) out.push('lẻ')
    out.push(DIGITS[u])
  }
  return out.join(' ')
}

export function vndToWords(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) return ''
  const n = Math.floor(amount)
  if (n === 0) return 'Không đồng'
  const groups: number[] = []
  let rest = n
  while (rest > 0) {
    groups.push(rest % 1000)
    rest = Math.floor(rest / 1000)
  }
  const parts: string[] = []
  for (let i = groups.length - 1; i >= 0; i--) {
    if (groups[i] === 0) continue
    const text = readTriple(groups[i], i < groups.length - 1)
    parts.push(UNITS[i] ? `${text} ${UNITS[i]}` : text)
  }
  const s = `${parts.join(' ')} đồng${n % 1000 === 0 ? ' chẵn' : ''}`
  return s.charAt(0).toUpperCase() + s.slice(1)
}
