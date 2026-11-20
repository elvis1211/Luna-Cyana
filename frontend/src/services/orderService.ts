import * as realApi from './api/orderApi'
import * as mockApi from './mock-api/orderMock'
import { USE_MOCK } from './config'

export const orderService: typeof realApi = USE_MOCK ? mockApi : realApi
