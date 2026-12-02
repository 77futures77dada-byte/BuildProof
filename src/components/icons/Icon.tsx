import type { ReactNode, SVGProps } from 'react'

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  /** px, 24 by default. */
  size?: number
  /** Accessible name. Omit for decorative icons (then `aria-hidden`): put the word next to it. */
  title?: string
}

/**
 * «Чертёж» icon frame: viewBox 24, one 1.5 px line in `currentColor`, square caps, mitred joins
 * (drawn like a technical drawing, not a rounded UI kit). Replaces lucide-react.
 */
export function Icon({ size = 24, title, className, style, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="square"
      strokeLinejoin="miter"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
      className={className}
      style={{ flex: 'none', ...style }}
      {...rest}
    >
      {children}
    </svg>
  )
}
