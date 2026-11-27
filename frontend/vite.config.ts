import { execSync } from 'node:child_process'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

function getBuildCommit(): string {
  // Khi build trong Docker không có thư mục .git, deploy/deploy.sh truyền mã commit qua BUILD_COMMIT
  const fromEnv = process.env.BUILD_COMMIT?.trim()
  if (fromEnv && fromEnv !== 'dev') return fromEnv.slice(0, 7)
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim()
  } catch {
    return 'dev'
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    __BUILD_COMMIT__: JSON.stringify(getBuildCommit()),
  },
})
