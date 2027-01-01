// 박자(beat.js), 소리(tones.js), 슬라이드의 때, 곡 연습의 차례(song-practice.js)를 화면 없이 돌려 본다: node --test tests/beat.test.mjs (설치할 것 없음)
// 시계는 손으로 흘리고, 소리판은 맡긴 때만 적고, 워커는 길이만 맞는 빈 소리를 준다. 소리를 듣거나 화면을 보는 검사는 아니다.
import assert from 'node:assert/strict'
import test from 'node:test'

/* 흉내 시계. busy(몇째)는 화면을 그리느라 멎는 때(ms), gap은 화면을 한 번 그리는 틈(ms) */
let T = 0,
  ids = 0,
  jobs = [],
  turns = 0,
  busy = () => 0,
  gap = 1000 / 60
const add = (f, ms, every = 0, draw = false) => {
  jobs.push({ id: ++ids, at: T + (ms || 0), f, every, draw })
  return ids
}
const del = (id) => {
  jobs = jobs.filter((j) => j.id !== id)
}
const settle = async () => {
  for (let i = 0; i < 12; i++) await null
}
async function flow(ms) {
  const end = T + ms
  await settle()
  for (;;) {
    const j = jobs.sort((a, b) => a.at - b.at || a.id - b.id)[0]
    if (!j || j.at > end) break
    T = Math.max(T, j.at)
    if (j.every) j.at = T + j.every
    else del(j.id)
    j.f(T)
    if (j.draw) T += busy(turns++)
    await settle()
  }
  T = Math.max(T, end)
}
const real = { setTimeout, setInterval, clearTimeout, clearInterval, now: performance.now }

/* 흉내 소리판과 워커. cook은 소리 1초를 만드는 데 걸리는 때(초) */
let log = [],
  stuck = false,
  frozen = 0,
  alive = true,
  cook = 0.02
const param = (value) => {
  const p = { value, set: [], cancelScheduledValues() {} }
  for (const k of [
    'setValueAtTime',
    'linearRampToValueAtTime',
    'exponentialRampToValueAtTime',
    'setTargetAtTime',
  ])
    p[k] = (v, t) => {
      assert.ok(Number.isFinite(v) && t >= 0, k)
      p.set.push([v, t])
    }
  return p
}
class Board {
  outputLatency = 0.03
  destination = {}
  get state() {
    return alive ? 'running' : 'suspended'
  }
  get currentTime() {
    return stuck ? frozen : T / 1000
  }
  async resume() {}
  #node(extra) {
    return { connect: (to) => to, disconnect() {}, ...extra }
  }
  createGain() {
    return this.#node({ gain: param(1) })
  }
  createDynamicsCompressor() {
    return this.#node(
      Object.fromEntries(['threshold', 'knee', 'ratio', 'attack', 'release'].map((k) => [k, {}]))
    )
  }
  createBuffer(_, length) {
    return { length, duration: length / 48000, getChannelData: () => ({ set() {} }) }
  }
  #source(kind) {
    const s = this.#node({
      kind,
      frequency: {},
      stops: [],
      start: (t, skip = 0) => {
        assert.ok(t >= this.currentTime - 1e-9, '지난 때에 맡김')
        Object.assign(s, { t, skip })
        log.push(s)
      },
      stop: (t) => s.stops.push(t),
    })
    return s
  }
  createBufferSource() {
    return this.#source('note')
  }
  createOscillator() {
    return this.#source('click')
  }
}
globalThis.AudioContext = Board
let maker = add
globalThis.Worker = class {
  postMessage(data) {
    const seconds = data.key ? data.sec + 0.385 : 3
    const answer = { key: data.key, midi: data.midi ?? data, audio: new Float32Array(seconds * 48000) }
    maker(() => this.onmessage({ data: answer }), seconds * cook * 1000)
  }
}
const { SONGS } = await import('../src/songs.js')
const { SPEEDS, GUIDE, readSong, hardSpots, playPlan, strokeAt, secondsPerBeat } =
  await import('../src/score.js')
const { makeTones, EARLY } = await import('../src/tones.js')
const { makeBeat, slideAt, strokeOf } = await import('../src/beat.js')
const { makePractice } = await import('../src/song-practice.js')
const { playNote, stopNote } = await import('../src/music/index.js')

const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e
const songs = SONGS.map((s) => ({ ...s, read: readSong(s) }))
/** 시계를 바꿔 끼우고 검사한 뒤 되돌린다 */
const timed = (name, run) =>
  test(name, async () => {
    Object.assign(globalThis, {
      setTimeout: add,
      setInterval: (f, ms) => add(f, ms, ms),
      clearTimeout: del,
      clearInterval: del,
      requestAnimationFrame: (f) => add(f, gap, 0, true),
      cancelAnimationFrame: del,
    })
    Object.defineProperty(performance, 'now', { value: () => T, configurable: true, writable: true })
    busy = () => 0
    gap = 1000 / 60
    alive = true
    cook = 0.02
    log = []
    try {
      await run()
    } finally {
      await flow(5000) // 만들던 소리를 마저 받는다
      const { now, ...timers } = real
      Object.assign(globalThis, timers)
      Object.defineProperty(performance, 'now', { value: now, configurable: true, writable: true })
    }
  })
/** 계획을 돌려 음이 난 순간, 예비 박, 슬라이드의 자리, 끝을 적는다 */
async function play(plan, options, ms = 1e9, beat = makeBeat(makeTones())) {
  const got = { notes: [], places: [], counts: [], lits: [], slides: [], end: false, stuck: false, beat }
  log = []
  beat.start(plan, {
    ...options,
    onNote: (q) => got.notes.push([q, T]),
    onPlace: (p) => got.places.push([p, T]),
    onCount: (n) => got.counts.push(n),
    onLit: (n) => got.lits.push(n),
    onEnd: () => (got.end = true),
    onStuck: () => (got.stuck = true),
  })
  const watch = () => {
    const s = beat.slide()
    if (!s) return
    got.slides.push([T, s])
    requestAnimationFrame(watch)
  }
  watch()
  for (let t = 0; t < ms && (beat.on || !t); t += 50) await flow(50)
  got.tones = log.filter((s) => s.kind === 'note')
  got.clicks = log.filter((s) => s.kind === 'click')
  return got
}

timed('소리: 모든 음이 박에 정확히 맡겨지고, 화면이 바빠도 밀리지 않는다', async () => {
  for (const s of songs)
    for (const v of SPEEDS)
      for (const f of [() => 0, (k) => [20, 90, 140, 30, 160][k % 5]]) {
        busy = f
        const beat = secondsPerBeat(s.bpm, v),
          plan = playPlan(s.read, { beat }),
          r = await play(plan, { beat, count: s.beats, loud: GUIDE }),
          where = `${s.title} ${v * 100}%`
        assert.ok(r.end, where + ': 끝나지 않음')
        assert.equal(r.tones.length, plan.list.length, where + ': 음의 수')
        const t0 = r.tones[0].t + EARLY
        r.tones.forEach((h, k) => {
          assert.ok(near(h.t + EARLY, t0 + plan.list[k].at * beat), `${where}: ${k + 1}째 음이 박에서 어긋남`)
          assert.equal(h.skip, 0)
        })
        assert.equal(r.clicks.length, s.beats)
        r.clicks.forEach((c, k) => assert.ok(near(c.t, t0 - (s.beats - k) * beat), where + ': 딱 소리'))
        assert.deepEqual(r.counts, [...[1, 2, 3, 4].slice(0, s.beats), 0], where + ': 예비 박의 수')
        assert.deepEqual(
          r.notes.map(([q]) => q.index),
          plan.list.map((q) => q.index),
          where + ': 알리는 차례'
        )
      }
})

timed('슬라이드: 소리가 그친 뒤에 떠나, 다음 음이 날 때는 이미 도착해 있다', async () => {
  for (const s of songs)
    for (const v of SPEEDS) {
      const beat = secondsPerBeat(s.bpm, v),
        plan = playPlan(s.read, { beat }),
        r = await play(plan, { beat }),
        t0 = r.tones[0].t + EARLY + 0.03 // 귀에 닿는 때
      plan.list.forEach((q, k) => {
        const next = plan.list[k + 1]
        if (!next) return
        const from = t0 + q.at * beat,
          to = t0 + next.at * beat,
          k1 = strokeOf(plan, beat, k),
          where = `${s.title} ${v * 100}% ${k + 1}째 음`
        const seen = r.slides
          .filter(([t]) => t / 1000 >= from && t / 1000 < to + 0.017)
          .map(([t, x]) => [t / 1000, x])
        for (const [t, x] of seen) {
          if (x.u === 0) continue
          if (t >= to)
            assert.ok(x.from === next.note.place || x.u === 1, where + ': 음이 났는데 아직 가는 중')
          else if (x.from !== x.to) assert.ok(t > from + k1.hold, where + ': 소리가 나는데 떠남')
        }
        const last = seen.filter(([t]) => t < to).at(-1)?.[1]
        if (last && q.note.place !== next.note.place && k1.gap > 0.1)
          assert.ok(last.u > 0.5, where + ': 늦음')
      })
      const [, last] = r.slides.at(-1)
      assert.equal(last.to, plan.list.at(-1).note.place)
    }
})

test('슬라이드: 틈의 끝 0.01초 전에 도착하고, 숨을 쉴 때도 다음 음 바로 앞에서 옮긴다', () => {
  const plan = playPlan(songs[0].read, { beat: 1.2 }),
    q = strokeOf(plan, 1.2, 0),
    breath = strokeOf(plan, 1.2, 3)
  assert.deepEqual([slideAt(q, 0).u, slideAt(q, 1.2 - 0.2).u, slideAt(q, 1.2 - 0.01).u], [0, 0, 1])
  assert.ok(near(slideAt(q, 1.2 - 0.105).u, 0.5))
  assert.ok(breath.breath && breath.gap === 0.35)
  assert.equal(slideAt(breath, breath.time + 1.2 - 0.2).u, 0)
  assert.deepEqual(slideAt(strokeOf(plan, 1.2, 4), 5), { from: '4', to: '4', u: 1 }, '같은 음은 그대로')
})

timed('되풀이: 스무 바퀴를 돌아도 박이 같고, 줄 끝에서 처음 자리로 돌아온다', async () => {
  const s = songs[0],
    beat = secondsPerBeat(s.bpm, 1)
  busy = (k) => (k % 7 ? 5 : 90)
  for (const plan of [
    playPlan(s.read, { index: 3, loop: true, beat }),
    playPlan(s.read, { spot: hardSpots(s.read)[0], beat }),
  ]) {
    const r = await play(plan, { beat }, plan.beats * beat * 20000)
    assert.ok(r.beat.on && !r.end && r.tones.length >= plan.list.length * 19)
    r.tones.forEach((h, k) => assert.ok(near(h.t, r.tones[0].t + strokeAt(plan, k).at * beat, 1e-5)))
    r.beat.stop()
    assert.equal(r.beat.slide(), null)
  }
})

timed('긴 음: 지나간 박을 하나씩 알린다', async () => {
  const r = await play(playPlan(songs[0].read, { index: 23, beat: 0.6 }), { beat: 0.6 })
  assert.deepEqual(r.lits, [1, 1, 2, 3, 4])
})

timed('화면이 0.8초 멎었다 풀려도 그 뒤의 음은 제 박에 난다', async () => {
  const s = songs[2],
    beat = secondsPerBeat(s.bpm, 1),
    plan = playPlan(s.read, { beat })
  // 멎는 때를 조금씩 바꿔 가며 네 번 본다
  for (const when of [300, 312, 324, 336]) {
    let k = 0
    busy = () => (++k === when ? 800 : 0)
    const r = await play(plan, { beat }),
      grid = plan.list.map((q) => r.tones[0].t + q.at * beat)
    assert.ok(r.end && r.tones.length >= plan.list.length - 2, '건너뛴 음이 둘보다 많음')
    for (const h of r.tones) assert.ok(grid.some((g) => near(h.t - h.skip, g)) && h.skip < 0.13)
  }
})

timed('느린 기기: 첫 음이 만들어질 때까지 기다렸다 시작하고, 늦게 된 음은 지난 만큼 건너뛴다', async () => {
  cook = 0.7 // 1초 분량을 만드는 데 0.7초
  const s = songs[0],
    beat = secondsPerBeat(s.bpm, 0.5),
    plan = playPlan(s.read, { beat }),
    from = T / 1000,
    r = await play(plan, { beat })
  assert.ok(r.end && r.tones[0].t - from > 0.8 && r.tones[0].skip === 0)
  assert.ok(r.tones.length >= plan.list.length - 1)
  for (const h of r.tones) assert.ok(h.skip < 0.15)
})

timed('멈춤: 미리 맡긴 소리까지 0.1초 안에 멎고, 더 맡기지 않는다', async () => {
  const s = songs[2],
    beat = secondsPerBeat(s.bpm, 1),
    plan = playPlan(s.read, { beat }),
    one = makeBeat(makeTones())
  for (let ms = 100; ms < 3000; ms += 85) {
    await play(plan, { beat, count: 2 }, ms, one)
    const n = log.length,
      now = T / 1000
    one.stop()
    await flow(2000)
    assert.equal(log.length, n)
    for (const h of log) assert.ok(h.stops.at(-1) <= now + 0.08 + 1e-9 || h.t + 3 < now, '멎지 않은 소리')
  }
})

timed('소리판이 도중에 멎으면 1초 뒤에 알리고 멈춘다', async () => {
  const plan = playPlan(songs[0].read, { beat: 0.6 }),
    one = makeBeat(makeTones())
  assert.ok(!(await play(plan, { beat: 0.6 }, 2000, one)).stuck)
  frozen = T / 1000
  stuck = true
  const r = await play(plan, { beat: 0.6 }, 3000, one)
  stuck = false
  assert.ok(r.stuck && !one.on)
})

timed('소리판이 열리지 않으면 화면의 시계로 소리 없이 끝까지 간다', async () => {
  alive = false
  const s = songs[0],
    r = await play(playPlan(s.read, { beat: 0.6 }), { beat: 0.6 })
  assert.ok(r.end && r.notes.length === 25 && log.length === 0)
  r.notes.forEach(([, t], k) =>
    assert.ok(Math.abs((t - r.notes[0][1]) / 1000 - s.read.notes[k].beat * 0.6) < 0.03)
  )
})

timed('차례: 네 걸음을 오가고, 끝나면 알리고, 떠나면 멈춘다', async () => {
  const p = makePractice()
  let told = 0
  p.subscribe(() => told++)
  p.enter()
  assert.deepEqual([p.get().title, p.get().run, p.get().place, p.get().speed], ['비행기', false, '4', 0.7])
  assert.match(p.get().text, /^원곡: .* 미♭장조예요\.$/)
  p.play()
  await flow(1500)
  assert.ok(p.get().run && told > 2 && p.slide())
  await flow(30000)
  assert.deepEqual([p.get().run, p.get().text, p.get().at], [false, '끝까지 들었어요.', 24])
  // 한 음씩: 슬라이드가 옮겨 간 뒤에 소리가 난다
  p.go(1, 0)
  await flow(500)
  log = []
  const from = T / 1000
  p.turn(1)
  await flow(1500)
  assert.deepEqual([p.get().note.name, p.get().at, log.length], ['파', 1, 1])
  assert.ok(near(log[0].t - from, 0.57 + 0.03 - EARLY, 0.002))
  // 어려운 곳, 따라 연주
  p.open(3)
  p.go(2)
  assert.deepEqual([p.get().spots.length, p.get().note.name, p.get().next.name], [2, '솔', '파'])
  p.choose(1)
  assert.deepEqual([p.get().note.name, p.get().next.name, p.get().place], ['시♭', '도', '1'])
  p.open(4)
  p.go(3)
  assert.match(p.get().text, /^예비 박 3번 뒤에/)
  p.play()
  await flow(200000)
  assert.equal(p.get().text, '끝까지 했어요. 다음에는 70%로 해 보세요.')
  p.play()
  await flow(6000)
  p.leave()
  log = []
  await flow(5000)
  assert.equal(log.length, 0)
  // 소리가 안 날 때는 까닭을 3초 동안 먼저 알린다
  p.settings({ muted: true })
  p.go(0, 0)
  p.play()
  await flow(1500)
  assert.match(p.get().text, /^지금은 음소거예요/)
  await flow(3000)
  assert.match(p.get().text, /^(숨 쉬고 )?다음/)
  p.settings({ muted: false })
  // 모션 줄이기: 미끄러지지 않고 바로 바뀐다
  p.settings({ reduced: true })
  p.go(0, 0)
  p.play()
  for (let i = 0; i < 300; i++) {
    await flow(17)
    assert.ok([0, 1].includes(p.slide().u))
  }
  p.leave()
})

timed('원래의 소리 듣기는 그대로다: 누르면 한 음이 정한 길이만큼 난다', async () => {
  await flow(3000)
  const from = T / 1000
  assert.equal(playNote(60, 1.6), 1.6)
  await flow(100)
  assert.equal(log.length, 1)
  assert.ok(near(log[0].t, from + 0.011) && near(log[0].stops[0], from + 1.611))
  assert.equal(playNote(51), 1.6, '미리 만들지 않은 음')
  await flow(200)
  assert.equal(log.length, 2)
  stopNote()
})
