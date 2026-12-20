import { useOutletContext } from 'react-router-dom'
import { useAccount } from './useAccount'
import { writeLockOf } from '../lib/writeLock'
import type { WriteLock } from '../lib/writeLock'

/** Lock for the current firm and, when given, one object (paused / completed). null = changes can be saved. */
export function useWriteLock(projectStatus?: string | null): WriteLock | null {
  const { canWrite } = useAccount()
  return writeLockOf(canWrite, projectStatus)
}

/** What ProjectLayout hands to its tabs through `<Outlet context>`. */
export interface ProjectOutletContext { projectStatus: string | null }

/** Lock inside a project tab: firm state + the object's state from ProjectLayout (no extra request). */
export function useProjectWriteLock(): WriteLock | null {
  const ctx = useOutletContext<ProjectOutletContext | undefined>()
  return useWriteLock(ctx?.projectStatus ?? null)
}
