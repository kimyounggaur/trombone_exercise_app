import { useEffect, useState, useRef, useSyncExternalStore } from 'react'
import {
  AudioLines,
  BookOpen,
  CircleHelp,
  ChevronLeft,
  ChevronRight,
  Keyboard,
  Music2,
  Settings,
  Volume2,
  VolumeX,
  Check,
} from 'lucide-react'
import { Stage } from './Stage'
import { Current, NoteKeys, QuizProgress } from './NotePanel'
import { Modal, AllNotes, SettingsPanel, Shortcuts, NoteTip, Guide, PositionNotes } from './Dialogs'
import { playNote, stopNote, setVolume } from './music'
import { ranges, extended, byMidi, defaultNote, shortcut, jump, quizSet } from './lesson'
import { SongNow, SongPanel, SongKeys } from './SongPanel'
import { makePractice } from './song-practice'

const practice = makePractice()

const modes = [
  ['learn', BookOpen, '운지 학습'],
  ['practice', AudioLines, '음계 연습'],
  ['song', Music2, '곡 연습'],
  ['quiz', CircleHelp, '퀴즈'],
]
const defaults = {
  speed: 1,
  reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  auto: true,
  volume: 75,
}
const storage = 'trombone.lesson.preferences.v1'
function initialPrefs() {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(storage)) }
  } catch {
    return defaults
  }
}
export default function App() {
  const [prefs, setPrefs] = useState(initialPrefs)
  const [current, setCurrent] = useState(defaultNote)
  const [mode, setMode] = useState('learn')
  const [modal, setModal] = useState('')
  const [positionId, setPositionId] = useState('3')
  const [expanded, setExpanded] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [replay, setReplay] = useState(0)
  const [message, setMessage] = useState('')
  const [running, setRunning] = useState(false)
  const [repeat, setRepeat] = useState(false)
  const [pace, setPace] = useState(1.5)
  const [quiz, setQuiz] = useState(null)
  const soundTimer = useRef(),
    messageTimer = useRef(),
    volumeMemory = useRef(prefs.volume || 75)

  const range = ranges[current.group] ?? extended
  const note = byMidi.get(quiz ? quiz.list[quiz.index] : current.midi)
  const place = (!quiz && current.alternate && note.alt) || note.position
  const done = !!quiz?.done
  const feedback = quiz?.answered
  const muted = prefs.volume === 0
  const song = useSyncExternalStore(practice.subscribe, practice.get)
  const singing = mode === 'song'

  useEffect(() => {
    practice.settings({ speed: prefs.speed, reduced: prefs.reduced, muted })
    setVolume(prefs.volume / 100)
    if (!muted) volumeMemory.current = prefs.volume
    else setPlaying(false)
    try {
      localStorage.setItem(storage, JSON.stringify(prefs))
    } catch {
      /* Private browsing */
    }
  }, [prefs])
  useEffect(() => {
    function visibility() {
      if (document.hidden) {
        setRunning(false)
        silence()
        practice.pause()
      }
    }
    document.addEventListener('visibilitychange', visibility)
    return () => document.removeEventListener('visibilitychange', visibility)
  }, [])

  const update = (changes) => setPrefs((p) => ({ ...p, ...changes }))
  function notify(text) {
    clearTimeout(messageTimer.current)
    setMessage(text)
    messageTimer.current = setTimeout(() => setMessage(''), 2100)
  }
  function silence() {
    stopNote()
    clearTimeout(soundTimer.current)
    setPlaying(false)
  }
  function sound(midi = note.midi, length = 1.6, force = false) {
    silence()
    if (muted) {
      if (!force) return
      update({ volume: volumeMemory.current })
      setVolume(volumeMemory.current / 100)
    }
    let seconds
    try {
      seconds = playNote(midi, length)
    } catch {
      seconds = 0
    }
    if (!seconds) {
      notify('이 브라우저에서는 소리를 재생할 수 없어요.')
      return
    }
    setPlaying(true)
    soundTimer.current = setTimeout(() => setPlaying(false), seconds * 1000)
  }
  function select(next, autoPlay = prefs.auto) {
    setRunning(false)
    silence()
    if (next.midi === current.midi && next.alternate === current.alternate && next.group === current.group)
      setReplay((r) => r + 1)
    setCurrent(next)
    if (autoPlay) sound(next.midi)
  }
  function step(n) {
    select(jump(current, n))
  }
  function open(type) {
    setRunning(false)
    practice.pause()
    setModal(type)
  }
  function chooseGroup(group) {
    select({ midi: ranges[group].values[0], group, alternate: false }, false)
  }
  function toggleAlt() {
    select({ ...current, alternate: !current.alternate })
  }
  function again() {
    if (prefs.reduced) notify('모션 줄이기가 켜져 있어요.')
    else setReplay((r) => r + 1)
  }
  function toggleRun() {
    if (running) {
      silence()
      setRunning(false)
      return
    }
    const midi = range.values.at(-1) === current.midi ? range.values[0] : current.midi
    setCurrent({ ...current, midi, alternate: false })
    sound(midi, pace * 0.85)
    setRunning(true)
  }
  useEffect(() => {
    if (!running) return
    const timer = setTimeout(() => {
      if (!repeat && range.values.at(-1) === current.midi) {
        setRunning(false)
        notify('음계 연습을 마쳤어요.')
        return
      }
      const next = jump(current, 1)
      setCurrent(next)
      sound(next.midi, pace * 0.85)
    }, pace * 1000)
    return () => clearTimeout(timer)
  }, [running, pace, repeat, current, prefs.volume])

  function startQuiz() {
    setQuiz({ list: quizSet(current.group), index: 0, answered: null, answers: [] })
  }
  function navigate(id) {
    if (mode === id && !done) return
    silence()
    setRunning(false)
    setMode(id)
    setExpanded(false)
    if (singing) practice.leave()
    if (id === 'song') practice.enter()
    if (id === 'quiz') startQuiz()
    else setQuiz(null)
  }
  function answer(id) {
    if (feedback || !quiz) return
    setQuiz({ ...quiz, answered: id, answers: [...quiz.answers, id === place] })
    if (prefs.auto) sound()
  }
  function nextQuestion() {
    if (!feedback) return
    silence()
    if (quiz.index === 4) setQuiz({ ...quiz, done: true })
    else setQuiz({ ...quiz, index: quiz.index + 1, answered: null })
  }
  useEffect(() => {
    function keydown(e) {
      if (
        modal ||
        e.isComposing ||
        e.metaKey ||
        e.repeat ||
        e.defaultPrevented ||
        e.target.closest?.('input,select,textarea,[contenteditable=true]')
      )
        return
      const plain = !e.ctrlKey && !e.altKey && !e.shiftKey
      if (singing && plain && practice.key(e)) {
        e.preventDefault()
        return
      }
      if (e.key === 'Escape' && expanded) {
        e.preventDefault()
        setExpanded(false)
        return
      }
      if (singing) return
      if (quiz) {
        const m = /^(?:Digit|Numpad)([1-7])$/.exec(e.code)
        if (plain && m && !done && !feedback) {
          if (place[0] === 'L' && m[1] === '7') return
          e.preventDefault()
          answer((place[0] === 'L' ? 'L' : '') + m[1])
        }
        return
      }
      const next = shortcut(e, current.group)
      if (next) {
        e.preventDefault()
        select(next)
        return
      }
      if (!plain) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        step(e.key === 'ArrowLeft' ? -1 : 1)
      } else if (e.code === 'Space' && !e.target.closest?.('button')) {
        e.preventDefault()
        if (mode === 'practice') toggleRun()
        else sound(note.midi, 1.6, true)
      } else if (e.code === 'KeyR') {
        e.preventDefault()
        again()
      }
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  })

  const mute = () => {
    if (!muted) silence()
    update({ volume: muted ? volumeMemory.current : 0 })
  }
  const exit = () => navigate('learn')
  return (
    <>
      <header>
        <div className="shell top-bar">
          <h1>
            <img src={import.meta.env.BASE_URL + 'logo.svg'} alt="" />
            트롬본 운지법 배우기
          </h1>
          <nav aria-label="학습 메뉴">
            {modes.map(([id, Icon, name]) => (
              <button key={id} aria-current={mode === id ? 'page' : undefined} onClick={() => navigate(id)}>
                <Icon />
                {name}
              </button>
            ))}
          </nav>
          <div className="tools row">
            <button onClick={mute} title={muted ? '소리 켜기' : '음소거'} aria-pressed={muted}>
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
            <button onClick={() => open('keys')} title="단축키 안내">
              <Keyboard />
            </button>
            <i />
            <button onClick={() => open('settings')} title="학습 설정">
              <Settings />
            </button>
          </div>
        </div>
      </header>
      <main className={'shell ' + (expanded ? 'large ' : '') + mode}>
        <div className="workspace">
          <Stage
            place={singing ? song.place : place}
            follow={singing && song.run ? practice.slide : null}
            places={singing ? song.places : null}
            count={singing ? song.count : 0}
            replay={replay}
            speed={prefs.speed}
            reduced={prefs.reduced}
            expanded={expanded}
            setExpanded={setExpanded}
            hidePin={quiz && !feedback}
          >
            {singing && <SongKeys {...{ song, practice }} />}
            {!quiz && !singing && (
              <div className="expanded-controls row">
                <button title="이전 음" onClick={() => step(-1)}>
                  <ChevronLeft />
                </button>
                <button
                  title="현재 음 듣기"
                  onClick={() => {
                    setRunning(false)
                    sound(note.midi, 1.6, true)
                  }}
                >
                  <Volume2 />
                  {note.name} {note.pitch}
                </button>
                <button title="다음 음" onClick={() => step(1)}>
                  <ChevronRight />
                </button>
              </div>
            )}
          </Stage>
          {singing ? (
            <SongNow song={song} />
          ) : !done ? (
            <Current
              {...{ note, place, step, playing, toggleAlt, quiz, answer, feedback, nextQuestion }}
              alternate={current.alternate}
              listen={() => {
                setRunning(false)
                sound(note.midi, 1.6, true)
              }}
              replay={() => {
                setRunning(false)
                again()
              }}
              showTip={() => open('tip')}
              showPosition={(id) => {
                setPositionId(id)
                open('position')
              }}
            />
          ) : (
            <div className="card results">
              <span>
                <Check />
              </span>
              <h2>퀴즈를 마쳤어요!</h2>
              <strong>{quiz.answers.filter(Boolean).length} / 5</strong>
              {quiz.list.map((midi, i) => (
                <div key={i} className="row between">
                  <span>
                    {byMidi.get(midi).name} ({byMidi.get(midi).pitch})
                  </span>
                  <span>{byMidi.get(midi).position}번</span>
                  <b>{quiz.answers[i] ? '정답' : '복습'}</b>
                </div>
              ))}
            </div>
          )}
        </div>
        {singing ? (
          <SongPanel {...{ song, practice }} />
        ) : quiz ? (
          <QuizProgress quiz={quiz} again={startQuiz} exit={exit} done={done} />
        ) : (
          <NoteKeys
            {...{ current, select, mode, running, toggleRun, step, pace, repeat, setRepeat }}
            setGroup={chooseGroup}
            openAll={() => open('all')}
            changePace={setPace}
          />
        )}
        {!quiz && !singing && (
          <footer>
            <button onClick={() => open('keys')}>
              <Keyboard size={18} />
              {current.group !== 3 && (
                <span>
                  <kbd>{range.key}</kbd> + <kbd>1</kbd> ~ <kbd>{range.values.length}</kbd> 음 선택
                </span>
              )}
              <span>
                <kbd>←</kbd> <kbd>→</kbd> 음 이동
              </span>
              <span>
                <kbd>Space</kbd> {mode === 'practice' ? '재생 · 정지' : '소리 듣기'}
              </span>
            </button>
          </footer>
        )}
      </main>
      {modal && (
        <Modal type={modal} close={() => setModal('')}>
          {modal === 'keys' && <Shortcuts />}
          {modal === 'position' && (
            <PositionNotes
              id={positionId}
              current={current}
              choose={(midi, alternate) => {
                setModal('')
                const group = range.values.includes(midi) ? current.group : 3
                select({ midi, group, alternate })
              }}
            />
          )}
          {modal === 'settings' && (
            <SettingsPanel
              {...{ prefs, update }}
              reset={() => {
                setPrefs(defaults)
                setPace(1.5)
                setRepeat(false)
              }}
              guide={() => open('guide')}
            />
          )}
          {modal === 'tip' && <NoteTip note={note} place={place} guide={() => open('guide')} />}
          {modal === 'guide' && <Guide />}
          {modal === 'all' && (
            <AllNotes
              midi={current.midi}
              choose={(midi) => {
                setModal('')
                select({ midi, group: 3, alternate: false })
              }}
            />
          )}
        </Modal>
      )}
      <div role="status" className="toast">
        {message}
      </div>
    </>
  )
}
