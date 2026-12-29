import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { findChrome } from '../../../../scripts/lib/fixtures.mjs'
import { WORKER_TOKEN, CLIENT_TOKEN, installLinksPublicMocks } from '../../../../scripts/lib/fixtures-links-public.mjs'

const root = new URL('./',import.meta.url)
const sample = fileURLToPath(new URL('../../../../demo/sample-01.jpg',root))
const browser = await chromium.launch({executablePath: await findChrome()})
const jobs = {prod:['landing'], main:['landing','worker','client'],v1:['landing','worker','client'],v2:['landing','worker','client','owner'],v3:['landing','worker','client','owner']}
const filters = process.argv.slice(2)
try {
for (const [v,tasks] of Object.entries(jobs)) for (const task of tasks) {
  if(filters.length && !filters.includes(v) && !filters.includes(v+'/'+task)) continue
  const dir = new URL(v+'/',root)
  mkdirSync(dir,{recursive:true})
  const phone = ['landing','worker'].includes(task)
  const viewport = phone ? {width:task==='worker'?360:390,height:844} : {width:1440,height:900}
  const ctx=await browser.newContext({viewport,locale:'ru-RU',timezoneId:'Europe/Tallinn',hasTouch:phone,isMobile:phone,serviceWorkers:'block',colorScheme:'light'})
  const live=v==='prod', main=v==='main', concept=v.startsWith('v'), third=v==='v3'
  const origin=live?'https://build-proof-three.vercel.app':'http://127.0.0.1:'+(main?'5201':third?'5203':v==='v2'?'5198':'5194')
  const path=concept?(third?'/concept3':v==='v2'?'/concept2':'/concept')+({landing:'',worker:'/w',client:'/c',owner:'/owner'})[task]+'?lang=ru&theme=light':({landing:'/ru',worker:'/w',client:'/c'})[task]
  const data={v,task,origin,path,viewport,actions:[],screens:{},errors:[],blocked:0}
  await ctx.route('**/*',r=>{
    const req=r.request(),url=new URL(req.url())
    if(req.method()==='GET' && url.origin===origin && !/^\/api(\/|$)/i.test(url.pathname) && (!live || url.pathname==='/ru' || ['script','style','font','image','media','manifest'].includes(req.resourceType()) || url.pathname.startsWith('/assets/'))) return r.continue()
    data.blocked++
    return r.abort()
  })
  await ctx.routeWebSocket('**/*',ws=>ws.close())
  if(main && task!=='landing'){
    await installLinksPublicMocks(ctx)
    await ctx.route('**/fixture-photos/**',r=>r.fulfill({contentType:'image/jpeg',body:readFileSync(sample)}))
  }
  await ctx.addInitScript(()=>{localStorage.setItem('buildproof.locale','ru');localStorage.setItem('bp-theme','light')})
  const p=await ctx.newPage()
  p.setDefaultTimeout(third?30000:7500)
  p.on('pageerror',e=>data.errors.push(e.name))
  const loc=s=>p.locator(third?s.replaceAll('.b-','.f3-'):s), button=name=>p.getByRole('button',{name,exact:true})
  const t0=performance.now()
  let excluded=0
  const ms=()=>Math.round(performance.now()-t0-excluded)
  const shot=async label=>{
    const t=performance.now()
    await p.waitForTimeout(300)
    await p.evaluate(()=>Promise.all(Array.from(document.images).filter(el=>el.getBoundingClientRect().top<innerHeight && el.loading!=='lazy').map(el=>el.decode().catch(()=>{}))))
    const buffer=await p.screenshot({animations:'disabled'})
    const file=task+'-'+label+'.webp'
    await sharp(buffer).webp({quality:90}).toFile(fileURLToPath(new URL(file,dir)))
    data.screens[file]=await p.evaluate(()=>{
      const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
      const rows=[]
      while(walker.nextNode()){
        const n=walker.currentNode
        if(!n.textContent.trim() || n.parentElement.closest('option, .sr-only, [aria-hidden=true]')) continue
        const range=document.createRange()
        range.selectNode(n)
        const box=range.getBoundingClientRect()
        if(box.width && box.top>=0 && box.bottom<=innerHeight && box.left<innerWidth && box.right>0)rows.push(n.textContent.trim())
      }
      return rows.join(' ')
    })
    excluded+=performance.now()-t
  }
  async function press(target){
    await target.scrollIntoViewIfNeeded()
    const info=await target.evaluate(el=>{
      const r=el.getBoundingClientRect(),style=getComputedStyle(el)
      const offsets=[-24,0,24]
      const hits=offsets.flatMap(x=>offsets.map(y=>el.contains(document.elementFromPoint(r.x+r.width/2+x,r.y+r.height/2+y))))
      return {text:el.innerText||el.getAttribute('aria-label'),width:Math.round(r.width),height:Math.round(r.height),hits:hits.filter(Boolean).length,fg:style.color,bg:style.backgroundColor}
    })
    if(phone)await target.tap()
    else await target.click()
    data.actions.push({...info,ms:ms()})
  }
  try{
    const token=!main||task==='landing'?'':'#t='+(task==='worker'?WORKER_TOKEN:CLIENT_TOKEN)
    const res=await p.goto(origin+path+token,{waitUntil:'domcontentloaded',timeout:30000})
    if(!res.ok())throw Error('HTTP '+res.status())
    const ready=task==='worker'?main?'[data-link-stages]':'.a-add,.b-add':task==='client'?main?'[data-client-view]':'.a-gallery,.b-feed':task==='owner'?'.b-sites':'h1'
    await loc(ready).first().waitFor()
    await p.evaluate(()=>document.fonts.ready)
    data.ready=ms()
    await shot('start')
    if(task==='landing'){
      if(!data.screens['landing-start.webp'].includes('29')){
        if(await loc('.a-menu,.b-menu').isVisible()){
          await press(loc('.a-menu,.b-menu'))
          await press(loc('nav a[href="#price"]'))
          await p.waitForFunction(()=>document.querySelector('#price')?.getBoundingClientRect().top<innerHeight*0.65)
        }else{
          for(let i=0;i<20;i++){
            const found=await p.evaluate(()=>{if(document.querySelector('#price')?.getBoundingClientRect().top<innerHeight*0.6)return true;scrollBy({top:innerHeight*.8,behavior:'instant'});return false})
            if(found)break
            data.actions.push({scroll:0.8,ms:ms()})
            await p.waitForTimeout(125)
          }
        }
        data.end=ms()
        await shot('price')
      }else data.end=data.ready
    }else if(task==='worker'){
      if(main){
        await press(loc('[data-link-stages] button').nth(1))
        const sheet=loc('[data-sheet="link-report"]')
        const chooser=p.waitForEvent('filechooser')
        await press(sheet.getByRole('button',{name:/Сфотографировать|Сделать фото/}))
        await (await chooser).setFiles(sample)
        await loc('[data-link-photos] img').waitFor()
        await press(loc('[data-stepper="growth"] button').nth(2))
      }else if(third){
        data.selected=await loc('.f3-worker select').evaluateAll(list=>list.map(el=>({
          name:el.getAttribute('aria-label'),choice:el.selectedOptions[0].textContent,height:el.getBoundingClientRect().height
        })))
        await press(button('100%'))
        await press(loc('.f3-sample'))
        await loc('.f3-worker .f3-add img').waitFor()
      }else{
        await press(button('100%'))
        await press(loc('.a-add,.b-add'))
      }
      await shot('form')
      const submitted=main?p.waitForResponse(r=>r.url().endsWith('/api/worker-link-submit')):null
      await press(main?button('Отправить'):third?loc('.f3-worker button.f3-action'):loc('button.a-btn,button.b-action'))
      if(main){
        const r=await submitted
        data.mockStatus=r.status()
        await loc('[data-sheet="link-report"]').waitFor({state:'hidden'})
      }else await loc('h2[role="status"]').waitFor()
      data.end=ms()
      await shot('sent')
      if(third){
        await loc('.f3-worker a.f3-action').tap()
        await loc('.f3-request button').first().tap()
        await loc('dialog summary').tap()
        data.previous=await loc('dialog').innerText()
        await shot('previous')
      }
    }else if(v==='v2'||third){
      if(task==='owner')await press(loc('.b-sites a').first())
      await press(button('Секция B'))
      await press(button('3-й этаж'))
      await loc(task==='owner'?'.b-record':'.b-feed').getByText(/Секция B · 3-й этаж/).first().waitFor()
      data.end=ms()
      data.details=await loc(task==='owner'?'.b-inspector':'.b-feed').innerText()
      await shot('b3')
      if(task==='owner'){
        await loc('.b-inspector').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
        data.fullList=ms()
        await shot('list')
      }
    }else{
      data.details=await loc('body').innerText()
      data.end=ms()
      data.limit='Нет разбивки по этажам и секциям в этом примере'
    }
  }catch(e){
    data.errors.push(e.message.split('\n')[0].split('#')[0])
    console.log((await loc('body').innerText()).slice(0,600))
    process.exitCode=1
  }finally{
    await ctx.close()
    writeFileSync(new URL(task+'.json',dir),JSON.stringify(data,null,2)+'\n')
    console.log(v,task,data.ready,data.end,data.errors,data.screens)
  }
}
}finally{await browser.close()}
