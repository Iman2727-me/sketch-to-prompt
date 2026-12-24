import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { networkInterfaces } from 'node:os'
import { resolve } from 'node:path'
import { createAnalyser } from './analyse.ts'
import { loadConfig } from './config.ts'
import { createApiHandler } from './handler.ts'
import { serveStatic } from './static.ts'

const root = resolve(import.meta.dirname, '..')
const dist = resolve(root, 'dist')
const lan = process.argv.includes('--lan')

if (!existsSync(resolve(dist, 'index.html'))) {
  console.error('No build found. Run "npm run build" first.')
  process.exit(1)
}

const config = loadConfig(resolve(root, '.env'))
const hasAi = config.provider === 'compatible' || config.apiKey !== ''
const handleApi = createApiHandler({ config, analyse: createAnalyser(config) })

const server = createServer((req, res) => {
  void (async () => {
    if (!(await handleApi(req, res))) await serveStatic(dist, req, res)
  })()
})

server.on('error', (error: NodeJS.ErrnoException) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? `Port ${config.port} is already in use. Set PORT to a free one.`
      : `Could not start the server: ${error.message}`,
  )
  process.exit(1)
})

server.listen(config.port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  const { port } = server.address() as AddressInfo
  console.log(`Sketch to Prompt: http://127.0.0.1:${port}`)
  console.log(
    hasAi
      ? `Live analysis is on (${config.model}).`
      : 'No AI key set: samples work, your own drawings need a key added in the app.',
  )
  if (!lan) return
  for (const address of Object.values(networkInterfaces()).flat()) {
    if (address?.family === 'IPv4' && !address.internal) {
      console.log(`On your network:  http://${address.address}:${port}`)
    }
  }
  console.log('Anyone on this network can open the app. Traffic is not encrypted.')
  if (hasAi && config.shareKeyOnLan) {
    console.log('SHARE_KEY_ON_LAN is on: they can also use your AI access.')
  }
})
