import type { ComponentType } from 'react'
import type { LandingCopy } from '../copy'
import { ElectricPanel } from './ElectricPanel'
import { FoundationSection } from './FoundationSection'
import { FrameWall } from './FrameWall'
import { RafterSystem } from './RafterSystem'
import { RoofPie } from './RoofPie'
import { WindowNode } from './WindowNode'

export type DrawingKey = keyof LandingCopy['drawings']['items']

/** The six stage drawings in sheet order (foundation → frame → roof → windows → electrics). */
export const DRAWINGS: [DrawingKey, ComponentType<{ label: string }>][] = [
  ['foundation', FoundationSection],
  ['wall', FrameWall],
  ['rafters', RafterSystem],
  ['roof', RoofPie],
  ['window', WindowNode],
  ['electric', ElectricPanel],
]

