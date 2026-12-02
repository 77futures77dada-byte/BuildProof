import type { DraftError } from '../../lib/drafts'

/** Sheet-level message for an RPC error that keeps the sheet open (01 §3.4). */
export function draftErrorKey(e: DraftError): string {
  switch (e) {
    case 'network': return 'send.reasonNetwork'
    case 'timeout': return 'send.reasonTimeout'
    case 'auth': return 'send.reasonAuth'
    case 'forbidden': return 'errors.forbidden'
    case 'photo_required': return 'errors.photoRequired'
    case 'nothing_to_report': return 'errors.nothingToReport'
    case 'invalid_photo_path': return 'errors.invalidPhotoPath'
    case 'comment_required': return 'send.reasonComment'
    case 'project_paused': return 'send.reasonPaused'
    case 'read_only': return 'send.reasonReadOnly'
    case 'project_completed': return 'send.reasonCompleted'
    case 'photo_missing': return 'send.reasonPhotoMissing'
    case 'photo_invalid': return 'send.reasonPhotoInvalid'
    default: return 'errors.generic'
  }
}
