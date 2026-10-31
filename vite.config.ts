import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// 프론트는 백엔드와 따로 배포하고 https로 백엔드를 부른다.
// 빌드할 때 주소가 박히므로, 잘못된 주소로 배포되기 전에 빌드에서 멈춘다.
function checkBuildEnv(env: Record<string, string>) {
  if (env.VITE_API_MODE !== 'http') {
    console.warn('\n[주의] VITE_API_MODE=http가 아니라서 모의 모드로 빌드합니다. 배포용이면 .env.production을 확인하세요.\n')
    return
  }
  const url = env.VITE_API_BASE_URL ?? ''
  // https 페이지에서 http 백엔드를 부르면 브라우저가 막는다 (mixed content). 내 컴퓨터에서 확인할 때만 http를 허용한다
  if (!/^https:\/\/[^/]+/.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(url)) {
    throw new Error(`VITE_API_BASE_URL은 https:// 로 시작하는 백엔드 주소여야 합니다 (지금: "${url}")`)
  }
}

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  if (command === 'build') checkBuildEnv(env)
  // 개발 중에는 /api 요청을 백엔드로 넘겨 CORS 설정 없이 붙여 볼 수 있다
  const backend = env.BACKEND_URL
  return {
    plugins: [react()],
    server: backend ? { proxy: { '/api': { target: backend, changeOrigin: true } } } : undefined,
  }
})
