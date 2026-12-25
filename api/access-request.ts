import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import { clients, type ApiRequest, type ApiResponse } from './_lib/backend.js'

export function createAccessRequestHandler(getClients: typeof clients = clients) {
  return async (req: ApiRequest, res: ApiResponse) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'invalid' })
    let body = req.body
    if (typeof body === 'string') {
      if (Buffer.byteLength(body) > 4096) return res.status(400).json({ error: 'invalid' })
      try { body = JSON.parse(body) } catch { return res.status(400).json({ error: 'invalid' }) }
    }
    const b = body && typeof body === 'object' ? body as Record<string, unknown> : {}
    const field = (key: string) => typeof b[key] === 'string' ? (b[key] as string).trim() : ''
    const name = field('name'), company = field('company'), phone = field('phone'), email = field('email').toLowerCase()
    const locale = field('locale') || 'et', bucket = field('objects_bucket')
    if (!name || name.length > 80 || company.length > 120 || (!phone && !email)
      || phone.length > 40 || (phone && (!/^[+\d\s().-]{5,40}$/.test(phone) || phone.replace(/\D/g, '').length < 5)) || email.length > 254
      || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      || !['et', 'ru', 'en'].includes(locale) || (bucket && !['1', '2-3', '4-10', '10+'].includes(bucket))) {
      return res.status(400).json({ error: 'invalid' })
    }
    // Vercel overwrites this header. Never trust a client-supplied X-Forwarded-For.
    const ip = req.headers['x-vercel-forwarded-for']
    const secret = process.env.ACCESS_REQUEST_IP_SECRET
    if (typeof ip !== 'string' || !isIP(ip.trim()) || !secret) return res.status(503).json({ error: 'invalid' })
    try {
      const { error } = await getClients().admin.rpc('submit_access_request', {
        p_name: name, p_company: company, p_phone: phone || null, p_email: email || null,
        p_objects_bucket: bucket || null, p_locale: locale,
        p_user_agent: String(req.headers['user-agent'] ?? '').slice(0, 500),
        p_ip_hash: createHmac('sha256', secret).update(ip.trim()).digest('hex'),
      })
      if (error) return res.status(error.message.includes('rate_limited') ? 429 : 400)
        .json(error.message.includes('rate_limited') ? { error: 'rate_limited', retry_after: 3600 } : { error: 'invalid' })
      return res.status(201).json({ ok: true })
    } catch { return res.status(503).json({ error: 'invalid' }) }
  }
}
export default createAccessRequestHandler()
