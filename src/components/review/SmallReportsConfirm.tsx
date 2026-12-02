import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabaseClient'
import { withTimeout } from '../../lib/withTimeout'
import { batches, confirmableSmallIds } from '../../lib/reportReview'
import type { SmallReportRow } from '../../lib/reportReview'
import { accountErrorKey, accountErrorOf } from '../../lib/account'
import { markReadOnly, useAccount } from '../../hooks/useAccount'
import { Button, ConfirmDialog, MonoNums, StatusIcon } from '../ui'

async function loadSmall(): Promise<SmallReportRow[]> {
  const { data, error } = await supabase
    .from('stage_reports')
    .select('id, project_id, reporter_id, status, old_percent, new_percent, previous_confirmed_percent, claimed_percent, projects(review_threshold, status)')
    .eq('status', 'accepted')
  if (error) throw error
  return (data ?? []) as unknown as SmallReportRow[]
}

/**
 * «Подтвердить все мелкие (N)» (persona audit 1.1 / 3.5): small jumps are
 * accepted automatically but reach the client only once confirmed.
 * `review_stage_reports` in batches of 100, after a confirm dialog.
 * `projectId`: the queue's object filter (null = all objects).
 * DOM hook: `[data-small-reports]`.
 */
export function SmallReportsConfirm({ myId, projectId }: { myId: string | null; projectId: string | null }) {
  const { t } = useTranslation()
  const { canWrite } = useAccount()
  const [rows, setRows] = useState<SmallReportRow[] | null>(null)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const [done, setDone] = useState<number | null>(null)
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    let active = true
    withTimeout(loadSmall())
      .then((list) => { if (active) setRows(list) })
      .catch(() => { if (active) setRows(null) })
    return () => { active = false }
  }, [nonce])

  const ids = useMemo(() => (rows ? confirmableSmallIds(rows, myId, projectId) : []), [rows, myId, projectId])

  const run = useCallback(async () => {
    setBusy(true)
    setFailed(null)
    setDone(null)
    let confirmed = 0
    try {
      for (const chunk of batches(ids)) {
        const { data, error } = await supabase.rpc('review_stage_reports', { p_report_ids: chunk })
        if (error) throw error
        confirmed += typeof data === 'number' ? data : chunk.length
      }
      setAsking(false)
      setDone(confirmed)
    } catch (err) {
      const code = accountErrorOf(err)
      if (code === 'company_read_only') markReadOnly()
      // a report changed meanwhile (confirmed elsewhere, object completed): reload the count
      const changed = /report_not_reviewable|report_not_found|duplicate_report/.test(String((err as { message?: string } | null)?.message ?? ''))
      setFailed(code ? t(accountErrorKey(code)) : changed ? t('review.small.failed') : t('common.unexpectedError'))
      if (confirmed) setDone(confirmed)
    } finally {
      setBusy(false)
      setNonce((n) => n + 1)
    }
  }, [ids, t])

  if (!ids.length && done === null) return null
  return (
    <section data-small-reports className="flex flex-col gap-3 rounded-card border border-line p-4">
      {done !== null ? (
        <p role="status" className="m-0 flex items-start gap-2 text-field font-medium">
          <StatusIcon kind="verified" className="mt-0.5" /><MonoNums text={t('review.small.done', { count: done })} />
        </p>
      ) : null}
      {ids.length ? (
        <>
          <p className="m-0 text-body"><MonoNums text={t('review.small.hint', { count: ids.length })} /></p>
          <Button variant="secondary" className="self-start" disabled={canWrite === false} onClick={() => { setFailed(null); setAsking(true) }}>
            {t('review.confirmAllSmall', { count: ids.length })}
          </Button>
        </>
      ) : null}
      <ConfirmDialog
        open={asking}
        name="small-reports-confirm"
        title={t('review.confirmAllSmall', { count: ids.length })}
        body={t('review.small.confirmBody', { count: ids.length })}
        primaryLabel={t('review.confirm')}
        onPrimary={() => void run()}
        secondaryLabel={t('common.cancel')}
        onSecondary={() => setAsking(false)}
        onClose={() => setAsking(false)}
        busy={busy}
        error={failed ?? undefined}
      />
    </section>
  )
}
