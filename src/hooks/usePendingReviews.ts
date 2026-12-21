import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

/**
 * Reports waiting in the review queue (K15) across every object the person can
 * see, per object — for «N aruannet ootab kontrolli» on the project list
 * (QA 2027-01 R1-16). `enabled` false → nothing, no request. An error reads as
 * «unknown» (null), never as «nothing waits».
 */
export function usePendingReviews(enabled: boolean): Map<string, number> | null {
  const [byProject, setByProject] = useState<Map<string, number> | null>(null)
  useEffect(() => {
    if (!enabled) return
    let active = true
    supabase
      .from('stage_reports')
      .select('project_id')
      .eq('status', 'pending')
      .then(({ data, error }) => {
        if (!active) return
        if (error || !data) { setByProject(null); return }
        const m = new Map<string, number>()
        for (const r of data as { project_id: string }[]) m.set(r.project_id, (m.get(r.project_id) ?? 0) + 1)
        setByProject(m)
      }, () => { if (active) setByProject(null) })
    return () => { active = false }
  }, [enabled])
  return enabled ? byProject : null
}
