import { useEffect, useRef } from 'react'
import { Keyboard, X, Settings, LayoutGrid, Lightbulb, BookOpen, RotateCcw, ExternalLink } from 'lucide-react'
import { notes } from './music'
import { ranges, distances } from './lesson'

const titles = {
  keys: [Keyboard, '단축키 안내'],
  all: [LayoutGrid, '전체 음역'],
  settings: [Settings, '학습 설정'],
  tip: [Lightbulb, '연주 방법'],
  position: [BookOpen, '포지션별 음'],
  guide: [BookOpen, '트롬본 기초'],
}
export function Modal({ type, close, children }) {
  const ref = useRef()
  const [Icon, title] = titles[type]
  useEffect(() => {
    const node = ref.current
    node.showModal()
    const last = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      node.close()
      document.body.style.overflow = last
    }
  }, [])
  return (
    <dialog
      className={'modal ' + type}
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal-inner">
        <div className="row between dialog-heading">
          <h2 id="dialog-title">
            <Icon />
            {title}
          </h2>
          <button title="닫기" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function AllNotes({ midi, choose }) {
  return (
    <>
      <p>낮은 라♯(A♯1)부터 높은 파(F5)까지 43개 음을 연습할 수 있어요.</p>
      {[1, 2, 3, 4, 5].map((n) => (
        <div key={n} className="octave">
          <h3>{n}옥타브</h3>
          <div>
            {notes
              .filter((note) => note.pitch.endsWith(n))
              .map((note) => (
                <button
                  key={note.midi}
                  className={note.flatName ? 'accidental' : ''}
                  aria-pressed={midi === note.midi}
                  onClick={() => choose(note.midi)}
                >
                  {note.name}
                  <span>{note.pitch}</span>
                </button>
              ))}
          </div>
        </div>
      ))}
      <p>F관이 필요한 C2~D♯2에서는 레버를 누르는 동작도 보여 드려요. 표에 없는 B1은 제외했습니다.</p>
    </>
  )
}

export function PositionNotes({ id, choose, current }) {
  const choices = notes.filter((note) => note.position === id || note.alt === id)
  return (
    <div className="pos-detail">
      <h3>
        {id}번 포지션{distances[id] ? ' · 약 ' + distances[id] + 'cm' : ' · 슬라이드 닫기'}
      </h3>
      <p>
        {id.startsWith('L') ? '왼손 엄지로 F관 레버를 누르세요. ' : ''}
        {choices.length > 1
          ? '같은 자리에서 입술의 진동 속도를 바꿔 다른 배음을 내 보세요.'
          : '음을 눌러 손 모양과 소리를 확인하세요.'}
      </p>
      <div>
        {choices.map((note) => {
          const alternate = note.alt === id
          return (
            <button
              key={note.midi}
              aria-pressed={current.midi === note.midi && current.alternate === alternate}
              onClick={() => choose(note.midi, alternate)}
            >
              <strong>
                {note.name} {note.pitch}
              </strong>
              <small>
                {alternate ? '대체 · ' : ''}제{alternate ? note.altPartial : note.partial}배음
              </small>
            </button>
          )
        })}
      </div>
      <p>거리는 슬라이드를 닫은 위치에서 잰 어림값이에요.</p>
    </div>
  )
}
export function Shortcuts() {
  return (
    <>
      <dl className="shortcuts">
        {ranges.map((r) => (
          <div key={r.key}>
            <dt>{r.title}</dt>
            <dd>
              <kbd>{r.key}</kbd> + <kbd>1</kbd> ~ <kbd>{r.values.length}</kbd>
            </dd>
          </div>
        ))}
        <div>
          <dt>현재 음역 선택</dt>
          <dd>
            <kbd>1</kbd> ~ <kbd>8</kbd>
          </dd>
        </div>
        <div>
          <dt>이전 음과 다음 음</dt>
          <dd>
            <kbd>←</kbd> <kbd>→</kbd>
          </dd>
        </div>
        <div>
          <dt>현재 음 듣기</dt>
          <dd>
            <kbd>Space</kbd>
          </dd>
        </div>
        <div>
          <dt>동작 다시보기</dt>
          <dd>
            <kbd>R</kbd>
          </dd>
        </div>
        <div>
          <dt>곡 연습: 곡 고르기, 앞뒤 줄, 시작과 멈추기</dt>
          <dd>
            <kbd>1</kbd> ~ <kbd>5</kbd> <kbd>←</kbd> <kbd>→</kbd> <kbd>Space</kbd>
          </dd>
        </div>
        <div>
          <dt>창 닫기</dt>
          <dd>
            <kbd>Esc</kbd>
          </dd>
        </div>
      </dl>
      <p>
        브라우저가 Ctrl 또는 Alt 조합을 먼저 사용할 수 있어요. 그럴 때는 음역을 선택한 다음 숫자만 누르세요.
        전체 음역은 방향키로 이동할 수 있어요.
      </p>
    </>
  )
}
export function SettingsPanel({ prefs, update, reset, guide }) {
  return (
    <div className="options">
      <label className="option">
        음량
        <input
          aria-label="음량"
          type="range"
          min={0}
          max={100}
          value={prefs.volume}
          onChange={(e) => update({ volume: Number(e.target.value) })}
        />
        <span>{prefs.volume}%</span>
      </label>
      <label className="option">
        음 선택 시 소리 듣기
        <input
          type="checkbox"
          role="switch"
          checked={prefs.auto}
          onChange={() => update({ auto: !prefs.auto })}
        />
      </label>
      <div className="option">
        동작 속도
        <div className="seg ranges">
          {[
            [0.55, '느리게'],
            [1, '보통'],
            [1.6, '빠르게'],
          ].map(([speed, title]) => (
            <button
              key={speed}
              aria-pressed={prefs.speed === speed && !prefs.reduced}
              onClick={() => update({ speed, reduced: false })}
            >
              {title}
            </button>
          ))}
        </div>
      </div>
      <label className="option">
        모션 줄이기
        <input
          role="switch"
          type="checkbox"
          checked={prefs.reduced}
          onChange={() => update({ reduced: !prefs.reduced })}
        />
      </label>
      <div className="row between end-options">
        <button onClick={reset}>
          <RotateCcw />
          설정 초기화
        </button>
        <button onClick={guide}>
          <BookOpen />
          트롬본 기초
        </button>
      </div>
    </div>
  )
}
export function NoteTip({ note, place, guide }) {
  const partial = place === note.position ? note.partial : note.altPartial
  const nearby = notes.filter((n) => n.position === place && n.midi !== note.midi)
  return (
    <div className="article">
      <h3>
        {note.name} ({note.pitch}){note.flatPitch ? ' = ' + note.flatName + ' (' + note.flatPitch + ')' : ''}
      </h3>
      <p>
        {place.startsWith('L') ? 'F관이 달린 트롬본에서 왼손 엄지로 레버를 누르세요. ' : ''}
        {distances[place] === 0
          ? '슬라이드를 끝까지 당긴 자리에서 시작하세요.'
          : '슬라이드를 닫은 자리에서 약 ' + distances[place] + 'cm 밀어 ' + place + '번 포지션을 잡으세요.'}
        {note.pullIn ? ' 이 음은 표시보다 살짝 당겨야 음정이 맞아요.' : ''}
      </p>
      <h3>제{partial}배음 내기</h3>
      <p>
        먼저 ‘소리 듣기’로 음높이를 기억하세요.{' '}
        {note.midi >= 67
          ? '입꼬리를 안정시키고 입술 사이를 조금 좁혀 빠른 바람을 보내세요. 마우스피스를 입에 세게 누르지 마세요.'
          : note.midi < 48
            ? '턱과 입술에 힘을 풀고 깊게 들이쉰 숨을 넉넉하게 보내세요.'
            : '입꼬리를 가볍게 잡고 ‘투’ 하듯 숨을 일정하게 내보내세요. 입술의 진동 속도를 조절해 들은 음을 찾아보세요.'}
      </p>
      {nearby.length > 0 && (
        <p>
          같은 자리에서{' '}
          {nearby
            .slice(0, 4)
            .map((n) => n.pitch)
            .join(', ')}
          도 낼 수 있어요. 입술이 빠르게 진동할수록 더 높은 소리가 나요.
        </p>
      )}
      {note.alt && (
        <p>
          이 음은 기본 {note.position}번과 대체 {note.alt}번으로 모두 낼 수 있어요.
        </p>
      )}
      <p className="minor">
        거리와 손 모양은 연습용 예시예요. 악기와 연주자에 따라 달라지므로 튜너로 확인하세요.
      </p>
      <button className="secondary" onClick={guide}>
        <BookOpen />
        트롬본 기초
      </button>
    </div>
  )
}
export function Guide() {
  return (
    <div className="article">
      <h3>1. 왼손으로 악기를 받쳐요</h3>
      <p>
        어깨를 편 채 왼손으로 악기를 받치고, 검지는 마우스피스 쪽 관에 걸치세요. 나머지 세 손가락은 두 가로대
        사이로 넣어 아래 관을 감싸요.
      </p>
      <h3>2. 오른손으로 슬라이드를 움직여요</h3>
      <p>
        오른손 엄지와 검지, 중지로 파란 가로대를 가볍게 잡으세요. 가장 가까운 자리가 1번이에요. 같은 배음에서
        한 자리씩 밀면 반음씩 낮아져요. F관의 L1~L6은 레버를 누르고 잡는 여섯 자리예요.
      </p>
      <h3>3. 입술로 음높이를 바꿔요</h3>
      <p>
        ‘투’ 하고 숨을 내보내며 입술을 진동시켜요. 같은 포지션에서 낼 수 있는 서로 다른 높이의 소리를
        배음이라고 해요. 예를 들어 1번에서 레(D4)와 파(F4)를 번갈아 들어 보세요.
      </p>
      <h3>4. 계이름을 읽어요</h3>
      <p>
        가온 도(C4)부터는 높은음자리표를 사용해요. 그 아래는 낮은음자리표로 표시해요. ♯은 반음 높이고 ♭은 반음
        낮추는 기호예요. 화면의 음이름과 들리는 합성 연습음의 높이는 같아요.
      </p>
      <div className="sources">
        <a
          href="https://www.yamaha.com/en/musical_instrument_guide/trombone/play/play002.html"
          target="_blank"
          rel="noreferrer"
        >
          야마하 포지션표 <ExternalLink />
        </a>
        <a href={import.meta.env.BASE_URL + 'model/LICENSES.txt'} target="_blank" rel="noreferrer">
          3D 모델 라이선스 <ExternalLink />
        </a>
      </div>
    </div>
  )
}
