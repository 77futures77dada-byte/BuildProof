import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import type { Locale } from '../../i18n'

const SiteLoop = lazy(() => import('./SiteLoop').then((m) => ({ default: m.SiteLoop })))

/** Start fetching the animation chunk this far before the box scrolls into view. */
const PRELOAD_MARGIN = '40px 0px'

/**
 * The SiteLoop animation, loaded only when its box nears the viewport. Until
 * then (and while the chunk downloads) a still poster with the same 16:9 box
 * and control-bar height holds the space, so nothing shifts. Pausing off-screen
 * and reduced motion are handled by SiteLoop itself.
 */
export function LazySiteLoop({ locale, loadingLabel, mode }: { locale: Locale; loadingLabel: string; mode: string }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    const el = boxRef.current
    if (!el || near) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true)
          observer.disconnect()
        }
      },
      { rootMargin: PRELOAD_MARGIN },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [near])

  const poster = (
    <div className="f3-still" aria-hidden="true">{loadingLabel}</div>
  )

  return (
    <div ref={boxRef} className="f3-loop">
      {near ? (
        <Suspense fallback={poster}>
          <SiteLoop lang={locale} mode={mode} />
        </Suspense>
      ) : (
        poster
      )}
    </div>
  )
}
