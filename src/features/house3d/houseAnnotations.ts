import * as THREE from 'three'
import { HOUSE, type Point3 } from './houseGeometry'
import { CONTOUR_COLOR, HOUSE_DIM, STAGE_COLORS, resolveColor } from './palette'
import type { StagePart } from './types'

/**
 * Drawing annotations over the 3D model, as on a construction drawing:
 * level marks (+0.00 at the floor, the floor slab, the eave, the ridge — all
 * from the model geometry), one overall dimension line in millimetres along
 * the long wall facing the camera, and stage callouts (leader with a 45° tick
 * at the anchor, the name on a shelf). An SVG layer over the canvas, redrawn
 * by the scene after every rendered frame; it never takes pointer events.
 */

const NS = 'http://www.w3.org/2000/svg'
const xWall = HOUSE.width / 2, zWall = HOUSE.depth / 2, xRoof = xWall + HOUSE.overhang
const ridge = HOUSE.wallHeight + HOUSE.roofRise

/** «+3.00»: level in metres, signed, two decimals (drawing convention). */
/** Level mark in metres, «+3.00»; `decimal` = the page language's separator («+3,00» in ET / RU). */
export const levelLabel = (y: number, decimal = '.') => `${y < 0 ? '−' : '+'}${Math.abs(y).toFixed(2).replace('.', decimal)}`

/**
 * Decimal separator of the page language (the drawing follows the interface language).
 * Read from <html lang>, which src/i18n keeps in sync, so this module stays free of i18n.
 */
function decimalSep(): string {
  const lang = (typeof document !== 'undefined' && document.documentElement.lang) || 'ru'
  return new Intl.NumberFormat(lang).formatToParts(1.5).find((p) => p.type === 'decimal')?.value ?? '.'
}
/** «10 000»: millimetres with a thin space between thousands. */
export const mmLabel = (metres: number) => String(Math.round(metres * 1000)).replace(/\B(?=(\d{3})+$)/g, ' ')

/** Levels on the left-most vertical edge of the house; candidates per level, the left-most on screen wins. */
export const LEVELS: { y: number; at: Point3[] }[] = [
  ...[0, HOUSE.floorHeight, HOUSE.wallHeight].map(y => ({ y, at: [[-xWall, y, -zWall], [xWall, y, -zWall], [-xWall, y, zWall], [xWall, y, zWall]] as Point3[] })),
  { y: ridge, at: [[-xRoof, ridge, 0], [xRoof, ridge, 0]] },
]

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

/** Horizontal room (px, each side) the frustum keeps free for the level marks and callouts. */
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

    // --- level marks: extension line, ▽ on the line, the level above it ---
    const marks = LEVELS.map(level => {
      const points = level.at.map(screen)
      return { y: level.y, point: points.reduce((a, b) => (b.x < a.x ? b : a)) }
    })
    const column = Math.max(52, Math.min(...marks.map(m => m.point.x)) - 22)
    // steep views squeeze the levels together: a level closer than 20 px to the one drawn below it is left out
    let lastY = Infinity
    for (const { y, point } of marks) {
      if (lastY - point.y < 20) continue
      lastY = point.y
      el('line', { x1: column - 12, y1: point.y, x2: point.x - 4, y2: point.y, stroke: dim, 'stroke-width': 1, 'stroke-dasharray': '4 3' })
      el('path', { d: `M${column - 5} ${point.y - 7}h10l-5 7z`, fill: 'none', stroke: dim, 'stroke-width': 1 })
      text(levelLabel(y, decimalSep()), { x: column - 8, y: point.y - 4, 'text-anchor': 'end' })
    }

    // --- overall length along the long wall facing the camera, 30 px below it ---
    const facing = screen([0, 0, zWall]).y > screen([0, 0, -zWall]).y ? zWall : -zWall
    const a = screen([-xWall, -HOUSE.foundationHeight, facing]), b = screen([xWall, -HOUSE.foundationHeight, facing])
    const span = Math.hypot(b.x - a.x, b.y - a.y)
    if (span > 120) {
      const [l, r] = a.x <= b.x ? [a, b] : [b, a]
      const drop = 30, ly = l.y + drop, ry = r.y + drop
      el('line', { x1: l.x, y1: l.y + 6, x2: l.x, y2: ly + 6, stroke: dim, 'stroke-width': 1 })
      el('line', { x1: r.x, y1: r.y + 6, x2: r.x, y2: ry + 6, stroke: dim, 'stroke-width': 1 })
      el('line', { x1: l.x - 6, y1: ly, x2: r.x + 6, y2: ry, stroke: dim, 'stroke-width': 1 })
      for (const p of [{ x: l.x, y: ly }, { x: r.x, y: ry }]) el('line', { x1: p.x - 5, y1: p.y + 5, x2: p.x + 5, y2: p.y - 5, stroke: dim, 'stroke-width': 1.5 })
      const angle = Math.atan2(ry - ly, r.x - l.x) * 180 / Math.PI
      const mx = (l.x + r.x) / 2, my = (ly + ry) / 2
      text(mmLabel(HOUSE.width), { x: mx, y: my - 5, 'text-anchor': 'middle', transform: `rotate(${angle.toFixed(2)} ${mx.toFixed(1)} ${my.toFixed(1)})` })
    }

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
