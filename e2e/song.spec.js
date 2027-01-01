import { test, expect } from '@playwright/test'

const testErrors = new WeakMap()
test.beforeEach(async ({ page }) => {
  const issues = []
  testErrors.set(page, issues)
  page.on('pageerror', (err) => issues.push(err.message))
  await page.addInitScript(() => {
    window.played = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.played.push({
        active: this.context.state === 'running',
        peak: this.buffer.getChannelData(0).reduce((v, n) => Math.max(v, Math.abs(n)), 0),
      })
      return start.apply(this, args)
    }
  })
})
test.afterEach(({ page }) => {
  expect(testErrors.get(page)).toEqual([])
})
async function fallback(page) {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type === 'webgl2' ? null : getContext.call(this, type, ...rest)
    }
  })
  await page.goto('/')
  await expect(page.locator('.stage.fallback')).toBeVisible()
}
const openSongs = (page) => page.getByRole('button', { name: '곡 연습', exact: true }).click()
const count = (page) => page.evaluate(() => window.played.length)

test('곡 연습을 열고 들으면 소리가 나고 지금 칸이 옮겨 간다', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.stage.ready')).toBeVisible()
  await openSongs(page)
  await expect(page.locator('.song-pick b')).toHaveText('비행기')
  await expect(page.locator('.pin b')).toHaveText('4번 포지션')
  expect(await count(page)).toBe(0)
  const now = page.locator('.song-strip .now')
  await expect(now).toHaveAttribute('aria-label', /^솔 G3, 4번/)
  await page.locator('.song-acts .primary').click()
  await expect(page.locator('.song-acts .primary')).toHaveText('멈추기')
  await expect(now).toHaveAttribute('aria-label', /^미♭ E♭3, 3번/)
  await page.waitForFunction(() => window.played.some((p) => p.active && p.peak > 0.02))
  await page.keyboard.press('Escape')
  await expect(page.locator('.song-acts .primary')).toHaveText('듣기')
})

test('3D 미지원 시에도 재생되고 자리마다 그림이 바뀐다', async ({ page }) => {
  await fallback(page)
  await openSongs(page)
  await page.locator('.song-acts .primary').click()
  for (const place of [1, 3, 4])
    await expect(page.locator('.poster')).toHaveCSS(
      'background-image',
      new RegExp('whole-' + place + '[.]webp')
    )
  await expect(page.locator('.song-acts .primary')).toHaveText('멈추기')
})

test('다섯 곡 모두 어느 너비에서도 옆으로 넘치지 않는다', async ({ page }) => {
  await fallback(page)
  await openSongs(page)
  for (const width of [320, 360, 390, 470, 471, 768, 820, 821, 900, 980, 981, 1024, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    for (let song = 0; song < 5; song++) {
      await page.locator('.song-pick select').selectOption(String(song))
      for (let line = 1; ; line++) {
        const tooWide = await page.evaluate(() => {
          const wide = [
            ...document.querySelectorAll(
              'html,.top-bar,nav button,.song-now,.song-now .pitch-line,.song-panel,.song-top,.song-walks button,.song-acts button'
            ),
          ].filter((el) => el.scrollWidth > el.clientWidth + 1)
          const range = document.createRange()
          const spilled = [...document.querySelectorAll('.song-strip strong,.song-strip span')].filter(
            (el) => {
              range.selectNodeContents(el)
              const text = range.getBoundingClientRect(),
                cell = el.parentNode.getBoundingClientRect()
              return text.left < cell.left - 1 || text.right > cell.right + 1
            }
          )
          return [...wide, ...spilled].map((el) => el.className || el.textContent)
        })
        expect(tooWide, `${width}px ${song + 1}번 곡 ${line}줄`).toEqual([])
        const next = page.locator('.song-lines button').last()
        if (await next.isDisabled()) break
        await next.click()
      }
    }
  }
})

test('재생 중에 운지 학습으로 가면 소리가 멎고 전에 고른 음이 그대로 있다', async ({ page }) => {
  await fallback(page)
  await page.keyboard.press('Control+Digit5')
  await expect(page.locator('.pitch span')).toHaveText('G4')
  await openSongs(page)
  const before = await count(page)
  await page.locator('.song-acts .primary').click()
  await expect.poll(() => count(page)).toBeGreaterThan(before + 1)
  await page.getByRole('button', { name: '운지 학습', exact: true }).click()
  const after = await count(page)
  await page.waitForTimeout(1500)
  expect(await count(page)).toBe(after)
  await expect(page.locator('.pitch span')).toHaveText('G4')
})
