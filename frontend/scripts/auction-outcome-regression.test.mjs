import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

function helpers() {
  const source = readFileSync(new URL('../src/utils/auctionOutcome.ts', import.meta.url), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const module = { exports: {} }
  vm.runInThisContext('(function(exports) { ' + code + '\n})')(module.exports)
  return module.exports
}
test('UNSOLD is terminal and never offers a deposit or payment', () => {
  const h = helpers()
  assert.equal(h.isAuctionClosed('UNSOLD'), true)
  assert.equal(h.auctionAction('AUC-008', 'UNSOLD', true, null).kind, 'NONE')
})
for (const payment of ['PAID', 'HELD', 'REFUNDED']) {
  test(payment + ' order remains view-only after a room reload', () => {
    const result = helpers().auctionAction('AUC-007', 'ENDED', true, { payment_status: payment, order_id: 'ORD-028' })
    assert.equal(result.kind, 'ORDER')
    assert.equal(result.href, '/buyer/orders/AUC-007')
  })
}
test('Only a winner with an unsettled ended lot can proceed to payment', () => {
  const h = helpers()
  assert.equal(h.auctionAction('AUC-007', 'ENDED', true, null).kind, 'PAY')
  for (const status of ['CANCELLED', 'UNSOLD', 'ACTIVE', 'SCHEDULED']) {
    assert.equal(h.auctionAction('AUC-007', status, true, null).kind, 'NONE')
  }
  assert.equal(h.auctionAction('AUC-007', 'ENDED', false, null).kind, 'NONE')
})
test('A voided win (product no longer sellable, deposit refunded) never offers payment', () => {
  const h = helpers()
  assert.equal(h.auctionAction('AUC-014', 'ENDED', true, null, true).kind, 'VOIDED')
  assert.equal(h.auctionAction('AUC-014', 'ENDED', false, null, true).kind, 'NONE')
})
