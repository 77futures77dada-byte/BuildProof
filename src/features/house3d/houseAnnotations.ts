import * as THREE from 'three'
import { HOUSE, type Point3 } from './houseGeometry'
import { CONTOUR_COLOR, HOUSE_DIM, STAGE_COLORS, resolveColor } from './palette'
import type { StagePart } from './types'

/**
 * Stage callouts over the 3D model: a leader with a 45° tick at the anchor, the
 * name and percent on a shelf. Level marks and the overall dimension line were
 * removed (review 2026-12: they read as a CAD drawing). An SVG layer over the
 * canvas, redrawn by the scene after every rendered frame; no pointer events.
 */

const NS = 'http://www.w3.org/2000/svg'
const xWall = HOUSE.width / 2, zWall = HOUSE.depth / 2

/** Where a stage callout points to (on the stage's own lines). */
export const CALLOUT_ANCHOR: Record<StagePart, Point3> = {
  foundation: [HOUSE.foundationWidth / 2, -HOUSE.foundationHeight / 2, HOUSE.foundationDepth / 2],
  frame: [xWall, 4.5, zWall],
  roof: [xWall / 2, HOUSE.wallHeight + HOUSE.roofRise / 2, zWall / 2],
  windows: [3.6, 4.6, zWall],
  electric: [4, 1.2, 3.48],
  plumbing: [2, 3.6, -3.2],
  finish: [4.96, 4.5, 1.75],
}

export interface Callout { part: StagePart; name: string; percent: number }

/** Horizontal room (px, each side) the frustum keeps free for the stage callouts. */
export const annotationPad = (width: number) => Math.min(64, width * .14)

const FONT = { dim: 14, callout: 16 }

export function createAnnotations(root: HTMLElement) {
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('class', 'house3d-annotations')
  root.appendChild(svg)
  const dim = resolveColor(HOUSE_DIM), ink = resolveColor(CONTOUR_COLOR)
  const stageInk = Object.fromEntries(Object.entries(STAGE_COLORS).map(([part, color]) => [part, resolveColor(color)])) as Record<StagePart, string>

  let callouts: Callout[] = []
  const widths = new Map<string, number>()
  const projected = new THREE.Vector3()

  const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent: Element = svg) => {
    const node = document.createElementNS(NS, tag)
    for (const [k, value] of Object.entries(attrs)) node.setAttribute(k, String(value))
    parent.appendChild(node)
    return node
  }
  const text = (content: string, attrs: Record<string, string | number>, mono = true) => {
    const node = el('text', { 'font-size': FONT.dim, fill: dim, ...attrs })
    node.setAttribute('class', mono ? 'house3d-num' : 'house3d-label')
    node.textContent = content
    return node
  }
  /** Rendered width of a label, measured once per string. */
  const measure = (node: SVGTextElement, key: string) => {
    let w = widths.get(key)
    if (w === undefined) { w = node.getComputedTextLength(); if (w > 0) widths.set(key, w) }
    return w
  }

  /** Redraws the layer for the camera's current projection. `offsets` = world offset per stage (pulled-out parts). */
  const draw = (camera: THREE.Camera, width: number, height: number, offsets: Record<StagePart, THREE.Vector3>) => {
    svg.replaceChildren()
    if (width < 200 || height < 160) return
    const screen = (p: Point3 | THREE.Vector3) => {
      if (p instanceof THREE.Vector3) projected.copy(p); else projected.set(p[0], p[1], p[2])
      projected.project(camera)
      return { x: (projected.x + 1) / 2 * width, y: (1 - projected.y) / 2 * height }
    }

    // No level marks and no overall dimension any more (review 2026-12): «+8,80 ▽» and «12 000»
    // read as a CAD drawing, not as «how far is the house». Only the stage callouts are drawn.

    // --- stage callouts: tick at the anchor, leader up to a shelf, name + percent on the shelf ---
    const placed: { top: number; bottom: number; left: number; right: number }[] = []
    const anchor = new THREE.Vector3()
    const items = callouts.map(c => {
      anchor.set(...CALLOUT_ANCHOR[c.part]).add(offsets[c.part])
      return { ...c, at: screen(anchor) }
    }).sort((p, q) => p.at.y - q.at.y)
    for (const item of items) {
      const color = stageInk[item.part]
      const label = text(`${item.name} `, { x: 0, y: 0, 'font-size': FONT.callout, fill: ink }, false)
      const num = el('tspan', { class: 'house3d-num' }, label); num.textContent = `${Math.round(item.percent)}%`
      const w = measure(label, `${item.name}|${Math.round(item.percent)}`) + 8
      let right = item.at.x + 24 + w <= width - 4
      if (!right && item.at.x - 24 - w < 4) right = true
      let shelfY = item.at.y - 26
      const left = right ? item.at.x + 24 : item.at.x - 24 - w
      // keep shelves apart: move up past any shelf already placed in the same columns
      for (let moved = true; moved;) {
        moved = false
        for (const box of placed) if (left < box.right && left + w > box.left && shelfY > box.top - 2 && shelfY - 22 < box.bottom + 2) { shelfY = box.top - 4; moved = true }
      }
      shelfY = Math.max(24, shelfY)
      placed.push({ top: shelfY - 22, bottom: shelfY, left, right: left + w })
      const elbow = right ? left : left + w
      el('line', { x1: item.at.x, y1: item.at.y, x2: elbow, y2: shelfY, stroke: dim, 'stroke-width': 1 })
      el('line', { x1: left, y1: shelfY, x2: left + w, y2: shelfY, stroke: dim, 'stroke-width': 1 })
      el('line', { x1: item.at.x - 5, y1: item.at.y + 5, x2: item.at.x + 5, y2: item.at.y - 5, stroke: color, 'stroke-width': 2 })
      label.setAttribute('x', String(left + 4)); label.setAttribute('y', String(shelfY - 5))
      svg.appendChild(label)
    }
  }

  return {
    draw,
    setCallouts: (next: Callout[]) => { callouts = next },
    dispose: () => svg.remove(),
  }
}
