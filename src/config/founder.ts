/**
 * The person behind BuildProof, for the landing block «Кто делает».
 *
 * Filled in by the owner only — real name, a real contact and three short
 * factual lines about themselves. Nothing here is invented: while it is
 * `null` the block is not rendered at all. No photo by design.
 */
export interface Founder {
  name: string
  /** Phone or e-mail, shown as written. */
  contact: string
  about: [string, string, string]
}

export const FOUNDER: Founder | null = null
