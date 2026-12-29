import { cx } from './cx'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'main' | 'md'

export interface ButtonStyle {
  variant?: ButtonVariant
  /** `main` = 56 px / 20 px text (default for primary), `md` = 48 px / 18 px. */
  size?: ButtonSize
  /** Full width. */
  block?: boolean
  /**
   * 56 px even with a mouse-like pointer (phone pages used in gloves: worker
   * link, report sheet). Hybrid phones and tablets with a stylus/keyboard report
   * `pointer: fine` and would otherwise get 40 px (persona audit 5.4).
   */
  touch?: boolean
}

const VARIANT: Record<ButtonVariant, string> = {
  // brand yellow; one per screen (03 Ж4), marked with data-main
  primary: 'border-accent-border bg-accent font-medium text-on-accent hover:bg-accent-pressed active:bg-accent-pressed',
  // second level («Все люди», «…», «Добавить на объект»): ghost-like — transparent, 1 px muted edge, lighter on hover
  secondary: 'border-line bg-transparent text-fg hover:border-line-strong hover:bg-surface-2 active:bg-surface-2',
  ghost: 'border-transparent bg-transparent text-fg underline-offset-4 hover:bg-surface hover:underline active:bg-surface-2',
  // destructive: red edge + word in --fg (coloured text fails under glare)
  danger: 'border-stale bg-transparent text-fg hover:bg-surface-2 active:bg-surface-2',
}
const SIZE: Record<ButtonSize, string> = {
  main: 'min-h-14 px-6 text-btn',
  // mouse (pointer: fine) gets 40 px for density; touch keeps 48 px
  md: 'min-h-12 px-5 text-field pointer-fine:min-h-10',
}

/** Class list for a button-looking element (use on <a>/<Link> for a link button). */
export function buttonClass({ variant = 'primary', size, block, touch }: ButtonStyle = {}, extra?: string): string {
  const sized = size ?? (variant === 'primary' ? 'main' : 'md')
  return cx(
    'inline-flex items-center justify-center gap-2 rounded-control border text-center no-underline',
    // the press is felt at once (≤ 120 ms); with reduced motion only the colour changes
    'transition duration-100 not-disabled:active:scale-[0.98] motion-reduce:transition-none motion-reduce:not-disabled:active:scale-100',
    'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus',
    // a disabled main button often carries the reason («Lisage vähemalt üks foto»): full-contrast words on a
    // quiet dashed field, never pale text on pale yellow; while busy it stays yellow
    variant === 'primary'
      ? 'disabled:cursor-not-allowed not-aria-busy:disabled:border-dashed not-aria-busy:disabled:border-line-strong not-aria-busy:disabled:bg-surface not-aria-busy:disabled:text-fg'
      : 'disabled:cursor-not-allowed disabled:opacity-60',
    'aria-disabled:cursor-not-allowed aria-disabled:opacity-60',
    // phone pages in the sun: a 1 px --line edge (1.46:1) reads as a caption, not a button (QA 02-8, R1-40)
    touch && variant === 'secondary' ? VARIANT.secondary.replace('border-line ', 'border-line-strong ') : VARIANT[variant],
    touch && sized === 'md' ? 'min-h-14 px-5 text-field' : SIZE[sized],
    block && 'w-full',
    extra,
  )
}
