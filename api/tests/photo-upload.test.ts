import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { createPhotoUploadHandler } from '../photo-upload.js'
import { sanitizePhoto } from '../_lib/photo.js'

const project = 'aa000000-0000-4000-8000-000000000001'
const stage = 'aa000000-0000-4000-8000-000000000002'
const jpeg = readFileSync('supabase/seed/photos/1.jpg')
function harness(role = 'worker', allowed = true, status = 'active', uploadError: { message: string; statusCode?: string } | null = null) {
  const uploaded: Buffer[] = []
  const caller = {
    auth: { async getUser() { return { data: { user: { id: 'user' } }, error: null } } },
    async rpc() { return { data: allowed, error: null } },
    from(table: string) {
      return { select() { return this }, eq() { return this }, async maybeSingle() {
        return { data: table === 'profiles' ? { role, company_id: 'company' } : table === 'projects' ? { id: project, status } : { id: stage }, error: null }
      } }
    },
  }
  const admin = { storage: { from: () => ({ async upload(path: string, bytes: Buffer, options: { contentType: string; upsert: boolean }) {
    assert.equal(path, `${project}/${stage}/photo.jpg`)
    assert.deepEqual(options, { contentType: 'image/jpeg', upsert: false })
    uploaded.push(bytes)
    return { error: uploadError }
  } }) } }
  const handler = createPhotoUploadHandler((() => ({ admin, caller: () => caller })) as never)
  const req = { method: 'POST', headers: { authorization: 'Bearer fixture' },
    body: { path: `${project}/${stage}/photo.jpg`, content_type: 'image/jpeg', base64: jpeg.toString('base64') } }
  const res = { code: 0, body: undefined as unknown, status(code: number) { this.code = code; return this }, json(body: unknown) { this.body = body } }
  return { handler, req, res, uploaded }
}
for (const role of ['gc', 'foreman', 'worker']) test(`${role} can upload a decoded image to an accessible stage`, async () => {
  const h = harness(role)
  await h.handler(h.req, h.res)
  assert.equal(h.res.code, 201)
  assert.equal(h.uploaded.length, 1)
  assert.equal((await sharp(h.uploaded[0]).metadata()).format, 'jpeg')
})
for (const [label, role, allowed, status, expected] of [
  ['retired client', 'client', true, 'active', 403], ['foreign project', 'gc', false, 'active', 403],
  ['paused project', 'gc', true, 'paused', 409], ['completed project', 'gc', true, 'completed', 409],
] as const) test(`${label} cannot upload`, async () => {
  const h = harness(role, allowed, status)
  await h.handler(h.req, h.res)
  assert.equal(h.res.code, expected)
  assert.equal(h.uploaded.length, 0)
})
for (const fake of [Buffer.from('<html>fake jpeg</html>'), Buffer.from([255, 216, 255, 60, 104, 116, 109, 108])])
  test('MIME label and JPEG prefix cannot replace a decodable image', async () => {
    const h = harness(); h.req.body.base64 = fake.toString('base64')
    await h.handler(h.req, h.res)
    assert.equal(h.res.code, 400)
    assert.deepEqual(h.res.body, { error: 'invalid_photo' })
    assert.equal(h.uploaded.length, 0)
  })
test('real PNG declared as JPEG is rejected', async () => {
  const h = harness(); h.req.body.base64 = (await sharp(jpeg).png().toBuffer()).toString('base64')
  await h.handler(h.req, h.res)
  assert.equal(h.res.code, 400); assert.equal(h.uploaded.length, 0)
})
test('server strips metadata and trailing payloads', async () => {
  const source = await sharp(jpeg).withExif({ IFD0: { Artist: 'fixture' } }).jpeg().toBuffer()
  const clean = await sanitizePhoto(Buffer.concat([source, Buffer.from('TRAILING_PRIVATE_PAYLOAD')]), 'image/jpeg')
  assert.equal((await sharp(clean).metadata()).exif, undefined)
  assert.equal(clean.includes(Buffer.from('TRAILING_PRIVATE_PAYLOAD')), false)
})
test('invalid path cannot enter worker-link storage namespace', async () => {
  const h = harness(); h.req.body.path = `${project}/worker-links/another-link/photo.jpg`
  await h.handler(h.req, h.res)
  assert.equal(h.res.code, 400); assert.equal(h.uploaded.length, 0)
})
test('malformed lazy JSON is 400', async () => {
  const h = harness()
  await h.handler({ ...h.req, get body() { throw new SyntaxError('invalid') } }, h.res)
  assert.equal(h.res.code, 400); assert.equal(h.uploaded.length, 0)
})
for (const [message, expected] of [['company_read_only', 403], ['storage_limit_exceeded', 413], ['project_paused', 409], ['offline', 422]] as const)
  test(`Storage ${message} preserves the guard response`, async () => {
    const h = harness('worker', true, 'active', { message })
    await h.handler(h.req, h.res)
    assert.equal(h.res.code, expected)
  })
test('duplicate path retains 409 for draft retry handling', async () => {
  const h = harness('worker', true, 'active', { message: 'Already exists', statusCode: '409' })
  await h.handler(h.req, h.res)
  assert.equal(h.res.code, 409)
  assert.deepEqual(h.res.body, { error: 'photo_already_exists' })
})
