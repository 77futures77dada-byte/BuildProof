import {chromium} from 'playwright-core'
import {findChrome} from '../../../../scripts/lib/fixtures.mjs'
import {setupBefore} from '../../../redesign-2027-astra/audit/capture.mjs'
import sharp from 'sharp'
import {fileURLToPath} from 'node:url'
const browser=await chromium.launch({executablePath:await findChrome()})
try{
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,locale:'et-EE',colorScheme:'light',serviceWorkers:'block',reducedMotion:'reduce'})
  const path=await setupBefore(c,'owner','et','light')
  const page=await c.newPage()
  await page.goto('http://127.0.0.1:5201'+path,{waitUntil:'networkidle',timeout:60000})
  await page.evaluate(()=>document.fonts.ready)
  for(let i=0;i<8;i++){
    await page.keyboard.press('Tab')
    if(!await page.evaluate(()=>document.activeElement.tagName==='A'&&document.activeElement.innerText.startsWith('Tartu, Vaksali 12')))continue
    await page.waitForTimeout(500)
    await sharp(await page.screenshot()).webp({quality:92}).toFile(fileURLToPath(new URL('main/owner-link.webp',import.meta.url)))
    break
  }
}finally{await browser.close()}
