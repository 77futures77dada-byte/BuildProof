import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { cx } from './cx'

export interface TabItem {
  key: string
  label: ReactNode
  to: string
  /** Match the path exactly (index tab). */
  end?: boolean
}

interface TabsProps {
  items: TabItem[]
  /** Accessible name of the strip. */
  label: string
  /** `owner`: scrolls inside the strip; `worker`: tabs stretch to the full width. */
  variant?: 'owner' | 'worker'
  className?: string
}

const tabClass = ({ isActive }: { isActive: boolean }) =>
  cx(
    'relative inline-flex min-h-12 pointer-fine:min-h-10 shrink-0 items-center justify-center text-body leading-[1.2] whitespace-nowrap text-fg no-underline',
    'focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-focus',
    // active: 600 + 4 px --fg bar (02-type §6.1); others 500
    isActive
      ? 'font-medium after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:bg-fg'
      : ' hover:bg-surface',
  )

/** Section navigation (links with aria-current, not ARIA tabs: each tab is a route). */
export function Tabs({ items, label, variant = 'owner', className }: TabsProps) {
  const strip = useRef<HTMLUListElement>(null)
  const { pathname } = useLocation()
  // The owner strip scrolls on a phone (7 tabs): the open tab is always brought into view,
  // with a bit of its neighbour showing, so «where am I» never hides off-screen (review 2026-12).
  useEffect(() => {
    const ul = strip.current
    if (!ul) return
    const reveal = () => {
      const active = ul.querySelector<HTMLElement>('[aria-current="page"]')
      if (!active || ul.scrollWidth <= ul.clientWidth) return
      const left = active.getBoundingClientRect().left - ul.getBoundingClientRect().left + ul.scrollLeft
      const right = left + active.offsetWidth
      const peek = 48
      if (left < ul.scrollLeft + peek) ul.scrollLeft = Math.max(0, left - peek)
      else if (right > ul.scrollLeft + ul.clientWidth - peek) ul.scrollLeft = right - ul.clientWidth + peek
    }
    reveal()
    // labels change width when the web font arrives or the language switches: reveal again
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(reveal)
    observer?.observe(ul)
    for (const li of ul.children) observer?.observe(li)
    void document.fonts?.ready.then(reveal)
    return () => observer?.disconnect()
  }, [pathname, items.length])
  return (
    <nav aria-label={label} className={cx('border-b border-line', className)}>
      <ul ref={strip} className={cx('m-0 flex list-none gap-1 p-0', variant === 'owner' ? 'overflow-x-auto overscroll-x-contain' : '')}>
        {items.map((item) => (
          <li key={item.key} className={variant === 'worker' ? 'flex min-w-0 flex-auto' : 'flex'}>
            <NavLink to={item.to} end={item.end} className={(s) => cx(tabClass(s), variant === 'worker' ? 'flex-auto px-2' : 'px-4')}>
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
