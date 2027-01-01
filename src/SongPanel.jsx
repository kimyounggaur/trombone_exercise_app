// 곡 연습의 화면. 차례와 박자는 song-practice.js가 맡고, 여기서는 그 모습을 그리고 누른 것을 전하기만 한다.
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Music2,
  Pause,
  Play,
  Repeat2,
  Volume2,
} from 'lucide-react'
import Staff from './Staff'
import { lipName, pairKey, spotText } from './score'
import { ALONG, LISTEN, ONE, SPOT, WALKS } from './song-practice'

const SEVEN = ['1', '2', '3', '4', '5', '6', '7']
const names = (...list) => list.filter(Boolean).join(' ')

/** 지금 음: 계이름, 악보(늘 낮은음자리표), 입술 높이, 슬라이드 자리, 안내 글 */
export function SongNow({ song }) {
  const { note, next, place, lips, run, text } = song
  const goal = next && next.place !== place ? next.place : null
  return (
    <section className="card current song-now">
      <div className="pitch-line">
        <div className="pitch">
          <strong>{note.name.split(' ').at(-1)}</strong>
          <span>{note.pitch}</span>
        </div>
        <div className="music-sheet">
          <Staff midi={note.midi} bass flats={note.flat} />
        </div>
        <div
          className="song-lips"
          role="img"
          aria-label={
            '입술 높이 ' +
            lipName(note.lip) +
            (next && next.lip !== note.lip ? ', 다음은 ' + lipName(next.lip) : '')
          }
        >
          <b>입술 높이</b>
          {lips.map((lip) => (
            <span
              key={lip}
              className={names(
                lip === note.lip && 'mark',
                next && lip === next.lip && lip !== note.lip && 'goal'
              )}
            >
              {lipName(lip)}
            </span>
          ))}
        </div>
      </div>
      <div className="slide-wrap">
        <div className="row between slide-title">
          <h3>슬라이드 포지션</h3>
          <div className="row alt">
            <strong>{place}번</strong>
          </div>
        </div>
        <div
          className="positions song-track"
          style={{ '--progress': ((Number(place) - 1) / 6) * 100 + '%' }}
          role="img"
          aria-label={'슬라이드 ' + place + '번' + (goal ? ', 다음은 ' + goal + '번' : '')}
        >
          {SEVEN.map((id) => (
            <span key={id} className={names(id === place && 'mark', id === goal && 'goal')}>
              {id}
            </span>
          ))}
        </div>
      </div>
      <p className="tip song-tip" aria-live={run ? 'off' : 'polite'}>
        <Lightbulb />
        <span>{text}</span>
      </p>
    </section>
  )
}

/** 계이름 줄: 지금 줄(두 마디)의 음마다 한 칸. 긴 음일수록 칸이 넓다 */
function Strip({ song }) {
  const { notes, lines, line, at, run, lit, breaths, spots } = song
  const [from, to] = lines[line]
  const cells = notes.slice(from, to)
  const hard = new Set(spots.map((s) => s.key))
  return (
    <ol
      className="song-strip"
      style={{ gridTemplateColumns: cells.map((x) => `minmax(0,${x.dur + 0.6}fr)`).join(' ') }}
    >
      {cells.map((x, i) => {
        const before = cells[i - 1],
          d = x.index - at,
          tough = before && before.note.midi !== x.note.midi && hard.has(pairKey(before.note, x.note)),
          rest = breaths.has(x.index)
        return (
          <li
            key={x.index}
            className={names(
              before && before.bar !== x.bar && 'bar',
              tough && 'hard',
              (x.dur < 1 || x.note.name.includes(' ')) && 'thin',
              rest && 'breath',
              d === 0 ? 'now' : d === 1 ? 'next' : d < 0 && run ? 'done' : ''
            )}
            aria-current={d === 0 ? 'step' : undefined}
            aria-label={[
              x.note.name + ' ' + x.note.pitch,
              x.note.place + '번',
              x.dur + '박',
              tough && '어려운 곳',
              rest && '불고 나서 숨 쉬기',
            ]
              .filter(Boolean)
              .join(', ')}
          >
            <strong>{x.note.name}</strong>
            <span>{x.note.place}번</span>
            {x.dur >= 2 && (
              <i>
                {Array.from({ length: x.dur }, (_, k) => (
                  <u key={k} className={d === 0 && k < lit ? 'lit' : undefined} />
                ))}
              </i>
            )}
          </li>
        )
      })}
    </ol>
  )
}

/** 어려운 곳: 짝을 고르는 단추 */
function Spots({ song, practice }) {
  return (
    <div className="song-spots" role="group" aria-label="연습할 두 음 고르기">
      {song.spots.map((s, i) => (
        <button key={s.key} aria-pressed={i === song.spot} onClick={() => practice.choose(i)}>
          <strong>
            {s.a.name} ↔ {s.b.name}
          </strong>
          <span>{spotText(s)}</span>
        </button>
      ))}
    </div>
  )
}

const starts = { [LISTEN]: '듣기', [SPOT]: '되풀이', [ALONG]: '시작' }

/** 곡 고르기, 계이름 줄, 네 걸음, 조작 단추 */
export function SongPanel({ song, practice }) {
  const { songs, pick, walk, line, lines, at, notes, run, loop, speed } = song
  return (
    <>
      <section className="card selection song-panel">
        <div className="row song-top">
          <label className="song-pick">
            <Music2 />
            <b>{song.title}</b>
            <ChevronDown />
            <select
              aria-label="곡 고르기"
              value={pick}
              onChange={(e) => {
                practice.open(Number(e.target.value))
                e.target.blur()
              }}
            >
              {songs.map((s, i) => (
                <option key={s.id} value={i}>
                  {s.title}
                </option>
              ))}
            </select>
          </label>
          <span className="song-key">{song.key}</span>
          <div className="row song-lines">
            <button title="앞 줄" disabled={walk === SPOT || !line} onClick={() => practice.line(-1)}>
              <ChevronLeft />
            </button>
            <span>{walk === SPOT ? '' : `${line + 1} / ${lines.length}줄`}</span>
            <button
              title="다음 줄"
              disabled={walk === SPOT || line === lines.length - 1}
              onClick={() => practice.line(1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
        {walk === SPOT ? <Spots {...{ song, practice }} /> : <Strip song={song} />}
        <div className="ranges seg song-walks" role="group" aria-label="연습 방법">
          {WALKS.map((name, i) => (
            <button key={name} aria-pressed={walk === i} onClick={() => practice.go(i)}>
              {name}
            </button>
          ))}
        </div>
        <div className="row song-acts">
          {walk === ONE ? (
            <>
              <button className="secondary" disabled={!at} onClick={() => practice.turn(-1)}>
                이전 음
              </button>
              <button className="secondary" onClick={practice.sing}>
                다시 듣기
              </button>
              <button className="primary" onClick={() => practice.turn(1)}>
                {at === notes.length - 1 ? '처음으로' : '다음 음'}
              </button>
            </>
          ) : (
            <>
              <button className="primary" onClick={practice.main}>
                {run ? <Pause /> : <Play />}
                {run ? '멈추기' : starts[walk]}
              </button>
              <button className="secondary" onClick={practice.speed}>
                빠르기 {Math.round(speed * 100)}%
              </button>
              {walk !== SPOT && (
                <button className="secondary" aria-pressed={loop} onClick={practice.loop}>
                  <Repeat2 />줄 되풀이
                </button>
              )}
            </>
          )}
        </div>
      </section>
      <footer className="song-keys">
        <span>
          <kbd>1</kbd> ~ <kbd>{songs.length}</kbd> 곡 고르기
        </span>
        <span>
          <kbd>←</kbd> <kbd>→</kbd> {walk === ONE ? '음 이동' : '줄 이동'}
        </span>
        <span>
          <kbd>Space</kbd> {walk === ONE ? '다음 음' : '시작 · 멈추기'}
        </span>
      </footer>
    </>
  )
}

/** 큰 화면(3D만 크게)에서 쓰는 단추 */
export function SongKeys({ song, practice }) {
  const { walk, run, note, line, lines, at } = song
  const one = walk === ONE
  return (
    <div className="expanded-controls row">
      <button
        title={one ? '이전 음' : '앞 줄'}
        disabled={one ? !at : walk === SPOT || !line}
        onClick={() => (one ? practice.turn(-1) : practice.line(-1))}
      >
        <ChevronLeft />
      </button>
      <button
        title={one ? '다시 듣기' : run ? '멈추기' : '시작'}
        onClick={one ? practice.sing : practice.main}
      >
        {one ? <Volume2 /> : run ? <Pause /> : <Play />}
        {note.name} {note.place}번
      </button>
      <button
        title={one ? '다음 음' : '다음 줄'}
        disabled={!one && (walk === SPOT || line === lines.length - 1)}
        onClick={() => (one ? practice.turn(1) : practice.line(1))}
      >
        <ChevronRight />
      </button>
    </div>
  )
}
