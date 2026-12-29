import { useEffect, useRef, useState } from 'react'
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion'
import { LOOP_SECONDS, STILL_FRAME, createSiteLoopScene, wrap } from './siteLoopScene'
import type { SiteLoopScene } from './siteLoopScene'
import { siteLoopText } from './siteLoopText'
import type { SiteLoopLang } from './siteLoopText'

interface SiteLoopProps {
  /** Language of the copy inside the scene (defaults to English). */
  lang?: SiteLoopLang
  mode: string
  className?: string
}

/**
 * Apartment block animation: a 15 s seamless loop of a crew installing windows,
 * photographing the result and sending a 75% report for review.
 *
 * Plays on its own and pauses while scrolled out of view. With reduced motion
 * it starts paused on a single still frame; the Pause / Play button lets
 * anyone stop or start it. The scrubber also works while paused.
 */
/** Seconds with the language's decimal separator and unit (one formatter per language). */
const SECONDS = new Map<string, Intl.NumberFormat>()
function secondsFmt(lang: string): Intl.NumberFormat {
  let f = SECONDS.get(lang)
  if (!f) {
    f = new Intl.NumberFormat(lang, { style: 'unit', unit: 'second', unitDisplay: 'short', minimumFractionDigits: 1, maximumFractionDigits: 1 })
    SECONDS.set(lang, f)
  }
  return f
}

export function SiteLoop({ lang = 'en', className = '', mode }: SiteLoopProps) {
  const text = siteLoopText(lang)
  const svgRef = useRef<SVGSVGElement>(null)
  const sceneRef = useRef<SiteLoopScene | null>(null)
  const timeRef = useRef(0)
  const scrubRef = useRef<HTMLInputElement>(null)
  const clockRef = useRef<HTMLOutputElement>(null)
  // the clock reads the language from a ref: the drawing callbacks stay free of props
  const langRef = useRef(lang)
  useEffect(() => { langRef.current = lang }, [lang])

  const reducedMotion = usePrefersReducedMotion()
  const [inView, setInView] = useState(true)
  // null until the viewer presses Pause / Play or scrubs; until then reduced motion decides.
  const [pausedByViewer, setPausedByViewer] = useState<boolean | null>(null)
  const paused = pausedByViewer ?? reducedMotion
  const playing = inView && !paused

  const syncControls = () => {
    if (scrubRef.current) scrubRef.current.value = timeRef.current.toFixed(2)
    if (clockRef.current) clockRef.current.textContent = secondsFmt(langRef.current).format(Math.round(timeRef.current * 10) / 10)
  }

  // Snap to a time without smoothing (limbs ease from the last frame otherwise).
  const drawStill = (t: number) => {
    timeRef.current = t
    for (let i = 0; i < 3; i++) sceneRef.current?.render(t, 1)
    syncControls()
  }

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const scene = createSiteLoopScene(svg, text)
    sceneRef.current = scene
    scene.setWidth(svg.getBoundingClientRect().width)
    scene.render(timeRef.current, 1)

    // Re-draw on resize so a paused / reduced-motion frame picks up the new card scale.
    const resize = new ResizeObserver(([entry]) => {
      scene.setWidth(entry.contentRect.width)
      scene.render(timeRef.current, 1)
    })
    resize.observe(svg)

    const visibility =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(([entry]) => setInView(entry.isIntersecting))
    visibility?.observe(svg)

    return () => {
      resize.disconnect()
      visibility?.disconnect()
      scene.destroy()
      sceneRef.current = null
    }
  }, [text, mode])

  useEffect(() => {
    if (reducedMotion && pausedByViewer === null) drawStill(STILL_FRAME)
  }, [reducedMotion, pausedByViewer])

  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      timeRef.current = wrap(timeRef.current + dt)
      sceneRef.current?.render(timeRef.current, 1 - Math.exp(-dt * 16))
      syncControls()
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  return (
    <div className={`site-loop ${className}`}>
      <div className="f3-screen">
        <svg
          ref={svgRef}
          viewBox="0 0 1280 720"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label={text.ariaLabel}
          className="block h-auto w-full"
        >
          <rect width="1280" height="720" fill="var(--loop-navy)" />
          <g data-layer="clouds" fill="var(--loop-cloud)" opacity=".09">
            <ellipse cx="260" cy="110" rx="150" ry="26" />
            <ellipse cx="360" cy="96" rx="90" ry="22" />
            <ellipse cx="820" cy="70" rx="170" ry="24" />
            <ellipse cx="1010" cy="92" rx="100" ry="20" />
            <ellipse cx="1180" cy="250" rx="120" ry="18" />
          </g>
          {/* Opposite stairwell, six storeys behind the installation deck. */}
          {[0,1,2,3,4,5].map(level => <g key={level} transform={'translate(0 ' + (272 + level * 57) + ')'}>
            <rect x="1010" y="0" width="270" height="56" fill="var(--loop-silhouette)"/>
            {[1040,1116,1192].map(x => <g key={x}>
              <rect x={x} y="12" width="44" height="32" fill="var(--loop-shed)"/>
              <path d={'M'+ (x+22) +' 12v32'} stroke="var(--loop-frame-light)" strokeWidth="2"/>
            </g>)}
          </g>)}
          <g data-layer="crane" stroke="var(--loop-line)" strokeOpacity=".4" fill="none" strokeWidth="1" />
          <g data-layer="hook" stroke="var(--loop-line)" strokeOpacity=".55" fill="none" strokeWidth="1">
            <line x1="540" y1="164" x2="540" y2="320" />
            <path d="M534 320h12v8a6 6 0 0 1-12 0z" fill="var(--loop-line)" fillOpacity=".25" />
            <rect x="518" y="330" width="44" height="14" fill="var(--loop-wall-dark)" />
          </g>

          <rect y="610" width="1280" height="110" fill="var(--loop-ground-top)" />
          <line x1="0" y1="610" x2="1280" y2="610" stroke="var(--loop-line)" strokeOpacity=".5" />
          {/* Raised work deck, rear guardrails and the slab below the crew. */}
          <path d="M0 529H604M0 569H604M1026 529H1280M1026 569H1280" stroke="var(--loop-vest-orange)" strokeWidth="5"/>
          {[12,142,272,402,532,602,1030,1150,1270].map(x =>
            <path key={x} d={'M'+x+' 526v84'} stroke="var(--loop-steel)" strokeWidth="6"/>)}
          <rect y="694" width="1280" height="26" fill="var(--loop-shed)"/>
          <path d="M0 694H1280" strokeWidth="8" stroke="var(--loop-hardhat)" strokeDasharray="48 12"/>
          {[45,245,445,645,845,1045,1245].map(x =>
            <path key={x} d={'M'+x+' 699v21m-42 0l42-21 42 21'} stroke="var(--loop-slab)" fill="none" strokeWidth="6"/>)}

          {/* window rack and crate */}
          <g>
            <rect x="38" y="568" width="72" height="42" fill="var(--loop-shed)" stroke="var(--loop-line)" strokeOpacity=".6" />
            <line x1="38" y1="589" x2="110" y2="589" stroke="var(--loop-line)" strokeOpacity=".35" />
            <path d="M56 575v8m36-8v8m-14-4v-8" stroke="var(--loop-paper)" strokeWidth="3"/>
            <rect x="120" y="596" width="140" height="8" fill="var(--loop-slab)" />
            <rect x="122" y="548" width="4" height="48" fill="var(--loop-steel)" />
            <rect x="254" y="548" width="4" height="48" fill="var(--loop-steel)" />
            <rect x="124" y="550.5" width="132" height="3" fill="var(--loop-steel)" />
          </g>

          {/* house */}
          <g>
            <g stroke="var(--loop-text-soft)" strokeOpacity=".6" strokeWidth="1" fill="none">
              <line x1="586" y1="335" x2="586" y2="610" />
              <line x1="612" y1="335" x2="612" y2="610" />
              <line x1="586" y1="470" x2="612" y2="470" />
              <line x1="586" y1="340" x2="612" y2="340" />
              <line x1="586" y1="600" x2="612" y2="600" />
              <line x1="586" y1="470" x2="612" y2="340" />
              <line x1="612" y1="600" x2="586" y2="470" />
            </g>
            <rect x="604" y="598" width="422" height="14" fill="var(--loop-slab)" />
            <rect x="620" y="470" width="390" height="128" fill="var(--loop-wall-dark)" stroke="var(--loop-line)" strokeOpacity=".7" strokeWidth="1" />
            <rect x="620" y="340" width="390" height="130" fill="var(--loop-wall-mid)" stroke="var(--loop-line)" strokeOpacity=".7" strokeWidth="1" />
            <rect x="620" y="210" width="390" height="130" fill="var(--loop-wall-mid)"/>
            {[620,735,856,997].map(x => <rect key={x} x={x} y="210" width="13" height="130" fill="var(--loop-slab)"/>)}
            {[645,780,915].map(x => <rect key={x} x={x} y="238" width="70" height="68" fill="var(--loop-opening)"/>)}
            {[200,330,464].map(y => <rect key={y} x="606" y={y} width="418" height="12" fill="var(--loop-slab)"/>)}
            <path d="M610 200v-34h412v34m-310 0v-34m103 34v-34m104 34v-34" stroke="var(--loop-vest-orange)" fill="none" strokeWidth="5"/>
            <g data-layer="win2" />
            <g data-layer="openings" />
            <rect x="820" y="500" width="70" height="60" fill="var(--loop-opening)"/>
          </g>

          <g data-layer="panesBack" />
          <g data-layer="actors" />
          <g data-layer="panes" />
          <g data-layer="fx" />
          <g data-layer="ui" />
        </svg>
      </div>

      <div className="f3-playback">
        <button
          type="button"
          onClick={() => setPausedByViewer(!paused)}
          aria-pressed={paused}
          className="f3-loop-control"
        >
          {paused ? text.play : text.pause}
        </button>
        <input
          ref={scrubRef}
          type="range"
          min={0}
          max={LOOP_SECONDS}
          step={0.01}
          defaultValue={0}
          aria-label={text.timeLabel}
          className="f3-scrub"
          onInput={(e) => {
            setPausedByViewer(true)
            drawStill(Number(e.currentTarget.value))
          }}
        />
        <output ref={clockRef} className="f3-clock">
          0.0 s
        </output>
      </div>
    </div>
  )
}
