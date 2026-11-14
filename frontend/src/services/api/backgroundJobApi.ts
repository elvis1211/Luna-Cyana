// Gọi API thật — Giám sát tác vụ nền (API đề xuất, chưa có trong API_LIST v0.6). Chỉ đọc: không cho kích hoạt thủ công.
import type { BackgroundJobList, JobRunList } from '../../types/backgroundJob'
import { request } from './httpClient'

export const listBackgroundJobs = () => request<BackgroundJobList>('GET', '/admin/jobs')

/** 20 lần chạy gần nhất của một job, mới nhất trước */
export const listJobRuns = (name: string) => request<JobRunList>('GET', `/admin/jobs/${encodeURIComponent(name)}/runs`)
