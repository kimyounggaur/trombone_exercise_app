import { notes } from './music/index.js'

export const byMidi = new Map(notes.map((note) => [note.midi, note]))
export const ranges = [
  { title: '낮은 계이름', key: 'Ctrl', values: [60, 62, 64, 65, 67, 69, 71, 72] },
  { title: '높은 계이름', key: 'Shift', values: [72, 74, 76, 77] },
  { title: '반음', key: 'Alt', values: [61, 63, 66, 68, 70, 73, 75] },
]
export const extended = { title: '전체 음역', values: notes.map((n) => n.midi) }
export const defaultNote = { midi: 60, group: 0, alternate: false }

export function jump(current, direction) {
  const list = (ranges[current.group] ?? extended).values
  const index = (list.indexOf(current.midi) + direction + list.length) % list.length
  return { midi: list[index], group: current.group, alternate: false }
}

export function shortcut(event, group) {
  const match = /^(?:Digit|Numpad)([1-8])$/.exec(event.code)
  if (!match || event.metaKey || [event.ctrlKey, event.altKey, event.shiftKey].filter(Boolean).length > 1)
    return null
  const which = event.ctrlKey ? 0 : event.shiftKey ? 1 : event.altKey ? 2 : group
  const midi = ranges[which]?.values[Number(match[1]) - 1]
  return midi ? { midi, group: which, alternate: false } : null
}

export function instruction(note, place) {
  const partial = place === note.alt ? note.altPartial : note.partial
  if (place[0] === 'L') return 'F관 레버를 누르고 ' + place.slice(1) + '번에 맞춰요.'
  if (note.pullIn) return place + '번보다 살짝 당겨 맞춰요.'
  if (partial === 1) return '슬라이드를 닫고 입술을 편하게 풀어 진동시켜요.'
  if (note.midi >= 72) return place + '번에서 제' + partial + '배음을 내세요.'
  return [
    '',
    '슬라이드를 끝까지 당겨요.',
    '1번과 벨 끝의 중간쯤에 맞춰요.',
    '손잡이를 벨 끝 살짝 안쪽에 둬요.',
    '손잡이를 벨 끝 너머로 밀어요.',
    '4번과 6번 사이에 맞춰요.',
    '팔을 편하게 뻗어 6번을 잡아요.',
    '6번보다 한 자리 더 멀리 밀어요.',
  ][place]
}

export const distances = {
  1: 0,
  2: 8.1,
  3: 16.8,
  4: 25.9,
  5: 35.6,
  6: 45.9,
  7: 56.7,
  L1: 0,
  L2: 10.9,
  L3: 22.4,
  L4: 34.6,
  L5: 47.5,
  L6: 61.2,
}

export function quizSet(group) {
  const pool = (ranges[group] ?? extended).values.slice()
  const result = []
  while (result.length < 5) {
    if (!pool.length) pool.push(...ranges[group].values)
    const next = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]
    if (result.at(-1) !== next) result.push(next)
  }
  return result
}
