// Adjust only the in-memory copies in this isolated node process.
import { chromium } from 'playwright-core'
import { TABLES, findChrome, installFixtures } from '../../../scripts/lib/fixtures.mjs'
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'

const ago = new Date(Date.now() - 96 * 3600000)
const date = new Date(ago.getTime() - ago.getTimezoneOffset() * 60000).toISOString().slice(0,10)
TABLES.tasks[0].deadline = date
Object.assign(TABLES.tasks[1], { deadline: date, project_id:'p2', project_stage_id:'p2-s3' })
TABLES.issues[0].due_date = date
TABLES.stage_reports[1].created_at = ago.toISOString()
const browser = await chromium.launch({executablePath: await findChrome()})
try {
 for(const [which, port] of [['before',5210],['after',Number(process.env.APP_PORT || 5212)]]){
  const dir = fileURLToPath(new URL(which+'/',import.meta.url))
  mkdirSync(dir,{recursive:true})
  const base='http://127.0.0.1:'+port
  const ctx=await browser.newContext({viewport:{width:390,height:844},locale:'ru',colorScheme:'light',serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===base&&!r.request().url().includes('/api/')?r.continue():r.abort())
  await installFixtures(ctx,{as:'gc',extended:true,locale:'ru'})
  const page = await ctx.newPage()
  for (const [view,path,label] of [
    ['wait','/review','ждёт 4 дня'],
    ['late-task','/project/p1/tasks','Просрочено на 4 дн.'],
    ['late-issue','/project/p1/issues','Просрочено на 4 дн.'],
    ['attention','/dashboard','Элва'],
  ]){
    await page.goto(base+path,{waitUntil:'networkidle'})
    if (which==='after'){
      assert.ok((await page.locator('body').innerText()).includes(label),view)
      if(view==='attention')assert.equal(await page.locator('a[data-issue-badge=overdueTasks][href="/project/p2/tasks"]').count(),1)
    }
    const target=view==='attention'?page.getByText('Элва',{exact:false}).last():page.getByText(label,{exact:false}).first()
    if(await target.count())await target.evaluate(el=>el.scrollIntoView({block:'center'}))
    await sharp(await page.screenshot({animations:'disabled'})).webp({quality:88}).toFile(dir+view+'.webp')
    console.log(which,view)
  }
  await ctx.close()
 }
}finally{await browser.close()}
