import {chromium} from 'playwright-core'
import {findChrome} from '../../../../scripts/lib/fixtures.mjs'
import {setupBefore} from '../../../redesign-2027-astra/audit/capture.mjs'
import sharp from 'sharp'
import {mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const browser = await chromium.launch({executablePath: await findChrome()})
const queue=[]
for (const [id,base,home] of [['prod','https://build-proof-three.vercel.app','/ru'],['main','http://127.0.0.1:5201','/ru'],['v1','http://127.0.0.1:5194','/concept'],['v2','http://127.0.0.1:5198','/concept2']]){
 const dir=fileURLToPath(new URL(id+'/',import.meta.url))
 mkdirSync(dir,{recursive:true})
 const paths={home,...(['prod','main'].includes(id)?{access:'/access',contact:'/kontakt',terms:'/tingimused',privacy:'/privaatsus',dpa:'/andmetootlus'}:{})}
 for(const [name,path] of Object.entries(paths)) {
 if(process.argv.includes('--founders') && (name!=='home'||id.startsWith('v'))) continue
 queue.push(async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',locale:'ru-RU',colorScheme:'light',reducedMotion:'reduce'})
 try{
 if(id==='prod'){
 await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url())
 return u.origin===base&&req.method()==='GET'&&!u.pathname.startsWith('/api')&&(req.resourceType()==='document'?Object.values(paths).includes(u.pathname):['script','stylesheet','image','font'].includes(req.resourceType()))?r.continue():r.abort()})
 await ctx.addInitScript(()=>{localStorage.setItem('buildproof.locale','ru');localStorage.setItem('bp-theme','light')})
 }else await setupBefore(ctx,'landing','ru','light')
 const page=await ctx.newPage()
 const res=await page.goto(base+path,{waitUntil:'domcontentloaded',timeout:45000})
 await page.waitForFunction(()=>document.body.innerText.trim().length>60,null,{timeout:25000})
 await page.evaluate(async()=>{for(const img of document.images) img.loading='eager';await document.fonts.ready})
 await page.waitForTimeout(900)
 if(name==='home'&&!id.startsWith('v')){
   await page.evaluate(async()=>{
     for(let y=0;y<document.documentElement.scrollHeight;y+=700){
       window.scrollTo({top:y,behavior:'instant'})
       await new Promise(resolve=>setTimeout(resolve,130))
     }
   })
   await page.waitForTimeout(500)
   const founder=page.locator('#founder')
   if(await founder.count()){
     await founder.evaluate(el=>el.scrollIntoView({behavior:'instant'}))
     await page.waitForTimeout(500)
     await sharp(await page.screenshot({animations:'disabled'})).webp({quality:90}).toFile(dir+'founder.webp')
   }
   await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
 }
 const body=await page.locator('body').innerText()
 console.log(id,name,res.status(),body.length,JSON.stringify(await page.locator('a').evaluateAll(els=>els.map(e=>e.getAttribute('href')))),name==='home'||name==='access'||name==='contact'?body:body.split('\n').filter(l=>/заполн|уточн|добав|готов|провер|запрос|регистрац|удал|Artemi|срок/i.test(l)).join(' '))
 const fullPage=name!=='home'||id.startsWith('v')
 await sharp(await page.screenshot({fullPage,animations:'disabled',timeout:30000})).webp({quality:86}).toFile(dir+name+'.webp')
 }catch(e){console.error(id,name,e.message)}finally{await ctx.close()}
 })
}
}
try{await Promise.all([0,1,2].map(async()=>{while(queue.length)await queue.shift()()}))}finally{await browser.close()}
