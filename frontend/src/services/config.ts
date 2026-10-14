// Cấu hình môi trường — đọc từ .env (xem .env.example)
export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '/api/v1'
export const USE_MOCK: boolean = import.meta.env.VITE_USE_MOCK_API === 'true'
