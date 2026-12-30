import {
  AudioLines,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  LayoutGrid,
  Lightbulb,
  Music2,
  Piano,
  RotateCcw,
  Volume2,
  X,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat2,
  CircleCheck,
  ArrowRight,
  RefreshCcw,
} from 'lucide-react'
import Staff from './Staff'
import { byMidi, ranges, extended, instruction } from './lesson'

export function Current({
  note,
  place,
  alternate,
  step,
  listen,
  replay,
  playing,
  showTip,
  showPosition,
  toggleAlt,
  quiz,
  answer,
  feedback,
  nextQuestion,
}) {
  const lever = place.startsWith('L')
  const positions = Array.from({ length: lever ? 6 : 7 }, (_, i) => (lever ? 'L' : '') + (i + 1))
  const hidden = quiz && !feedback
  return (
    <section className="card current">
      <div className="row between current-top">
        <h2>
          <Music2 />
          {quiz ? '포지션 퀴즈' : '지금 배울 음'}
        </h2>
        {quiz ? (
          <strong className="quiz-count">{quiz.index + 1} / 5</strong>
        ) : (
          <div className="row step">
            <button onClick={() => step(-1)} title="이전 음">
              <ChevronLeft />
            </button>
            <button onClick={() => step(1)} title="다음 음">
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      <div className="pitch-line">
        <div className="pitch" aria-live="polite">
          <strong>{note.name}</strong>
          <span>{note.pitch}</span>
          {note.flatPitch && (
            <small>
              {note.flatName} · {note.flatPitch}
            </small>
          )}
        </div>
        <div className="music-sheet">
          <Staff midi={note.midi} />
        </div>
      </div>
      <div className="slide-wrap">
        <div className="row between slide-title">
          <h3>{hidden ? '어느 포지션일까요?' : '슬라이드 포지션'}</h3>
          <div className="row alt">
            {!quiz && note.alt && (
              <button onClick={toggleAlt} title="기본·대체 포지션 전환">
                <Repeat2 size={15} />
                {alternate ? '기본' : '대체'} {alternate ? note.position : note.alt}번
              </button>
            )}
            {!hidden && (
              <strong>
                {lever ? 'F관 ' : ''}
                {place}번
              </strong>
            )}
            {hidden && lever && <strong>F관</strong>}
          </div>
        </div>
        <div
          className={'positions' + (quiz ? ' guess' : '')}
          style={{
            '--progress': hidden ? '0%' : (positions.indexOf(place) / (positions.length - 1)) * 100 + '%',
          }}
          role="group"
          aria-label={hidden ? '기본 포지션 선택' : '슬라이드 ' + place + '번'}
        >
          {positions.map((id, i) => {
            const cls =
              (!hidden && id === place ? 'mark ' : '') +
              (feedback && feedback === id && id !== place ? 'wrong ' : '')
            return quiz ? (
              <button key={id} disabled={!!feedback} className={cls} onClick={() => answer(id)}>
                {id}
              </button>
            ) : (
              <button
                key={id}
                className={cls}
                aria-pressed={place === id}
                title={id + '번 포지션의 음 보기'}
                onClick={() => showPosition(id)}
              >
                {i + 1}
              </button>
            )
          })}
        </div>
      </div>
      {quiz ? (
        <p
          className={'feedback ' + (!feedback ? '' : feedback === place ? 'correct' : 'incorrect')}
          role="status"
        >
          {!feedback
            ? '숫자를 눌러 기본 포지션을 맞혀 보세요.'
            : feedback === place
              ? '정답이에요! ' + place + '번 포지션입니다.'
              : '기본 포지션은 ' + place + '번이에요.'}
        </p>
      ) : (
        <button className="tip" title="연주 방법 자세히 보기" onClick={showTip}>
          <Lightbulb />
          <span>{instruction(note, place)}</span>
          <ChevronRight />
        </button>
      )}
      <div className="actions">
        <button className="primary" onClick={listen} aria-label="소리 듣기">
          {playing ? <AudioLines className="sounding" /> : <Volume2 />}
          {playing ? '재생 중' : '소리 듣기'}
        </button>
        {quiz ? (
          <button disabled={!feedback} className="secondary" onClick={nextQuestion}>
            {quiz.index === 4 ? '결과 보기' : '다음 문제'}
            <ArrowRight />
          </button>
        ) : (
          <button className="secondary" onClick={replay}>
            <RotateCcw />
            동작 다시보기
          </button>
        )}
      </div>
    </section>
  )
}

export function Ranges({ group, setGroup }) {
  return (
    <div className="ranges seg" role="group" aria-label="음역 선택">
      {ranges.map(({ title }, idx) => (
        <button key={title} aria-pressed={group === idx} onClick={() => setGroup(idx)}>
          {title}
        </button>
      ))}
    </div>
  )
}

export function NoteKeys({
  current,
  select,
  setGroup,
  openAll,
  mode,
  running,
  toggleRun,
  pace,
  changePace,
  step,
  repeat,
  setRepeat,
}) {
  const range = ranges[current.group] ?? extended
  const practice = mode === 'practice'
  const isAll = range === extended
  const list = isAll
    ? range.values.slice(Math.min(35, Math.max(0, range.values.indexOf(current.midi) - 3))).slice(0, 8)
    : range.values
  return (
    <section className="card selection">
      <div className="row between choose-head">
        <h2>
          <Piano />
          {practice ? '음계 연습' : '음 선택'}
        </h2>
        <Ranges group={current.group} setGroup={setGroup} />
        <button className={'browse' + (isAll ? ' active' : '')} onClick={openAll}>
          <LayoutGrid />
          전체 음역
          <ChevronDown />
        </button>
      </div>
      <div className={'keys count-' + list.length}>
        {list.map((midi, i) => {
          const note = byMidi.get(midi)
          return (
            <button
              key={midi}
              className="key"
              aria-pressed={midi === current.midi}
              aria-label={note.name + ' ' + note.pitch}
              aria-keyshortcuts={
                isAll ? undefined : ['Control', 'Shift', 'Alt'][current.group] + '+' + (i + 1)
              }
              title={isAll ? note.pitch : range.key + ' + ' + (i + 1)}
              onClick={() => select({ midi, group: current.group, alternate: false })}
            >
              {!isAll && <kbd>{i + 1}</kbd>}
              <strong>{note.name}</strong>
              <span>{note.pitch}</span>
            </button>
          )
        })}
      </div>
      {practice && (
        <div className="transport row">
          <div className="row playback">
            <button
              title="처음부터"
              onClick={() => select({ midi: range.values[0], group: current.group, alternate: false })}
            >
              <SkipBack />
            </button>
            <button className="primary" onClick={toggleRun}>
              {running ? <Pause /> : <Play />}
              {running ? '일시 정지' : '연습 시작'}
            </button>
            <button title="다음 음으로" onClick={() => step(1)}>
              <SkipForward />
            </button>
          </div>
          <button aria-pressed={repeat} className="repeat" onClick={() => setRepeat(!repeat)}>
            <Repeat2 />
            반복
          </button>
          <label>
            음 간격{' '}
            <select value={pace} onChange={(e) => changePace(+e.target.value)}>
              {[1, 1.5, 2, 3].map((p) => (
                <option key={p} value={p}>
                  {p}초
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
    </section>
  )
}

export function QuizProgress({ quiz, again, exit, done }) {
  const made = quiz.answers.length
  const score = quiz.answers.filter(Boolean).length
  return (
    <div className={'card quiz-progress row' + (done ? ' done' : '')}>
      <div>
        <h2>
          <CircleCheck />
          {done ? '퀴즈 완료' : '포지션 맞히기'}
        </h2>
        <p>
          {made}문제 중 {score}문제 정답
        </p>
      </div>
      <div className="row score">
        {quiz.list.map((midi, i) => (
          <span className={i >= made ? '' : quiz.answers[i] ? 'good' : 'bad'} key={i}>
            {i >= made ? i + 1 : quiz.answers[i] ? <CircleCheck /> : <X />}
          </span>
        ))}
      </div>
      <div className="row">
        <button className="secondary" onClick={exit}>
          학습으로
        </button>
        <button className="primary" onClick={again}>
          <RefreshCcw />
          다시 풀기
        </button>
      </div>
    </div>
  )
}
