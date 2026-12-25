import { bearer, clients, owner, UUID, type ApiRequest, type ApiResponse } from './_lib/backend.js'

type ClientView = {
  project_id?: string
  overall_confirmed_percent?: number | null
  last_confirmed_at?: string | null
  stages?: Array<{ review_code?: unknown; review_note?: unknown; photos?: Array<{ path: string; url?: string | null }> }>
  contractor_contact?: { company_name: string; name: string | null; phone?: string | null; email?: string | null }
}

async function signPhotos(admin: ReturnType<typeof clients>['admin'], data: ClientView | null) {
  for (const stage of data?.stages ?? []) {
    // Also protect deployments where the SQL Editor migration is still pending.
    delete stage.review_code
    delete stage.review_note
    const projectId = data?.project_id
    const photos = (stage.photos ?? []).filter((photo) => {
      if (!projectId || typeof photo.path !== 'string') return false
      return photo.path.split('/')[0] === projectId && !photo.path.split('/').includes('..')
    })
    const paths = photos.map((photo) => photo.path)
    if (!paths.length) { stage.photos = []; continue }
    const { data: signed } = await admin.storage.from('project-photos').createSignedUrls(paths, 3600)
    stage.photos = photos.map((photo, index) => {
      const { path: _path, ...safePhoto } = photo
      return { ...safePhoto, url: signed?.[index]?.signedUrl ?? null }
    }) as NonNullable<typeof stage.photos>
  }
  if (data) delete data.project_id
  return data
}

async function addContractorContact(admin: ReturnType<typeof clients>['admin'], data: ClientView | null) {
  if (!data?.project_id) return data
  const projectId = data.project_id
  const { data: project, error: projectError } = await admin.from('projects').select('company_id,responsible_gc_id').eq('id',projectId).maybeSingle()
  if (projectError || !project) throw new Error('contractor_contact_unavailable')
  const { data: company, error: companyError } = await admin.from('companies').select('name,contact_phone,contact_email').eq('id',project.company_id).maybeSingle()
  if (companyError || !company) throw new Error('contractor_contact_unavailable')
  let name: string | null = null
  if (project.responsible_gc_id) {
    const { data: profile, error } = await admin.from('profiles').select('full_name')
      .eq('id',project.responsible_gc_id).eq('company_id',project.company_id).eq('role','gc').maybeSingle()
    if (error) throw new Error('contractor_contact_unavailable')
    name = profile?.full_name?.trim() || null
  }
  return { ...data, contractor_contact: { company_name: company.name, name,
    phone: company.contact_phone ?? null, email: company.contact_email ?? null } }
}

export function createClientViewHandler(getClients: typeof clients = clients) {
return async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
  let admin
  try { admin = getClients().admin } catch { return res.status(500).json({ error: 'server_misconfigured' }) }
  if (req.method === 'GET') {
    const token = bearer(req)
    if (!token || token.length < 32 || token.length > 128) return res.status(401).json({ error: 'invalid_client_link' })
    const { data, error } = await admin.rpc('client_project_view', { p_token: token, p_project_id: null, p_owner_id: null })
    if (error) return res.status(401).json({ error: 'invalid_client_link' })
    try { return res.status(200).json(await signPhotos(admin, await addContractorContact(admin,data))) }
    catch { return res.status(500).json({ error: 'contractor_contact_unavailable' }) }
  }
  let caller
  try { caller = await owner(req) } catch { return res.status(500).json({ error: 'server_misconfigured' }) }
  if ('error' in caller) return res.status(caller.error === 'unauthorized' ? 401 : 403).json({ error: caller.error })
  const body = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {}
  if (typeof body.project_id !== 'string' || !UUID.test(body.project_id)) return res.status(400).json({ error: 'invalid_project_id' })
  const { data, error } = await caller.admin.rpc('client_project_view', {
    p_token: null,p_project_id: body.project_id,p_owner_id: caller.user.id,
  })
  if (error) return res.status(404).json({ error: 'project_not_found' })
  try { return res.status(200).json(await signPhotos(caller.admin, await addContractorContact(caller.admin,data))) }
  catch { return res.status(500).json({ error: 'contractor_contact_unavailable' }) }
}
}

export default createClientViewHandler()
