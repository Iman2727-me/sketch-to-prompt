import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vitest/config'
import { createAnalyser } from './server/analyse.ts'
import { loadConfig, type ServerConfig } from './server/config.ts'
import { createApiHandler } from './server/handler.ts'

/** Mounts the same API handler that `npm start` uses on the dev server. */
function api(config: ServerConfig): Plugin {
  return {
    name: 'sketch-api',
    configureServer(server) {
      const handle = createApiHandler({ config, analyse: createAnalyser(config) })
      server.middlewares.use((req, res, next) => {
        handle(req, res).then((handled) => {
          if (!handled) next()
        }, next)
      })
    },
  }
}

export default defineConfig(() => {
  const config = loadConfig()
  return {
    plugins: [react(), api(config)],
    // Loopback only. `npm run dev:lan` is the deliberate way to open it up.
    server: { host: '127.0.0.1', port: config.port, strictPort: true },
    test: { include: ['tests/**/*.test.ts'] },
  }
})
