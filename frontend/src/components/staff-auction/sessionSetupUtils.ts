// Tiện ích cho màn cấu hình phiên đấu giá

export const MAX_SESSION_NAME = 120
export const MAX_FOREWORD = 1000

/** ISO → { date: 'YYYY-MM-DD', time: 'HH:mm' } theo giờ Việt Nam */
export function splitVn(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return { date: '', time: '' }
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d)
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false }).format(d)
  return { date, time }
}
export const joinVn = (date: string, time: string) => (date && time ? new Date(`${date}T${time}:00+07:00`).toISOString() : '')

