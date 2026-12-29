import { chromium } from 'playwright-core'
import { findChrome, installFixtures, PHOTO_SVG } from '../../../scripts/lib/fixtures.mjs'
import { CLIENT, installLinksPublicMocks, WORKER_TOKEN, CLIENT_TOKEN } from '../../../scripts/lib/fixtures-links-public.mjs'
import { installLinksOwnerMocks } from '../../../scripts/lib/fixtures-links-owner.mjs'
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const file = s => fileURLToPath(new URL(s,import.meta.url))
const group = 'field'
const appPort = Number(process.env.APP_PORT || 5213)
const routes = {worker:'/w',client:'/c'}
const browser = await chromium.launch({executablePath: await findChrome(),args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
let count=0
const issues=[]
function contrastIssues(){
 const samples = new Set()
 const fallback = document.querySelector('.bp-ink')
 function rgb(s){return s.startsWith('rgb(')?s.match(/[\d.]+/g).slice(0,3).map(Number):null}
 function luminance(c){return c.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0)}
 for(const node of document.querySelectorAll('body *')) {
   if(!node.getClientRects().length||node.closest('svg,.sr-only,option,[aria-hidden=true]')||!Array.from(node.childNodes).some(n=>n.nodeType===3&&n.textContent.trim()))continue
   const style=getComputedStyle(node)
   if(style.visibility==='hidden')continue
   let el=node
   let bg
   while(el){
     const layer=getComputedStyle(el)
     if(Number(layer.opacity)<1||layer.backgroundImage!=='none'||el.matches(':disabled'))break
     if(layer.backgroundColor!=='rgba(0, 0, 0, 0)'){bg=rgb(layer.backgroundColor);break}
     el=el.parentElement
   }
   if(!el&&fallback)bg=rgb(getComputedStyle(fallback).backgroundColor)
   const fg=rgb(style.color)
   if(!bg||!fg)continue
   const a=luminance(fg),b=luminance(bg)
   const r=(Math.max(a,b)+.05)/(Math.min(a,b)+.05)
   if(r<(parseFloat(style.fontSize)>=24?3:4.5))samples.add([node.tagName,node.className,style.color,bg.join(','),r.toFixed(2)].join(' '))
 }
 return [...samples]
}
async function shot(which,port,width,theme,locale) {
 const base='http://127.0.0.1:'+port
 const height=width===1440?900:844
 const folder=which+'/'
 mkdirSync(file(folder),{recursive:true})
 const ctx=await browser.newContext({viewport:{width,height},locale,colorScheme:theme,hasTouch:width<600,serviceWorkers:'block',reducedMotion:'reduce'})
 try {
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===base&&!r.request().url().includes('/api/')?r.continue():r.abort())
 await installFixtures(ctx,{as:group==='app'?'gc':null,extended:true,locale})
 if(group==='field') await installDemoLinks(ctx)
 if(group==='app') await installLinksOwnerMocks(ctx)
 await ctx.addInitScript(t=>localStorage.setItem('bp-theme',t),theme)
 const page=await ctx.newPage()
 page.setDefaultTimeout(45000)
 page.on('pageerror',e=>issues.push(e.message))
 const save=async name=>{
   await page.evaluate(async()=>{await document.fonts.ready})
   const id=[name,locale,theme,width].join('-')
   const fail=await page.evaluate(()=>{
     const bad=[]
     if(document.documentElement.scrollWidth>innerWidth)bad.push('overflow')
     if(innerWidth>=1000)return bad
     for(const el of document.querySelectorAll('body *')){
       const box=el.getBoundingClientRect()
       if(!box.width||!box.height||el.closest('svg, .sr-only, [aria-hidden=true]')||el.tagName==='OPTION'||!Array.from(el.childNodes).some(n=>n.nodeType===3&&n.textContent.trim()))continue
       const style=getComputedStyle(el)
       if(parseFloat(style.fontSize)<17) bad.push(el.tagName+' '+style.fontSize)
     }
     return [...new Set(bad)]
   })
   if(which==='after') fail.push(...await page.evaluate(contrastIssues))
   if(which==='after'&&fail.length)issues.push([id,fail.slice(0,6)])
   if(process.argv.includes('--audit'))return
   if(locale==='ru'||(width===390&&theme==='light'&&name===Object.keys(routes)[0])) {
    const capture=await page.screenshot({animations:'disabled'})
    await sharp(capture).webp({quality:88}).toFile(file(folder+id+'.webp'))
   }
   count++
 }
 for(const [name,path] of Object.entries(routes)){
   if(process.argv.includes('--audit')&&(locale!=='ru'||width!==390))continue

   if(locale!=='ru'&&which==='before'&&name!==Object.keys(routes)[0])continue
   await page.goto(base+path,{waitUntil:'networkidle'})
   await page.waitForFunction(()=>document.body.innerText.trim().length>40)
   await page.waitForTimeout(140)
   assert.equal(new URL(page.url()).pathname,path)
   if(name==='client'){
     await page.locator('[data-client-phone]').waitFor()
     assert.match(await page.locator('[data-client-contact]').innerText(),/DEMO · Jaan Tamm/)
     await page.locator('[data-client-stages]').waitFor()
     await save(name)
     await page.locator('[data-client-stages]').evaluate(e=>e.scrollIntoView({block:'start'}))
     await save('progress')
     continue
   }
   await page.locator('[data-stage-camera]').first().waitFor()
   assert.equal(await page.locator('canvas').count(),0)
   assert.ok(await page.locator('[data-link-bottom]').isVisible())
   await save(name)
   await ctx.setOffline(true)
   await page.locator('[data-netbar=offline]').waitFor()
   await save('offline')
   await ctx.setOffline(false)
   const photo = await sharp(Buffer.from(PHOTO_SVG)).png().toBuffer()
   const chooser=page.waitForEvent('filechooser')
   await page.locator('[data-stage-camera]').nth(1).click()
   await (await chooser).setFiles({name:'demo.png',mimeType:'image/png',buffer:photo})
   await page.locator('[data-sheet=link-report] [data-percent]').waitFor()
   await page.locator('[data-link-photos] img').first().waitFor()
   await page.waitForTimeout(260)
   await save('report')
   if (which==='after'){
     const plus=page.locator('[data-sheet=link-report]').getByRole('button',{name:'+10',exact:true})
     const start=await plus.boundingBox()
     await plus.click()
     const end=await plus.boundingBox()
     assert.ok(Math.abs(start.y-end.y)<=1,'stepper shifted in '+locale+' at '+width)
   }
 }
 console.log(which,locale,width,theme,count,issues.length)
 } finally {await ctx.close()}
}
try {
 for(const which of (process.argv.includes('--audit')||process.env.QUICK||process.env.AFTER?['after']:['before','after']))
 for(const locale of (process.env.QUICK?['ru']:['ru','et','en']))
 for(const theme of (process.env.QUICK?['light']:['light','dark']))
 for(const width of (process.env.QUICK?[390,1440]:[390,360,1440])) {
  if(which==='before'&&locale!=='ru'&&(width!==390||theme!=='light')) continue
  await shot(which,which==='before'?5210:appPort,width,theme,locale)
 }
 for (const scheme of ['light','dark']){
   const ctx=await browser.newContext({colorScheme:scheme,locale:'ru',viewport:{width:360,height:800},serviceWorkers:'block'})
   const base='http://127.0.0.1:'+appPort
   await ctx.route('**/*',r=>new URL(r.request().url()).origin===base&&!r.request().url().includes('/api/')?r.continue():r.abort())
   await installFixtures(ctx,{as:null,locale:'ru'})
   await installDemoLinks(ctx)
   const p=await ctx.newPage()
   await p.goto(base+'/c')
   await p.locator('[data-client-view]').waitFor()
   assert.equal(await p.evaluate(()=>document.documentElement.dataset.theme),'light')
   await p.locator('select').last().selectOption('dark')
   await p.reload()
   await p.locator('[data-client-view]').waitFor()
   assert.equal(await p.evaluate(()=>document.documentElement.dataset.theme),'dark')
   await ctx.close()
 }
 console.log(count,issues.slice(0,12))
 assert.equal(issues.length,0)
}finally{await browser.close()}
// Test-only contact in the local browser. No real link or contact is requested.
async function installDemoLinks(ctx){
 await installLinksPublicMocks(ctx)
 await ctx.route('**/fixture-photos/**',route=>route.fulfill({contentType:'image/svg+xml',body:PHOTO_SVG}))
 await ctx.route('**/api/client-view',route=>route.fulfill({json:{...CLIENT,
  contractor_contact:{company_name:'Tamm Ehitus OÜ · DEMO',name:'Jaan Tamm',phone:'+372 5555 0000',email:'demo@example.invalid'}
 }}))
 await ctx.addInitScript(({worker,client})=>{
    if(!location.hash&&['/w','/c'].includes(location.pathname)){
      history.replaceState(null,'',location.pathname+'#t='+(location.pathname==='/w'?worker:client))
    }
 },{worker:WORKER_TOKEN,client:CLIENT_TOKEN})
}
