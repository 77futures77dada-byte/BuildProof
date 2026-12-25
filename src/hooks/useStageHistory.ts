import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { toErrorMessage } from '../lib/format'
import { withTimeout } from '../lib/withTimeout'

export interface StageHistoryEntry {
  id: string
  oldPercent: number
  newPercent: number
  /** Who applied the change: the reviewer who confirmed a report, or whoever marked the stage. */
  changedByName: string | null
  changedAt: string
  /** The change came from a report (stage_history.report_id). */
  fromReport: boolean
  /** Who sent that report: the worker of a link (its display name) or the reporting account (QA 2027-01 R3-16). */
  reportedByName: string | null
}

interface HistoryRow {
  id: string
  old_percent: number
  new_percent: number
  changed_by: string | null
  changed_at: string
  report_id?: string | null
}

interface ReportRow { id: string; project_id: string; reporter_id: string | null; worker_link_id: string | null }

interface UseStageHistoryResult {
  entries: StageHistoryEntry[]
  loading: boolean
  error: string | null
}

const HISTORY_LIMIT = 5

/**
 * Last {@link HISTORY_LIMIT} changes for one stage. Fetched only when `enabled`
 * (i.e. the history panel is open); refetched whenever `refreshToken` changes.
 */
export function useStageHistory(
  projectStageId: string,
  enabled: boolean,
  refreshToken: number,
): UseStageHistoryResult {
  const [entries, setEntries] = useState<StageHistoryEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    let active = true

    async function load(): Promise<StageHistoryEntry[]> {
      const { data, error: qErr } = await supabase
        .from('stage_history')
        .select('id, old_percent, new_percent, changed_by, changed_at, report_id')
        .eq('project_stage_id', projectStageId)
        .order('changed_at', { ascending: false })
        .limit(HISTORY_LIMIT)
      if (qErr) throw qErr

      const rows = (data ?? []) as HistoryRow[]
      const reports = await loadReports(rows.map((r) => r.report_id ?? null))
      const names = await resolveNames([...rows.map((r) => r.changed_by), ...[...reports.values()].map((r) => r.reporter_id)])
      const linkNames = await resolveLinkNames([...reports.values()])

      return rows.map((r) => {
        const report = r.report_id ? reports.get(r.report_id) : undefined
        const reportedByName = report
          ? report.worker_link_id ? (linkNames.get(report.worker_link_id) ?? null) : report.reporter_id ? (names.get(report.reporter_id) ?? null) : null
          : null
        return {
          id: r.id,
          oldPercent: r.old_percent,
          newPercent: r.new_percent,
          changedByName: r.changed_by ? (names.get(r.changed_by) ?? null) : null,
          changedAt: r.changed_at,
          fromReport: !!r.report_id,
          reportedByName,
        }
      })
    }

    // oxlint-disable-next-line react/set-state-in-effect
    setLoading(true)
    setError(null)
    withTimeout(load())
      .then((rows) => {
        if (active) setEntries(rows)
      })
      .catch((err) => {
        if (!active) return
        setEntries([])
        setError(toErrorMessage(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [projectStageId, enabled, refreshToken])

  return { entries, loading, error }
}

/** The reports behind history rows (who sent them). A failure only loses the sender's name. */
async function loadReports(ids: (string | null)[]): Promise<Map<string, ReportRow>> {
  const unique = [...new Set(ids.filter((id): id is string => !!id))]
  const out = new Map<string, ReportRow>()
  if (!unique.length) return out
  const { data, error } = await supabase.from('stage_reports').select('id, project_id, reporter_id, worker_link_id').in('id', unique)
  if (error) return out
  for (const r of (data ?? []) as ReportRow[]) out.set(r.id, r)
  return out
}

/** Worker-link reports have no profile: names come from review_queue_link_names (as on /review). */
async function resolveLinkNames(reports: ReportRow[]): Promise<Map<string, string>> {
  const projects = [...new Set(reports.filter((r) => r.worker_link_id).map((r) => r.project_id))]
  const out = new Map<string, string>()
  if (!projects.length) return out
  const { data, error } = await supabase.rpc('review_queue_link_names', { p_project_ids: projects })
  if (error) return out
  for (const l of (data ?? []) as { id: string; display_name: string | null }[]) if (l.display_name) out.set(l.id, l.display_name)
  return out
}

/** «Report: Mart · Confirmed: Andres» for a change from a report; the one name otherwise (R3-16). */
export function historyWho(e: StageHistoryEntry, t: (key: string, vars?: Record<string, unknown>) => string): string {
  const changed = e.changedByName ?? t('stages.unknownUser')
  if (!e.fromReport) return changed
  const sent = e.reportedByName ?? t('stages.unknownUser')
  if (e.changedByName && e.reportedByName && e.changedByName === e.reportedByName) return t('stages.historySent', { name: sent })
  return `${t('stages.historySent', { name: sent })} · ${t('stages.historyConfirmed', { name: changed })}`
}

async function resolveNames(ids: (string | null)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => id !== null))]
  const names = new Map<string, string>()
  if (unique.length === 0) return names

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name')
    .in('id', unique)
  if (error) throw error

  for (const row of (data ?? []) as { id: string; full_name: string | null }[]) {
    if (row.full_name) names.set(row.id, row.full_name)
  }
  return names
}
