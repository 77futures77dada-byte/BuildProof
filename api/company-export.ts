import { owner, type ApiRequest, type ApiResponse } from './_lib/backend.js'

type ExportRecord = Record<string, unknown>
type ExportReport = { report?: ExportRecord; history?: ExportRecord[]; photos?: ExportRecord[] }
type ExportProject = {
  project?: ExportRecord
  stages?: ExportRecord[]
  reports?: ExportReport[]
  history?: ExportRecord[]
  issues?: ExportRecord[]
  tasks?: ExportRecord[]
  photos?: ExportRecord[]
}
type ExportRow = { company?: ExportRecord; projects?: ExportProject[] }
type ExportResponse = Omit<ApiResponse, 'status'> & { status(code: number): ExportResponse; setHeader(name: string, value: string): void; send(body: string): void }

function collectPhotoPaths(value: unknown, paths = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const item of value) collectPhotoPaths(item, paths)
  else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if ((key === 'storage_path' || key === 'photo_path') && typeof item === 'string') paths.add(item)
      else collectPhotoPaths(item, paths)
    }
  }
  return paths
}

export function collectExportPhotoPaths(data: ExportRow) {
  const paths = new Set<string>()
  for (const projectGroup of data.projects ?? []) {
    const projectId = typeof projectGroup.project?.id === 'string' ? projectGroup.project.id.toLowerCase() : ''
    if (!projectId) continue
    for (const path of collectPhotoPaths(projectGroup)) {
      if (path.toLowerCase().startsWith(`${projectId}/`)) paths.add(path)
    }
  }
  return paths
}

function attachSignedUrls(value: unknown, signed: Map<string, string>): unknown {
  if (Array.isArray(value)) return value.map((item) => attachSignedUrls(item, signed))
  if (!value || typeof value !== 'object') return value
  const result: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value)) {
    result[key] = attachSignedUrls(item, signed)
    if (key === 'storage_path' && typeof item === 'string') {
      result[key] = signed.has(item) ? item : null
      result.url = signed.get(item) ?? null
    }
    if (key === 'photo_path' && typeof item === 'string') {
      result[key] = signed.has(item) ? item : null
      result.photo_url = signed.get(item) ?? null
    }
  }
  return result
}

function csvCell(value: unknown) {
  let text = value == null ? '' : typeof value === 'string' ? value : JSON.stringify(value)
  if (/^[=+@\-\t\r]/.test(text)) text = `'${text}`
  return `"${text.replaceAll('"', '""')}"`
}

export function exportCsv(data: ExportRow) {
  const rows: unknown[][] = []
  for (const group of data.projects ?? []) {
    const project = group.project ?? {}
    const stages = new Map((group.stages ?? []).map(stage => [stage.id, stage]))
    for (const stage of group.stages ?? []) rows.push(['stage', project.name, stage.stage_name, stage.updated_at,
      stage.progress_percent, '', '', 0, ''])
    for (const { report = {}, photos = [] } of group.reports ?? []) {
      rows.push(['report', project.name, stages.get(report.project_stage_id)?.stage_name, report.created_at,
        report.claimed_percent ?? report.new_percent, report.status, report.author_name ?? report.reporter_id ?? report.worker_link_id,
        photos.length, photos.map(photo => photo.url ?? '').filter(Boolean).join(' ')])
    }
  }
  return '\uFEFF' + ['record_type,project,stage,date,percent,status,author,photo_count,photo_urls',
    ...rows.map(row => row.map(csvCell).join(','))].join('\r\n')
}

function setExportHeaders(res: ExportResponse, format: string) {
  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', 'attachment; filename="buildproof-export.csv"')
  } else {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Content-Disposition', 'attachment; filename="buildproof-export.json"')
  }
}

export default async function handler(req: ApiRequest, response: ApiResponse) {
  const res = response as ExportResponse
  if (req.method !== 'GET') return res.status(405).json({ error: 'method_not_allowed' })
  let caller
  try { caller = await owner(req) } catch { return res.status(500).json({ error: 'server_misconfigured' }) }
  if ('error' in caller) return res.status(caller.error === 'unauthorized' ? 401 : 403).json({ error: caller.error })
  const formatValue = req.query?.format
  const format = Array.isArray(formatValue) ? formatValue[0] : formatValue ?? 'json'
  if (format !== 'json' && format !== 'csv') return res.status(400).json({ error: 'invalid_export_format' })

  const { admin } = caller
  const { data: exportId, error: beginError } = await admin.rpc('begin_company_export', {
    p_company_id: caller.companyId, p_actor_id: caller.user.id, p_format: format,
  })
  if (beginError) return res.status(beginError.message.includes('export_rate_limit') ? 429 : 500)
    .json({ error: beginError.message.includes('export_rate_limit') ? 'export_rate_limit' : 'export_start_failed', ...(beginError.message.includes('export_rate_limit') ? { retry_after: 3600 } : {}) })
  const { data, error } = await admin.rpc('export_company_data', {
    p_company_id: caller.companyId, p_actor_id: caller.user.id,
  })
  if (error || !data) {
    await admin.rpc('finish_company_export', { p_export_id: exportId, p_actor_id: caller.user.id, p_outcome: 'failed', p_bytes: null })
    return res.status(500).json({ error: 'export_failed' })
  }
  const paths = [...collectExportPhotoPaths(data)]
  const signed = new Map<string, string>()
  for (let offset = 0; offset < paths.length; offset += 100) {
    const batch = paths.slice(offset, offset + 100)
    const { data: signedRows, error: signError } = await admin.storage.from('project-photos').createSignedUrls(batch, 86400)
    if (signError) {
      await admin.rpc('finish_company_export', { p_export_id: exportId, p_actor_id: caller.user.id, p_outcome: 'failed', p_bytes: null })
      return res.status(500).json({ error: 'signed_url_failed' })
    }
    batch.forEach((path, index) => {
      const url = signedRows?.[index]?.signedUrl
      if (url) signed.set(path, url)
    })
  }
  const result = attachSignedUrls(data, signed) as ExportRow
  const body = format === 'csv' ? exportCsv(result) : JSON.stringify(result, null, 2)
  const { error: finishError } = await admin.rpc('finish_company_export', {
    p_export_id: exportId, p_actor_id: caller.user.id, p_outcome: 'completed', p_bytes: Buffer.byteLength(body),
  })
  if (finishError) return res.status(500).json({ error: 'export_log_failed' })
  setExportHeaders(res, format)
  if (format === 'csv') return res.status(200).send(body)
  return res.status(200).json(result)
}
