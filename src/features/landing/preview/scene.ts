// The generated, indexed single-module GLB has a fixed schema (assets-src/blender/v2/pack.mjs).
// The JS decoder also runs under the site's CSP without enabling WebAssembly compilation.
import { MeshoptDecoder } from 'meshoptimizer/meshopt_decoder_reference.js'
import type { Block, Job } from './model'

interface Slice { byteOffset: number; byteLength: number }
interface ModuleFile {
  nodes: { name: string; mesh: number }[]
  meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[]
  accessors: { bufferView: number; count: number; componentType: number }[]
  bufferViews: (Slice & { extensions: { EXT_meshopt_compression: Slice & { count: number; byteStride: number; mode: string } } })[]
  textures: { source: number }[]
  images: { bufferView: number }[]
}
export function unpack(bytes: ArrayBuffer) {
  const view = new DataView(bytes)
  const n = view.getUint32(12, true)
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) throw Error('Expected GLB 2')
  const file: ModuleFile = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, n)))
  const read = (s: Slice) => new Uint8Array(bytes, n + 28 + s.byteOffset, s.byteLength)
  function data(index: number) {
    const input = file.bufferViews[file.accessors[index].bufferView]
    const ext = input.extensions.EXT_meshopt_compression
    const raw = new Uint8Array(input.byteLength)
    MeshoptDecoder.decodeGltfBuffer(raw, ext.count, ext.byteStride, read(ext), ext.mode)
    return raw
  }
  // The KHR_texture_basisu alternate is exported for capable clients. Use its standard
  // PNG fallback here to avoid shipping a 0.5 MB WASM transcoder for one small atlas.
  const texture = read(file.bufferViews[file.images[file.textures[0].source].bufferView])
  return { file, data, texture }
}

const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 color;
layout(location=3) in vec2 uv;
uniform vec3 moveBy;
uniform vec2 camera;
out vec3 tint;
out vec2 tex;
void main(){
  vec3 p=position+moveBy-vec3(0.,camera.x,.5);
  vec3 forward=normalize(vec3(32.,28.,54.));
  vec3 right=normalize(cross(vec3(0.,1.,0.),forward));
  vec3 up=cross(forward,right);
  gl_Position=vec4(vec2(dot(p,right),dot(p,up))*2./camera.y,-dot(p,forward)/80.,1.);
  float key=max(0.,dot(normal,normalize(vec3(-.6,.9,.42))));
  float fill=max(0.,dot(normal,normalize(vec3(.8,.3,.2))));
  tint=color.rgb*(.54+.81*key+.18*fill);
  tex=uv;
}`
const fragment = `#version 300 es
precision highp float;
in vec3 tint;
in vec2 tex;
uniform sampler2D atlas;
uniform vec4 state;
uniform int pick;
out vec4 outColor;
void main(){
  if(pick>0){outColor=vec4(float(pick)/255.,0.,0.,1.);return;}
  vec3 rgb=pow(tint*texture(atlas,tex).rgb,vec3(.4545));
  if(state.x>.5) rgb=mix(vec3(.35,.15,.035),vec3(1.,.61,.14),step(.28,fract((gl_FragCoord.x-gl_FragCoord.y)/12.)));
  if(state.y>.5) rgb=vec3(.55,.67,.68);
  outColor=vec4(mix(rgb,vec3(.11,.46,.88),state.z)*state.w,state.y>.5?.34:1.);
}`

export interface Scene { update: (block: Block, selected: string | null) => void; dispose: () => void }
export async function createScene(canvas: HTMLCanvasElement, onPick: (id: string) => void, signal: AbortSignal): Promise<Scene> {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: false })
  if (!gl) throw Error('No WebGL2')
  const response = await fetch('/blueprint/block.glb', { signal })
  if (!response.ok) throw Error('Missing floor module')
  const { file, data, texture } = unpack(await response.arrayBuffer())
  const image = await createImageBitmap(new Blob([texture], { type: 'image/png' }))
  if (signal.aborted) { image.close(); throw Error('Unmounted') }
  const program = gl.createProgram()!
  const buffers: WebGLBuffer[] = []
  const atlas = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, atlas)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, image)
  gl.generateMipmap(gl.TEXTURE_2D)
  image.close()
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) ?? 'Shader')
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('Shader link')
  gl.useProgram(program)
  const [offset, camera, state, pick] = ['moveBy','camera','state','pick'].map(name => gl.getUniformLocation(program, name))
  const meshes = new Map<string, { vao: WebGLVertexArrayObject; count: number }>()
  for (const node of file.nodes) {
    const { attributes, indices } = file.meshes[node.mesh].primitives[0]
    const vao = gl.createVertexArray()!
    gl.bindVertexArray(vao)
    function upload(type: number, index: number) {
      const buf = gl!.createBuffer()!
      buffers.push(buf)
      gl!.bindBuffer(type, buf)
      gl!.bufferData(type, data(index), gl!.STATIC_DRAW)
    }
    for (const [i, key] of ['POSITION','NORMAL','COLOR_0','TEXCOORD_0'].entries()) {
      upload(gl.ARRAY_BUFFER, attributes[key])
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, [3,3,4,2][i], file.accessors[attributes[key]].componentType, i === 2, 0, 0)
    }
    upload(gl.ELEMENT_ARRAY_BUFFER, indices)
    meshes.set(node.name, { vao, count: file.accessors[indices].count })
  }

  type Piece = { job: Job; key: string; ghost: boolean; x: number; y: number; id: number }
  let pieces: Piece[] = []
  let current: Block, choice: string | null = null, frame = 0, started = 0
  let previous = new Map<string, number>()
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const amounts = new Map<string, number>()
  function draw(picking = false) {
    if (!current) return
    const time = motion.matches ? 1 : Math.min(1, (performance.now() - started) / 360)
    const ease = time < .5 ? 4 * time ** 3 : 1 - (-2 * time + 2) ** 3 / 2
    let largest = 0
    for (const j of current.jobs) {
      const from = previous.get(j.id) ?? 0
      const to = choice === j.id || choice === j.section + '-' + j.floor ? 1 : 0
      const amount = from + (to - from) * ease
      amounts.set(j.id, amount)
      largest = Math.max(largest, amount)
    }
    const size = Math.max(12 * current.sections.length * .86 + 10, current.floors * 3 + 9 + current.sections.length * 2)
    gl!.uniform2f(camera, current.floors * 1.6 - .1, size + largest * 9)
    gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT)
    gl!.enable(gl!.DEPTH_TEST)
    gl!.enable(gl!.BLEND)
    gl!.blendFuncSeparate(gl!.SRC_ALPHA, gl!.ONE_MINUS_SRC_ALPHA, gl!.ONE, gl!.ONE_MINUS_SRC_ALPHA)
    for (const p of pieces) {
      if (!p.job.percent && p.job.trade !== 'structure' && !amounts.get(p.job.id)) continue
      const mesh = meshes.get(p.key)
      if (!mesh) continue
      const amount = amounts.get(p.job.id) ?? 0
      // Pull the selected floor or trade out of the front face, keeping it on screen.
      gl!.uniform3f(offset, p.x + amount * 3, p.y + amount * 1.35, amount * 12)
      gl!.uniform4f(state, +(p.job.status === 'pending'), +p.ghost, amount * .42, 1 - .38 * (largest - amount))
      gl!.uniform1i(pick, picking ? p.id : 0)
      gl!.bindVertexArray(mesh.vao)
      gl!.drawElements(gl!.TRIANGLES, mesh.count, gl!.UNSIGNED_SHORT, 0)
    }
    if (!picking && time < 1) {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => draw())
    }
  }
  const resize = new ResizeObserver(() => {
    const size = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 1.6))
    canvas.width = canvas.height = size
    gl.viewport(0, 0, size, size)
    draw()
  })
  resize.observe(canvas)
  canvas.addEventListener('click', e => {
    const rect = canvas.getBoundingClientRect()
    const out = new Uint8Array(4)
    draw(true)
    gl.readPixels(Math.floor((e.clientX-rect.left)*canvas.width/rect.width), Math.floor((rect.bottom-e.clientY)*canvas.height/rect.height), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out)
    draw()
    const j = current.jobs[out[0] - 1]
    if (j) onPick(choice === j.section + '-' + j.floor ? choice : j.id)
  }, { signal })
  return {
    update(block, selected) {
      if (current !== block) {
        current = block
        pieces = []
        block.jobs.forEach((job, i) => {
          const x = (block.sections.indexOf(job.section) - (block.sections.length - 1) / 2) * 12
          const add = (key: string, ghost = false) => pieces.push({ job, key, ghost, x, y: (job.floor-1)*3.2, id: i+1 })
          if (job.trade === 'structure') {
            if (job.floor === 1) add('base_1')
            if (!job.percent) add('ghost_1', true)
            else if (job.percent < 100) add('form_1')
          }
          if (!job.percent) {
            if (job.trade !== 'structure') for (let k = 1; k <= 4; k++) add(job.trade + '_' + k, true)
            return
          }
          const count = Math.max(1, Math.round(job.percent / 25))
          for (let k = 1; k <= 4; k++)
            if (k <= count || job.trade === 'structure') add(job.trade + '_' + k, k > count)
        })
        pieces.sort((a,b) => +a.ghost - +b.ghost)
      }
      if (choice !== selected) {
        previous = new Map(amounts)
        choice = selected
        started = performance.now()
      }
      draw()
    },
    dispose() {
      resize.disconnect()
      cancelAnimationFrame(frame)
      for (const mesh of meshes.values()) gl.deleteVertexArray(mesh.vao)
      for (const buffer of buffers) gl.deleteBuffer(buffer)
      gl.deleteTexture(atlas)
      gl.deleteProgram(program)
    },
  }
}
