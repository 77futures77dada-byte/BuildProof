export async function listProjectFiles(storage, projectId, prefix = projectId) {
  const paths = []
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await storage.list(prefix, { limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } })
    if (error || !data) throw new Error('storage_list_failed')
    for (const item of data) {
      if (!item.name || item.name.includes('/') || item.name === '..' || item.name === '.') throw new Error('invalid_storage_name')
      const path = `${prefix}/${item.name}`
      if (item.id) paths.push(path)
      else paths.push(...await listProjectFiles(storage, projectId, path))
    }
    if (data.length < 1000) return paths
  }
}

export async function deleteCompany(admin, companyId, operator, execute = false) {
  const storage = admin.storage.from('project-photos')
  if (!execute) {
    const { data, error } = await admin.from('projects').select('id').eq('company_id', companyId)
    if (error) throw new Error('project_list_failed')
    const files = (await Promise.all((data ?? []).map(p => listProjectFiles(storage, p.id)))).flat()
    return { dry_run: true, company_id: companyId, projects: data?.length ?? 0, files: files.length }
  }
  const { data: job, error } = await admin.rpc('begin_company_deletion', { p_company_id: companyId, p_operator: operator })
  if (error || !job) throw new Error('deletion_start_failed')
  if (job.status === 'completed') return { job_id: job.id, status: 'completed' }
  if (job.status === 'storage_pending') {
    for (const project of job.project_ids) {
      const paths = await listProjectFiles(storage, project)
      for (let i = 0; i < paths.length; i += 100) {
        const { error: removeError } = await storage.remove(paths.slice(i, i + 100))
        if (removeError) throw new Error(`storage_delete_failed; retry job ${job.id}`)
      }
      if ((await listProjectFiles(storage, project)).length) throw new Error('storage_not_empty')
    }
    const { error: finishError } = await admin.rpc('finalize_company_deletion', { p_job_id: job.id })
    if (finishError) throw new Error(`database_delete_failed; retry job ${job.id}`)
  }
  for (const user of job.user_ids) {
    const { error: authError } = await admin.auth.admin.deleteUser(user)
    if (authError && authError.status !== 404 && authError.code !== 'user_not_found') throw new Error(`auth_delete_failed; retry job ${job.id}`)
  }
  const { error: completeError } = await admin.rpc('complete_company_deletion', { p_job_id: job.id })
  if (completeError) throw new Error('deletion_verification_failed')
  return { job_id: job.id, status: 'completed' }
}
