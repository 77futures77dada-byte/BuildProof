import { createClient } from '@supabase/supabase-js'
import { deleteCompany } from './lib/delete-company.mjs'

const [companyId, flag, operator] = process.argv.slice(2)
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(companyId ?? '')
  || (flag && flag !== '--execute') || (flag === '--execute' && !operator)) {
  throw new Error('Usage: node scripts/delete-company.mjs COMPANY_UUID [--execute OPERATOR]. Default is read-only dry-run.')
}
const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) throw new Error('Server credentials required')
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
console.log(await deleteCompany(admin, companyId, operator, flag === '--execute'))
