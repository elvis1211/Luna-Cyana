/**
 * Hiển thị văn bản pháp lý viết bằng Markdown đơn giản: ## / ### tiêu đề, đoạn văn, danh sách "- ", bảng "| … |",
 * chữ đậm **…**, nghiêng *…*. Đủ cho Điều khoản sử dụng và Chính sách bảo mật, không cần thư viện ngoài.
 */
export type Block =
  | { kind: 'h2' | 'h3'; text: string; id: string }
  | { kind: 'p'; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] }

/** "## 3. Chia sẻ dữ liệu" -> "muc-3" ; "### 4.1 …" -> "muc-4-1" */
const anchorOf = (text: string) => {
  const num = text.match(/^(\d+(?:\.\d+)*)/)?.[1]
  return num ? `muc-${num.replace(/\./g, '-')}` : `muc-${text.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())

export function parseLegal(md: string): Block[] {
  const blocks: Block[] = []
  const lines = md.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd()
    if (!line.trim()) continue
    if (line.startsWith('## ')) {
      const text = line.slice(3).trim()
      blocks.push({ kind: 'h2', text, id: anchorOf(text) })
    } else if (line.startsWith('### ')) {
      const text = line.slice(4).trim()
      blocks.push({ kind: 'h3', text, id: anchorOf(text) })
    } else if (line.startsWith('- ')) {
      const items: string[] = []
      while (i < lines.length && lines[i].startsWith('- ')) items.push(lines[i++].slice(2).trim())
      i--
      blocks.push({ kind: 'ul', items })
    } else if (line.startsWith('|')) {
      const rows: string[][] = []
      while (i < lines.length && lines[i].startsWith('|')) {
        const r = cells(lines[i++])
        if (!r.every((c) => /^:?-{3,}:?$/.test(c))) rows.push(r) // bỏ dòng phân cách | --- |
      }
      i--
      blocks.push({ kind: 'table', head: rows[0] ?? [], rows: rows.slice(1) })
    } else {
      blocks.push({ kind: 'p', text: line.trim() })
    }
  }
  return blocks
}

