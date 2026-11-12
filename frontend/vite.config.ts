import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // Chạy Mock API thì không có backend: /images phải lấy từ thư mục public/ (vd. public/images/product.png)
  const useMock = (process.env.VITE_USE_MOCK_API ?? env.VITE_USE_MOCK_API) === 'true'

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 1000,        // Frontend chạy ở cổng 1000
      strictPort: true,  // Cổng 1000 bận thì báo lỗi, không tự đổi cổng (tránh lệch CORS của backend)
      // Chỉ dùng khi VITE_API_BASE_URL=/api/v1 (đi qua proxy, cùng origin). Backend chạy cổng 5000.
      proxy: {
        '/api': { target: 'http://localhost:5000', changeOrigin: true },
        ...(useMock ? {} : { '/images': { target: 'http://localhost:5000', changeOrigin: true } }),
      },
    },
    preview: {
      port: 1000,        // npm run preview cũng dùng cổng 1000
      strictPort: true,
    },
  }
})
