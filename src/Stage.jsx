import { useEffect, useRef, useState } from 'react'
import { Box, Maximize, Minimize, Minus, Plus, RotateCcw, Rotate3d } from 'lucide-react'

const views = [
  ['whole', '전체 보기'],
  ['left', '왼손'],
  ['right', '오른손'],
]
export function Stage({ place, replay, speed, reduced, expanded, setExpanded, hidePin = false, children }) {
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
  useEffect(() => {
    scene.current?.change(place)
  }, [status, place])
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
  const posterFile =
    import.meta.env.BASE_URL + 'model/' + (view === 'whole' ? 'whole-' : '') + place + '.webp'
  return (
    <section className={'stage card ' + status + (expanded ? ' expanded' : '')} aria-label="트롬본 3D 운지">
      {status !== 'ready' && (
        <div className={'poster ' + view} style={{ backgroundImage: 'url(' + posterFile + ')' }} />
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
