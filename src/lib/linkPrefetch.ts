import { peekLinkToken } from './linkSession'
import { prefetchWorkerStages } from './linkTransport'

/**
 * Worker link page (QA R1-37): ask for the stages while React and the page's own chunks are still
 * on their way. On a phone on 4G this starts the request about a second earlier.
 */
export function prefetchWorkerLink(): void {
  const token = peekLinkToken('worker')
  if (token) prefetchWorkerStages(token)
}
