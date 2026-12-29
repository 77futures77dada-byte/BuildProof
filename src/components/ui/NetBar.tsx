import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { StatusIcon } from './StatusIcon'
import { useOnline } from './useOnline'

/**
 * Offline strip (03 §0.2 `offline`): «Нет сети» only while `navigator.onLine`
 * is false — the only place these words appear; «Сеть есть» for 2 s after.
 */
export function NetBar({ hint }: { /** What the person can still do without a network, e.g. «the report will be saved on the phone». */ hint?: string } = {}) {
  const { t } = useTranslation()
  const online = useOnline()
  const [back, setBack] = useState(false)
  const [wasOffline, setWasOffline] = useState(!online)
  if (!online && !wasOffline) setWasOffline(true)
  if (online && wasOffline) { setWasOffline(false); setBack(true) }
  useEffect(() => {
    if (!back) return
    const id = setTimeout(() => setBack(false), 2000)
    return () => clearTimeout(id)
  }, [back])
  if (online && !back) return null
  const line = (
    <p role="status" data-netbar={online ? 'back-online' : 'offline'} className="m-0 flex min-h-12 items-center gap-2 rounded-control border border-fg bg-surface px-3 text-body font-medium text-fg">
      {online ? null : <StatusIcon kind="error" />}
      {online ? t('common.backOnline') : t('common.offline')}
    </p>
  )
  if (!hint || online) return line
  return (
    <div className="flex flex-col gap-2" data-offline-hint>
      {line}
      <p className="m-0 text-body font-medium text-fg">{hint}</p>
    </div>
  )
}
