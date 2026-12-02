import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabaseClient'
import { accountErrorKey, accountErrorOf } from '../lib/account'
import { markReadOnly } from '../hooks/useAccount'
import type { ProjectStatus } from '../types'
import { ConfirmDialog } from './ui'

export type ProjectStatusAction = 'pause' | 'complete' | 'resume'

const TARGET: Record<ProjectStatusAction, ProjectStatus> = { pause: 'paused', complete: 'completed', resume: 'active' }
const LABEL: Record<ProjectStatusAction, string> = { pause: 'project.pause', complete: 'project.complete', resume: 'project.resume' }
const BODY: Record<ProjectStatusAction, string> = { pause: 'project.pauseConfirm', complete: 'project.completeConfirm', resume: 'project.resumeConfirm' }
/** Owner RPCs (migrations 011, 014): a completed object can only be set through complete_project. */
const RPC: Record<ProjectStatusAction, string> = { pause: 'pause_project', complete: 'complete_project', resume: 'resume_project' }

interface ProjectStatusConfirmProps {
  projectId: string
  /** Which change to confirm; null = closed. */
  action: ProjectStatusAction | null
  onClose: () => void
  /** After the RPC: `changed` false = the status was already different (another tab); reload either way. */
  onDone: (status: ProjectStatus, changed: boolean) => void
}

/**
 * project-status-confirm (03 §5.9), gc: main = the action, secondary «Отмена».
 * Calls pause_project / complete_project / resume_project. `false` from the RPC
 * means the status was already different (another tab): the project is reloaded.
 */
export function ProjectStatusConfirm({ projectId, action, onClose, onDone }: ProjectStatusConfirmProps) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)

  async function apply() {
    if (!action) return
    setBusy(true)
    setFailed(null)
    const { data, error } = await supabase.rpc(RPC[action], { p_project_id: projectId })
    setBusy(false)
    if (error) {
      const code = accountErrorOf(error)
      if (code === 'company_read_only') markReadOnly()
      setFailed(code ? t(accountErrorKey(code)) : t('common.unexpectedError'))
      return
    }
    onDone(TARGET[action], data !== false)
    onClose()
  }

  return (
    <ConfirmDialog
      open={action !== null}
      name="project-status-confirm"
      title={action ? t(LABEL[action]) : ''}
      body={action ? t(BODY[action]) : ''}
      primaryLabel={action ? t(LABEL[action]) : ''}
      onPrimary={() => void apply()}
      secondaryLabel={t('common.cancel')}
      onSecondary={() => { setFailed(null); onClose() }}
      onClose={() => { setFailed(null); onClose() }}
      busy={busy}
      destructive={action === 'complete'}
      error={failed ?? undefined}
    />
  )
}
