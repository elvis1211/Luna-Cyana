import * as realApi from './api/cartApi'
import * as mockApi from './mock-api/cartMock'
import { USE_MOCK } from './config'

export const cartService: typeof realApi = USE_MOCK ? mockApi : realApi

// Seed once per page visit, never during mutations or pagination.
export async function initializeCartVisit(): Promise<void> {
  if (USE_MOCK) await mockApi.reset(false)
}

