import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

/**
 * Reports of one object waiting in the review queue (K15), for the overview's main
 * action. `null` id → 0 without a request. Never fails the page: an error reads as 0.
 */
export function usePendingReviewCount(projectId: string | null): number {
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (!projectId) return
    let active = true
    supabase
      .from('stage_reports')
      .select('id')
      .eq('project_id', projectId)
      .eq('status', 'pending')
      .then(({ data, error }) => { if (active) setCount(error || !data ? 0 : data.length) }, () => { if (active) setCount(0) })
    return () => { active = false }
  }, [projectId])
  return projectId ? count : 0
}
