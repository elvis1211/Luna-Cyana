import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

// Focused unit checks; these do not replace validation against the real backend.
function load(relativePath, dependencies = {}) {
  const source = readFileSync(new URL(`../src/${relativePath}`, import.meta.url), 'utf8')
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const module = { exports: {} }
  const require = (name) => {
    assert(name in dependencies, `Unexpected dependency: ${name}`)
    return dependencies[name]
  }
  vm.runInThisContext(`(function(require, module, exports) { ${compiled}\n})`)(require, module, module.exports)
  return module.exports
}

test('Staff routes require their group even when permissions overlap', () => {
  const permissions = load('utils/permissions.ts')
  const groups = ['REVIEW', 'AUCTION', 'OPERATIONS', 'FINANCE', 'SUPPORT']
  const checks = [permissions.canViewReviewQueue, permissions.canManageAuctions,
    permissions.canViewWarehouse, permissions.canViewFinance, permissions.canHandleComplaints]
  const allPermissions = ['TASK.VIEW', 'PRODUCT.REVIEW', 'AUCTION.SETUP', 'INBOUND.VIEW', 'PAYOUT.VIEW', 'COMPLAINT.VIEW']
  for (const [i, group] of groups.entries()) {
    for (const [j, check] of checks.entries()) {
      assert.equal(check({ staff_groups: [group], permissions: allPermissions }), i === j)
      assert.equal(check({ permissions: allPermissions }), false)
    }
  }
  assert(permissions.canViewReviewQueue({ staff_groups: ['REVIEW', 'AUCTION'], permissions: allPermissions }))
  assert(permissions.canManageAuctions({ staff_groups: ['REVIEW', 'AUCTION'], permissions: allPermissions }))
  assert.equal(permissions.canViewReviewQueue({ staff_groups: ['REVIEW'], permissions: [] }), false)
})

test('Missing consignment ID blocks navigation; an existing queue item supplies the fallback', () => {
  const paths = load('utils/staffPaths.ts')
  for (const task of [null, undefined, {}, { consignment_id: null }, { consignment_id: '' }]) {
    assert.equal(paths.pricingPathAfterClaim(task), null)
  }
  assert.equal(paths.pricingPathAfterClaim({}, 'CON-2'), '/staff/auction/pricing?consignment=CON-2')
  assert.equal(paths.pricingPathAfterClaim({ consignment_id: 'CON/1' }, 'CON-2'), '/staff/auction/pricing?consignment=CON%2F1')
})

test('Staff pagination loads beyond 20 pages, including short pages, using size <= 100', async () => {
  const calls = []
  const api = { listStaff: async (params) => {
    calls.push(params)
    return { data: [{ user_id: String(params.page) }], pagination: { page: params.page, total_pages: 21 } }
  } }
  const service = load('services/adminStaffService.ts', {
    './api/adminStaffApi': api, './mock-api/adminStaffMock': {}, './config': { USE_MOCK: false },
  })
  const rows = await service.listAllStaff({ group: 'REVIEW' })
  assert.equal(rows.length, 21)
  assert.equal(rows.at(-1).user_id, '21')
  assert.equal(calls.length, 21)
  assert(calls.every(call => call.size === 100 && call.group === 'REVIEW'))
})

test('Broken pagination fails visibly instead of silently truncating or looping', async () => {
  for (const response of [
    { data: [], pagination: { page: 1, total_pages: 2 } },
    { data: [], pagination: { page: 2, total_pages: 2 } },
    { data: [], pagination: { page: 1, total_pages: Infinity } },
  ]) {
    const service = load('services/adminStaffService.ts', {
      './api/adminStaffApi': { listStaff: async () => response },
      './mock-api/adminStaffMock': {}, './config': { USE_MOCK: false },
    })
    await assert.rejects(service.listAllStaff())
  }
})
