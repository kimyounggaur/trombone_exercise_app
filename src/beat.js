// 박자: 재생 계획(score.js의 playPlan)을 소리판의 시계에 맞춰 흘린다.
// 0.025초마다 시계를 보고 곧 날 소리를 미리 맡긴다. 슬라이드와 글은 화면을 그릴 때마다 같은 시계를 읽어 따라간다.
// 화면 타이머로 음을 하나씩 내면 3D를 그리느라 바쁠 때마다 박이 밀린다. 여기서는 때를 모두 첫 음에서 세므로 밀림이 쌓이지 않는다.
import { GAP, gapOf, strokeAt } from './score.js'

export const START = 0.35 // 누른 뒤 첫 박까지의 틈(초)
export const AHEAD = 0.4 // 소리를 이만큼 앞까지 미리 맡긴다(초). 화면이 이보다 짧게 멎으면 소리는 밀리지 않는다
export const LEAVE = 0.02 // 소리가 그친 뒤 슬라이드가 떠나기까지(초)
export const LAND = 0.01 // 다음 음이 나기 이만큼 전에 도착한다(초)
const TICK = 25 // 시계를 보는 틈(ms)
const WAIT = 1000 // 소리판이 열리기를, 또는 다시 흐르기를 기다리는 가장 긴 때(ms)
const COOK = 6000 // 첫 음이 만들어지기를 기다리는 가장 긴 때(ms)
const pause = (ms) => new Promise((done) => setTimeout(done, ms))

/** n째 음에 때를 붙인다. time: 첫 박에서 센 초, sec: 길이(초), gap: 다음 음 전에 비우는 때, hold: 소리가 이어지는 때 */
export function strokeOf(plan, beat, n) {
  const q = strokeAt(plan, n)
  if (!q) return null
  const sec = q.dur * beat,
    gap = gapOf(q.note, q.next, sec, q.breath)
  return { ...q, time: q.at * beat, sec, gap, hold: sec - gap }
}
/** t(첫 박에서 센 초)에 슬라이드가 있을 곳: from에서 to로 u(0~1)만큼. q: 지금 음(strokeOf) */
export function slideAt(q, t) {
  const from = q.note.place,
    to = q.next?.place ?? from
  if (from === to) return { from, to, u: 1 }
  const move = Math.min(q.gap, GAP), // 숨 쉬는 틈이 길어도 옮기는 것은 다음 음 바로 앞이다
    left = q.time + q.sec - move + LEAVE,
    land = q.time + q.sec - LAND
  return { from, to, u: Math.min(1, Math.max(0, (t - left) / (land - left))) }
}

/** tones: 소리(tones.js) */
export function makeBeat(tones) {
  let run = null,
    turn = 0
  function end() {
    clearInterval(run.timer)
    cancelAnimationFrame(run.frame)
    run = null
    turn++
  }
  function stop() {
    turn++
    if (!run) return
    end()
    tones.hush()
  }
  const stroke = (r, n) => strokeOf(r.plan, r.beat, n)

  /**
   * plan: 재생 계획, beat: 한 박(초), count: 예비 박의 수, loud: 소리의 크기
   * onStart(소리가 나는가): 곧 시작한다, onNote(지금 음), onPlace(슬라이드 자리), onCount(몇째 예비 박, 끝나면 0), onLit(지금 음에서 몇째 박), onEnd(), onStuck(): 소리판이 멎었다
   */
  async function start(plan, options) {
    stop()
    const mine = turn,
      open = tones.wake()
    const r = (run = {
      plan,
      count: 0,
      loud: 1,
      ...options,
      click: 0,
      book: 0,
      show: -1,
      place: plan.list[0].note.place,
      lit: 0,
      said: 0,
      timer: 0,
      frame: 0,
      started: false,
    })
    if (open) {
      tones.prepare(plan.list.map((_, n) => stroke(r, n)))
      const from = performance.now()
      while (mine === turn && !tones.live && performance.now() - from < WAIT) await pause(20)
      while (mine === turn && tones.live && !tones.has(stroke(r, 0)) && performance.now() - from < COOK)
        await pause(20)
    }
    if (mine !== turn) return // 기다리는 사이에 멈추거나 다른 것을 시작했다
    r.sound = open && tones.live
    r.now = r.sound ? () => tones.time : () => performance.now() / 1000 // 소리판을 열 수 없으면 화면의 시계로 소리 없이 간다
    r.seen = r.now()
    r.seenAt = performance.now()
    r.t0 = r.seen + START + r.count * r.beat
    r.started = true
    r.timer = setInterval(book, TICK)
    r.onStart?.(r.sound)
    book()
    if (run === r) r.frame = requestAnimationFrame(look)
  }

  /** 소리: 곧 날 딱 소리와 음을 미리 맡긴다. 화면이 바빠도 소리는 맡긴 때에 난다. 이미 0.1초 넘게 늦은 음은 건너뛴다 */
  function book() {
    const r = run,
      now = r.now(),
      at = performance.now()
    if (now !== r.seen) {
      r.seen = now
      r.seenAt = at
    } else if (at - r.seenAt > WAIT) {
      // 전화가 오거나 해서 소리판이 멎은 때
      stop()
      r.onStuck()
      return
    }
    if (!r.sound) return
    for (; r.click < r.count; r.click++) {
      const t = r.t0 - (r.count - r.click) * r.beat
      if (t >= now + AHEAD) break
      tones.click(Math.max(t, now), r.click === 0)
    }
    for (; ; r.book++) {
      const q = stroke(r, r.book)
      if (!q || r.t0 + q.time >= now + AHEAD) break
      if (now - (r.t0 + q.time) > 0.1) continue
      if (!tones.has(q)) break // 아직 만드는 중이면 다음 번에 다시 본다
      tones.play(q, r.t0 + q.time, r.loud)
    }
  }

  /** 귀에 닿는 소리로 지금이 첫 박에서 몇 초인가 */
  const clock = (r) => r.now() - (r.sound ? tones.late : 0) - r.t0

  /** 화면: 음이 난 순간, 슬라이드가 반 넘게 간 순간, 지나간 박과 예비 박의 수를 알린다 */
  function look() {
    const r = run
    if (!r) return
    const t = clock(r)
    if (r.count) {
      const b = Math.floor(t / r.beat + 1e-6) + r.count + 1,
        said = b > 0 && b <= r.count ? b : 0
      if (said !== r.said) {
        r.said = said
        r.onCount(said)
      }
    }
    let moved = false
    while (stroke(r, r.show + 1) && t >= stroke(r, r.show + 1).time - 1e-6) {
      r.show++
      moved = true
    }
    if (moved) {
      r.lit = 0
      r.onNote(stroke(r, r.show))
      if (run !== r) return
    }
    if (!r.plan.cycle && t >= r.plan.beats * r.beat) {
      end()
      r.onEnd()
      return
    }
    const { from, to, u } = slide(),
      place = u < 0.5 ? from : to
    if (place !== r.place) {
      r.place = place
      r.onPlace(place)
    }
    if (r.show >= 0) {
      const lit = Math.floor((t - stroke(r, r.show).time) / r.beat + 1e-6) + 1
      if (lit !== r.lit) {
        r.lit = lit
        r.onLit(lit)
      }
    }
    r.frame = requestAnimationFrame(look)
  }

  /** 3D가 화면을 그릴 때마다 묻는다: 슬라이드를 어디에 둘까. 시작하기 전에는 첫 음의 자리에서 기다리고, 멈춰 있으면 null */
  function slide() {
    const r = run
    if (!r) return null
    if (!r.started) return { from: r.place, to: r.place, u: 1 }
    const t = clock(r)
    let n = Math.max(0, r.show)
    while (stroke(r, n + 1) && t >= stroke(r, n + 1).time) n++
    return slideAt(stroke(r, n), t)
  }
  return {
    start,
    stop,
    slide,
    get on() {
      return Boolean(run)
    },
  }
}
