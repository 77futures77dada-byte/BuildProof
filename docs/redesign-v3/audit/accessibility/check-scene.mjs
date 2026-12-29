// Дополнительное наблюдение ниже первого экрана. Выполнять отдельно после measure.mjs v3.
import {mkdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'
import sharp from 'sharp'
import {findChrome} from '../../../../scripts/lib/fixtures.mjs'
const origin='http://127.0.0.1:'+Number(process.env.V3_PORT||5204)
const out=s=>fileURLToPath(new URL((origin.endsWith(':5205')?'v3-final/':'v3/')+s,import.meta.url))
mkdirSync(out(''),{recursive:true})
const browser=await chromium.launch({executablePath:await findChrome(),args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1,
    locale:'et-EE',colorScheme:'light',serviceWorkers:'block',reducedMotion:'no-preference'})
  await c.route('**/*',r=>{
    const q=r.request(),u=new URL(q.url())
    const ok=q.resourceType()==='document'?u.pathname==='/concept3':['script','stylesheet','image','font','media','manifest'].includes(q.resourceType())||/\.(glb|gltf|woff2|webp|png|jpg|svg)$/.test(u.pathname)
    return u.origin===origin&&ok&&q.method()==='GET'&&!/^\/api(\/|$)/.test(u.pathname)?r.continue():r.abort()
  })
  const p=await c.newPage()
  p.setDefaultTimeout(60000)
  await p.addInitScript(()=>{
    window.moves=[]
    new PerformanceObserver(l=>{for(const e of l.getEntries()){
      if(e.hadRecentInput)continue
      const rect=r=>[r.x,r.y,r.width,r.height].map(Math.round)
      window.moves.push({at:Math.round(e.startTime),value:+e.value.toFixed(5),sources:e.sources.map(s=>({
        node:s.node?.nodeName,cls:s.node?.classList?.[0],from:rect(s.previousRect),to:rect(s.currentRect)
      }))})
    }}).observe({type:'layout-shift',buffered:true})
  })
  await p.goto(origin+'/concept3?lang=et&theme=light',{waitUntil:'networkidle'})
  const box=p.locator('.f3-loop')
  await box.waitFor({state:'attached'})
  await p.evaluate(()=>document.fonts.ready)
  await p.waitForTimeout(1000)
  const data=await p.evaluate(()=>({moves:window.moves,fonts:performance.getEntriesByType('resource').filter(x=>x.name.includes('woff')).map(x=>[new URL(x.name).pathname,Math.round(x.responseEnd)])}))
  const save=()=>writeFileSync(out('scene-details.txt'),JSON.stringify(data,null,2)+'\n')
  save()
  await box.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await p.waitForSelector('.site-loop .f3-clock',{state:'attached'})
  const time=()=>p.locator('.site-loop .f3-clock').textContent()
  const check=async()=>{
    const a=await time()
    await p.waitForTimeout(1100)
    return [a,await time()]
  }
  data.playing=await check()
  await p.emulateMedia({reducedMotion:'reduce'})
  await p.waitForTimeout(500)
  data.reduced=await check()
  data.scene=await box.evaluate(el=>[...el.querySelectorAll('svg text')].filter(e=>e.checkVisibility({opacityProperty:true,visibilityProperty:true})).map(e=>{
    const m=e.getScreenCTM(),c=getComputedStyle(e),b=e.getBoundingClientRect()
    return {text:e.textContent,px:+(parseFloat(c.fontSize)*Math.hypot(m.a,m.b)).toFixed(3),fill:c.fill,box:[b.x,b.y,b.width,b.height].map(Math.round)}
  }))
  save()
  await sharp(await p.screenshot()).webp({quality:95}).toFile(out('landing-reduce.webp'))
  console.log(JSON.stringify(data))
  await c.close()
}finally{await browser.close()}
