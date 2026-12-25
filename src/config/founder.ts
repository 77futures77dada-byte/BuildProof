/**
 * The person behind BuildProof, for the landing block «Кто делает».
 *
 * Filled in by the owner only — real name, a real contact and up to three
 * short factual lines about themselves. Nothing here is invented: while it is
 * `null` the block is not rendered at all, and `about` stays empty until the
 * owner writes the lines. No photo by design.
 */
export interface Founder {
  name: string
  /** Phone or e-mail, shown as written (the block links the contacts from legal.ts when they are filled). */
  contact: string
  /** Up to three short factual lines; empty = no list. */
  about: string[]
}

/** Owner, QA 2027-01 round 4: name and contacts as in src/config/legal.ts. */
export const FOUNDER: Founder | null = {
  name: 'Artemi Nikolajev',
  contact: '+372 5646 9689 · 77futures77dada@gmail.com',
  about: [],
}
