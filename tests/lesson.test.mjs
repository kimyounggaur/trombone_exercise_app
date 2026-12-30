import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  byMidi,
  defaultNote,
  distances,
  extended,
  instruction,
  jump,
  quizSet,
  ranges,
  shortcut,
} from '../src/lesson.js'
import { notes } from '../src/music/index.js'
import { RATE, renderNote } from '../src/music/engine/trombone-synth.js'

test('43음의 계이름, 옥타브, 이명동음이 MIDI 번호와 일치한다', () => {
  const pitches = 'C C♯ D D♯ E F F♯ G G♯ A A♯ B'.split(' ')
  const names = '도 도♯ 레 레♯ 미 파 파♯ 솔 솔♯ 라 라♯ 시'.split(' ')
  const midis = [34, ...Array.from({ length: 42 }, (_, i) => 36 + i)]
  assert.deepEqual(
    notes.map((note) => note.midi),
    midis
  )
  assert.deepEqual(extended.values, midis)
  for (const midi of midis) {
    const note = byMidi.get(midi)
    const index = midi % 12
    const octave = Math.floor(midi / 12) - 1
    const accidental = pitches[index].endsWith('♯')
    assert.equal(note.pitch, pitches[index] + octave)
    assert.equal(note.name, names[index])
    assert.equal(note.flatPitch, accidental ? pitches[index + 1] + '♭' + octave : null)
    assert.equal(note.flatName, accidental ? names[index + 1] + '♭' : null)
  }
})

test('기본·대체 53개 위치와 13개 슬라이드 거리가 원본 GLB 동작에 대응한다', () => {
  const glb = readFileSync(new URL('../public/model/trombone_hands_web.glb', import.meta.url))
  assert.equal(glb.toString('ascii', 0, 4), 'glTF')
  assert.equal(glb.toString('ascii', 16, 20), 'JSON')
  const { extras, animations } = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
  const clips = new Set(animations.map((clip) => clip.name))
  for (const clip of [extras.slideClip.name, ...Object.values(extras.thumbClips)]) assert.ok(clips.has(clip))
  const poses = []
  for (const note of notes) {
    const model = extras.notes[note.pitch.replace('♯', 's')]
    const positions = [note.position, note.alt].filter(Boolean)
    assert.deepEqual(positions, model.positions, note.pitch)
    assert.ok([note.name, note.flatName].includes(model.ko))
    assert.ok([note.pitch, note.flatPitch].includes(model.en + model.octave))
    assert.equal(note.alt === null, note.altPartial === null)
    poses.push(...positions)
  }
  assert.equal(poses.length, 53)
  assert.equal(new Set(poses).size, 13)
  for (const place of new Set(poses)) {
    const { clip, lever, slide_m } = extras.positions[place]
    assert.ok(clips.has(clip))
    assert.equal(lever, place.startsWith('L'))
    assert.equal(distances[place], Math.round(slide_m * 1000) / 10)
  }
})

test('F관, 살짝 당기는 음, 대체 배음에 알맞은 연주법을 표시한다', () => {
  assert.match(instruction(byMidi.get(36), 'L6'), /F관.*6번/)
  assert.deepEqual(
    notes.filter((note) => note.pullIn).map((note) => note.midi),
    [66, 67]
  )
  assert.match(instruction(byMidi.get(66), '3'), /3번.*당겨/)
  assert.match(instruction(byMidi.get(72), '1'), /9배음/)
  assert.match(instruction(byMidi.get(72), '3'), /10배음/)
})

test('Ctrl·Shift·Alt와 숫자열 또는 숫자패드로 음역을 바꿔 해당 음을 선택한다', () => {
  const cases = [
    ['ctrlKey', [60, 62, 64, 65, 67, 69, 71, 72]],
    ['shiftKey', [72, 74, 76, 77]],
    ['altKey', [61, 63, 66, 68, 70, 73, 75]],
  ]
  cases.forEach(([key, midis], group) => {
    for (const prefix of ['Digit', 'Numpad']) {
      for (let n = 0; n <= 9; n++) {
        const code = prefix + n
        const midi = midis[n - 1]
        const expected = midi ? { midi, group, alternate: false } : null
        assert.deepEqual(shortcut({ code, [key]: true }, 3), expected)
        assert.deepEqual(shortcut({ code }, group), expected)
      }
    }
  })
  assert.deepEqual(shortcut({ code: 'Digit1', ctrlKey: true }, 1), defaultNote)
  for (const keys of [
    { ctrlKey: true, altKey: true },
    { shiftKey: true, ctrlKey: true },
    { metaKey: true },
  ]) {
    assert.equal(shortcut({ code: 'Digit1', ...keys }, 0), null)
  }
  assert.equal(shortcut({ code: 'KeyA' }, 0), null)
})

test('이전·다음은 같은 음역의 양 끝에서 순환하고 대체 위치를 해제한다', () => {
  for (const [group, { values }] of [...ranges, extended].entries()) {
    for (const [index, midi] of values.entries()) {
      for (const step of [-1, 1]) {
        const next = values[(index + step + values.length) % values.length]
        const current = { midi, group, alternate: true }
        assert.deepEqual(jump(current, step), { midi: next, group, alternate: false })
      }
    }
  }
})

test('음역별 퀴즈는 5문항이며 같은 음을 연이어 내지 않는다', () => {
  for (const [group, { values }] of [...ranges, extended].entries()) {
    const quiz = quizSet(group)
    assert.equal(quiz.length, 5)
    assert.equal(new Set(quiz).size, Math.min(values.length, 5))
    assert.ok(quiz.every((midi, i) => values.includes(midi) && midi !== quiz[i - 1]))
  }
})

test('43개 음을 합성하면 유효한 길이와 진폭의 소리가 나고 끝에서 사라진다', () => {
  for (const { midi, pitch } of notes) {
    const samples = renderNote(midi, { seconds: 0.25, tail: 0.08, room: 0 })
    assert.equal(samples.length, RATE / 4)
    const peak = samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0)
    assert.ok(peak > 0.01 && peak <= 1, pitch)
    assert.ok(Math.abs(samples.at(-1)) < 1e-6, pitch)
  }
})
