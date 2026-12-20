import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { pageTitle, titleKeyFor } from '../lib/pageTitle'

/** Sets document.title for the current route and language. Renders nothing. */
export function PageTitle() {
  const { pathname } = useLocation()
  const { t } = useTranslation()
  const key = titleKeyFor(pathname)
  const title = pageTitle(key, t(`pageTitle.${key}`))
  useEffect(() => {
    document.title = title
  }, [title])
  return null
}
