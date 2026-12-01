/**
 * Demo build: the same UI with an in-browser store instead of Firebase, as a
 * single self-contained HTML file (dist-demo/index.html). No sign-in, no sync.
 *   npm run build:demo
 */
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

const src = (p: string) => resolve(__dirname, 'src', p)
const swaps: Record<string, string> = {
  [src('lib/db.ts')]: src('demo/db.ts'),
  [src('lib/session.ts')]: src('demo/session.ts'),
  [src('hooks/useAuth.ts')]: src('demo/useAuth.ts'),
  [src('hooks/useFirestore.ts')]: src('demo/useFirestore.ts'),
  [src('lib/server.ts')]: src('demo/server.ts'),
  [src('lib/push.ts')]: src('demo/push.ts'),
}

function demoBackend(): Plugin {
  return {
    name: 'demo-backend',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (source === 'virtual:pwa-register') return src('demo/pwa-register.ts')
      if (!importer || importer.includes('/src/demo/')) return null
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true })
      return resolved && swaps[resolved.id] ? swaps[resolved.id] : null
    },
  }
}

export default defineConfig({
  plugins: [demoBackend(), react(), viteSingleFile()],
  build: { outDir: 'dist-demo' },
})
