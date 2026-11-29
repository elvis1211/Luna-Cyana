import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'

const require = createRequire(import.meta.url)
const cache = new Map()
function load(url) {
  const key = url.href
  if (cache.has(key)) return cache.get(key).exports
  const module = { exports: {} }
  cache.set(key, module)
  const code = ts.transpileModule(readFileSync(url, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText
  vm.runInThisContext('(function(require,module,exports) {' + code + '\n})')((name) => {
    if (!name.startsWith('.')) return require(name)
    if (name.endsWith('/returnService')) return { returnService: {} }
    const local = new URL(name, url)
    if (/\.(png|jpg|jpeg|webp|svg)$/.test(name)) return local.href
    const target = [local, new URL(local.href + '.ts'), new URL(local.href + '.tsx')].find(existsSync)
    assert(target, 'Cannot resolve ' + name)
    return load(target)
  }, module, module.exports)
  return module.exports
}
const render = node => renderToStaticMarkup(React.createElement(MemoryRouter, null, node))
test('Shared UNSOLD card shows final price and no upcoming/deposit invitation', () => {
  const { AuctionCard } = load(new URL('../src/components/guest/LunaCards.tsx', import.meta.url))
  const html = render(React.createElement(AuctionCard, {
    now: Date.parse('2026-11-29T12:00:00Z'),
    lot: { auction_id: 'AUC-008', status: 'UNSOLD', product_name: 'QA unsold', category_name: 'Đồng hồ',
      start_time: '2026-11-28T10:00:00Z', end_time: '2026-11-28T11:00:00Z', starting_price: 100000,
      current_price: 110000, hammer_price: 110000, bid_count: 1, service_type: 'ONLINE' },
    watch: { active: false, onToggle() {} },
  }))
  assert.match(html, /Không đạt giá bảo lưu/)
  assert.match(html, /Giá trả cao nhất/)
  assert.match(html, /đã giải toả/)
  assert.doesNotMatch(html, /Sắp diễn ra|Giá chốt búa|Theo dõi QA unsold/)
})
test('Buyer refunded history renders posted amount and ledger timestamp', () => {
  const { ComplaintCard } = load(new URL('../src/components/returns/ComplaintCard.tsx', import.meta.url))
  const html = render(React.createElement(ComplaintCard, { role: 'BUYER', onChanged() {}, c: {
    complaint_id: 'CMP-009', order_id: 'ORD-029', product_name: 'QA refund', status: 'REFUNDED',
    created_at: '2026-11-28T10:00:00Z', statement: 'QA', reason: 'NOT_AS_DESCRIBED',
    evidence: [], refund: { total: 140900, posted: true, recorded_at: '2026-11-29T11:22:00Z' },
  } }))
  assert.match(html, /Số tiền đã hoàn/)
  assert.match(html, /140/)
  assert.match(html, /Thời điểm ghi nhận hoàn tiền/)
  assert.doesNotMatch(html, /Số tiền hoàn dự kiến/)
})
