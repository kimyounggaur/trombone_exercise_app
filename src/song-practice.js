// 곡 연습의 차례: 듣기, 한 음씩, 어려운 곳, 따라 연주.
// 화면(React)과 3D를 모른다. 지금의 모습을 get()으로 내주고, 바뀔 때마다 subscribe()로 알린다. 그리는 일은 SongPanel.jsx가 한다.
import { SONGS } from './songs.js'
import {
  GUIDE,
  SPEEDS,
  breathsOf,
  countText,
  finished,
  hardSpots,
  playPlan,
  preview,
  readSong,
  secondsPerBeat,
  spotIntro,
} from './score.js'
import { makeBeat, strokeOf } from './beat.js'
import { makeTones } from './tones.js'

export const LISTEN = 0,
  ONE = 1,
  SPOT = 2,
  ALONG = 3
export const WALKS = ['듣기', '한 음씩', '어려운 곳', '따라 연주']
const ONE_SEC = 1.4 // 한 음씩에서 소리를 내는 길이(초)
const ONE_MOVE = 570 // 한 음씩에서 슬라이드가 옮겨 가는 때(ms). 운지 학습과 같다

export function makePractice() {
  const songs = []
  for (const song of SONGS) {
    try {
      const read = readSong(song)
      songs.push({ ...song, read, spots: hardSpots(read) })
    } catch (error) {
      console.error(error.message) // 읽을 수 없는 곡은 목록에서 뺀다
    }
  }
  const used = songs.flatMap((song) => song.read.notes.map((x) => x.note.lip))
  const lips = [] // 다섯 곡이 쓰는 입술 높이. 높은 것부터
  for (let lip = Math.max(...used); lip >= Math.min(...used); lip--) lips.push(lip)

  const tones = makeTones(),
    beat = makeBeat(tones),
    ears = new Set(),
    speed = [0.7, 0.5, 0.5, 0.5] // 걸음마다의 빠르기
  let pick = 0,
    walk = LISTEN,
    at = 0,
    spot = 0,
    loop = false,
    run = false,
    note = null,
    next = null,
    place = '1',
    text = '',
    count = 0,
    lit = 0
  let prefs = { speed: 1, reduced: false, muted: false },
    seq = 0,
    timer = 0,
    lock = null,
    view = null

  const song = () => songs[pick],
    list = () => song().read.notes,
    here = () => list()[at],
    hard = () => (walk === SPOT ? song().spots[spot] : null),
    beatSec = () => secondsPerBeat(song().bpm, speed[walk])

  function breaths() {
    const { read } = song(),
      out = breathsOf(read, beatSec())
    if (loop && walk !== ONE) out.add(read.lines[here().line][1] - 1) // 줄을 되풀이하면 줄 끝에서도 쉰다
    return out
  }
  /** 화면에 넘길 모습을 새로 만들고 알린다 */
  function tell() {
    const { read, spots, title, origin, id } = song()
    view = {
      songs,
      lips,
      id,
      pick,
      title,
      origin,
      key: read.key,
      places: read.places,
      lines: read.lines,
      notes: read.notes,
      spots,
      spot,
      walk,
      at,
      line: here().line,
      loop,
      run,
      note,
      next,
      place,
      text,
      count,
      lit,
      speed: speed[walk],
      breaths: breaths(),
    }
    for (const ear of ears) ear()
  }

  /* 멈추기 */
  function rest() {
    run = false
    count = lit = 0
    lock?.release().catch(() => {})
    lock = null
  }
  function halt() {
    seq++
    clearTimeout(timer)
    beat.stop()
    tones.hush()
    rest()
  }

  /* 멈춰 있는 화면 */
  function aim() {
    const s = hard()
    note = s ? s.a : here().note
    next = s ? s.b : (list()[at + 1]?.note ?? null)
    place = note.place
  }
  const planNow = () => playPlan(song().read, { index: at, loop, spot: hard(), beat: beatSec() })
  /** 누르기 전에 소리를 미리 만들어 둔다. 단추를 누르면 바로 시작할 수 있다 */
  function cook() {
    if (walk === ONE) tones.prepare(list().slice(at).map(oneOf))
    else if (walk !== SPOT || hard()) {
      const plan = planNow()
      tones.prepare(plan.list.map((_, n) => strokeOf(plan, beatSec(), n)))
    }
  }
  const oneOf = (x) => ({ note: x.note, hold: ONE_SEC })
  function ready(said = '') {
    halt()
    aim()
    const s = song().spots[spot]
    text =
      said ||
      [
        `원곡: ${song().origin}. ${song().read.key}예요.`,
        preview(note, next, breaths().has(at)),
        s ? spotIntro(s) : '이 곡에는 따로 연습할 어려운 곳이 없어요.',
        `예비 박 ${song().beats}번 뒤에 시작해요. 트롬본으로 함께 불어 보세요. 앱의 소리는 작게 나요.`,
      ][walk]
    cook()
    tell()
  }
  function go(to, index = at) {
    walk = to
    at = index
    ready()
  }
  function open(i) {
    if (!songs[i]) return
    pick = i
    at = spot = 0
    walk = LISTEN
    ready()
  }
  function turnLine(d) {
    const to = song().read.lines[here().line + d]
    if (walk !== SPOT && to) go(walk, to[0])
  }

  /* 이어서 연주 */
  /** soon: 예비 박 없이(연주하는 동안 빠르기나 줄 되풀이를 바꾼 때) */
  function play(soon = false) {
    if (walk === SPOT && !hard()) return
    halt()
    const mine = seq,
      plan = planNow(),
      waits = walk === ALONG && !soon ? song().beats : 0
    run = true
    if (walk !== SPOT) at = plan.first
    aim()
    text = '곧 시작해요.'
    timer = setTimeout(() => {
      text = '소리를 만들고 있어요. 잠시만 기다려 주세요.' // 느린 기기에서 첫 음이 아직 안 된 때
      tell()
    }, 500)
    let told = 0 // 소리가 안 나는 까닭은 3초 동안 보이고, 그 뒤에 음마다의 안내로 바꾼다
    beat.start(plan, {
      beat: beatSec(),
      count: waits,
      loud: walk === ALONG ? GUIDE : 1,
      onStart(sound) {
        clearTimeout(timer)
        text = waits ? countText(note) : '곧 시작해요.'
        if (!sound || prefs.muted) {
          told = performance.now() + 3000
          text = sound
            ? '지금은 음소거예요. 소리를 들으려면 위의 스피커 단추를 눌러 주세요.'
            : '지금은 소리를 낼 수 없어요. 슬라이드와 글을 보며 따라 하세요.'
        }
        tell()
      },
      onNote(q) {
        if (q.index !== undefined) at = q.index
        note = q.note
        next = q.next
        lit = 1
        if (performance.now() >= told) text = preview(note, next, q.breath)
        tell()
      },
      onPlace(to) {
        place = to
        tell()
      },
      onCount(n) {
        count = n
        tell()
      },
      onLit(n) {
        lit = n
        tell()
      },
      onEnd() {
        rest()
        text = walk === ALONG ? finished(speed[ALONG]) : '끝까지 들었어요.'
        tell()
      },
      onStuck() {
        ready('소리가 멎어서 연습도 멈췄어요. 다시 눌러 주세요.')
      },
    })
    tell()
    globalThis.navigator?.wakeLock
      ?.request('screen') // 연주하는 동안 화면이 꺼지지 않게 부탁한다
      .then((l) => {
        if (mine === seq && run) lock = l
        else l.release()
      })
      .catch(() => {})
  }
  function again() {
    if (run) play(true)
    else ready()
  }

  /* 한 음씩 */
  /** 슬라이드가 옮겨 간 뒤에 소리를 낸다 */
  function sing(moving) {
    halt()
    aim()
    const mine = seq,
      q = oneOf(here())
    text = preview(note, next, breaths().has(at))
    tones.wake()
    cook()
    tell()
    const from = performance.now()
    const sound = () => {
      if (mine !== seq) return
      if (tones.live && tones.has(q)) tones.play(q, tones.time + 0.03)
      else if (performance.now() - from < 4000) timer = setTimeout(sound, 30) // 아직 만드는 중이거나 소리판이 열리는 중이다
    }
    timer = setTimeout(sound, moving && !prefs.reduced ? ONE_MOVE / prefs.speed : 0)
  }
  function turn(d) {
    const from = here().note,
      to = at + d >= list().length ? 0 : at + d
    if (to < 0) return
    at = to
    sing(from.place !== here().note.place)
  }

  const actions = {
    open,
    go,
    line: turnLine,
    turn,
    sing: () => sing(false),
    play: () => play(),
    halt: () => ready(),
    /** 큰 단추: 한 음씩에서는 다음 음, 그 밖에는 시작과 멈추기 */
    main() {
      if (walk === ONE) turn(1)
      else if (run) ready()
      else play()
    },
    loop() {
      loop = !loop
      again()
    },
    speed() {
      speed[walk] = SPEEDS[(SPEEDS.indexOf(speed[walk]) + 1) % SPEEDS.length]
      again()
    },
    choose(i) {
      const was = run
      spot = i
      ready()
      if (was) play()
    },
  }
  /** 곡 연습의 단축키. 숫자 곡 고르기, Space 큰 단추, ← → 앞뒤 줄(한 음씩에서는 앞뒤 음), Esc 멈추기. 한 일이 있으면 true */
  function key(event) {
    const number = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)
    if (event.key === 'Escape') {
      if (!run) return false
      ready()
    } else if (event.code === 'Space') {
      if (event.target.closest?.('button')) return false // 고른 단추가 스스로 눌린다
      actions.main()
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const d = event.key === 'ArrowLeft' ? -1 : 1
      if (walk === ONE) turn(d)
      else turnLine(d)
    } else if (number && songs[number[1] - 1]) open(number[1] - 1)
    else return false
    return true
  }

  aim()
  tell()
  return {
    ...actions,
    key,
    get: () => view,
    subscribe(ear) {
      ears.add(ear)
      return () => ears.delete(ear)
    },
    /** 메뉴를 열 때와 떠날 때. 떠나면 멈추고, 다시 오면 마지막 곡의 그 자리다 */
    enter: () => ready(),
    leave: () => halt(),
    /** 화면이 가려지거나 창이 열릴 때 */
    pause() {
      if (run) ready()
      else halt()
    },
    /** 학습 설정(동작 속도, 모션 줄이기, 음소거) */
    settings(changes) {
      prefs = { ...prefs, ...changes }
    },
    /** 3D가 화면을 그릴 때마다 묻는 슬라이드의 자리 */
    slide() {
      const s = beat.slide()
      return s && prefs.reduced ? { ...s, u: s.u < 0.5 ? 0 : 1 } : s
    },
  }
}
