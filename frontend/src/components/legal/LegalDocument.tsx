import type { ReactNode } from 'react'
import type { Block } from './parseLegal'

/** **đậm**, *nghiêng*, \[ \] -> [ ]; chỗ cần đơn vị vận hành điền (trong ngoặc vuông) được tô nhẹ để dễ thấy */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /\*\*(.+?)\*\*|\*(.+?)\*/g
  let last = 0
  let m: RegExpExecArray | null
  let k = 0
  const plain = (s: string) => s.replace(/\\\[/g, '[').replace(/\\\]/g, ']')
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(plain(text.slice(last, m.index)))
    if (m[1] != null) {
      const t = plain(m[1])
      out.push(t.startsWith('[')
        ? <strong key={k++} className="rounded bg-luna-warning/10 px-1 font-semibold text-luna-warning">{t}</strong>
        : <strong key={k++} className="font-semibold text-luna-text">{t}</strong>)
    } else {
      out.push(<em key={k++}>{plain(m[2])}</em>)
    }
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(plain(text.slice(last)))
  return out
}

/** Văn bản pháp lý đã tách khối (parseLegal): tiêu đề có id để mục lục nhảy tới */
export function LegalDocument({ blocks }: { blocks: Block[] }) {
  return (
    <div className="flex flex-col gap-4 text-[15px] leading-7 text-luna-body">
      {blocks.map((b, i) => {
        switch (b.kind) {
          case 'h2':
            return <h2 key={i} id={b.id} className="mt-6 scroll-mt-28 border-b border-luna-line pb-2 font-serif text-2xl font-bold text-luna-text first:mt-0">{b.text}</h2>
          case 'h3':
            return <h3 key={i} id={b.id} className="mt-2 scroll-mt-28 text-lg font-semibold text-luna-primary">{b.text}</h3>
          case 'ul':
            return (
              <ul key={i} className="flex list-disc flex-col gap-2 pl-6 marker:text-luna-primary">
                {b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}
              </ul>
            )
          case 'table':
            return (
              <div key={i} className="overflow-x-auto rounded-luna-sm border border-luna-line">
                <table className="w-full min-w-[520px] border-collapse text-sm">
                  <thead className="bg-luna-elevated text-left text-luna-text">
                    <tr>{b.head.map((h, j) => <th key={j} className="px-4 py-2.5 font-semibold">{inline(h)}</th>)}</tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, j) => (
                      <tr key={j} className="border-t border-luna-line/60 align-top">
                        {r.map((c, n) => <td key={n} className={`px-4 py-2.5 ${n === 0 ? 'font-medium text-luna-text' : ''}`}>{inline(c)}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          default:
            return <p key={i}>{inline(b.text)}</p>
        }
      })}
    </div>
  )
}
