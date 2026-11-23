// Giám sát tác vụ nền (Spring @Scheduled trong backend). API dưới đây là đề xuất, chưa có trong API_LIST v0.6.

/** OK: chạy bình thường · LAGGING: chạy lâu hơn ngưỡng an toàn · FAILED: lần chạy gần nhất lỗi */
/** NOT_RUN: chưa chạy kể từ lần khởi động backend (lịch sử giữ trong bộ nhớ) */
export type JobStatus = 'OK' | 'LAGGING' | 'FAILED' | 'NOT_RUN'

export interface BackgroundJob {
  /** Tên job, vd. AuctionCloser */
  name: string
  /** Lớp / phương thức trong backend, vd. AuctionCloseScheduler.closeDueAuctions */
  handler: string
  description: string
  interval_ms: number | null
  /** Lịch cron (nếu job chạy theo cron) */
  cron?: string | null
  last_run_at: string | null
  duration_ms: number | null
  /** Ngưỡng thời gian chạy an toàn; vượt ngưỡng là LAGGING */
  sla_ms: number
  status: JobStatus
  result_note: string
  /** vd. "42 bản ghi" (backend v0.8 chưa trả) */
  processed_note?: string
  /** Số lần lỗi kể từ khi khởi động */
  failures_since_start?: number
  /** Số lần thử của lần chạy lỗi gần nhất */
  attempt?: number | null
  max_attempts?: number | null
}

export interface BackgroundJobList {
  jobs: BackgroundJob[]
  checked_at: string
}

export interface JobRun {
  started_at: string
  duration_ms: number
  status: JobStatus
  message: string
}

export interface JobRunList {
  name: string
  runs: JobRun[]
}
