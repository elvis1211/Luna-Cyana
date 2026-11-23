// Mock API — Giám sát tác vụ nền. Tên job và chu kỳ lấy đúng theo các @Scheduled đang có trong backend;
// trạng thái chậm / lỗi là dữ liệu mẫu để xem giao diện.
import { ApiError } from '../apiError'
import type { BackgroundJob, BackgroundJobList, JobRun, JobRunList, JobStatus } from '../../types/backgroundJob'
import { mockDelay } from './mockUtils'

type Def = Omit<BackgroundJob, 'last_run_at'> & { offset_ms: number }

const DEFS: Def[] = [
  { name: 'AuctionOpener', handler: 'AuctionOpenScheduler.openDueAuctions', description: 'Mở phiên đấu giá đã đến giờ bắt đầu theo lịch.', interval_ms: 5_000, offset_ms: 2_000, duration_ms: 45, sla_ms: 2_000, status: 'OK', result_note: 'Thành công', processed_note: '1 phiên được mở', attempt: null, max_attempts: null },
  { name: 'AuctionCloser', handler: 'AuctionCloseScheduler.closeDueAuctions', description: 'Chốt phiên đấu giá hết giờ, xác định người thắng.', interval_ms: 5_000, offset_ms: 3_000, duration_ms: 38, sla_ms: 2_000, status: 'OK', result_note: 'Thành công', processed_note: '0 phiên (không có phiên hết giờ)', attempt: null, max_attempts: null },
  { name: 'AuctionStreamFlush', handler: 'AuctionStreamService.flush', description: 'Đẩy giá mới nhất tới người đang xem phiên (realtime).', interval_ms: 1_000, offset_ms: 400, duration_ms: 6, sla_ms: 500, status: 'OK', result_note: 'Thành công', processed_note: '12 phiên có thay đổi', attempt: null, max_attempts: null },
  { name: 'TaskLeaseExpiry', handler: 'TaskLeaseScheduler.releaseExpiredLeases', description: 'Thu hồi task REVIEW hết lease 2 giờ, trả về hàng đợi FIFO.', interval_ms: 60_000, offset_ms: 3_000, duration_ms: 89, sla_ms: 5_000, status: 'OK', result_note: 'Thành công', processed_note: '2 task thu hồi', attempt: null, max_attempts: null },
  { name: 'CartExpiry', handler: 'CartExpiryScheduler.cleanup', description: 'Dọn giỏ hàng hết hạn và giải phóng hàng đang giữ chỗ.', interval_ms: 60_000, offset_ms: 15_000, duration_ms: 124, sla_ms: 5_000, status: 'OK', result_note: 'Thành công', processed_note: '42 bản ghi', attempt: null, max_attempts: null },
  { name: 'VnpayReconciliation', handler: 'VnpayReconciliationScheduler.reconcile', description: 'Đối soát giao dịch VNPAY chưa nhận được IPN.', interval_ms: 60_000, offset_ms: 50_000, duration_ms: 42_800, sla_ms: 5_000, status: 'LAGGING', result_note: 'Cảnh báo chậm (chờ phản hồi querydr của VNPAY)', processed_note: '156 giao dịch chờ đối soát', attempt: null, max_attempts: null },
  { name: 'GhnDispatch', handler: 'GhnService.dispatch', description: 'Tạo vận đơn GHN cho đơn đã thanh toán trong hàng chờ.', interval_ms: 30_000, offset_ms: 25_000, duration_ms: 15_200, sla_ms: 10_000, status: 'FAILED', result_note: 'Lỗi kết nối (GHN API timeout)', processed_note: '0 / 3 đơn tồn đọng', attempt: 3, max_attempts: 3 },
  { name: 'GhtkDispatch', handler: 'GhtkService.dispatch', description: 'Xử lý hàng chờ đơn GHTK cũ (luồng legacy).', interval_ms: 30_000, offset_ms: 9_000, duration_ms: 18, sla_ms: 10_000, status: 'OK', result_note: 'Thành công', processed_note: '0 đơn', attempt: null, max_attempts: null },
]

const snapshot = (now: number): BackgroundJob[] =>
  DEFS.map(({ offset_ms, ...d }) => ({
    ...d,
    // Lần chạy gần nhất luôn trong chu kỳ hiện tại để "x giây trước" hợp lý
    last_run_at: new Date(now - (offset_ms % (d.interval_ms ?? 60_000)) - (d.status === 'FAILED' ? 5 * 60_000 : 0)).toISOString(),
  }))

export async function listBackgroundJobs(): Promise<BackgroundJobList> {
  await mockDelay()
  const now = Date.now()
  return { jobs: snapshot(now), checked_at: new Date(now).toISOString() }
}

export async function listJobRuns(name: string): Promise<JobRunList> {
  await mockDelay()
  const job = snapshot(Date.now()).find((j) => j.name === name)
  if (!job) throw new ApiError(404, 'Không tìm thấy tác vụ')
  const interval = job.interval_ms ?? 60_000
  const jobDuration = job.duration_ms ?? 0
  const lastRun = job.last_run_at ?? new Date().toISOString()
  const runs: JobRun[] = Array.from({ length: 12 }, (_, i) => {
    const started = Date.parse(lastRun) - i * interval
    let status: JobStatus = 'OK'
    let message = `Thành công · ${job.processed_note}`
    let duration = Math.max(1, Math.round(jobDuration * (job.status === 'OK' ? 0.8 + (i % 4) * 0.1 : 0.3)))
    if (job.status === 'FAILED' && i < 3) {
      status = 'FAILED'
      duration = jobDuration
      message = `Lần thử ${3 - i}/3: GHN /shiip/public-api/v2/shipping-order/create không phản hồi sau 15s (SocketTimeoutException). Đơn giữ nguyên trong hàng chờ, không tạo trùng vận đơn.`
    } else if (job.status === 'LAGGING' && i < 4) {
      status = 'LAGGING'
      duration = jobDuration - i * 3_100
      message = `Chạy ${(duration / 1000).toFixed(1)}s, vượt ngưỡng ${job.sla_ms / 1000}s. ${job.processed_note}.`
    }
    return { started_at: new Date(started).toISOString(), duration_ms: duration, status, message }
  })
  return { name, runs }
}
