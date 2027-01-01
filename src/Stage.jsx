import { useEffect, useRef, useState } from 'react'
import { Box, Maximize, Minimize, Minus, Plus, RotateCcw, Rotate3d } from 'lucide-react'
import { distances } from './lesson'

const views = [
  ['whole', '전체 보기'],
  ['left', '왼손'],
  ['right', '오른손'],
]
// 3D가 안 되는 기기의 그림은 자리마다 카메라가 달라 벨의 크기가 다르다. 곡 연습에서는 가장 먼 자리의 그림에 맞춰 줄이고 옮긴다.
// 값은 scene.js의 pose()로 셈한 것이다. 그림의 너비는 칸에 꽉 차게 넣었을 때의 크기(5:3)다.
const posterFrame = (id, far) => {
  const height = (x) => Math.max((1.11 + 0.89 * x) / (5 / 3), 0.606 + 0.38 * x)
  const x = distances[id] / 100,
    end = distances[far] / 100
  const step = (x - end) / height(end)
  const shift = (n) => `calc(min(100cqw, 166.67cqh) * ${(n * step).toFixed(4)})`
  return `translate(${shift(0.2524)}, ${shift(0.0966)}) scale(${(height(x) / height(end)).toFixed(4)})`
}

// follow, places, count: 곡 연습에서만 쓴다. 슬라이드의 자리를 알려 주는 함수, 곡이 쓰는 자리들, 예비 박의 수
export function Stage({
  place,
  replay,
  speed,
  reduced,
  expanded,
  setExpanded,
  hidePin = false,
  follow = null,
  places = null,
  count = 0,
  children,
}) {
  const [view, setView] = useState('whole')
  const [status, setStatus] = useState('loading')
  const canvas = useRef(),
    pin = useRef(),
    scene = useRef(),
    initially = useRef(place)
  const touch = useRef(new Map())

  useEffect(() => {
    let disposed = false
    const fallback = (err) => {
      if (disposed) return
      console.warn('3D 화면을 열 수 없어 운지 그림을 표시합니다.', err)
      scene.current?.dispose()
      scene.current = null
      setStatus('fallback')
    }
    import('./scene.js')
      .then(async ({ mountScene }) => {
        if (disposed) return
        const viewer = await mountScene(canvas.current, pin.current, initially.current, fallback)
        if (disposed) return viewer.dispose()
        scene.current = viewer
        setStatus('ready')
      })
      .catch(fallback)
    return () => {
      disposed = true
      scene.current?.dispose()
    }
  }, [])
  useEffect(() => {
    scene.current?.settings(speed, reduced)
  }, [speed, reduced, status])
  const far = places?.at(-1) ?? null
  useEffect(() => {
    scene.current?.follow(follow)
    scene.current?.change(place)
  }, [status, place, follow])
  useEffect(() => {
    scene.current?.steady(far)
  }, [status, far])
  useEffect(() => {
    if (replay) scene.current?.change(place, true)
  }, [replay])
  useEffect(() => {
    if (status === 'ready' && view !== 'whole') scene.current.toView(view)
  }, [status])
  function switchView(id) {
    setView(id)
    scene.current?.toView(id)
  }
  function begin(e) {
    if (status !== 'ready') return
    canvas.current.setPointerCapture(e.pointerId)
    touch.current.set(e.pointerId, [e.clientX, e.clientY])
  }
  function move(e) {
    const map = touch.current,
      prev = map.get(e.pointerId)
    if (!prev) return
    const point = [e.clientX, e.clientY]
    if (map.size === 2) {
      const second = [...map.values()].find((a) => a !== prev)
      const dist = (pt) => Math.max(1, Math.hypot(second[0] - pt[0], second[1] - pt[1]))
      scene.current?.zoomBy(dist(point) / dist(prev))
    } else if (map.size === 1) scene.current?.rotate(point[0] - prev[0], point[1] - prev[1])
    map.set(e.pointerId, point)
  }
  function key(e) {
    if (!['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', '+', '-', '='].includes(e.key)) return
    e.preventDefault()
    e.stopPropagation()
    const dx = e.key === 'ArrowRight' ? 35 : e.key === 'ArrowLeft' ? -35 : 0
    const dy = e.key === 'ArrowUp' ? -35 : e.key === 'ArrowDown' ? 35 : 0
    if (dx || dy) scene.current?.rotate(dx, dy)
    else scene.current?.zoomBy(e.key === '-' ? 0.8 : 1.25)
  }
  const posterOf = (id) =>
    import.meta.env.BASE_URL + 'model/' + (view === 'whole' ? 'whole-' : '') + id + '.webp'
  const posterFile = posterOf(place)
  useEffect(() => {
    if (status === 'fallback') places?.forEach((id) => (new Image().src = posterOf(id)))
  }, [status, view, places])
  const frame = far && view === 'whole' ? posterFrame(place, far) : null
  return (
    <section className={'stage card ' + status + (expanded ? ' expanded' : '')} aria-label="트롬본 3D 운지">
      {status !== 'ready' && (
        <div
          className={'poster ' + view}
          style={{
            backgroundImage: 'url(' + posterFile + ')',
            transform: frame ?? undefined,
          }}
        />
      )}
      {count > 0 && (
        <div className="song-count" aria-hidden="true">
          {count}
        </div>
      )}
      <canvas
        aria-label="트롬본 모형. 드래그나 방향키로 회전, 두 손가락으로 확대 및 축소"
        ref={canvas}
        tabIndex={status === 'ready' ? 0 : -1}
        onKeyDown={key}
        onPointerDown={begin}
        onPointerMove={move}
        onLostPointerCapture={(e) => touch.current.delete(e.pointerId)}
      />
      <div ref={pin} className="pin" aria-hidden="true" hidden={hidePin}>
        <i />
        <b>{place}번 포지션</b>
      </div>
      <div className="seg views" role="group" aria-label="보는 방향">
        {views.map(([id, name]) => (
          <button aria-pressed={view === id} key={id} onClick={() => switchView(id)}>
            {id === 'whole' && <Box size={17} />}
            {name}
          </button>
        ))}
      </div>
      <button
        className="maximize floating"
        onClick={() => setExpanded(!expanded)}
        title={expanded ? '큰 화면 닫기' : '큰 화면으로 보기'}
      >
        {expanded ? <Minimize /> : <Maximize />}
      </button>
      {expanded && children}
      <div className="stage-hint">
        <Rotate3d size={21} />
        {status === 'ready'
          ? '드래그하여 회전'
          : status === 'loading'
            ? '3D 모델 불러오는 중'
            : '운지 그림 보기'}
      </div>
      {status === 'ready' && (
        <div className="cam-controls">
          <div className="floating">
            <button
              title="축소"
              onClick={() => {
                scene.current.zoomBy(0.8)
              }}
            >
              <Minus />
            </button>
            <i />
            <button
              title="확대"
              onClick={() => {
                scene.current.zoomBy(1.25)
              }}
            >
              <Plus />
            </button>
          </div>
          <button className="floating" title="시점 초기화" onClick={() => switchView(view)}>
            <RotateCcw />
          </button>
        </div>
      )}
    </section>
  )
}
