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

  return {
    go,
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
