import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabaseClient'
import { resolvePhotoUrls } from '../../lib/storage'
import { formatDate } from '../../lib/format'

type Report = { status: string; created_at: string; photos: { storage_path: string }[] | null }

/** Same visible reports and photo signing as Review. Never infer acceptance from the percentage. */
export function SelectedReport({ stageId }: { stageId: string }) {
  const { t } = useTranslation()
  const [detail, setDetail] = useState<{ report?: Report; url?: string }>()
  useEffect(() => {
    const controller = new AbortController()
    async function read() {
      const { data, error } = await supabase.from('stage_reports')
        .select('status, created_at, photos(storage_path)')
        .eq('project_stage_id', stageId).order('created_at', { ascending: false }).limit(1)
        .abortSignal(controller.signal)
      if (controller.signal.aborted) return
      const report = !error ? data?.[0] as Report | undefined : undefined
      setDetail({ report })
      const path = report?.photos?.[0]?.storage_path
      if (path) {
        const urls = await resolvePhotoUrls([path]).catch(() => null)
        if (!controller.signal.aborted) setDetail({ report, url: urls?.get(path) })
      }
    }
    void read().catch(() => { if (!controller.signal.aborted) setDetail({}) })
    return () => controller.abort()
  }, [stageId])
  if (!detail) return <p role="status">{t('house.loading')}</p>
  const { report, url } = detail
  if (!report) return <p>{t('house.unknown')}</p>
  const status = ['accepted','confirmed','pending','rejected'].includes(report.status) ? report.status : 'unknown'
  return <div data-stage-report={status} className="flex items-center gap-3">
    {url && <img className="size-20 rounded-control object-cover" alt={t('common.projectPhoto')} src={url} />}
    <div>{t('house.report')} · {formatDate(report.created_at)}
      <p className="font-medium">{t('house.' + status)}</p>
      {!report.photos?.length && <p>{t('house.noImage')}</p>}
    </div>
  </div>
}
