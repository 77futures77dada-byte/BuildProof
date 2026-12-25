import { supabase } from './supabaseClient'

/** Authenticated uploads pass through server-side image decoding before Storage. */
export async function uploadValidatedPhoto(path: string, photo: Blob) {
  const { data, error: sessionError } = await supabase.auth.getSession()
  if (sessionError || !data.session) return { error: { message: 'authentication_required', status: 401 } }
  const bytes = new Uint8Array(await photo.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  const response = await fetch('/api/photo-upload', {
    method: 'POST', headers: { Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, content_type: 'image/jpeg', base64: btoa(binary) }),
  })
  const result = await response.json().catch(() => ({})) as { error?: string }
  return { error: response.ok ? null : { message: result.error ?? 'photo_upload_failed', status: response.status, statusCode: String(response.status) } }
}
