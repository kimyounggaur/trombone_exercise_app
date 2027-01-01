import { PropertyBinding } from 'three'
import { createPlayer } from './player.js'

/** The GLB stores each position as a slide distance and a left-thumb pose. */
export function createMotion(gltf) {
  const player = createPlayer({ PropertyBinding }, gltf)
  const slide = gltf.scene.getObjectByName('hand_slide')

  function go(position, durationSeconds) {
    const place = String(position)
    if (!Object.hasOwn(player.positions, place)) {
      throw new RangeError(`Unknown trombone position: ${place}`)
    }

    // The bundled player keeps the F attachment after a lever note. Restore
    // the standard tenor for numbered positions, even during a transition.
    if (!player.positions[place].lever && player.kind === 'F') player.tenor('plain')

    if (durationSeconds <= 0) {
      player.show(place)
    } else if (place !== player.place || player.moving) {
      player.go(place, 0, durationSeconds)
    }
  }

  // 곡 연습: from에서 to로 u(0~1)만큼 간 곳에 둔다. 앞서와 같으면 아무것도 하지 않고 false를 돌려준다.
  let last = null
  function between(from, to, u) {
    if (last?.from === from && last.to === to && last.u === u && last.x === slide.position.x) return false
    go(from, 0)
    if (to !== from && u > 0) {
      go(to, 1)
      player.update(u)
    }
    last = { from, to, u, x: slide.position.x }
    return true
  }

  return {
    go,
    between,
    show: (position) => go(position, 0),
    update(deltaSeconds) {
      if (!player.moving) return false
      player.update(Math.max(0, deltaSeconds))
      return true
    },
    glass: player.glass,
    positions: player.positions,
    get moving() {
      return player.moving
    },
    get place() {
      return player.place
    },
    get slideMeters() {
      return slide.position.x
    },
  }
}
