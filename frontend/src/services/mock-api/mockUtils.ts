// Tiện ích dùng chung cho các file mock
export const MOCK_LATENCY_MS = 350

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** Giả lập độ trễ mạng cho mỗi request. */
export const mockDelay = () => sleep(MOCK_LATENCY_MS)
