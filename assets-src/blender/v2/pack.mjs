/** GLB writer for a single storey. Keep named nodes and their local metre coordinates intact. */
import { readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'

const cache = resolve('node_modules/.cache/astra-v2')
const target = 'public/astra-v2'
const basis = process.env.BASISU || resolve(cache, 'node_modules/basisu/bin',
  process.platform === 'win32' ? 'win' : process.platform, process.arch,
  process.platform === 'win32' ? 'basisu.exe' : 'basisu')

async function exportGLB() {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
  const blocks = []
  let length = 0, decoded = 0
  const pad = n => (4 - n % 4) % 4
  function append(data) {
    const byteOffset = length
    blocks.push(data, Buffer.alloc(pad(data.length)))
    length += data.length + pad(data.length)
    return { buffer: 0, byteOffset, byteLength: data.length }
  }
  const meshopt = 'EXT_meshopt_compression', ktx = 'KHR_texture_basisu'
  const gltf = {
    asset: { version: '2.0', generator: 'BuildProof / Blender / meshoptimizer' },
    extensionsRequired: [meshopt], extensionsUsed: [meshopt, ktx],
    scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [],
    materials: [{ name: 'Atlas', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: .04, roughnessFactor: .58 } }],
    textures: [{ source: 0, extensions: { [ktx]: { source: 1 } } }],
  }
  function attribute(values, arity, Ctor, componentType, normalized = false, bounds = false) {
    const array = new Ctor(values)
    const raw = Buffer.from(array.buffer)
    const mode = arity === 1 ? 'TRIANGLES' : 'ATTRIBUTES'
    const count = array.length / arity
    const byteStride = arity * Ctor.BYTES_PER_ELEMENT
    const compressed = Buffer.from(MeshoptEncoder.encodeGltfBuffer(raw, count, byteStride, mode))
    const test = new Uint8Array(raw.length)
    MeshoptDecoder.decodeGltfBuffer(test, count, byteStride, compressed, mode)
    if (arity === 1) {
      // Triangle coding may rotate the three indices, preserving winding.
      const output = new Uint16Array(test.buffer)
      for (let i = 0; i < count; i += 3) {
        const rotation = array.subarray(i, i + 3).indexOf(output[i])
        if (rotation < 0 || output[i + 1] !== array[i + (rotation + 1) % 3] ||
            output[i + 2] !== array[i + (rotation + 2) % 3]) throw Error('Meshopt triangle')
      }
    } else if (!raw.equals(test)) throw Error('Meshopt roundtrip')
    const view = { buffer: 1, byteOffset: decoded, byteLength: raw.length,
      target: arity === 1 ? 34963 : 34962,
      extensions: { [meshopt]: { ...append(compressed), count, byteStride, mode } } }
    decoded += raw.length + pad(raw.length)
    const accessor = { bufferView: gltf.bufferViews.push(view) - 1, componentType, count, type: arity === 1 ? 'SCALAR' : 'VEC' + arity }
    if (normalized) accessor.normalized = true
    if (bounds) {
      const axes = [0, 1, 2].map(n => array.filter((_, i) => i % 3 === n))
      accessor.min = axes.map(axis => Math.min(...axis))
      accessor.max = axes.map(axis => Math.max(...axis))
    }
    return gltf.accessors.push(accessor) - 1
  }
  const meshes = JSON.parse(await readFile(cache + '/geometry.json', 'utf8'))
  for (const [name, { positions, normals, colors, uv, indices }] of Object.entries(meshes)) {
    if (positions.length / 3 >= 65535 || Math.max(...indices) >= positions.length / 3) throw Error(name)
    const attributes = {
      POSITION: attribute(positions, 3, Float32Array, 5126, false, true),
      NORMAL: attribute(normals, 3, Float32Array, 5126),
      COLOR_0: attribute(colors, 4, Uint8Array, 5121, true),
      TEXCOORD_0: attribute(uv, 2, Float32Array, 5126),
    }
    const primitive = { attributes, indices: attribute(indices, 1, Uint16Array, 5123), material: 0, mode: 4 }
    const mesh = gltf.meshes.push({ name, primitives: [primitive] }) - 1
    gltf.scenes[0].nodes.push(gltf.nodes.push({ name, mesh }) - 1)
  }

  await sharp(cache + '/raw.png').removeAlpha().png({ palette: true, colours: 128, dither: 0 }).toFile(cache + '/atlas.png')
  execFileSync(basis, ['-ktx2', '-q', '180', '-mipmap', '-file', 'atlas.png'], { cwd: cache, windowsHide: true })
  gltf.images = []
  for (const ext of ['png', 'ktx2']) {
    const bufferView = gltf.bufferViews.push(append(await readFile(cache + '/atlas.' + ext))) - 1
    gltf.images.push({ bufferView, mimeType: 'image/' + ext })
  }
  gltf.buffers = [{ byteLength: length }, { byteLength: decoded, extensions: { [meshopt]: { fallback: true } } }]
  const json = Buffer.from(JSON.stringify(gltf))
  const header = (...nums) => Buffer.from(Uint32Array.from(nums).buffer)
  const jsonChunk = Buffer.concat([header(json.length + pad(json.length), 0x4e4f534a), json, Buffer.alloc(pad(json.length), 32)])
  const glb = Buffer.concat([header(0x46546c67, 2, 20 + jsonChunk.length + length), jsonChunk, header(length, 0x004e4942), ...blocks])
  if (glb.length > 600000) throw Error('block.glb over budget')
  console.log('block.glb', glb.length, 'bytes', gltf.nodes.length, 'meshes')
  await writeFile(target + '/block.glb', glb)
}

async function webp(name) {
  const path = cache + '/' + name + '.png'
  for (const width of name === 'hero' ? [768, 1536] : [768]) {
    const suffix = name === 'hero' && width === 768 ? '-sm' : ''
    const dest = target + '/' + name + suffix + '.webp'
    const { data, info } = await sharp(path).resize(width).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    if (name === 'hero') {
      // Fade the shadow catcher to zero at the canvas boundary.
      for (let y = 0; y < width; y++) {
        for (let x = 0; x < width; x++) {
          const i = 4 * (y * width + x) + 3
          const dx = Math.min(x, width - x - 1) / width
          const dy = Math.min(y, width - y - 1) / width
          const shadow = Math.max(0, data[i] - 3) * .68 * Math.min(1, dx * 6) * Math.min(1, dy * 6)
          const upper = Math.min(1, (0.46 - y / width) * 8, (data[i] - 8) / 32)
          const solid = Math.max(0, Math.min(1, (data[i] - 168) / 86), upper)
          data[i] = Math.round(shadow * (1 - solid) + data[i] * solid)
        }
      }
    }
    const options = name === 'hero' ? { quality: 81, alphaQuality: 91 } : { quality: 87 }
    const { size } = await sharp(data, { raw: info }).webp(options).toFile(dest)
    console.log(dest, size, 'bytes')
  }
}

if (process.argv[2] === 'glb') await exportGLB()
else await webp(process.argv[2])
