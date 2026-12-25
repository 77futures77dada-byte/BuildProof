import { readFile } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'

// Explicit opt-in; never run as part of tests/builds/migrations.
const locale = process.argv[2]
if (!['et', 'ru', 'en'].includes(locale) || !process.argv.includes('--upload')) {
  throw new Error('Usage: node scripts/upload-demo-photos.mjs et|ru|en --upload (after demo seed)')
}
const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required')
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const suffix = { ru: '1', et: '2', en: '3' }[locale]
const companyId = `a1500000-0000-4000-8000-00000000000${suffix}`
const { data: projects, error } = await admin.from('projects').select('id').eq('company_id', companyId)
if (error || !projects?.length) throw new Error('Seed the requested demo first')
const ids = projects.map(p => p.id)
const { data: photos, error: photoError } = await admin.from('photos').select('storage_path,report_id').in('project_id', ids)
if (photoError || new Set(photos?.map(p => p.report_id)).size < 3) throw new Error('Expected at least three demo reports')
let index = 0
for (const photo of photos) {
  if (!ids.some(id => photo.storage_path.startsWith(`${id}/demo-placeholder/`))) continue
  const bytes = await readFile(new URL(`../supabase/seed/photos/${index++ % 3 + 1}.jpg`, import.meta.url))
  const { error: uploadError } = await admin.storage.from('project-photos').upload(photo.storage_path, bytes, { contentType: 'image/jpeg', upsert: true })
  if (uploadError) throw new Error(`Demo upload failed: ${uploadError.message}`)
  const { data: downloaded, error: downloadError } = await admin.storage.from('project-photos').download(photo.storage_path)
  if (downloadError || downloaded.size !== bytes.length) throw new Error('Demo photo verification failed')
}
console.log(`Uploaded and verified ${index} demo photos; no Auth changes.`)
