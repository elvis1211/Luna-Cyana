const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 })
export const formatVnd = (n: number) => vnd.format(n)
export const pad2 = (n: number) => String(n).padStart(2, '0')
