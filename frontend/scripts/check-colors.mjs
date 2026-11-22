#!/usr/bin/env node
// Kiểm tra ràng buộc bảng màu Luna Cyana.
// Chạy: node scripts/check-colors.mjs [--strict] [--summary]
//   lỗi   : mã hex / rgb() ngoài bảng màu, class Tailwind thuộc thang màu không được phép (orange, yellow, blue…)
//   cảnh báo: class thang màu cũ đã được ghi đè (amber, stone, zinc, neutral, red, emerald, sky) — nên chuyển sang luna-*
//   --strict : coi cảnh báo là lỗi (dùng khi đã chuyển xong)
//   --summary: chỉ in tổng hợp theo file
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..')
const SRC = join(ROOT, 'src')
const PALETTE_FILE = join(SRC, 'styles', 'luna-palette.css')
const STRICT = process.argv.includes('--strict')
const SUMMARY = process.argv.includes('--summary')

// File được phép chứa mã màu: chính bảng màu và file theme gốc
const IGNORE = [
  'styles/luna-palette.css',
  'index.css',
  'styles/nexusTheme.css',
  'services/mock-api/', // ảnh giả lập trong dữ liệu mock
  // Ngoại lệ có chủ đích:
  'components/admin/TemplatePreview.tsx', // xem trước email: mô phỏng đúng giao diện email gửi đi
  'utils/templateMarkdown.tsx', // HTML email template
  'pages/staff/warehouse/StaffOutboundPage.tsx', // CSS phiếu in xuất kho (giấy trắng, mực đen)
  'components/payment/VnpayLogo.tsx', // màu thương hiệu VNPAY
].map((p) => p.split('/').join(sep))

// ── Đọc bảng màu từ luna-palette.css ───────────────────────────────
const paletteCss = readFileSync(PALETTE_FILE, 'utf8')
const PALETTE = new Map() // hex -> token
for (const m of paletteCss.matchAll(/--color-(luna-[\w-]+):\s*(#[0-9a-f]{6})\b/gi)) {
  PALETTE.set(m[2].toLowerCase(), m[1])
}
PALETTE.set('#ffffff', 'white') // chỉ dùng cho chữ trên ảnh/nút teal
const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const PALETTE_RGB = [...PALETTE].map(([hex, token]) => ({ hex, token, rgb: toRgb(hex) }))

function nearest(rgb) {
  let best = null
  for (const p of PALETTE_RGB) {
    const d = Math.hypot(rgb[0] - p.rgb[0], rgb[1] - p.rgb[1], rgb[2] - p.rgb[2])
    if (!best || d < best.d) best = { ...p, d }
  }
  return best
}

function normalizeHex(raw) {
  let h = raw.toLowerCase()
  if (h.length === 4) h = '#' + [...h.slice(1)].map((c) => c + c).join('')
  if (h.length === 9) h = h.slice(0, 7) // bỏ kênh alpha
  return h
}

const FORBIDDEN_SCALES = ['orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'rose', 'slate', 'gray', 'indigo', 'teal', 'cyan', 'lime', 'violet', 'fuchsia']
const LEGACY_SCALES = ['amber', 'stone', 'zinc', 'neutral', 'red', 'emerald', 'sky']
const UTIL = '(?:bg|text|border|border-[trblxy]|ring|ring-offset|outline|from|via|to|fill|stroke|divide|placeholder|caret|accent|decoration|shadow)'
const classRe = (scales) => new RegExp(`(?<![\\w-])${UTIL}-(${scales.join('|')})-(\\d{2,3})(?![\\w-])`, 'g')
const FORBIDDEN_RE = classRe(FORBIDDEN_SCALES)
const LEGACY_RE = classRe(LEGACY_SCALES)
const HEX_RE = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b/gi
const RGB_RE = /rgba?\(\s*(\d{1,3})[\s_,]+(\d{1,3})[\s_,]+(\d{1,3})/gi

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (/\.(tsx?|css)$/.test(name)) out.push(full)
  }
  return out
}

const errors = []
const warnings = []
for (const file of walk(SRC)) {
  const rel = relative(SRC, file)
  if (IGNORE.some((p) => rel === p || rel.startsWith(p))) continue
  const lines = readFileSync(file, 'utf8').split('\n')
  lines.forEach((line, i) => {
    const at = `${relative(ROOT, file)}:${i + 1}`
    // Bỏ qua dòng HTML entity như &#039; và id kiểu "#section"
    for (const m of line.matchAll(HEX_RE)) {
      if (line[m.index - 1] === '&') continue
      const hex = normalizeHex(m[0])
      if (PALETTE.has(hex)) continue
      const n = nearest(toRgb(hex))
      errors.push({ at, msg: `${m[0]} ngoài bảng màu → dùng ${n.token} (${n.hex})` })
    }
    for (const m of line.matchAll(RGB_RE)) {
      const rgb = [m[1], m[2], m[3]].map(Number)
      const n = nearest(rgb)
      if (n.d === 0) continue
      errors.push({ at, msg: `${m[0]}…) ngoài bảng màu → dùng màu của ${n.token} (${n.hex}) kèm độ mờ` })
    }
    for (const m of line.matchAll(FORBIDDEN_RE)) {
      errors.push({ at, msg: `class "${m[0]}" dùng thang màu "${m[1]}" không thuộc Luna Cyana` })
    }
    for (const m of line.matchAll(LEGACY_RE)) {
      warnings.push({ at, msg: `class cũ "${m[0]}" — nên chuyển sang token luna-*` })
    }
  })
}

const list = STRICT ? [...errors, ...warnings] : errors
if (SUMMARY) {
  const byFile = (arr) => arr.reduce((acc, x) => ((acc[x.at.split(':')[0]] = (acc[x.at.split(':')[0]] || 0) + 1), acc), {})
  const top = Object.entries(byFile(list)).sort((a, b) => b[1] - a[1]).slice(0, 25)
  for (const [f, c] of top) console.log(`${String(c).padStart(5)}  ${f}`)
} else {
  for (const e of list) console.log(`✖ ${e.at}  ${e.msg}`)
}
console.log(`\nLuna Cyana palette: ${errors.length} lỗi, ${warnings.length} cảnh báo (class thang màu cũ)${STRICT ? ' — chế độ strict' : ''}.`)
process.exit(list.length ? 1 : 0)
