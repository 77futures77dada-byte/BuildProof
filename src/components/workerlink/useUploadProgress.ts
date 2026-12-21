import { useSyncExternalStore } from 'react'
import { subscribeUploadProgress, uploadProgressOf } from '../../lib/linkTransport'

/** Percent of the report already uploaded (0–100), or null when it is not being sent (QA 2027-01 R1-11). */
export function useUploadProgress(draftId: string | null): number | null {
  const share = useSyncExternalStore(subscribeUploadProgress, () => (draftId ? uploadProgressOf(draftId) : null))
  return share === null ? null : Math.round(share * 100)
}
