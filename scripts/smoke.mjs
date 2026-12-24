/**
 * Drives the built app in a real browser. Needs "npm run build" first and an
 * installed Chrome or Edge. It never contacts a real AI service.
 *
 *   npm run smoke                     checks only
 *   npm run smoke -- --screenshot     also refreshes docs/screenshot.png
 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const root = fileURLToPath(new URL('..', import.meta.url))
const cleanups = []

async function startApp(env) {
  const child = spawn(process.execPath, ['server/index.ts'], {
    cwd: root,
    // Blank values win over .env, so a real key is never used here.
    env: { ...process.env, PORT: '0', GEMINI_API_KEY: '', AI_BASE_URL: '', AI_API_KEY: '', ...env },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  cleanups.push(() => child.kill())
  return new Promise((resolve, reject) => {
    child.stdout.on('data', (chunk) => {
      const url = /http:\/\/127\.0\.0\.1:\d+/.exec(String(chunk))?.[0]
      if (url) resolve(url)
    })
    child.on('exit', (code) => reject(new Error(`The app stopped early (exit code ${code}).`)))
  })
}

async function launchBrowser() {
  for (const channel of ['chrome', 'msedge']) {
    try {
      return await chromium.launch({ channel })
    } catch {
      // Try the next browser.
    }
  }
  throw new Error('Chrome or Edge is needed to run this check.')
}

async function openPage(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 })
  page.problems = []
  page.on('pageerror', (error) => page.problems.push(error.message))
  page.on('console', (message) => {
    // Chrome logs every failed request. The missing-key reply below is expected.
    if (message.type() === 'error' && !message.text().includes('401')) page.problems.push(message.text())
  })
  page.on('request', (request) => {
    if (!request.url().startsWith(url) && !request.url().startsWith('data:')) {
      page.problems.push(`Request to another host: ${request.url()}`)
    }
  })
  await page.goto(url)
  return page
}

async function drag(page, from, to) {
  const box = await page.locator('canvas').boundingBox()
  await page.mouse.move(box.x + from[0], box.y + from[1])
  await page.mouse.down()
  await page.mouse.move(box.x + to[0], box.y + to[1], { steps: 10 })
  await page.mouse.up()
}

const button = (page, name) => page.getByRole('button', { name, exact: true })

try {
  const browser = await launchBrowser()
  cleanups.push(() => browser.close())

  // 1. No key: samples work and are labelled, own drawings ask for a key.
  const demo = await openPage(browser, await startApp({}))
  await demo.getByText('Demo mode: no AI key').waitFor()
  assert(await button(demo, 'Explain for AI').isDisabled())
  for (const name of ['Web service', 'Shop page', 'Login flow']) {
    await button(demo, name).click()
    await button(demo, 'Explain for AI').click()
    await demo.getByText('No AI was called').waitFor()
  }
  await button(demo, 'Show reasoning').click()
  await demo.getByText('## Connections').waitFor()
  if (process.argv.includes('--screenshot')) {
    await demo.waitForTimeout(700)
    await demo.screenshot({ path: `${root}/docs/screenshot.png` })
  }
  await drag(demo, [60, 40], [200, 60])
  await button(demo, 'Explain for AI').click()
  await demo.getByRole('dialog').waitFor()
  await demo.keyboard.press('Escape')
  await demo.getByRole('dialog').waitFor({ state: 'detached' })
  await button(demo, 'Clear').click()
  assert(await button(demo, 'Explain for AI').isDisabled())
  assert.deepEqual(demo.problems, [])
  console.log('ok  demo mode')

  // 2. A stand-in AI service: the drawing arrives as an image, the reply is shown.
  let received = ''
  const fake = createServer(async (req, res) => {
    let raw = ''
    for await (const chunk of req) raw += chunk
    received = JSON.parse(raw).messages[0].content[1].image_url.url
    const content = JSON.stringify({ intent: 'Stand-in reply', reasoning: 'Stand-in reasoning' })
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ choices: [{ message: { content } }] }))
  })
  await new Promise((resolve) => fake.listen(0, '127.0.0.1', resolve))
  cleanups.push(() => fake.close())

  const live = await openPage(
    browser,
    await startApp({ AI_BASE_URL: `http://127.0.0.1:${fake.address().port}/v1`, AI_MODEL: 'stand-in' }),
  )
  await live.getByText('Live: stand-in').waitFor()
  await drag(live, [100, 100], [300, 100])
  await button(live, 'Eraser').click()
  await drag(live, [200, 60], [200, 140])
  await button(live, 'Explain for AI').click()
  await live.getByText('Stand-in reply').waitFor()
  assert.equal(await live.getByText('No AI was called').count(), 0)

  // The exported image must show ink where we drew and white where we erased.
  const pixels = await live.evaluate(async (source) => {
    const image = new Image()
    image.src = source
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0)
    return [120, 200].map((x) => [...ctx.getImageData(x, 100, 1, 1).data])
  }, received)
  assert.deepEqual(pixels, [[19, 35, 41, 255], [255, 255, 255, 255]])
  assert.deepEqual(live.problems, [])
  console.log('ok  live mode, against a stand-in service')
} finally {
  for (const cleanup of cleanups.reverse()) await cleanup()
}
