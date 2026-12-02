/** Hatch pattern ids of one drawing sheet (see Sheet in kit.tsx). */
export interface Hatches { earth: string; concrete: string; wood: string; foam: string }

/** Fill with one of the sheet's hatches. */
export const fill = (id: string) => `url(#${id})`
