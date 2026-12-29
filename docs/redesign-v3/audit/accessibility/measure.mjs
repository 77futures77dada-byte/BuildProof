// Запуск и ограничения описаны в README.md. Только публичный GET и локальные фикстуры.
import {mkdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'
import sharp from 'sharp'
import {findChrome} from '../../../../scripts/lib/fixtures.mjs'
import {setupBefore} from '../../../redesign-2027-astra/audit/capture.mjs'
import {inspect,focus} from './inspect.mjs'
const file=s=>fileURLToPath(new URL(s,import.meta.url))
const live='https://build-proof-three.vercel.app'
const ports={main:5201,v1:5194,v2:5198,v3:Number(process.env.V3_PORT||5204)}
const pub={landing:'/',access:'/access',terms:'/tingimused',privacy:'/privaatsus',dpa:'/andmetootlus',contact:'/kontakt'}
const paths={landing:'',owner:'/owner',overview:'/overview',worker:'/w',client:'/c'}
const browser=await chromium.launch({executablePath:await findChrome(),args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
const versions=process.argv.length>2?process.argv.slice(2):['prod','main','v1','v2']
const jobs=[]
for(let round=1;round<=Number(process.env.RUNS||3);round++){
  for(const name of new Set([...Object.keys(paths),...Object.keys(pub)]))for(const v of versions){
    if(!(v==='prod'||Object.hasOwn(ports,v))) throw Error(v)
    if(!Object.hasOwn(v==='prod'?pub:paths,name))continue
    if(process.env.ONLY&&!process.env.ONLY.split(',').includes(name))continue
    jobs.push({name,v,round})
  }
}
async function sample({name,v,round}){
  const dir=v==='v3'&&ports.v3===5205?'v3-final/':v+'/'
  mkdirSync(file(dir),{recursive:true})
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1,
    locale:'et-EE',colorScheme:'light',serviceWorkers:'block',reducedMotion:'no-preference'})
  try{
    const origin=v==='prod'?live:'http://127.0.0.1:'+ports[v]
    let path
    if(v==='main') path=await setupBefore(ctx,name,'et','light')
    else{
      const isV2=v==='v2'
      const ownerOverview=(isV2||v==='v3')&&name==='overview'
      path=v==='prod'?pub[name]:(v==='v1'?'/concept':isV2?'/concept2':process.env.V3_PATH||'/concept3')+
        (ownerOverview?'/owner':paths[name])+'?lang=et&theme=light'+(ownerOverview?'&site=0':'')
      await ctx.route('**/*',r=>{
        const q=r.request(),u=new URL(q.url())
        const allowed=q.resourceType()==='document'?u.pathname===path.split('?')[0]:['script','stylesheet','image','font','media','manifest'].includes(q.resourceType())||/\.(glb|gltf|woff2|webp|png|jpg|svg)$/.test(u.pathname)
        return u.origin===origin&&allowed&&q.method()==='GET'&&!/^\/api(\/|$)/.test(u.pathname)?r.continue():r.abort()
      })
    }
    const p=await ctx.newPage()
    p.setDefaultTimeout(60000)
    await p.addInitScript(()=>{
      let first=0,last=0,sum=0
      window.metrics={lcp:0,cls:0,shifts:0}
      new PerformanceObserver(l=>{for(const e of l.getEntries()){
        metrics.lcp=Math.round(e.startTime)
        metrics.element=e.element?.tagName+' '+(e.element?.classList?.[0]||'')
      }}).observe({type:'largest-contentful-paint',buffered:true})
      new PerformanceObserver(l=>{for(const e of l.getEntries()){
        if(e.hadRecentInput)continue
        if(!sum||e.startTime-last>=1000||e.startTime-first>=5000){sum=0;first=e.startTime}
        last=e.startTime;sum+=e.value;metrics.shifts++
        metrics.cls=Math.max(sum,metrics.cls)
      }}).observe({type:'layout-shift',buffered:true})
    })
    const response=await p.goto(origin+path,{waitUntil:'domcontentloaded'})
    if(!response?.ok())throw Error('HTTP '+response?.status())
    await p.waitForFunction(()=>document.body.innerText.trim().length>40)
    if(v==='main'&&['overview','client','worker'].includes(name))await p.waitForSelector(({overview:'[data-block=stages]',client:'[data-client-contact]',worker:'[data-link-stages]'})[name])
    await p.waitForLoadState('networkidle')
    await p.evaluate(()=>document.fonts.ready)
    await p.waitForTimeout(1000)
    const result={v,name,round,chrome:browser.version(),...await p.evaluate(()=>({...metrics,until:Math.round(performance.now()),cls:+metrics.cls.toFixed(5)}))}
    if(v==='v3')result.port=ports.v3
    if(!result.lcp)throw Error('LCP missing')
    console.log(v,name,round,result.lcp,result.cls)
    const save=()=>writeFileSync(file(dir+name+'-'+round+'.json'),JSON.stringify(result,null,2)+'\n')
    save()
    if(round!==1)return
    const snap=async label=>sharp(await p.screenshot({timeout:60000})).webp({quality:92}).toFile(file(dir+name+label+'.webp'))
    await snap('')
    result.normal=await p.evaluate(inspect,false)
    await p.emulateMedia({reducedMotion:'reduce'})
    await p.waitForTimeout(350)
    result.reduced=await p.evaluate(inspect,true)
    result.tabs=[]
    for(let i=0;i<8;i++){
      await p.keyboard.press('Tab')
      result.tabs.push(await p.evaluate(focus))
      if(!i)await snap('-tab')
      if(v==='v3'&&!result.tabs.at(-1).onscreen)await snap('-tab-'+(i+1))
    }
    save()
    if(v==='v3'&&name==='landing'){
      const box=p.locator('.f3-loop')
      await box.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
      const clock=box.locator('.f3-clock')
      const times=async()=>{
        const a=await clock.textContent()
        await p.waitForTimeout(1100)
        return [a,await clock.textContent()]
      }
      await clock.waitFor({state:'attached'})
      await p.waitForTimeout(500)
      result.loop={reduced:await times()}
      result.loop.visibleText=await box.evaluate(el=>[...el.querySelectorAll('svg text')].filter(e=>e.checkVisibility({opacityProperty:true,visibilityProperty:true})).map(e=>{
        const m=e.getScreenCTM()
        return {text:e.textContent,px:+(parseFloat(getComputedStyle(e).fontSize)*Math.hypot(m.a,m.b)).toFixed(3)}
      }))
      await snap('-reduce')
      await p.emulateMedia({reducedMotion:'no-preference'})
      await p.waitForTimeout(350)
      result.loop.playing=await times()
      save()
    }
  } finally {await ctx.close()}
}
try{
  await Promise.all(Array.from({length:versions.includes('v3')?1:Number(process.env.JOBS||1)},async()=>{
    while(jobs.length){
      const job=jobs.shift()
      try{await sample(job)}catch(e){console.error(job,e.message.slice(0,160));process.exitCode=1}
    }
  }))
}finally{await browser.close()}
