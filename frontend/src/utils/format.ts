const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 })
export const formatVnd = (n: number) => vnd.format(n)
export const pad2 = (n: number) => String(n).padStart(2, '0')

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
export const formatUsd = (n: number) => usd.format(n)
export const formatShortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** "Oct 08, 2026" */
export const formatAddedDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })

const usd2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 })
/** "$420,000.00" */
export const formatUsd2 = (n: number) => usd2.format(n)
