import * as THREE from 'three'
import { apartment } from './apartment'
import { STAGE_PARTS, type HouseRendererSnapshot, type StagePart } from './types'
import type { Callout } from './houseAnnotations'

export interface HouseSceneOptions {
  interactive: boolean
  initialAngle: number
  reducedMotion: boolean
  /** A tap/click picked a stage (null = background). */
  onPick: (part: StagePart | null) => void
  /** Playback moved on to a stage; null once it ends or is interrupted. */
  onPlaybackStage: (part: StagePart | null) => void
  onContextLost: () => void
}

export interface HouseScene {
  setProgress: (percents: Partial<Record<StagePart, number>>) => void
  select: (part: StagePart | null) => void
  play: (order: StagePart[]) => void
  stopPlayback: () => void
  setReducedMotion: (reduced: boolean) => void
  /** Stage callouts drawn over the model (name + percent on a leader). */
  setCallouts: (callouts: Callout[]) => void
  dispose: () => HouseRendererSnapshot
}

const shifts: Record<StagePart, [number, number, number]> = {
  foundation: [0,-1.6,0], frame: [-1.6,.6,0], roof: [0,1.9,0],
  windows: [0,0,2.4], electric: [.15,0,2.7], plumbing: [1.35,0,2.2], finish: [-1,0,2],
}

/** Seven instanced meshes. The schematic does not convert percentages into fictitious unit counts. */
export function createHouseScene(root: HTMLElement, options: HouseSceneOptions): HouseScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  const canvas = renderer.domElement
  const tag = document.createElement('span')
  tag.className = 'bp-model-tag'
  tag.hidden = true
  root.append(canvas, tag)
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-8,8,8,-8,.1,100)
  const key = new THREE.DirectionalLight(undefined, 2.15)
  key.position.set(-5,9,6)
  scene.add(key, new THREE.AmbientLight(undefined, 1.65))
  const surface = new THREE.BoxGeometry()
  const style = getComputedStyle(root)
  const blocks = apartment()
  const parts = STAGE_PARTS.map(part => {
    const pieces = blocks.filter(b => b[0] === part)
    const mesh = new THREE.InstancedMesh(surface, new THREE.MeshLambertMaterial(), pieces.length)
    mesh.name = part
    const colors = pieces.map(([,paint,x,y,z,w,h,d],i) => {
      mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(w,h,d).setPosition(x,y,z))
      return new THREE.Color(style.getPropertyValue('--'+paint).trim() || 'silver')
    })
    scene.add(mesh)
    return { part, mesh, colors, shift: new THREE.Vector3(...shifts[part]), distance: 0 }
  })
  let angle = options.initialAngle * Math.PI / 180
  let reduced = options.reducedMotion
  let selected: StagePart | null = null
  let progress: Partial<Record<StagePart,number>> = {}
  let frame = 0
  let last = 0
  let timer: number | undefined
  let playing = false
  let disposed = false
  function render(now: number) {
    frame = 0
    const step = reduced ? 1 : 1 - Math.exp(-Math.min(now-last,60)/125)
    last = now
    let moving = false
    for (const p of parts) {
      const target = selected === p.part ? 1 : 0
      p.distance += (target - p.distance)*step
      if (Math.abs(target-p.distance)<.005) p.distance = target
      else moving = true
      p.mesh.position.copy(p.shift).multiplyScalar(p.distance)
    }
    camera.position.set(Math.sin(angle)*22,13.3,Math.cos(angle)*22)
    camera.lookAt(0,3.8,0)
    renderer.render(scene,camera)
    if (moving) draw()
  }
  function draw() {
    if (!disposed && !frame) frame = requestAnimationFrame(render)
  }
  function tint() {
    const stone = new THREE.Color('lightgray')
    for (const {part, mesh, colors} of parts) {
      const percent = progress[part]
      const dim = selected ? (part === selected ? 0 : .86) : percent === undefined ? .92 : .47*(1-percent/100)
      colors.forEach((color,i)=>mesh.setColorAt(i,color.clone().lerp(stone,dim)))
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    draw()
  }
  const resize = new ResizeObserver(() => {
    const { clientWidth:w, clientHeight:h } = root
    if (!w || !h) return
    const aspect = w/h
    const size = Math.max(6.6, 6.85/aspect)
    camera.left = -size*aspect
    camera.right = size*aspect
    camera.top = size
    camera.bottom = -size
    camera.updateProjectionMatrix()
    renderer.setSize(w,h,false)
    draw()
  })
  resize.observe(root)
  let down: { x:number; y:number; angle:number; id:number; moved:boolean } | null = null
  function start(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0 || !options.interactive) return
    down = { x:e.clientX, y:e.clientY, angle, id:e.pointerId, moved:false }
    canvas.setPointerCapture(e.pointerId)
  }
  function drag(e: PointerEvent) {
    if (!down || down.id !== e.pointerId) return
    const dx = e.clientX-down.x
    if (Math.hypot(dx,e.clientY-down.y)>6) down.moved = true
    if (down.moved) { angle = down.angle - dx*.01; draw() }
  }
  function end(e: PointerEvent) {
    if (down?.id !== e.pointerId) return
    const tap = !down.moved
    down = null
    if (!tap || playing) return
    const rect = canvas.getBoundingClientRect()
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height),camera)
    const [hit] = ray.intersectObjects(parts.map(p=>p.mesh),false)
    const part = hit?.object.name as StagePart | undefined
    options.onPick(part && progress[part] !== undefined ? part : null)
  }
  const cancel = () => { down = null }
  const listeners = new AbortController()
  const opts = { signal: listeners.signal }
  canvas.addEventListener('pointerdown',start,opts)
  canvas.addEventListener('pointermove',drag,opts)
  canvas.addEventListener('pointerup',end,opts)
  canvas.addEventListener('pointercancel',cancel,opts)
  canvas.addEventListener('webglcontextlost',options.onContextLost,opts)
  function stopPlayback() {
    clearTimeout(timer)
    if (playing) {
      playing = false
      selected = null
      options.onPlaybackStage(null)
      tint()
    }
  }
  return {
    setProgress(values) { progress = values; tint() },
    select(part) { if (!playing) { selected = part; tint() } },
    setCallouts(values) {
      const entry = values.find(v=>v.part===selected)
      tag.hidden = !entry
      tag.textContent = entry ? entry.name+' · '+Math.round(entry.percent)+'%' : ''
    },
    setReducedMotion(value) { reduced = value; draw() },
    play(order) {
      stopPlayback()
      playing = true
      let index = 0
      function advance() {
        if (index >= order.length) return stopPlayback()
        selected = order[index++]
        options.onPlaybackStage(selected)
        tint()
        timer = window.setTimeout(advance, 1700)
      }
      advance()
    },
    stopPlayback,
    dispose() {
      disposed = true
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      resize.disconnect()
      listeners.abort()
      for (const { mesh } of parts) { mesh.dispose(); mesh.material.dispose() }
      surface.dispose()
      renderer.dispose()
      canvas.remove()
      tag.remove()
      return { ...renderer.info.memory, programs: renderer.info.programs?.length ?? 0 }
    },
  }
}
