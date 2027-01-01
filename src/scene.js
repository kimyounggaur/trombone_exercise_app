import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  MathUtils,
  PerspectiveCamera,
  Float32BufferAttribute,
  Matrix4,
  PMREMGenerator,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createMotion } from './model/motion.js'

const { clamp, lerp } = MathUtils
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
const Z = V(0, 0, 1)
const ease = (x) => x * x * (3 - 2 * x)

export async function mountScene(canvas, pin, initial, onError) {
  const context = canvas.getContext('webgl2', {
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  if (!context) throw new Error('WebGL 2 unavailable')
  const gltf = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(import.meta.env.BASE_URL + 'model/trombone_hands_web.glb')
  const renderer = new WebGLRenderer({ canvas, context, antialias: true, alpha: true })
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.toneMappingExposure = 0.87
  const scene = new Scene()
  const camera = new PerspectiveCamera(23, 1, 0.01, 20)
  const generator = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const env = generator.fromScene(room, 0.035, 0.1, 100, { size: 128 })
  room.dispose()
  generator.dispose()
  scene.environment = env.texture
  const key = new DirectionalLight(0xfff5ec, 1.65)
  const edge = new DirectionalLight(0xe6efff, 1.05)
  edge.position.set(1, 1, -1)
  scene.add(gltf.scene, key, edge)
  const get = (name) => gltf.scene.getObjectByName(name)
  gltf.scene.updateMatrixWorld(true)
  let grip
  gltf.scene.traverse((o) => {
    if (o.isSkinnedMesh) o.frustumCulled = false
    if (!o.isMesh) return
    const m = o.material
    if (m.name === 'grip') grip = o
    if (m.name === 'Skin' || m.name === 'Nail') m.color.setRGB(0.87, 0.7, 0.62)
    if (m.name === 'Skin') {
      // Feather only the cut end of the forearm, using the bind pose.
      const base = o.skeleton.bones[0]
      const colors = o.geometry.getAttribute('color'),
        rgba = new Float32Array(colors.count * 4)
      const point = V(),
        bindToArm = base.matrixWorld.clone().invert().multiply(o.matrixWorld)
      for (let i = 0; i < colors.count; i++) {
        o.getVertexPosition(i, point).applyMatrix4(bindToArm)
        rgba.set(
          [colors.getX(i), colors.getY(i), colors.getZ(i), MathUtils.smoothstep(point.y, -0.065, 0.02)],
          4 * i
        )
      }
      o.geometry.setAttribute('color', new Float32BufferAttribute(rgba, 4))
      m.transparent = true
    }
    if (m.name === 'brass' || m.name === 'brass_in') {
      m.color = m.name === 'brass' ? new Color(0.98, 0.46, 0.073) : new Color(0.73, 0.29, 0.04)
      m.roughness = m.name === 'brass' ? 0.165 : 0.25
    }
  })
  const motion = createMotion(gltf)
  motion.show(initial)
  const gripCenter = V()
  if (grip) {
    grip.geometry.computeBoundingBox()
    grip.geometry.boundingBox.getCenter(gripCenter)
  }

  let width,
    height,
    raf,
    lastTime,
    view = 'whole',
    zoom = 1,
    spin = 0,
    tilt = 0
  let transition,
    replay,
    reduced = false,
    speed = 1,
    follow = null, // 곡 연습: 화면을 그릴 때마다 슬라이드의 자리를 묻는 함수
    steady = null, // 곡 연습: 전체 보기의 카메라를 이 슬라이드 거리(m)에 맞춰 세워 둔다
    dirty = true
  const focus = V()
  let distance = 1
  // All authored hand cameras track the grip in relation to the open slide.
  const handFrames = Object.keys(motion.positions).sort(
    (a, b) => motion.positions[a].slide_m - motion.positions[b].slide_m
  )
  const frame = (id) => {
    const cam = get('camera_right_top_' + id)
    return { x: motion.positions[id].slide_m, p: cam.position, q: cam.quaternion }
  }
  const frames = handFrames.map(frame)
  function pose() {
    const x = view === 'whole' && steady !== null ? steady : motion.slideMeters,
      ar = camera.aspect
    if (view === 'whole') {
      const dir = V(0.84, 0.19, 1).normalize()
      const compact = width < 620 && height < 360
      const portrait = ar < 0.86
      const scale = portrait
        ? (1.17 + 0.88 * x) * Math.max(1.04, 0.6 / ar)
        : Math.max(((1.11 + x * 0.89) / ar) * (compact ? 1.055 : 1), 0.606 + 0.38 * x)
      const aim = V(0.294 + 0.5 * x, -0.145 - 0.193 * x, -0.102)
      const q = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(dir, V(), V(0, 1, 0)))
      q.multiply(
        new Quaternion().setFromAxisAngle(
          Z,
          portrait ? 0.67 : clamp(-0.19 - (ar - 1.67) * 0.17 - (compact ? 0.131 : 0), -0.4, 0.05)
        )
      )
      return { target: aim, q, radius: scale / (2 * Math.tan((camera.fov * Math.PI) / 360)) }
    }
    let p, q, radius
    if (view === 'right') {
      const k = frames.findIndex((frame) => frame.x >= x)
      const b = frames[k < 0 ? frames.length - 1 : k],
        a = frames[k > 0 ? k - 1 : 0]
      const mix = k < 1 ? 1 : (x - a.x) / (b.x - a.x)
      p = a.p.clone().lerp(b.p, mix)
      q = a.q.clone().slerp(b.q, mix)
      radius = 0.47
    } else {
      const cameraLeft = get('camera_left_top_' + (motion.place[0] === 'L' ? 'F_on' : 'plain'))
      p = cameraLeft.position
      q = cameraLeft.quaternion.clone()
      radius = 0.49
    }
    const target = p.clone().addScaledVector(Z.clone().applyQuaternion(q), -radius)
    target.addScaledVector(V(0, 1, 0).applyQuaternion(q), height < 330 ? 0.029 : 0.016)
    return { target, q, radius: (radius * 1.19) / Math.min(1, ar) }
  }
  function draw() {
    let { target, q, radius } = pose()
    const mix = transition ? ease(transition.time / transition.length) : 1
    q.multiply(new Quaternion().setFromAxisAngle(V(0, 1, 0), spin)).multiply(
      new Quaternion().setFromAxisAngle(V(1, 0, 0), tilt)
    )
    if (transition) {
      target.lerp(transition.focus, 1 - mix)
      q.slerp(transition.q, 1 - mix)
    }
    distance = lerp(transition?.radius ?? radius, radius / zoom, mix)
    focus.copy(target)
    camera.quaternion.copy(q)
    camera.position.copy(Z).applyQuaternion(q).multiplyScalar(distance).add(focus)
    key.position.set(-0.45, 0.8, 1).applyQuaternion(q)
    renderer.render(scene, camera)
    if (!grip || !pin) return
    const pos = grip.localToWorld(gripCenter.clone()).project(camera)
    const x = width * (0.5 + pos.x / 2),
      y = height * (0.5 - pos.y / 2)
    pin.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'
    pin.style.visibility =
      view === 'whole' &&
      Math.abs(spin) < 0.8 &&
      Math.abs(tilt) < 0.55 &&
      !transition &&
      (follow || !motion.moving) &&
      !replay &&
      x > 40 &&
      x < width - 98 &&
      y > 48 &&
      y < height - (width < 620 ? 88 : 132)
        ? 'visible'
        : 'hidden'
  }
  function tick(time) {
    raf = null
    const dt = Math.min(0.12, (time - lastTime) / 1000)
    lastTime = time
    if (transition) {
      transition.time += dt
      if (transition.time >= transition.length) transition = null
    }
    if (replay && !motion.moving) {
      motion.go(replay, 0.68 / speed)
      replay = null
    }
    if (follow) {
      const at = follow()
      const moved = at && motion.between(at.from, at.to, at.u)
      if (moved || transition || dirty) draw() // 그대로이면 다시 그리지 않는다
    } else {
      motion.update(dt)
      draw()
    }
    dirty = false
    if (follow || motion.moving || transition || replay) raf = requestAnimationFrame(tick)
  }
  function invalidate() {
    dirty = true
    if (raf) return
    lastTime = performance.now()
    raf = requestAnimationFrame(tick)
  }
  function resize() {
    width = canvas.clientWidth || 1
    height = canvas.clientHeight || 1
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
    invalidate()
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(canvas)
  canvas.addEventListener('webglcontextlost', onError)
  resize()
  draw()
  function toView(name) {
    transition = reduced
      ? null
      : { time: 0, length: 0.42, focus: focus.clone(), radius: distance, q: camera.quaternion.clone() }
    zoom = 1
    spin = tilt = 0
    view = name
    invalidate()
  }
  return {
    settings(nextSpeed, reduce) {
      speed = nextSpeed
      reduced = reduce
      if (reduce) {
        transition = null
        motion.show(replay ?? motion.place)
        replay = null
        invalidate()
      }
    },
    /** 곡 연습: where()가 돌려주는 { from, to, u }에 슬라이드를 둔다. null이면 그만둔다 */
    follow(where) {
      follow = where
      if (follow) replay = null
      invalidate()
    },
    /** 곡 연습: 전체 보기의 카메라를 place까지 다 보이는 곳에 세워 둔다. 없으면 전처럼 슬라이드를 따라간다 */
    steady(place) {
      const next = place ? motion.positions[place].slide_m : null
      if (next === steady) return
      steady = next
      if (view === 'whole' && !reduced)
        transition = {
          time: 0,
          length: 0.42,
          focus: focus.clone(),
          radius: distance,
          q: camera.quaternion.clone(),
        }
      invalidate()
    },
    change(place, repeat = false) {
      if (follow) return
      replay = null
      if (reduced) motion.show(place)
      else if (repeat) {
        const rest = place === '1' ? '3' : place === 'L1' ? 'L3' : place[0] === 'L' ? 'L1' : '1'
        motion.go(rest, 0.38 / speed)
        replay = place
      } else motion.go(place, 0.57 / speed)
      invalidate()
    },
    toView,
    zoomBy(factor) {
      zoom = clamp(zoom * factor, 0.64, 3.75)
      invalidate()
    },
    rotate(dx, dy) {
      spin -= (dx / Math.min(width, height)) * 3.4
      tilt = clamp(tilt - (dy / Math.min(width, height)) * 3, -1.45, 1.45)
      invalidate()
    },
    dispose() {
      cancelAnimationFrame(raf)
      resizeObserver.disconnect()
      canvas.removeEventListener('webglcontextlost', onError)
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return
        o.geometry.dispose()
        Object.values(o.material).forEach((v) => v?.isTexture && v.dispose())
        o.material.dispose()
        o.skeleton?.dispose()
      })
      env.dispose()
      renderer.dispose()
    },
  }
}
