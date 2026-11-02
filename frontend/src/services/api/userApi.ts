// Gọi API thật — Endpoint: /api/v1/user
import type { CreateStaffPayload, CreateStaffResponse } from '../../types/user'
import { request } from './httpClient'

export const createStaff = (payload: CreateStaffPayload) =>
  request<CreateStaffResponse>('POST', '/user/create', payload)
