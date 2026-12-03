/*
 * BuildProof icon set («Чертёж»): construction tools + the few service glyphs the UI needs.
 * One 1.5 px line, currentColor, viewBox 24 (frame in Icon.tsx). Status shapes are NOT here:
 * they live in ui/StatusIcon (02-type §8) and keep their own form.
 */
import { Icon } from './Icon'
import type { IconProps } from './Icon'

export type { IconProps } from './Icon'
export { Icon } from './Icon'

/* ---------- construction ---------- */

/** Отвес (plumb bob): vertical line + bob. */
export function PlumbIcon(p: IconProps) {
  return <Icon {...p}><path d="M9 2.75h6M12 2.75V10" /><path d="M10 10h4v2.25h-4z" /><path d="M8.75 12.25h6.5L12 21.25z" /></Icon>
}

/** Уровень (spirit level): bar with a vial. */
export function LevelIcon(p: IconProps) {
  return <Icon {...p}><path d="M2.75 8.75h18.5v6.5H2.75z" /><path d="M9 10.5h6v3H9z" /><path d="M12 10.5v3M5.5 8.75v2M18.5 8.75v2" /></Icon>
}

/** Каска (hard hat): dome, crest, brim. */
export function HelmetIcon(p: IconProps) {
  return <Icon {...p}><path d="M4.75 16.25v-1.5a7.25 7.25 0 0 1 14.5 0v1.5" /><path d="M10 8.25V5.75h4v2.5" /><path d="M2.75 16.25h18.5v2.5H2.75z" /></Icon>
}

/** Рулетка (tape measure): case with the tape pulled out, ticks. */
export function TapeIcon(p: IconProps) {
  return <Icon {...p}><path d="M2.75 6.75h12v12h-12z" /><circle cx="8.75" cy="12.75" r="3" /><path d="M14.75 15.75h6.5v3h-6.5M17.25 15.75v1.5M19.5 15.75v1.5" /></Icon>
}

/** Кирпич (brickwork): three courses, offset joints. */
export function BrickIcon(p: IconProps) {
  return <Icon {...p}><path d="M2.75 4.75h18.5v14.5H2.75z" /><path d="M2.75 9.58h18.5M2.75 14.42h18.5M12 4.75v4.83M7.25 9.58v4.84M16.75 9.58v4.84M12 14.42v4.83" /></Icon>
}

/* ---------- service ---------- */

export function ArrowRightIcon(p: IconProps) {
  return <Icon {...p}><path d="M3.75 12h16M14.25 6.5 19.75 12l-5.5 5.5" /></Icon>
}

export function ChevronLeftIcon(p: IconProps) {
  return <Icon {...p}><path d="M15 5.5 8.5 12l6.5 6.5" /></Icon>
}

export function ChevronRightIcon(p: IconProps) {
  return <Icon {...p}><path d="M9 5.5 15.5 12 9 18.5" /></Icon>
}

export function PlusIcon(p: IconProps) {
  return <Icon {...p}><path d="M12 4.75v14.5M4.75 12h14.5" /></Icon>
}

export function CloseIcon(p: IconProps) {
  return <Icon {...p}><path d="M5.75 5.75l12.5 12.5M18.25 5.75 5.75 18.25" /></Icon>
}

export function CheckIcon(p: IconProps) {
  return <Icon {...p}><path d="M4.75 12.75 9.5 17.5 19.25 6.75" /></Icon>
}

export function CameraIcon(p: IconProps) {
  return <Icon {...p}><path d="M2.75 7.75h4.5l2-2.75h5.5l2 2.75h4.5v11.5H2.75z" /><circle cx="12" cy="13.25" r="3.5" /></Icon>
}

export function PhotoIcon(p: IconProps) {
  return <Icon {...p}><path d="M2.75 4.75h18.5v14.5H2.75z" /><path d="M2.75 16.5 8 11.25l4 4 3-3 6.25 6.25" /><circle cx="16" cy="8.75" r="1.5" /></Icon>
}

/** «Задача»: clipboard with lines. */
export function TaskIcon(p: IconProps) {
  return <Icon {...p}><path d="M5.75 4.75h12.5v16.5H5.75z" /><path d="M9.25 3h5.5v3.25h-5.5zM9 11h6M9 14.75h6M9 18.25h3.5" /></Icon>
}

/** Предупреждение / «Проблема»: triangle with a bar. */
export function WarningIcon(p: IconProps) {
  return <Icon {...p}><path d="M12 3.25 21.5 20H2.5z" /><path d="M12 9.75v5M12 17v.75" /></Icon>
}

/** «Ещё» (⋯): three square dots. */
export function MoreIcon(p: IconProps) {
  return <Icon {...p} stroke="none" fill="currentColor"><path d="M4 10.75h2.5v2.5H4zM10.75 10.75h2.5v2.5h-2.5zM17.5 10.75H20v2.5h-2.5z" /></Icon>
}

export function PlayIcon(p: IconProps) {
  return <Icon {...p}><path d="M7.25 4.75 19 12 7.25 19.25z" /></Icon>
}
