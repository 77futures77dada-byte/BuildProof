import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { withTimeout } from '../lib/withTimeout'

/**
 * Time of the object's last report: the newer of the last stage mark
 * (`stage_history.changed_at`) and the last photo (`photos.uploaded_at`) — the
 * same rule as «Отчёт сегодня / N дней без отчёта» on the dashboard
 * (useProjects `lastReportAt`). Null while loading, on error, or when there is
 * no report yet: the header then shows no date (persona audit 1.6).
 */
export function useLastReportAt(projectId: string | undefined): string | null {
  const [at, setAt] = useState<string | null>(null)

  useEffect(() => {
    if (!projectId) return
    let active = true
    // oxlint-disable-next-line react/set-state-in-effect -- reset for another object
    setAt(null)
    const load = async () => {
      const [history, photos] = await Promise.all([
        supabase.from('stage_history').select('changed_at, project_stages!inner(project_id)')
          .eq('project_stages.project_id', projectId).order('changed_at', { ascending: false }).limit(1),
        supabase.from('photos').select('uploaded_at').eq('project_id', projectId).order('uploaded_at', { ascending: false }).limit(1),
      ])
      const times = [
        (history.data?.[0] as { changed_at?: string } | undefined)?.changed_at,
        (photos.data?.[0] as { uploaded_at?: string } | undefined)?.uploaded_at,
      ].filter((v): v is string => typeof v === 'string')
      return times.sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1) ?? null
    }
    withTimeout(load())
      .then((value) => { if (active) setAt(value) })
      .catch(() => { /* best effort: the header just shows no date */ })
    return () => { active = false }
  }, [projectId])

  return at
}
