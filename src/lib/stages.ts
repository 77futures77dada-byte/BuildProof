import i18n from '../i18n'
import { supabase } from './supabaseClient'
import { accountErrorKey, accountErrorOf } from './account'
import { markReadOnly } from '../hooks/useAccount'
import type { UserRole } from '../types'

/** A stage mark the server refused for an account reason, with the text to show. */
export class StageMarkError extends Error {
  constructor(message: string) { super(message); this.name = 'StageMarkError' }
}

/**
 * Set a stage's progress (migration 014). Both RPCs write a confirmed report
 * and the stage_history row in one transaction, so the client sees the mark:
 * the owner through `owner_mark_stage_progress`, the foreman through
 * `update_stage_progress` (persona audit 2.1). The frontend never touches
 * those tables directly. Read-only / completed / paused → StageMarkError with
 * the words for it.
 */
export async function updateStageProgress(
  projectStageId: string,
  newPercent: number,
  role?: UserRole,
): Promise<void> {
  const { error } = role === 'gc'
    ? await supabase.rpc('owner_mark_stage_progress', { p_stage_id: projectStageId, p_percent: newPercent })
    : await supabase.rpc('update_stage_progress', { p_project_stage_id: projectStageId, p_new_percent: newPercent })
  if (!error) return
  const code = accountErrorOf(error)
  if (code === 'company_read_only') markReadOnly()
  if (code) throw new StageMarkError(i18n.t(accountErrorKey(code)))
  throw error
}

/** Progress values are whole percentages on a 0..100 scale, stepped by 5. */
export const PROGRESS_STEP = 5
export const PROGRESS_MIN = 0
export const PROGRESS_MAX = 100

/** Clamp to [0, 100] and snap to the nearest multiple of PROGRESS_STEP. */
export function snapProgress(value: number): number {
  const clamped = Math.max(PROGRESS_MIN, Math.min(PROGRESS_MAX, value))
  return Math.round(clamped / PROGRESS_STEP) * PROGRESS_STEP
}
