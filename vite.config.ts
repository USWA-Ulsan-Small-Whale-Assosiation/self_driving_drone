import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { defineConfig, loadEnv } from 'vite'

// 두 페이지: / 소개 페이지, /console/ 관제 화면 (코드는 src/console)
// 관제 화면은 언제나 Rocky 백엔드에 붙어요. 주소는 .env.local에 적어요 (.env.example 참고)
// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  if (command === 'serve' && !env.BACKEND_URL && !env.VITE_API_BASE_URL) {
    console.warn('\n[주의] 백엔드 주소가 없어요. .env.local에 BACKEND_URL을 적어야 관제 화면이 서버에 붙어요.\n')
  }

  const url = env.VITE_API_BASE_URL
  if (command === 'build' && url) {
    const parsed = URL.parse(url)
    if (!parsed || !['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error('VITE_API_BASE_URL에는 HTTP 또는 HTTPS 주소를 입력하세요.')
    }
  }

  return {
    plugins: [react()],
    build: {
      rolldownOptions: {
        input: {
          landing: resolve(import.meta.dirname, 'index.html'),
          console: resolve(import.meta.dirname, 'console/index.html'),
        },
      },
    },
    // 개발 중에는 /api 요청을 백엔드로 넘겨요
    server: env.BACKEND_URL ? { proxy: { '/api': { target: env.BACKEND_URL, changeOrigin: true } } } : undefined,
  }
})
