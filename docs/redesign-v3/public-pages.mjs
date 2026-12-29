import { chromium } from 'playwright-core'
import { findChrome } from '../../scripts/lib/fixtures.mjs'
import { setupBefore } from '../redesign-2027-astra/audit/capture.mjs'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'

// Only the saved first-party public captures are used for production.
// Both local builds share the access and legal screens.
const path = name => fileURLToPath(new URL(name,import.meta.url))
const pages = {access:'/access', terms:'/tingimused', privacy:'/privaatsus', dpa:'/andmetootlus',contact:'/kontakt'}
const browser = await chromium.launch({executablePath: await findChrome()})
const viewport = {width:390,height:844}
const screens = {}
try {
  for (const [v,port] of [['v2',5198],['v3',Number(process.env.ASTRA_V3_PORT || 5206)]]) {
    const ctx = await browser.newContext({viewport,locale:'ru-RU',serviceWorkers:'block',colorScheme:'light',reducedMotion:'reduce'})
    await setupBefore(ctx,'landing','ru','light')
    const page = await ctx.newPage()
    page.setDefaultTimeout(90000)
    const origin = 'http://127.0.0.1:'+port
    await page.goto(origin+(v==='v2'?'/concept2':'/concept3')+'?lang=ru&theme=light')
    await page.waitForSelector('a[href="/access"]')
    const links=await page.locator('a').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href')))
    for (const [name,route] of Object.entries(pages)) {
      if (v==='v3') assert.ok(links.includes(route), route)
      await page.goto(origin+route)
      await page.waitForFunction(()=>document.body.innerText.trim().length>90)
      await page.evaluate(async()=>{await document.fonts.ready})
      const capture=await page.screenshot({ animations:'disabled' })
      if(v==='v2') screens[name]=capture
      else {
        const first=await sharp(path('audit/trust/prod/'+name+'.webp')).extract({left:0,top:0,...viewport}).png().toBuffer()
        await sharp({create:{width:1202,height:844,channels:3,background:'#8a908e'}})
          .composite([first,screens[name],capture].map((input,i)=>({input,left:406*i,top:0})))
          .webp({quality:90}).toFile(path('compare/'+name+'-ru-light-390.webp'))
      }
      console.log(v,name,'ok')
    }
    await ctx.close()
  }
} finally { await browser.close() }
