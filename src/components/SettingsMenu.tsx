import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ThemeSwitcher } from './ThemeSwitcher'
import { buttonClass } from './ui'

/**
 * «Настройки» in the app header: the theme choice lives here, not in the header
 * row itself (owner 2026-12-02: the header must not cut words at 360–1440 px).
 * A disclosure button with a small panel under it. It closes on Esc, on a tap
 * outside, when focus leaves it (Tab) and after a choice; focus then returns to
 * the button. The panel opens towards the side with room, so it never leaves the
 * screen. DOM hook: `[data-settings-menu]`.
 */
export function SettingsMenu() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  // the button in the right half of the screen: the panel grows to the left
  const [alignEnd, setAlignEnd] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  const close = (refocus: boolean) => {
    setOpen(false)
    if (refocus) button.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus() } }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const toggle = () => {
    const r = button.current?.getBoundingClientRect()
    if (r) setAlignEnd(r.left + r.width / 2 > window.innerWidth / 2)
    setOpen((v) => !v)
  }

  return (
    <div
      ref={root}
      data-settings-menu
      className="relative"
      // Tab out of the menu closes it (focus moved to something outside, not inside the panel)
      onBlur={(e) => { if (open && !root.current?.contains(e.relatedTarget as Node | null)) setOpen(false) }}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={toggle}
        className={buttonClass({ variant: 'ghost', size: 'md' }, 'px-3')}
      >
        {t('nav.settings')}
      </button>
      {open ? (
        <div
          id={panelId}
          className={`absolute top-full ${alignEnd ? 'right-0' : 'left-0'} z-[var(--z-sticky)] mt-2 flex w-max max-w-[calc(100vw-32px)] flex-col gap-3 rounded-card border border-line bg-page p-4 text-fg`}
          onChange={() => close(true)}
        >
          <p className="m-0 text-body font-medium">{t('theme.label')}</p>
          <ThemeSwitcher />
        </div>
      ) : null}
    </div>
  )
}
