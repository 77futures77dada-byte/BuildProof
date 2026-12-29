// Local review only. The login state and API responses exist solely in Playwright.
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { findChrome, installFixtures } from '../../../scripts/lib/fixtures.mjs'
import { installLinksPublicMocks } from '../../../scripts/lib/fixtures-links-public.mjs'
import { installLinksOwnerMocks } from '../../../scripts/lib/fixtures-links-owner.mjs'

const port = 5221
const host = '127.0.0.1'
const origin = 'http://' + host + ':' + port
const locale = ['ru', 'et', 'en'].find(lang => process.argv.includes(lang)) || 'ru'
const env = { ...process.env, ALLOW_PLACEHOLDERS:'1', VITE_EMAIL_GATE_OPEN:'true', VITE_SUPABASE_URL:'https://fixture.supabase.co', VITE_SUPABASE_ANON_KEY:'fixture-anon-key' }
const built = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js','build','--outDir','node_modules/.review'], {env, stdio:'inherit'})
if (built.status !== 0) process.exit(1)
const server = await preview({build:{outDir:'node_modules/.review'},preview:{host,port,strictPort:true,open:false}})
try {
 const browser=await chromium.launch({executablePath: await findChrome(), headless:process.argv.includes('--headless')})
 try {
  for (const [as,paths] of [['gc',['/tariff']],[null,['/login?mode=invite','/login?mode=code','/login','/access',locale==='et'?'/':'/'+locale]]]) {
    const ctx=await browser.newContext({locale,viewport:null,serviceWorkers:'block'})
    await ctx.route('**/*',r=>{
      const u=new URL(r.request().url())
      return u.origin===origin&&r.request().method()==='GET'&&!u.pathname.startsWith('/api/') ? r.continue() : r.abort()
    })
    await installFixtures(ctx,{as,extended:true,locale})
    await installLinksOwnerMocks(ctx)
    await installLinksPublicMocks(ctx)
    for (const path of paths){
      const page=await ctx.newPage()
      await page.goto(origin+path)
      await page.waitForFunction(()=>document.body.innerText.trim().length>40)
    }
  }
  if(!process.argv.includes('--headless')) await Promise.race([
    once(browser,'disconnected'),
    Promise.all(browser.contexts().flatMap(c=>c.pages().map(p=>once(p,'close'))))
  ])
 } finally { await browser.close() }
} finally { await server.close() }
