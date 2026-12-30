import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const url = new URL('../portable/트롬본-운지법.html', import.meta.url)
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const errors = []
try {
  await mkdir('portable', { recursive: true })
  const page = await browser.newPage({ offline: true, viewport: { width: 390, height: 844 } })
  page.on('request', (r) => {
    if (!r.url().startsWith('file:') && !r.url().startsWith('blob:') && !r.url().startsWith('data:'))
      errors.push(r.url())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    let start = AudioBufferSourceNode.prototype.start
    window.audible = false
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer.getChannelData(0).some((x) => x > 0.01)) window.audible = true
      return start.apply(this, args)
    }
  })
  await page.goto(url.href)
  await page.waitForSelector('.stage.ready .pin b')
  await page.evaluate(() => document.fonts.ready)
  const snap = async (file) => {
    await page.waitForTimeout(300)
    await page.screenshot({ path: 'portable/' + file + '.png', fullPage: true })
  }
  await snap('모바일')
  await page.locator('.maximize').click()
  await snap('큰화면')
  await page.locator('.maximize').click()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.waitForSelector('.stage.ready .pin b')
  await snap('PC')
  await page.keyboard.press('Shift+Digit3')
  await page.waitForFunction(() => window.audible)
  assert.equal(await page.locator('.pitch span').textContent(), 'E5')
  await page.keyboard.press('Control+Digit7')
  assert.equal(await page.locator('.pitch span').textContent(), 'B4')
  await page.keyboard.press('Alt+Digit3')
  assert.equal(await page.locator('.pitch span').textContent(), 'F♯4')
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null
  })
  await page.reload()
  await page.waitForSelector('.stage.fallback')
  await page.waitForFunction(() =>
    getComputedStyle(document.querySelector('.poster')).backgroundImage.includes('data:image/webp')
  )
  assert.deepEqual(errors, [])
  console.log('Portable HTML passed offline rendering, keyboard, sound and fallback checks.')
} finally {
  await browser.close()
}
