// 곡의 계산: 곡 읽기, 슬라이드와 입술의 움직임, 어려운 곳, 숨 자리, 틈의 길이, 재생 계획, 안내 문장.
// 화면과 소리와 3D를 모르는 함수만 둔다. 검사(tests/)도 이 파일을 쓴다.
import { byMidi, distances } from './lesson.js'

export const SPEEDS = [0.5, 0.7, 1] // 빠르기
export const GUIDE = 0.45 // 따라 연주에서 길잡이 소리의 크기
export const ONE_BREATH = 6 // 한 줄이 이보다 길면(초) 마디마다 숨을 쉰다
export const GAP = 0.22 // 슬라이드를 옮기려고 소리를 비우는 틈(초)
export const SHARE = 0.32 // 그 틈은 앞 음 길이의 이만큼을 넘지 않는다
export const TONGUE = 0.06 // 슬라이드가 그대로일 때 혀로만 끊는 틈(초)
export const BREATH = 0.35 // 숨 쉬는 틈(초). 앞 음 길이의 40%를 넘지 않는다
const SPOT_BEATS = 2 // 어려운 곳에서 한 음의 박 수
const HARD = 4 // 이 점수부터 어려운 곳으로 친다
const SOLFEGE = ['도', '도♯', '레', '레♯', '미', '파', '파♯', '솔', '솔♯', '라', '라♯', '시']
const KEYS = { 0: '다장조', 3: '미♭장조', 5: '바장조', 7: '사장조', 8: '라♭장조', 10: '시♭장조' }
const FLAT_KEYS = [1, 3, 5, 8, 10] // 내림표로 적는 조의 으뜸음

/** 앱의 음(music/index.js)을 곡의 조에 맞는 이름으로 적는다. 같은 음은 곡 안에서 늘 같은 물건이라 ===로 견줄 수 있다 */
function spell(note, flats) {
  const flat = flats && note.flatName
  return {
    midi: note.midi,
    name: flat ? note.flatName : note.name,
    pitch: flat ? note.flatPitch : note.pitch,
    flat: Boolean(flat),
    place: note.position,
    lip: note.partial,
  }
}

/**
 * 곡 읽기: 적힌 계이름 → 도에서의 반음 수 → 앱의 포지션표에 있는 음.
 * notes[{note, beat(처음부터의 박), dur, line, bar, index}], lines[[처음, 끝 다음]], bars[마디마다 박의 합], beats, key, places(쓰는 자리, 가까운 것부터)
 */
export function readSong(song) {
  const list = [],
    lines = [],
    bars = [],
    known = new Map(),
    flats = FLAT_KEYS.includes(song.tonic % 12)
  let beat = 0
  song.lines.forEach((text, line) => {
    const from = list.length
    for (const barText of text.split('|')) {
      let sum = 0
      for (const token of barText.trim().split(/\s+/)) {
        const [raw, len] = token.split(':')
        let name = raw,
          octave = 0
        while (name.startsWith('낮은')) {
          octave -= 12
          name = name.slice(2)
        }
        while (name.startsWith('높은')) {
          octave += 12
          name = name.slice(2)
        }
        const degree = SOLFEGE.indexOf(name),
          dur = len === undefined ? 1 : Number(len)
        if (degree < 0 || !(dur > 0)) throw new Error(`${song.title}: 읽을 수 없는 음이에요 (${token})`)
        const midi = song.tonic + degree + octave
        if (!byMidi.has(midi)) throw new Error(`${song.title}: 포지션표에 없는 음이에요 (${token})`)
        if (!known.has(midi)) known.set(midi, spell(byMidi.get(midi), flats))
        list.push({ note: known.get(midi), beat, dur, line, bar: bars.length, index: list.length })
        beat += dur
        sum += dur
      }
      bars.push(sum)
    }
    lines.push([from, list.length])
  })
  // 한 곡에 같은 계이름이 두 높이로 나오면(아리랑의 레) 위의 것을 '높은 레'로 부른다
  const all = [...known.values()]
  for (const x of all) if (all.some((y) => y.name === x.name && y.midi < x.midi)) x.name = '높은 ' + x.name
  const places = [...new Set(list.map((x) => x.note.place))].sort((a, b) => distances[a] - distances[b])
  return { notes: list, lines, bars, beats: beat, key: KEYS[song.tonic % 12] ?? '', places }
}
/** 곡이 쓰는 음(낮은 음부터) */
export const notesOf = (read) => [...new Set(read.notes.map((x) => x.note))].sort((a, b) => a.midi - b.midi)

/* 슬라이드와 입술 */
/** a에서 b로 갈 때. cm: 슬라이드가 가는 거리(밖으로 +, 안으로 -), lip: 입술 높이가 바뀌는 칸, against: 소리는 올라가는데 밖으로, 또는 내려가는데 안으로 */
export function moves(a, b) {
  const cm = distances[b.place] - distances[a.place]
  return { cm, lip: b.lip - a.lip, against: cm * (b.midi - a.midi) > 0 }
}
/** 어려움: 자리 하나 건널 때마다 1점(약 9cm), 입술 높이가 바뀌면 1점, 소리와 슬라이드가 반대로 가면 1점 */
export function hardness(a, b) {
  const { cm, lip, against } = moves(a, b)
  return Math.round(Math.abs(cm) / 8.7) + (lip ? 1 : 0) + (against ? 1 : 0)
}
export const pairKey = (a, b) => [a.midi, b.midi].sort((x, y) => x - y).join('|')
/** 4점 이상인 짝을 어려운 순, 자주 나오는 순, 먼저 나오는 순으로 많아야 most개. 방향만 다른 짝은 하나로 치고 먼저 나오는 방향으로 적는다 */
export function hardSpots(read, most = 3) {
  const found = new Map()
  for (let i = 1; i < read.notes.length; i++) {
    const a = read.notes[i - 1].note,
      b = read.notes[i].note,
      score = hardness(a, b)
    if (score < HARD) continue
    const key = pairKey(a, b),
      seen = found.get(key)
    if (seen) seen.times++
    else found.set(key, { a, b, key, score, times: 1, at: i })
  }
  return [...found.values()]
    .sort((x, y) => y.score - x.score || y.times - x.times || x.at - y.at)
    .slice(0, most)
}

/* 숨 자리와 틈 */
/** 다 불고 나서 숨을 쉴 음의 차례(index). 줄 끝마다 쉬고, 한 줄이 ONE_BREATH초보다 길면 줄 안의 마디 끝에서도 쉰다. beat: 한 박(초). 곡의 마지막 음은 뺀다 */
export function breathsOf(read, beat) {
  const out = new Set()
  read.notes.forEach((x, i) => {
    const next = read.notes[i + 1]
    if (!next) return
    const [from, to] = read.lines[x.line],
      first = read.notes[from],
      last = read.notes[to - 1]
    const long = (last.beat + last.dur - first.beat) * beat > ONE_BREATH
    if (next.line !== x.line || (long && next.bar !== x.bar)) out.add(i)
  })
  return out
}
/** 다음 음이 나기 전에 소리를 비우는 때(초). sec: 이 음의 길이(초). 슬라이드는 이 틈 안에 옮긴다 */
export function gapOf(note, next, sec, breath = false) {
  if (!next) return 0
  const tongue = note.place === next.place ? Math.min(TONGUE, sec * SHARE) : Math.min(GAP, sec * SHARE)
  return breath ? Math.max(tongue, Math.min(BREATH, sec * 0.4)) : tongue
}

/* 재생 계획 */
/**
 * 어려운 곳이면 두 음을 두 박씩(멈출 때까지), 줄 되풀이면 지금 줄(멈출 때까지), 아니면 지금 음부터 끝까지(한 번).
 * list[{note, next(다음 음, 없으면 null), at(이 재생의 처음부터의 박), dur, breath(불고 나서 숨), index?}], beats(한 바퀴의 박), cycle(되풀이하는가), first(화면이 가 있을 음)
 */
export function playPlan(read, { index = 0, loop = false, spot = null, beat = 1 } = {}) {
  if (spot) {
    const list = [spot.a, spot.b].map((note, k) => ({
      note,
      next: k ? spot.a : spot.b,
      at: k * SPOT_BEATS,
      dur: SPOT_BEATS,
      breath: k === 1,
    }))
    return { list, beats: 2 * SPOT_BEATS, cycle: true, first: index }
  }
  const { notes: all, lines } = read,
    breaths = breathsOf(read, beat)
  let from = index,
    to = all.length
  if (loop) [from, to] = lines[all[index].line]
  else if (from >= all.length - 1) from = 0 // 마지막 음에 있으면 처음부터
  const start = all[from].beat,
    last = all[to - 1]
  return {
    list: all.slice(from, to).map((x) => ({
      note: x.note,
      next: x === last ? (loop ? all[from].note : null) : all[x.index + 1].note,
      at: x.beat - start,
      dur: x.dur,
      breath: breaths.has(x.index) || (loop && x === last),
      index: x.index,
    })),
    beats: last.beat + last.dur - start,
    cycle: loop,
    first: from,
  }
}
/** 계획의 n째 음(0부터, 되풀이하면 끝없이 이어진다). 끝났으면 null. at은 늘 첫 음에서 센 박이라 되풀이해도 어긋남이 쌓이지 않는다 */
export function strokeAt(plan, n) {
  const size = plan.list.length
  if (n < 0 || (!plan.cycle && n >= size)) return null
  const x = plan.list[n % size]
  return { ...x, n, at: Math.floor(n / size) * plan.beats + x.at }
}
export const secondsPerBeat = (bpm, speed) => 60 / (bpm * speed)

/* 안내 문장. 앱의 말투(~해요)와 말(밀어요, 당겨요, 혀로 ‘투’)을 그대로 쓴다 */
const batchim = (word) => {
  const text = word.replace('♯', '샵').replace('♭', '플랫')
  return (text.charCodeAt(text.length - 1) - 0xac00) % 28 > 0
}
const join = (word, yes, no) => word + (batchim(word) ? yes : no)
/** 다음 음을 알리는 글. breath: 넘어가기 전에 숨을 쉰다 */
export function preview(note, next, breath = false) {
  if (!next) return '마지막 음이에요.'
  const start = breath ? '숨 쉬고 ' : '',
    name = join(next.name, '이에요', '예요')
  if (note.midi === next.midi) return `${start}다음도 ${name}. 슬라이드는 그대로 두고 혀로 ‘투’ 해요.`
  const { cm, lip, against } = moves(note, next),
    step = Math.abs(lip) > 1 ? `${Math.abs(lip)}칸` : '한 칸',
    lips = `${step} ${lip > 0 ? '올려요' : '내려요'}`
  let how
  if (!cm) how = `슬라이드는 ${next.place}번 그대로 두고, 입술 높이만 ${lips}.`
  else if (!lip) how = `입술은 그대로 두고, ${next.place}번으로 ${cm > 0 ? '밀어요' : '당겨요'}.`
  else
    how =
      (against ? (cm > 0 ? '높은 음이지만 ' : '낮은 음이지만 ') : '') +
      `${next.place}번으로 ${cm > 0 ? '밀고' : '당기고'}, 입술 높이를 ${lips}.`
  return `${start}다음은 ${name}. ${how}`
}
export const countText = (first) =>
  `곧 시작해요. 첫 음은 ${join(first.name, '이에요', '예요')}. ${first.place}번에서 기다려요.`
export function spotIntro({ a, b }) {
  const { against } = moves(a, b)
  return (
    `${join(a.name, '과', '와')} ${join(b.name, '을', '를')} 두 박씩 오가요. ` +
    (against
      ? '소리와 슬라이드가 반대로 움직여요.'
      : `${a.place}번에서 ${b.place}번까지 한 번에 옮기고 입술도 바꿔요.`)
  )
}
/** 짝의 단추에 적는 글: 1번 ↔ 4번 */
export const spotText = ({ a, b }) => `${a.place}번 ↔ ${b.place}번`
export function finished(speed) {
  const next = SPEEDS[SPEEDS.indexOf(speed) + 1]
  return next
    ? `끝까지 했어요. 다음에는 ${Math.round(next * 100)}%로 해 보세요.`
    : '제 빠르기로 끝까지 했어요.'
}
/** 입술 높이의 이름. 배음 번호를 낮은 것부터 센다 */
export const lipName = (lip) => ({ 3: '낮게', 4: '가운데', 5: '높게' })[lip] ?? `${lip}배음`
