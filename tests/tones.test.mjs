// 곡의 소리를 미리 만드는 길(music/index.js, synth.worker.js)을 본다: node --test tests/tones.test.mjs (설치할 것 없음)
import assert from 'node:assert/strict'
import test from 'node:test'
import { renderAhead } from '../src/music/index.js'

const near = (a, b, e) => Math.abs(a - b) <= e

test('소리: 워커가 없는 기기에서도 길이를 정한 음을 차례대로 만든다', async () => {
  const made = []
  await new Promise((done) =>
    renderAhead(
      [
        { key: 'a', midi: 55, sec: 0.3 },
        { key: 'b', midi: 51, sec: 0.5 },
      ],
      (key, audio) => made.push([key, audio]) === 2 && done()
    )
  )
  assert.deepEqual(
    made.map(([key]) => key),
    ['a', 'b']
  )
  const level = (audio, from, to) => {
    const part = audio.subarray(from * 48000, to * 48000)
    return Math.sqrt(part.reduce((sum, x) => sum + x * x, 0) / part.length)
  }
  for (const [[, audio], sec] of [
    [made[0], 0.3],
    [made[1], 0.5],
  ]) {
    assert.ok(near(audio.length / 48000, sec + 0.385, 0.001))
    assert.ok(level(audio, 0.1, sec) > 0.03, '소리가 남')
    assert.ok(level(audio, sec + 0.15, sec + 0.2) < level(audio, 0.1, sec) * 0.15, '그친 뒤에는 조용함')
  }
})

test('소리: 워커는 숫자를 받으면 전처럼 3초짜리를, 길이가 있으면 그 길이만큼 만든다', async () => {
  const out = []
  globalThis.self = { postMessage: (message) => out.push(message) }
  await import('../src/music/synth.worker.js')
  self.onmessage({ data: 60 })
  self.onmessage({ data: { key: '51|500', midi: 51, sec: 0.5 } })
  delete globalThis.self
  assert.deepEqual([out[0].key, out[0].midi, out[0].audio.length], [undefined, 60, 144000])
  assert.deepEqual([out[1].key, out[1].midi], ['51|500', 51])
  assert.ok(near(out[1].audio.length / 48000, 0.885, 0.001))
})

test('소리: 워커가 도중에 망가지면 만들던 음부터 이어서 만든다', async () => {
  let broken
  globalThis.Worker = class {
    constructor() {
      broken = this
    }
    postMessage(job) {
      this.job = job
    }
    terminate() {}
  }
  const music = await import('../src/music/index.js?broken')
  delete globalThis.Worker
  const keys = []
  await new Promise((done) => {
    music.renderAhead(
      [
        { key: 'a', midi: 55, sec: 0.2 },
        { key: 'b', midi: 51, sec: 0.2 },
      ],
      (key) => {
        keys.push(key)
        if (keys.length === 2) done()
      }
    )
    broken.onmessage({ data: { midi: 60, audio: new Float32Array(9) } }) // 먼저 맡긴 '소리 듣기'의 음이 끝남
    assert.equal(broken.job.key, 'a')
    broken.onerror()
  })
  assert.deepEqual(keys, ['a', 'b'])
})
