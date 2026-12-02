import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ThemeSwitcher } from './ThemeSwitcher'
import { buttonClass } from './ui'

/**
 * «Настройки» in the app header: the theme choice lives here, not in the header
 * row itself (owner 2026-12-02: the header must not cut words at 360–1440 px).
 * A disclosure button with a small panel under it; closes on Esc, on a tap
 * outside and after a choice. DOM hook: `[data-settings-menu]`.
 */
export function SettingsMenu() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panelId = useId()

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

  return (
    <div ref={root} data-settings-menu className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className={buttonClass({ variant: 'ghost', size: 'md' }, 'px-3')}
      >
        {t('nav.settings')}
      </button>
      {open ? (
        <div
          id={panelId}
          className="absolute top-full left-0 lg:left-auto lg:right-0 z-[var(--z-sticky)] mt-2 flex w-max max-w-[calc(100vw-32px)] flex-col gap-3 rounded-card border border-line bg-page p-4 text-fg"
          onChange={() => setOpen(false)}
        >
          <p className="m-0 text-body font-medium">{t('theme.label')}</p>
          <ThemeSwitcher />
        </div>
      ) : null}
    </div>
  )
}
