export function inspect(reduced){
  const style=e=>getComputedStyle(e)
  const running=document.getAnimations().filter(a=>a.playState==='running').map(a=>a.animationName||a.constructor.name)
  const moves=new Set()
  for(const e of document.querySelectorAll('body *')){
    const c=style(e)
    if(c.transitionDuration.split(',').some(t=>parseFloat(t)>0))moves.add((e.classList[0]||e.tagName)+' '+c.transitionDuration)
  }
  const motion={running,transitions:[...moves].slice(0,12),scroll:style(document.documentElement).scrollBehavior,canvas:document.querySelectorAll('canvas').length}
  if(reduced)return motion
  const rgb=css=>css.match(/[.\d]+/g).map(Number)
  const blend=(a,b)=>a.slice(0,3).map((x,i)=>x*(a[3]??1)+b[i]*(1-(a[3]??1)))
  const lum=c=>c.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0)
  const rows=[]
  for(const e of document.querySelectorAll('body *')){
    const t=[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.data.trim()).join(' ').trim()
    const r=e.getBoundingClientRect(),c=style(e)
    if(!t||r.width<=1||r.height<=1||r.right<=0||r.left>=innerWidth||!e.checkVisibility({opacityProperty:true,visibilityProperty:true})||e.matches('option,script,style,title'))continue
    let size=parseFloat(c.fontSize)
    if(e instanceof SVGGraphicsElement){
      const m=e.getScreenCTM()
      if(m)size*=Math.hypot(m.a,m.b)
    }
    const layers=[]
    let unsure=false
    for(let n=e;n;n=n.parentElement){
      const s=style(n)
      if(s.backgroundImage!=='none'||s.opacity!=='1'||!s.backgroundColor.startsWith('rgb'))unsure=true
      const x=rgb(s.backgroundColor)
      layers.push(x)
      if((x[3]??1)===1)break
    }
    const bg=layers.reverse().reduce((b,a)=>blend(a,b),[255,255,255])
    const fg=e instanceof SVGGraphicsElement?c.fill:c.color
    const ratio=unsure||!fg.startsWith('rgb')?null:(()=>{
      const a=lum(blend(rgb(fg),bg)),b=lum(bg)
      return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
    })()
    const limit=size>=24||size>=18.667&&parseFloat(c.fontWeight)>=700?3:4.5
    rows.push({text:t.slice(0,48),px:+size.toFixed(2),ratio:ratio==null?null:+ratio.toFixed(3),limit,fg,bg:bg.map(Math.round).join(',')})
  }
  const known=rows.filter(x=>x.ratio!==null).sort((a,b)=>a.ratio-b.ratio)
  const small=rows.filter(x=>x.px<17).sort((a,b)=>a.px-b.px)
  const weak=known.filter(x=>x.ratio<x.limit)
  return {motion,lang:document.documentElement.lang,overflow:document.documentElement.scrollWidth-innerWidth,
    count:rows.length,minPx:Math.min(...rows.map(x=>x.px)),small:small.length,examples:small.slice(0,4),
    unknown:rows.length-known.length,lowest:known[0],weak:weak.length,failures:weak.slice(0,4)}
}
export function focus(){
  const e=document.activeElement,s=getComputedStyle(e),r=e.getBoundingClientRect()
  return {tag:e.tagName,text:(e.getAttribute('aria-label')||e.innerText||'').trim().slice(0,36),visible:e.matches(':focus-visible'),outline:s.outline,shadow:s.boxShadow,onscreen:r.top>=0&&r.bottom<=innerHeight}
}
