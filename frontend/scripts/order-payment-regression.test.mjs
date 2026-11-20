import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

function load(path, dependencies) {
  const source = readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText
  const module = { exports: {} }
  vm.runInThisContext(`(function(require, module, exports) { ${code}\n})`)(name => {
    assert(name in dependencies, `Unexpected dependency: ${name}`)
    return dependencies[name]
  }, module, module.exports)
  return module.exports
}

function sellerData(orders, detail = orders[0]) {
  const auction = { auction_id: 'AUC-001', status: 'ENDED', hammer_price: 1000000,
    starting_price: 100000, settlement_status: 'AWAITING_PAYMENT', end_time: '2026-11-19T12:00:00Z' }
  const dependencies = {
    '../../../services/orderService': { orderService: {
      sellerList: async () => ({ page: 1, size: 100, total: orders.length, items: orders }),
      sellerGet: async () => detail,
    } },
    '../../../services/sellerAuctionService': { sellerAuctionService: {
      myAuctions: async () => ({ data: [auction], pagination: { total_pages: 1 } }),
    } },
    '../../guest/lunaFormat': { depositFor: value => value / 10 },
  }
  return { api: load('components/seller/orders/sellerOrderData.ts', dependencies), auction }
}

function order(paymentStatus, overrides = {}) {
  return { order_id: 'ORD-002', payment_status: paymentStatus, order_status: 'CONFIRMED',
    items: [{ auction_id: 'AUC-001' }], ...overrides }
}

for (const paymentStatus of ['PAID', 'HELD']) {
  test(`Seller uses confirmed ${paymentStatus} payment for paid tabs and detail`, async () => {
    const { api, auction } = sellerData([order(paymentStatus)])
    assert.equal((await api.loadSales()).sales[0].state, 'PAID')
    assert.equal((await api.withOrderDetail(api.toSale(auction))).state, 'PAID')
  })
}

test('COD confirmation alone does not mark an order paid', async () => {
  const { api } = sellerData([order('UNPAID')])
  assert.equal((await api.loadSales()).sales[0].state, 'AWAITING')
})

test('Older failed attempts cannot replace the latest paid order for an auction', async () => {
  const { api } = sellerData([order('PAID'), order('UNPAID', { order_id: 'ORD-001', order_status: 'FAILED' })])
  const sale = (await api.loadSales()).sales[0]
  assert.equal(sale.apiOrder.order_id, 'ORD-002')
  assert.equal(sale.state, 'PAID')
})

test('Buyer also keeps the latest order when an auction has a failed earlier attempt', async () => {
  const api = load('components/buyer/orders/orderData.ts', {
    '../../../services/bidService': { bidService: { myBids: async () => ({
      data: [{ auction_id: 'AUC-001', end_time: '2026-11-19T12:00:00Z', deposit: { status: 'CLEARED' } }],
      pagination: { total_pages: 1 },
    }) } },
    '../../../services/orderService': { orderService: { list: async () => ({
      page: 1, size: 50, total: 2,
      items: [order('PAID'), order('UNPAID', { order_id: 'ORD-001', order_status: 'FAILED' })],
    }) } },
  })
  assert.equal((await api.loadOrders())[0].apiOrder.order_id, 'ORD-002')
})
