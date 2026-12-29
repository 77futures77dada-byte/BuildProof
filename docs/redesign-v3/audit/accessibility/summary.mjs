import {readFileSync,readdirSync,writeFileSync,existsSync} from 'node:fs'
const f=s=>new URL(s,import.meta.url)
const summary=['# Замеры по экранам','', 'LCP в мс и CLS представлены медианой и максимумом. Подробности каждого запуска находятся в JSON внутри папки версии. В столбцах «мелко», «контраст» и «фон ?» указано число текстовых элементов. Фокус — число остановок Tab с видимой по CSS обводкой или тенью из числа проверенных. Движение — активные анимации до и после reduce.','',
'| Версия | Экран | n | LCP мед / макс | CLS мед / макс | Мин. px | Мелко / всего | Мин. контраст | Контраст < нормы | Фон ? | Фокус | Движение |',
'|---|---|---|---|---|---|---|---|---|---|---|---|']
function stats(rows,k){
  const a=rows.map(r=>r[k]).sort((a,b)=>a-b)
  const m=(a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2
  return [+m.toFixed(6),a.at(-1)].join(' / ')
}
const onlyV3=['v3','v3-final'].includes(process.argv[2])?process.argv[2]:null
for(const v of onlyV3?[onlyV3]:['prod','main','v1','v2']){
  if(!existsSync(f(v)))continue
  const files=readdirSync(f(v)).filter(s=>s.endsWith('.json')).sort()
  const data=files.map(s=>JSON.parse(readFileSync(f(v+'/'+s))))
  for(const name of new Set(data.map(d=>d.name))){
    const rows=data.filter(d=>d.name===name)
    const {normal:n,reduced:r,tabs}=rows[0]
    if(!n){console.log('Не завершено',v,name);continue}
    const ok=tabs.filter(t=>t.visible&&(!t.outline.includes(' none ')||t.shadow!=='none'))
    summary.push('| '+[v,'['+name+']('+v+'/'+name+'.webp)',rows.length,stats(rows,'lcp'),stats(rows,'cls'),n.minPx,n.small+' / '+n.count,n.lowest?.ratio,n.weak,n.unknown,'['+ok.length+' / '+tabs.length+']('+v+'/'+name+'-tab.webp)',n.motion.running.length+' → '+r.running.length].join(' | ')+' |')
    console.log(v,name,rows.length,stats(rows,'lcp'),stats(rows,'cls'),n.minPx,n.small,n.count,n.lowest?.ratio,n.weak,n.unknown,ok.length,n.motion.running.length,r.running.length,r.transitions.length,n.examples[0]?.text,n.lowest?.text,n.overflow)
  }
}
writeFileSync(f(onlyV3?'results-'+onlyV3+'.md':'results.md'),summary.join('\n')+'\n')
