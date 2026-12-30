// Render the supplied 3D poses into transparent fallback frames with Chromium.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { writeFile, mkdir } from 'node:fs/promises'
import { distances } from '../src/lesson.js'
const server = await createServer({ server: { port: 5187, host: '127.0.0.1' } })
await server.listen()
let browser
try {
  browser = await chromium.launch({
    channel: process.env.PW_CHANNEL || 'chrome',
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  })
  const page = await browser.newPage({ viewport: { width: 1200, height: 720 } })
  await page.route('**/poster-render', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<canvas style="width:1200px;height:720px"></canvas>' })
  )
  await page.goto(server.resolvedUrls.local[0] + 'poster-render')
  await mkdir('public/model', { recursive: true })
  await page.evaluate(async () => {
    // A single frame is read back for each position.
    const { mountScene } = await import('/src/scene.js')
    const canvas = document.querySelector('canvas')
    canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true })
    const scene = await mountScene(canvas, null, '1', console.error)
    scene.settings(1, true)
    window.renderFrame = async (place) => {
      scene.change(place)
      await new Promise(requestAnimationFrame)
      return canvas.toDataURL('image/webp', 0.95).split(',')[1]
    }
  })
  const renders = new Map()
  for (const place of Object.keys(distances)) {
    renders.set(place, await page.evaluate((place) => window.renderFrame(place), place))
  }
  for (const [place, data] of renders)
    await writeFile('public/model/whole-' + place + '.webp', Buffer.from(data, 'base64'))
} finally {
  await browser?.close()
  await server.close()
}
