import { chromium } from 'playwright-core'
import { findChrome, installFixtures } from '../../../scripts/lib/fixtures.mjs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const utc = new Date()
const month = new Intl.DateTimeFormat('sv-SE', { timeZone:'Europe/Tallinn' }).format(utc).split('-')
const days = new Date(Date.UTC(+month[0], +month[1], 0)).getUTCDate()
const browser = await chromium.launch({executablePath: await findChrome()})
try {
 for(const [which,port] of (process.env.AFTER ? [['after',Number(process.env.APP_PORT || 5211)]] : [['before',5210],['after',5211]])) {
  for(const theme of ['light','dark']){
   const base = 'http://127.0.0.1:'+port
   const ctx = await browser.newContext({locale:'ru',colorScheme:theme,reducedMotion:'reduce'})
   await ctx.route('**/*',r=>new URL(r.request().url()).origin===base&&!r.request().url().includes('/api/')?r.continue():r.abort())
   await installFixtures(ctx,{as:'gc',extended:true,locale:'ru'})
   await ctx.addInitScript(t=>localStorage.setItem('bp-theme',t),theme)
   const p=await ctx.newPage()
   p.setDefaultTimeout(75000)
   await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null})
   for(const [name,route,selector] of [['price','/','#price'],['tariff','/tariff','[data-tariff-days]']]){
    await p.goto(base+route)
    await p.waitForSelector(selector)
    await p.locator(selector).evaluate(el=>el.scrollIntoView())
    await p.evaluate(()=>document.fonts.ready)
    if(which==='after'){
      const value=(await p.locator(selector).textContent()).replace(/\s+/g,' ')
      console.log(name,days,value.match(/.{0,14}÷.{0,24}/g))
      assert.ok(value.includes('÷ '+days),value)
      if(name==='tariff') assert.ok(value.includes('29,00'),value)
      else {
        assert.ok(value.includes((29*21/days).toFixed(2).replace('.',',')),value)
        await p.locator('.levels button').first().click()
        await p.waitForFunction(() => document.querySelectorAll('.levels button').length === 0)
        await p.locator('.building-image img:visible').first().evaluate(n=>n.decode())
      }
    }
    for(const width of [390,360,1440]){
     await p.setViewportSize({width,height:width===1440?900:844})
     if(name==='price')await p.locator(selector).evaluate(el=>el.scrollIntoView())
     await p.waitForTimeout(200)
     const file=fileURLToPath(new URL(which+'/'+name+'-ru-'+theme+'-'+width+'.webp',import.meta.url))
     await sharp(await p.screenshot({animations:'disabled'})).webp({quality:89}).toFile(file)
    }
    console.log(which,name,theme,'ok')
   }
   await ctx.close()
  }
 }
} finally { await browser.close() }
