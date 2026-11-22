// Kiểm tra và hiển thị nội dung mẫu thông báo. Render ra React node (không dùng innerHTML) nên an toàn với nội dung nhập tay.
import type { ReactNode } from 'react'
import type { NotificationTemplate, TemplateVariable } from '../types/notificationTemplate'

/** Tên thương hiệu khác không được xuất hiện trong thông báo của Luna Cyana */
export const BLOCKED_BRANDS = ['ebay', "sotheby's", 'sothebys', "christie's", 'christies', 'shopee', 'lazada', 'tiki', 'chợ tốt', 'cho tot', 'heritage auctions']

const VAR_RE = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g

export const usedVariables = (text: string) => [...text.matchAll(VAR_RE)].map((m) => m[1])

export interface TemplateCheck {
  unknownVars: string[]
  missingRequired: string[]
  brands: string[]
  /** Số ký tự SMS sau khi thay giá trị mẫu */
  smsLength: number | null
}

export function fillSample(text: string, vars: TemplateVariable[]) {
  return text.replace(VAR_RE, (_, name: string) => vars.find((v) => v.name === name)?.sample ?? `{{${name}}}`)
}

export function checkTemplate(t: NotificationTemplate, email: NotificationTemplate['email'], shortText: string | null): TemplateCheck {
  const all = [email?.subject ?? '', email?.body ?? '', email?.cta_label ?? '', shortText ?? ''].join('\n')
  const known = new Set(t.variables.map((v) => v.name))
  const used = new Set(usedVariables(all))
  const lower = all.toLowerCase()
  return {
    unknownVars: [...used].filter((v) => !known.has(v)),
    missingRequired: t.variables.filter((v) => v.required && !used.has(v.name)).map((v) => v.name),
    brands: BLOCKED_BRANDS.filter((b) => lower.includes(b)),
    smsLength: t.channels.includes('SMS') && shortText !== null ? fillSample(shortText, t.variables).length : null,
  }
}

const SAFE_URL = /^(https?:\/\/|mailto:)/i
const INLINE = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)\s]+\)|\{\{\s*[a-zA-Z0-9_]+\s*\}\})/g

function inline(text: string, vars: TemplateVariable[], key: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    const k = `${key}-${i}`
    if (!part) return null
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={k}>{inline(part.slice(2, -2), vars, k)}</strong>
    if (part.startsWith('{{')) {
      const name = part.slice(2, -2).trim()
      const v = vars.find((x) => x.name === name)
      return v ? (
        <span key={k}>{v.sample}</span>
      ) : (
        <mark key={k} className="rounded bg-luna-danger/20 px-1 text-luna-danger">
          {part}
        </mark>
      )
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <em key={k}>{inline(part.slice(1, -1), vars, k)}</em>
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part)
    if (link) {
      const url = fillSample(link[2], vars)
      return SAFE_URL.test(url) ? (
        <a key={k} href={url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
          {link[1]}
        </a>
      ) : (
        <span key={k}>{link[1]}</span>
      )
    }
    return <span key={k}>{part}</span>
  })
}

const KV = /^([^:*[{]{2,40}):\s*(.+)$/

/**
 * Markdown rút gọn → khối đoạn văn, danh sách, trích dẫn, đường kẻ.
 * `kvTable`: danh sách mà mọi dòng có dạng "Nhãn: giá trị" được vẽ thành bảng thông tin (dùng cho email).
 */
export function renderMarkdown(body: string, vars: TemplateVariable[], opts: { kvTable?: boolean } = {}): ReactNode[] {
  const blocks: ReactNode[] = []
  const lines = body.replace(/\r/g, '').split('\n')
  let para: string[] = []
  let list: string[] = []
  const flushPara = () => {
    if (para.length) {
      const k = `p${blocks.length}`
      blocks.push(
        <p key={k} className="mb-3">
          {para.map((l, i) => (
            <span key={i}>
              {i > 0 && <br />}
              {inline(l, vars, `${k}-${i}`)}
            </span>
          ))}
        </p>,
      )
    }
    para = []
  }
  const flushList = () => {
    if (list.length && opts.kvTable && list.every((l) => KV.test(l))) {
      const k = `kv${blocks.length}`
      blocks.push(
        <dl key={k} className="my-5 rounded-xl border border-[#e7dfcf] bg-[#faf7f1] px-4 py-1 [&_strong]:text-base [&_strong]:font-bold [&_strong]:text-[#a07a1f]">
          {list.map((l, i) => {
            const [, label, value] = KV.exec(l)!
            return (
              <div key={i} className="flex items-start justify-between gap-4 border-b border-[#ece5d6] py-3 last:border-b-0">
                <dt className="max-w-[45%] shrink-0 text-[#6b6455]">{label}</dt>
                <dd className="min-w-0 text-right font-medium text-[#1b1a17]">{inline(value, vars, `${k}-${i}`)}</dd>
              </div>
            )
          })}
        </dl>,
      )
      list = []
      return
    }
    if (list.length) {
      const k = `ul${blocks.length}`
      blocks.push(
        <ul key={k} className="mb-3 list-disc space-y-1 pl-5">
          {list.map((l, i) => (
            <li key={i}>{inline(l, vars, `${k}-${i}`)}</li>
          ))}
        </ul>,
      )
    }
    list = []
  }
  for (const line of lines) {
    const t = line.trim()
    if (/^[-*] /.test(t)) {
      flushPara()
      list.push(t.slice(2))
    } else if (t === '---') {
      flushPara()
      flushList()
      blocks.push(<hr key={`hr${blocks.length}`} className="my-4 border-current opacity-20" />)
    } else if (t.startsWith('!! ')) {
      // Khối nổi bật: mã OTP, đồng hồ đếm ngược
      flushPara()
      flushList()
      blocks.push(
        <p key={`hl${blocks.length}`} className="my-5 rounded-xl border-2 border-dashed border-[#d9c18a] bg-[#fbf5e6] px-4 py-5 text-center font-serif text-3xl font-bold tracking-[0.18em] text-[#8a6a22]">
          {inline(t.slice(3), vars, `hl${blocks.length}`)}
        </p>,
      )
    } else if (t.startsWith('!> ')) {
      // Khung cảnh báo (hậu quả, chế tài)
      flushPara()
      flushList()
      blocks.push(
        <p key={`w${blocks.length}`} className="my-4 rounded-r-lg border-l-[3px] border-[#c2453b] bg-[#fdf1ef] px-4 py-3 text-[13px] leading-6 text-[#8c2f27]">
          {inline(t.slice(3), vars, `w${blocks.length}`)}
        </p>,
      )
    } else if (t.startsWith('> ')) {
      flushPara()
      flushList()
      blocks.push(
        <blockquote key={`q${blocks.length}`} className="mb-3 border-l-2 border-current pl-3 italic opacity-80">
          {inline(t.slice(2), vars, `q${blocks.length}`)}
        </blockquote>,
      )
    } else if (!t) {
      flushPara()
      flushList()
    } else {
      flushList()
      para.push(t)
    }
  }
  flushPara()
  flushList()
  return blocks
}
