import { useEffect, useRef, useState } from 'react'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion'
import { LOOP_SECONDS, STILL_FRAME, createSiteLoopScene, wrap } from './siteLoopScene'
import type { SiteLoopScene } from './siteLoopScene'
import { siteLoopText } from './siteLoopText'
import type { SiteLoopLang } from './siteLoopText'

interface SiteLoopProps {
  /** Language of the copy inside the scene (defaults to English). */
  lang?: SiteLoopLang
  className?: string
}

/**
 * Landing hero animation: a 15 s seamless loop of a crew installing windows,
 * photographing the result and the report card reaching 100%.
 *
 * Plays on its own and pauses while scrolled out of view. With reduced motion
 * it starts paused on a single still frame; the Pause / Play button lets
 * anyone stop or start it, and the scrubber is hidden on screens ≤ 640 px.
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

export function SiteLoop({ lang = 'en', className = '' }: SiteLoopProps) {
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
  }, [text])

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
      <div className="overflow-hidden rounded-card border border-inverse-line bg-[var(--illu-plan)] leading-[0]">
        <svg
          ref={svgRef}
          viewBox="0 0 1280 720"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label={text.ariaLabel}
          className="block h-auto w-full"
        >
          <defs>
            <linearGradient id="site-loop-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--loop-navy)" />
              <stop offset="1" stopColor="var(--loop-sky-bottom)" />
            </linearGradient>
            <linearGradient id="site-loop-ground" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--loop-ground-top)" />
              <stop offset="1" stopColor="var(--loop-ground-bottom)" />
            </linearGradient>
            <pattern id="site-loop-grid" width="64" height="64" patternUnits="userSpaceOnUse">
              <path d="M64 0H0V64" fill="none" stroke="var(--loop-line)" strokeOpacity=".08" />
            </pattern>
            <pattern id="site-loop-gravel" width="23" height="15" patternUnits="userSpaceOnUse">
              <circle cx="4" cy="4" r="1.3" fill="var(--loop-line)" fillOpacity=".2" />
              <circle cx="16" cy="10" r="1" fill="var(--loop-line)" fillOpacity=".15" />
            </pattern>
          </defs>

          <rect width="1280" height="720" fill="url(#site-loop-sky)" />
          <rect width="1280" height="610" fill="url(#site-loop-grid)" />
          <g data-layer="clouds" fill="var(--loop-cloud)" opacity=".09">
            <ellipse cx="260" cy="110" rx="150" ry="26" />
            <ellipse cx="360" cy="96" rx="90" ry="22" />
            <ellipse cx="820" cy="70" rx="170" ry="24" />
            <ellipse cx="1010" cy="92" rx="100" ry="20" />
            <ellipse cx="1180" cy="250" rx="120" ry="18" />
          </g>
          <g fill="var(--loop-silhouette)" opacity=".9">
            <rect x="20" y="470" width="86" height="140" />
            <rect x="112" y="505" width="64" height="105" />
            <rect x="1075" y="450" width="70" height="160" />
            <rect x="1150" y="490" width="110" height="120" />
          </g>

          <g data-layer="crane" stroke="var(--loop-line)" strokeOpacity=".4" fill="none" strokeWidth="1" />
          <g data-layer="hook" stroke="var(--loop-line)" strokeOpacity=".55" fill="none" strokeWidth="1">
            <line x1="540" y1="164" x2="540" y2="320" />
            <path d="M534 320h12v8a6 6 0 0 1-12 0z" fill="var(--loop-line)" fillOpacity=".25" />
            <rect x="518" y="330" width="44" height="14" fill="var(--loop-wall-dark)" />
          </g>

          <rect y="610" width="1280" height="110" fill="url(#site-loop-ground)" />
          <rect y="610" width="1280" height="110" fill="url(#site-loop-gravel)" />
          <line x1="0" y1="610" x2="1280" y2="610" stroke="var(--loop-line)" strokeOpacity=".5" />

          {/* window rack and crate */}
          <g>
            <rect x="38" y="568" width="72" height="42" fill="var(--loop-shed)" stroke="var(--loop-line)" strokeOpacity=".6" />
            <line x1="38" y1="589" x2="110" y2="589" stroke="var(--loop-line)" strokeOpacity=".35" />
            <text x="74" y="583" textAnchor="middle" className="t-mono" fontSize="9" fill="var(--loop-frame-light)" letterSpacing=".8">
              {text.crate}
            </text>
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
            <polygon points="598,342 815,236 1032,342" fill="var(--loop-roof)" stroke="var(--loop-line)" strokeOpacity=".85" strokeWidth="1" />
            <g stroke="var(--loop-line)" strokeOpacity=".25">
              <line x1="640" y1="326" x2="990" y2="326" />
              <line x1="680" y1="304" x2="950" y2="304" />
              <line x1="720" y1="282" x2="910" y2="282" />
              <line x1="760" y1="260" x2="870" y2="260" />
            </g>
            <rect x="930" y="262" width="24" height="52" fill="var(--loop-shed)" stroke="var(--loop-line)" strokeOpacity=".6" />
            <g data-layer="win2" />
            <g data-layer="openings" />
            <rect x="835" y="520" width="50" height="78" fill="var(--loop-door)" stroke="var(--loop-text-soft)" strokeOpacity=".7" strokeWidth="1" />
            <circle cx="875" cy="562" r="2.5" fill="var(--loop-hardhat)" />
          </g>

          <g data-layer="panesBack" />
          <g data-layer="actors" />
          <g data-layer="panes" />
          <g data-layer="fx" />
          <g data-layer="ui" />
        </svg>
      </div>

      <div className="mt-3 flex items-center gap-3 font-mono text-body">
        <button
          type="button"
          onClick={() => setPausedByViewer(!paused)}
          aria-pressed={paused}
          className="min-h-12 shrink-0 rounded-control border border-current px-4"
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
          className="min-h-12 min-w-0 flex-1 accent-current max-[640px]:hidden"
          onInput={(e) => {
            setPausedByViewer(true)
            drawStill(Number(e.currentTarget.value))
          }}
        />
        <output ref={clockRef} className="w-14 text-right max-[640px]:hidden">
          0.0 s
        </output>
      </div>
    </div>
  )
}
