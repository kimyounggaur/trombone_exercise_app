import { NOTES, noteOf } from './engine/positions.js'

// 원본 표의 첫 표기는 올림표, 둘째 표기는 같은 높이의 내림표다.
export const notes = NOTES.map(({ midi, en, ko, pos, alts, partial, pull }) => {
  const [pitch, flatPitch = null] = en.split('·')
  const [name, flatName = null] = ko.split('·')
  return {
    midi,
    pitch,
    name,
    flatPitch,
    flatName,
    position: pos,
    partial,
    pullIn: pull,
    alt: alts[0]?.pos ?? null,
    altPartial: alts[0]?.partial ?? null,
  }
})

let context, output, voice, pending, worker
let volume = 1
const samples = new Map()

// 사용자 입력 핸들러 안에서 바로 호출해야 모바일 브라우저에서도 소리가 난다.
function unlock() {
  if (!context || context.state === 'closed') {
    const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext
    if (!Context) return false
    try {
      context = new Context({ latencyHint: 'interactive' })
    } catch {
      return false
    }
    voice = null
    output = context.createGain()
    output.gain.value = volume * 2
    const limiter = context.createDynamicsCompressor()
    limiter.threshold.value = -5
    limiter.knee.value = 4
    limiter.ratio.value = 8
    limiter.attack.value = 0.002
    limiter.release.value = 0.12
    output.connect(limiter).connect(context.destination)
  }
  if (context.state !== 'running') context.resume().catch(() => {})
  return true
}

export function setVolume(value) {
  if (!Number.isFinite(value)) return
  volume = Math.max(0, Math.min(1, value))
  if (output) output.gain.setTargetAtTime(volume * 2, context.currentTime, 0.008)
  if (volume === 0) stopNote()
}

export function stopNote() {
  pending = null
  if (!voice) return
  const { source, gain, start, end } = voice
  voice = null
  const now = context.currentTime
  if (now >= end) return
  if (now <= start) {
    source.stop(now)
    return
  }
  // 소리가 툭 끊기지 않게 10ms 동안 줄인 뒤 다음 음을 시작한다.
  if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now)
  else {
    const current = gain.value
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(current, now)
  }
  gain.linearRampToValueAtTime(0, now + 0.01)
  source.stop(now + 0.01)
}

function startPending() {
  if (!pending || !samples.has(pending.midi)) return
  const { midi, seconds } = pending
  pending = null
  // 워커가 미리 보낸 표본은 최초 재생 시 한 번만 AudioBuffer로 변환한다.
  let buffer = samples.get(midi)
  if (buffer instanceof Float32Array) {
    const data = buffer
    buffer = context.createBuffer(1, data.length, 48000)
    buffer.getChannelData(0).set(data)
    samples.set(midi, buffer)
  }
  const source = context.createBufferSource()
  source.buffer = buffer
  const envelope = context.createGain()
  source.connect(envelope).connect(output)
  const start = context.currentTime + 0.011
  const end = start + seconds
  envelope.gain.setValueAtTime(1, end - Math.min(0.09, seconds / 3))
  envelope.gain.linearRampToValueAtTime(0, end)
  source.start(start)
  source.stop(end)
  voice = { source, gain: envelope.gain, start, end }
  source.onended = () => {
    if (voice?.source === source) voice = null
    source.disconnect()
    envelope.disconnect()
  }
}

// 한 번에 한 음만 요청한다. 연타하면 대기열 대신 마지막에 누른 음을 우선한다.
const warmup = [60, 62, 64, 65, 67, 69, 71, 72]
let busy = false
let jobs = [], // 곡 연습이 맡긴 음 [{ key, midi, sec }]
  deliver = null, // 만든 음을 받을 곳
  sent = null // 워커가 지금 만드는 것
function pump() {
  if (busy) return
  const job = pending ? pending.midi : (jobs.shift() ?? warmup.find((key) => !samples.has(key)))
  if (job == null) return
  busy = true
  sent = job
  worker.postMessage(job)
}

async function fallback() {
  worker?.terminate()
  worker = null
  if (sent?.key) jobs.unshift(sent)
  sent = null
  if (jobs.length) void byHand()
  if (!pending) return
  const { renderNote } = await import('./engine/trombone-synth.js')
  if (!pending) return
  const { midi } = pending
  samples.set(midi, renderNote(midi))
  startPending()
}

if (typeof Worker !== 'undefined') {
  try {
    worker = new Worker(new URL('./synth.worker.js', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data: { key, midi, audio } }) => {
      busy = false
      sent = null
      if (key) deliver(key, audio)
      else samples.set(midi, audio)
      startPending()
      pump()
    }
    worker.onerror = fallback
    pump()
  } catch {
    // 워커를 허용하지 않는 환경에서는 음을 누를 때 직접 합성한다.
    worker = null
  }
}

/** 곡 연습(tones.js)이 같은 소리판과 음량을 쓰게 내준다. 사람이 누른 그 자리에서 부른다. 소리판이 없으면 null */
export function openBoard() {
  return unlock() ? { context, output } : null
}
/** 곡 연습의 음을 차례대로 만들어 done(key, audio)로 건넨다. list: [{ key, midi, sec }]. 전에 맡긴 것 가운데 아직 안 만든 것은 버린다 */
export function renderAhead(list, done) {
  jobs = list
  deliver = done
  if (worker) pump()
  else if (jobs.length) void byHand()
}
let handing = false
/** 워커가 없을 때: 화면이 멎지 않게 조금씩 나눠 만든다 */
async function byHand() {
  if (handing) return
  handing = true
  const { renderSteps } = await import('./engine/trombone-synth.js')
  while (jobs.length) {
    const job = jobs.shift()
    const work = renderSteps([{ midi: job.midi, start: 0, dur: job.sec }])
    let step, until
    do {
      until = performance.now() + 8
      do step = work.next()
      while (!step.done && performance.now() < until)
      await new Promise((rest) => setTimeout(rest))
    } while (!step.done)
    deliver(job.key, step.value)
  }
  handing = false
}

/** 요청한 재생 시간(초)을 반환한다. 음소거 또는 Web Audio 미지원 시 0. */
export function playNote(midi, durationSeconds = 1.6) {
  if (!noteOf(midi) || !Number.isFinite(durationSeconds) || durationSeconds <= 0 || !volume) return 0
  if (!unlock()) return 0
  stopNote()
  const seconds = Math.min(durationSeconds, 3)
  pending = { midi, seconds }
  if (samples.has(midi)) startPending()
  else if (worker) pump()
  else void fallback()
  return seconds
}
