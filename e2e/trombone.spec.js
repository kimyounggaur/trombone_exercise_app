import { test, expect } from '@playwright/test'
import { notes } from '../src/music/index.js'
import { ranges } from '../src/lesson.js'

const testErrors = new WeakMap()
test.beforeEach(async ({ page }) => {
  const issues = []
  testErrors.set(page, issues)
  page.on('pageerror', (err) => issues.push(err.message))
  await page.addInitScript(() => {
    window.played = []
    if (!window.AudioBufferSourceNode) return
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.played.push({
        rate: this.buffer.sampleRate,
        active: this.context.state === 'running',
        peak: this.buffer
          .getChannelData(0)
          .subarray(12000, 24000)
          .reduce((v, n) => Math.max(v, Math.abs(n)), 0),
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

test('모델, 음 재생, 빠른 단축키와 오프라인 학습', async ({ page, context }) => {
  await page.goto('/')
  await expect(page.locator('.stage.ready')).toBeVisible()
  await expect(page.locator('.pin b')).toHaveText('3번 포지션')
  await page.getByRole('button', { name: '소리 듣기', exact: true }).click()
  await page.waitForFunction(() => window.played.some((p) => p.active && p.rate === 48000 && p.peak > 0.02))
  for (const [i, { values }] of ranges.entries()) {
    for (const [idx, midi] of values.entries()) {
      const key = ['Control', 'Shift', 'Alt'][i] + '+Digit' + (idx + 1)
      await page.keyboard.press(key)
      await expect(page.locator('.pitch span')).toHaveText(notes.find((n) => n.midi === midi).pitch)
    }
  }
  await page.keyboard.press('Control+Digit2')
  await page.locator('.alt button').click()
  await expect(page.locator('.pin b')).toHaveText('4번 포지션')
  await expect(page.locator('.pin b')).toBeVisible()
  await page.getByTitle('확대', { exact: true }).click()
  await page.getByTitle('시점 초기화').click()
  await page.locator('.maximize').click()
  await expect(page.locator('.stage.expanded')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.locator('.views button').last().click()
  await expect(page.locator('.pin b')).toBeHidden()
  await page.locator('.views button').first().click()
  await page.locator('.browse').click()
  await page.locator('.octave button').nth(1).click()
  await expect(page.locator('.pin b')).toHaveText('L6번 포지션')
  await expect(page.locator('.pin b')).toBeVisible()
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('.stage.ready')).toBeVisible()
  await page.keyboard.press('Alt+Digit1')
  await expect(page.locator('.pitch span')).toHaveText('C♯4')
  await page.waitForFunction(() => window.played.length > 0)
})

test('터치로 포지션, 악보와 연주 요령을 탐색한다', async ({ browser }) => {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  const phone = await ctx.newPage()
  await phone.goto('http://127.0.0.1:4197/')
  await expect(phone.locator('.stage.ready')).toBeVisible()
  await phone.locator('.keys button').last().tap()
  await expect(phone.locator('.pitch span')).toHaveText('C5')
  await expect(phone.locator('.staff')).toHaveAttribute('aria-label', /C5/)
  await phone.locator('.tip').tap()
  await expect(phone.locator('dialog')).toContainText('제9배음')
  await phone.getByTitle('닫기').tap()
  await phone.locator('.positions button').nth(6).tap()
  await phone.locator('.pos-detail button').first().tap()
  await expect(phone.locator('.pitch span')).toHaveText('E2')
  await expect(phone.locator('.stage .pin b')).toHaveText('7번 포지션')
  await phone.locator('.views button').nth(1).tap()
  await phone.locator('.alt button').tap()
  await expect(phone.locator('.alt strong')).toHaveText('F관 L2번')
  await phone.locator('.actions button').last().tap()
  await expect(phone.locator('.stage.ready')).toBeVisible()
  await ctx.close()
})

test('3D 미지원 시 43음과 대체 포지션 및 운지 그림을 표시한다', async ({ page }) => {
  await fallback(page)
  await page.getByTitle('음소거').click()
  async function check(note, pos) {
    await expect(page.locator('.pitch span')).toHaveText(note.pitch)
    await expect(page.locator('.positions .mark')).toHaveText(pos.slice(-1))
    await expect(page.locator('.poster')).toHaveCSS(
      'background-image',
      new RegExp('whole-' + pos + '[.]webp')
    )
  }
  await page.locator('.browse').click()
  await expect(page.locator('.octave button')).toHaveCount(43)
  await page.locator('.octave button').first().click()
  for (const note of notes) {
    await check(note, note.position)
    if (note.alt) {
      await page.locator('.alt button').click()
      await check(note, note.alt)
    }
    await page.keyboard.press('ArrowRight')
  }
  expect(await page.evaluate(() => window.played)).toEqual([])
  await page.getByTitle('학습 설정').click()
  await page.getByRole('switch').last().click()
  await page.keyboard.press('Escape')
  await page.reload()
  await page.getByTitle('학습 설정').click()
  await expect(page.getByRole('switch').last()).toBeChecked()
  await page.keyboard.press('Alt+Digit3')
  await expect(page.locator('.pitch span')).toHaveText('C4')
})

test('음계 자동 연습, 일시 정지, 퀴즈 채점 및 복귀', async ({ page }) => {
  await fallback(page)
  await page.locator('nav button').nth(1).click()
  await page.locator('select').selectOption('1')
  await page.locator('.transport .primary').click()
  await expect(page.locator('.pitch span')).toHaveText('D4')
  await page.locator('.transport .primary').click()
  await expect(page.locator('.transport .primary')).toContainText('연습 시작')
  await page.locator('nav button').last().click()
  for (let i = 0; i < 5; i++) {
    const pitch = await page.locator('.pitch span').textContent()
    const place = notes.find((n) => n.pitch === pitch).position
    await page.keyboard.press('Digit' + place)
    await expect(page.locator('.feedback')).toContainText('정답')
    await page.locator('.actions .secondary').click()
  }
  await expect(page.locator('.results strong')).toHaveText('5 / 5')
  await page.locator('.quiz-progress .secondary').click()
  await expect(page.locator('.pitch span')).toHaveText('D4')
})

test('작은 휴대폰과 태블릿에서 가로 넘침이 없다', async ({ page }) => {
  await fallback(page)
  for (const width of [320, 360, 375, 390, 412, 480, 600, 620, 768, 820, 835, 920, 1024, 1280, 1536]) {
    await page.setViewportSize({ width, height: 844 })
    for (const index of [0, 1, 2]) {
      await page.locator('.ranges button').nth(index).click()
      const tooWide = await page.evaluate(() => {
        const nodes = document.querySelectorAll(
          'html,.top-bar,.current,.keys,.selection,.actions,.alt,.choose-head,.pitch-line'
        )
        return [...nodes]
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.className || el.nodeName)
      })
      expect(tooWide, width + 'px').toEqual([])
    }
  }
})
