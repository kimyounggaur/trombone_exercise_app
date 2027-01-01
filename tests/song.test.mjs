// 곡 자료와 계산, 안내 문장을 본다: node --test tests/song.test.mjs (설치할 것 없음)
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import test from 'node:test'
import { byMidi } from '../src/lesson.js'
import { SONGS } from '../src/songs.js'
import * as S from '../src/score.js'

const songOf = (id) => SONGS.find((s) => s.id === id)
const read = (id, tonic) => S.readSong({ ...songOf(id), ...(tonic && { tonic }) })
const n = (id, name) => S.notesOf(read(id)).find((x) => x.name === name)
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e

test('곡: 다섯 곡이 모두 읽히고, 마디마다 박이 맞는다', () => {
  assert.equal(new Set(SONGS.map((s) => s.id)).size, SONGS.length)
  for (const s of SONGS) {
    const r = S.readSong(s)
    assert.ok(s.origin.trim() && s.bpm > 0 && s.beats > 0, s.title)
    assert.equal(r.lines.length, s.lines.length)
    r.bars.forEach((sum, k) => assert.ok(near(sum, s.beats), `${s.title}: ${k + 1}째 마디의 박이 ${sum}`))
  }
})

test('곡: 크기, 쓰는 음과 자리, 어려운 곳', () => {
  const facts = Object.fromEntries(
    SONGS.map((s) => {
      const r = S.readSong(s)
      return [
        s.id,
        [
          r.key,
          r.notes.length,
          r.bars.length,
          S.notesOf(r)
            .map((x) => `${x.pitch}(${x.place})`)
            .join(' '),
          S.hardSpots(r)
            .map((p) => `${p.a.name}·${p.b.name} ${p.times}`)
            .join(', '),
        ],
      ]
    })
  )
  assert.deepEqual(facts, {
    airplane: ['미♭장조', 25, 8, 'E♭3(3) F3(1) G3(4) B♭3(1)', '솔·파 9'],
    ode: ['미♭장조', 30, 8, 'E♭3(3) F3(1) G3(4) A♭3(3) B♭3(1)', '솔·파 7'],
    butterfly: ['미♭장조', 54, 16, 'E♭3(3) F3(1) G3(4) A♭3(3) B♭3(1)', '파·솔 3, 라♭·파 3'],
    twinkle: ['미♭장조', 42, 12, 'E♭3(3) F3(1) G3(4) A♭3(3) B♭3(1) C4(3)', '솔·파 4, 시♭·도 4'],
    arirang: ['사장조', 57, 16, 'D3(4) E3(2) G3(4) A3(2) B3(4) D4(1)', '미·솔 9, 라·시 9, 솔·높은 레 1'],
  })
})

test('곡: 멀리 뻗는 5~7번, F관, 살짝 당기는 음이 없고, 3D가 안 되는 기기의 그림이 있다', () => {
  for (const s of SONGS) {
    const r = S.readSong(s)
    for (const x of S.notesOf(r)) {
      assert.match(x.place, /^[1-4]$/, s.title + x.pitch)
      assert.equal(byMidi.get(x.midi).pullIn, false, s.title + x.pitch)
    }
    for (const place of r.places)
      for (const head of ['', 'whole-'])
        assert.ok(existsSync(new URL(`../public/model/${head}${place}.webp`, import.meta.url)))
  }
  assert.deepEqual(read('airplane').places, ['1', '3', '4'])
  assert.deepEqual(read('arirang').places, ['1', '2', '4'])
})

test('조: 숫자 하나로 바뀌고, 이름과 자리가 앱의 포지션표를 따른다', () => {
  const names = (r) =>
    r.notes
      .slice(0, 4)
      .map((x) => x.note.name + x.note.place)
      .join(' ')
  assert.equal(names(read('airplane')), '솔4 파1 미♭3 파1')
  assert.equal(names(read('airplane', 53)), '라2 솔4 파1 솔4')
  assert.equal(names(read('airplane', 46)), '레4 도6 시♭1 도6')
  assert.deepEqual([read('airplane', 53).key, read('airplane', 46).key], ['바장조', '시♭장조'])
  for (const s of SONGS)
    for (const x of S.readSong(s).notes) {
      const app = byMidi.get(x.note.midi)
      assert.deepEqual([x.note.place, x.note.lip], [app.position, app.partial])
      assert.equal(x.note.pitch, app.flatPitch ?? app.pitch)
    }
  assert.equal(n('arirang', '레').pitch + n('arirang', '높은 레').pitch, 'D3D4')
})

test('곡: 읽을 수 없는 음은 곡 이름과 그 글을 알려 준다', () => {
  const bad = (line) => () => S.readSong({ ...SONGS[0], lines: [line] })
  assert.throws(bad('미 레 도♭ 레'), /비행기: 읽을 수 없는 음이에요 \(도♭\)/)
  assert.throws(bad('미:0 레'), /읽을 수 없는 음이에요 \(미:0\)/)
  assert.throws(bad('높은높은높은도'), /비행기: 포지션표에 없는 음이에요/)
})

test('움직임: 거리, 입술 높이, 소리와 슬라이드가 반대로 가는 곳', () => {
  const go = (a, b) => S.moves(n('airplane', a), n('airplane', b))
  assert.deepEqual(go('파', '솔'), { cm: 25.9, lip: 1, against: true })
  assert.deepEqual(go('솔', '파'), { cm: -25.9, lip: -1, against: true })
  assert.deepEqual(go('솔', '시♭'), { cm: -25.9, lip: 0, against: false })
  assert.deepEqual(S.moves(n('twinkle', '파'), n('twinkle', '시♭')), { cm: 0, lip: 1, against: false })
  const score = (id, a, b) => S.hardness(n(id, a), n(id, b))
  assert.deepEqual(
    [score('airplane', '파', '솔'), score('airplane', '솔', '시♭'), score('airplane', '미♭', '파')],
    [5, 3, 2]
  )
  assert.deepEqual([score('twinkle', '시♭', '도'), score('arirang', '솔', '높은 레')], [4, 4])
})

test('숨 자리: 줄 끝마다 쉬고, 한 줄이 6초보다 길면 마디마다 쉰다. 곡의 끝에는 없다', () => {
  for (const s of SONGS) {
    const r = read(s.id),
      at = (v) => S.breathsOf(r, S.secondsPerBeat(s.bpm, v))
    assert.deepEqual(
      [...at(1)],
      r.lines.slice(0, -1).map(([, to]) => to - 1),
      s.title + ' 100%'
    )
    const bars = r.notes.filter((x, i) => r.notes[i + 1] && r.notes[i + 1].bar !== x.bar).map((x) => x.index)
    for (const v of [0.5, 0.7]) assert.deepEqual([...at(v)], bars, s.title + v)
  }
})

test('틈: 슬라이드를 옮길 때 0.22초(앞 음의 32%까지), 그대로이면 0.06초, 숨은 더 길게', () => {
  const [sol, fa] = [n('airplane', '솔'), n('airplane', '파')]
  assert.equal(S.gapOf(sol, fa, 1.2), 0.22)
  assert.ok(near(S.gapOf(sol, fa, 0.375), 0.12))
  assert.equal(S.gapOf(sol, sol, 1.2), 0.06)
  assert.equal(S.gapOf(n('twinkle', '파'), n('twinkle', '시♭'), 1.2), 0.06)
  assert.equal(S.gapOf(sol, fa, 1.2, true), 0.35)
  assert.equal(S.gapOf(sol, sol, 1.2, true), 0.35)
  assert.ok(near(S.gapOf(sol, fa, 0.375, true), 0.15))
  assert.equal(S.gapOf(sol, null, 1.2), 0)
})

test('재생 계획: 처음부터, 중간부터, 줄 되풀이, 어려운 곳', () => {
  const r = read('airplane'),
    beat = 0.6,
    whole = S.playPlan(r, { beat }),
    mid = S.playPlan(r, { index: 3, beat }),
    line = S.playPlan(r, { index: 3, loop: true, beat }),
    [spot] = S.hardSpots(r),
    two = S.playPlan(r, { index: 3, spot, beat })
  assert.deepEqual([whole.list.length, whole.beats, whole.cycle, whole.first], [25, 32, false, 0])
  assert.deepEqual([mid.list.length, mid.beats, mid.first, mid.list[0].at], [22, 29, 3, 0])
  assert.equal(S.playPlan(r, { index: 24, beat }).first, 0, '마지막 음에서 시작하면 처음부터')
  assert.deepEqual([line.list.length, line.beats, line.cycle, line.list.at(-1).breath], [7, 8, true, true])
  assert.equal(line.list.at(-1).next, line.list[0].note, '줄 끝의 다음은 줄의 처음')
  assert.deepEqual([whole.list.at(-1).breath, whole.list.at(-1).next], [false, null])
  assert.deepEqual(
    two.list.map((q) => [q.note.name, q.next.name, q.at, q.breath]),
    [
      ['솔', '파', 0, false],
      ['파', '솔', 2, true],
    ]
  )
  assert.equal(S.strokeAt(whole, 25), null)
  assert.equal(S.strokeAt(whole, -1), null)
  assert.equal(S.strokeAt(whole, 7).at, 8)
  assert.equal(S.strokeAt(line, 700).at, 800)
})

test('안내 문장', () => {
  const p = (id, a, b, breath) => S.preview(n(id, a), n(id, b), breath)
  assert.equal(
    p('airplane', '파', '솔'),
    '다음은 솔이에요. 높은 음이지만 4번으로 밀고, 입술 높이를 한 칸 올려요.'
  )
  assert.equal(
    p('airplane', '솔', '파'),
    '다음은 파예요. 낮은 음이지만 1번으로 당기고, 입술 높이를 한 칸 내려요.'
  )
  assert.equal(p('airplane', '파', '미♭'), '다음은 미♭이에요. 입술은 그대로 두고, 3번으로 밀어요.')
  assert.equal(
    p('twinkle', '시♭', '파'),
    '다음은 파예요. 슬라이드는 1번 그대로 두고, 입술 높이만 한 칸 내려요.'
  )
  assert.equal(p('twinkle', '미♭', '시♭'), '다음은 시♭이에요. 1번으로 당기고, 입술 높이를 한 칸 올려요.')
  assert.equal(
    p('airplane', '솔', '솔', true),
    '숨 쉬고 다음도 솔이에요. 슬라이드는 그대로 두고 혀로 ‘투’ 해요.'
  )
  assert.equal(S.preview(n('airplane', '솔'), null), '마지막 음이에요.')
  assert.equal(S.countText(n('arirang', '레')), '곧 시작해요. 첫 음은 레예요. 4번에서 기다려요.')
  const intro = (id, i) => S.spotIntro(S.hardSpots(read(id))[i])
  assert.equal(intro('airplane', 0), '솔과 파를 두 박씩 오가요. 소리와 슬라이드가 반대로 움직여요.')
  assert.equal(
    intro('arirang', 2),
    '솔과 높은 레를 두 박씩 오가요. 4번에서 1번까지 한 번에 옮기고 입술도 바꿔요.'
  )
  assert.equal(S.spotText(S.hardSpots(read('airplane'))[0]), '4번 ↔ 1번')
  assert.equal(S.finished(0.5), '끝까지 했어요. 다음에는 70%로 해 보세요.')
  assert.equal(S.finished(1), '제 빠르기로 끝까지 했어요.')
  assert.deepEqual([3, 4, 5, 6].map(S.lipName), ['낮게', '가운데', '높게', '6배음'])
})
