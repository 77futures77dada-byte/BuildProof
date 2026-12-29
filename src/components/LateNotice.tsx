import { useTranslation } from 'react-i18next'
import { daysLate } from '../lib/displayTime'

export function LateNotice({ due }: { due: string | null }) {
  const { t } = useTranslation()
  const count = daysLate(due)
  return count ? <span className="block font-medium text-stale">{t('common.daysLate', { count })}</span> : null
}
