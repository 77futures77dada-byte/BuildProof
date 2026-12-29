import { chromium } from 'playwright-core'
import { findChrome, installFixtures } from '../../../scripts/lib/fixtures.mjs'
import { installLinksPublicMocks } from '../../../scripts/lib/fixtures-links-public.mjs'
import { installLinksOwnerMocks } from '../../../scripts/lib/fixtures-links-owner.mjs'
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const file = s => fileURLToPath(new URL(s,import.meta.url))
const group = 'app'
const appPort = Number(process.env.APP_PORT || 5212)
const routes = {overview:'/project/p1',dashboard:'/dashboard',review:'/review',stages:'/project/p1/stages',tasks:'/project/p1/tasks',issues:'/project/p1/issues',photos:'/project/p1/photos',links:'/project/p1/links',settings:'/project/p1/settings',tariff:'/tariff'}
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
 if(group==='field') await installLinksPublicMocks(ctx)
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
   if(process.env.QUICK && name!==Object.keys(routes)[0])continue
   if(locale!=='ru'&&which==='before'&&name!==Object.keys(routes)[0])continue
   await page.goto(base+path,{waitUntil:'networkidle'})
   await page.waitForFunction(()=>document.body.innerText.trim().length>40)
   await page.waitForTimeout(140)
   assert.equal(new URL(page.url()).pathname,path)
   if(name!=='overview'){await save(name);continue}
   await save(name)
   await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight))
   if (which==='after') await page.locator('.bp-building').scrollIntoViewIfNeeded()
   await page.locator('.house3d-canvas canvas').waitFor()
   await page.evaluate(()=>document.querySelector('.house3d-canvas').scrollIntoView({block:'center'}))
   await page.waitForTimeout(300)
   await save('model')
   const chips=page.locator('[data-house-chip]')
   assert.equal(await chips.count(),7)
   await chips.nth(3).click()
   if(which==='after'){
     await page.locator('[data-stage-report=pending] img').waitFor()
     assert.equal(await page.locator('.bp-locate').nth(3).getAttribute('aria-pressed'),'true')
   }
   await page.evaluate(()=>window.scrollBy(0,document.querySelector('.house3d-canvas').getBoundingClientRect().top-(innerWidth>1000?150:0)))
   await page.waitForTimeout(230)
   await save('detail')
   if(which==='after'){
     await page.keyboard.press('Escape')
     assert.equal(await page.locator('.bp-locate[aria-pressed=true]').count(),0)
     const rect=await page.locator('.house3d-canvas canvas').boundingBox()
     await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2)
     await page.locator('.bp-locate[aria-pressed=true]').waitFor()
     await page.keyboard.press('Escape')
     for(let i=0;i<7;i++){
       await page.locator('.bp-locate').nth(i).click()
       assert.equal(await chips.nth(i).getAttribute('aria-pressed'),'true')
     }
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
 console.log(count,issues.slice(0,12))
 assert.equal(issues.length,0)
}finally{await browser.close()}
