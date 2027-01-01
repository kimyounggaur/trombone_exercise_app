// 곡의 소리: 앱의 트롬본 합성음을 음의 길이에 맞춰 미리 만들어 두고, 소리판의 시계로 정한 때에 낸다.
// 앱의 playNote()는 누른 순간에 많아야 3초짜리 한 음만 낼 수 있어서 곡에는 쓰지 않는다. 소리판, 음량, 워커는 함께 쓴다.
import { openBoard, renderAhead } from './music/index.js'

export const EARLY = 0.02 // 소리가 자라는 데 걸리는 때(초). 이만큼 먼저 시작해야 귀에 박과 맞는다
const KEEP = 150 // 만들어 둔 소리를 이만큼(초)까지 기억한다

export const toneKey = (q) => q.note.midi + '|' + Math.round(q.hold * 1000)

export function makeTones() {
  const made = new Map(), // 열쇠 → 소리(Float32Array, 한 번 낸 뒤에는 AudioBuffer)
    playing = new Set()
  let board = null,
    wanted = new Set()

  function store(key, audio) {
    made.set(key, audio)
    let total = 0
    for (const sound of made.values()) total += sound.length / 48000
    for (const old of [...made.keys()]) {
      if (total <= KEEP) break
      if (wanted.has(old)) continue
      total -= made.get(old).length / 48000
      made.delete(old)
    }
  }
  function track(source, gain, start) {
    const voice = { source, gain, start }
    playing.add(voice)
    source.onended = () => {
      playing.delete(voice)
      source.disconnect()
      gain.disconnect()
    }
  }
  return {
    /** 소리판을 깨운다. 사람이 누른 그 자리에서 불러야 휴대폰이 소리를 허락한다. 소리판이 없으면 false */
    wake() {
      board = openBoard()
      return Boolean(board)
    },
    get live() {
      return board?.context.state === 'running'
    },
    get time() {
      return board.context.currentTime
    },
    /** 맡긴 소리가 귀에 닿기까지 늦는 때(초). 기기가 알려 주지 않으면 0.05 */
    get late() {
      const v = board?.context.outputLatency
      return v > 0 ? Math.min(v, 0.25) : 0.05
    },

    /** 곧 쓸 음을 차례대로 만들어 둔다. list: [{note, hold(소리가 이어지는 때, 초)}] */
    prepare(list) {
      const jobs = new Map()
      wanted = new Set()
      for (const q of list) {
        const key = toneKey(q)
        wanted.add(key)
        if (!made.has(key)) jobs.set(key, { key, midi: q.note.midi, sec: q.hold })
      }
      renderAhead([...jobs.values()], store)
    },
    has: (q) => made.has(toneKey(q)),

    /** 음 하나를 at(소리판의 시각)에 맡긴다. 늦게 맡기면 지난 만큼을 건너뛰어 끝나는 때는 그대로다 */
    play(q, at, loud = 1) {
      const { context, output } = board,
        key = toneKey(q)
      let sound = made.get(key)
      if (sound instanceof Float32Array) {
        const buffer = context.createBuffer(1, sound.length, 48000)
        buffer.getChannelData(0).set(sound)
        made.set(key, (sound = buffer))
      }
      const start = Math.max(context.currentTime, at - EARLY),
        skip = start - (at - EARLY),
        source = context.createBufferSource(),
        gain = context.createGain()
      source.buffer = sound
      gain.gain.setValueAtTime(skip > 0.001 ? 0 : loud, start)
      if (skip > 0.001) gain.gain.linearRampToValueAtTime(loud, start + 0.01)
      source.connect(gain).connect(output)
      source.start(start, skip)
      track(source, gain, start)
    },

    /** 예비 박의 딱 소리. first: 첫 박 */
    click(at, first) {
      const { context, output } = board,
        source = context.createOscillator(),
        gain = context.createGain()
      source.frequency.value = first ? 1800 : 1300
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(0.12, at + 0.004)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.08)
      source.connect(gain).connect(output)
      source.start(at)
      source.stop(at + 0.09)
      track(source, gain, at)
    },

    /** 나고 있거나 맡겨 둔 소리를 모두 멈춘다 */
    hush() {
      for (const { source, gain, start } of playing) {
        const now = board.context.currentTime
        if (start > now) {
          source.stop(now)
          continue
        }
        gain.gain.cancelScheduledValues(now)
        gain.gain.setTargetAtTime(0, now, 0.012)
        source.stop(now + 0.08)
      }
      playing.clear()
    },
  }
}
