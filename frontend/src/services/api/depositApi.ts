// Gọi API thật — Endpoint: /api/v1/deposits
import type { DepositRequirement, RegisterDepositResponse } from '../../types/deposit'
import { request, toQuery } from './httpClient'

/** GET /deposits/requirement?auction_id= */
export const requirement = (auction_id: string) =>
  request<DepositRequirement>('GET', `/deposits/requirement${toQuery({ auction_id })}`)

/** POST /deposits/register — khóa tiền cọc (Register to Bid) */
export const register = (auction_id: string, idempotencyKey: string) =>
  request<RegisterDepositResponse>('POST', '/deposits/register', { auction_id }, { 'Idempotency-Key': idempotencyKey })
