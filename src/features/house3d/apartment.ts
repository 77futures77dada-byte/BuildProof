import type { StagePart } from './types'

export type Block = [StagePart, string, number, number, number, number, number, number]

/** Architectural cutaway, not a reconstruction of any project. The only selectable
 * units are the seven catalogue parts. +Z is the street elevation. */
export function apartment() {
  const blocks: Block[] = []
  const box = (...args: Block) => blocks.push(args)
  box('foundation','concrete',0,-.32,0,9,.55,5.6)
  box('foundation','rail',0,-.06,0,8.7,.1,5.3)
  for (const x of [-3.9,-2,0,2,3.9]) for (const z of [-2,2])
    box('foundation','slab',x,-.73,z,.68,.34,.7)
  const h = 1.52
  for (let i=0; i<5; i++) {
    const y = i*h
    box('frame','slab',0,y,0,8.4,.18,4.9)
    for (const x of [-4,-2,0,2,4]) for (const z of [-2.26,2.26])
      box('frame','concrete',x,y+h/2,z,.24,h,.24)
    box('frame','concrete',0,y+.76,-2.14,8,1.42,.16)
    box('frame','slab',-1,y+.76,0,.2,1.4,4.1)
    // Recessed windows with lintels, mullions and sill flashing.
    for (const x of [-3,-1,1]) {
      box('windows','rail',x,y+.79,2.15,1.88,1.34,.1)
      box('windows','glass',x,y+.83,2.21,1.71,1.13,.05)
      for (const dx of [-.86,.24,.86]) box('windows','tile',x+dx,y+.82,2.25,.04,1.19,.04)
      box('windows','tile',x,y+.23,2.25,1.86,.06,.22)
      box('finish','brick',x,y+.24,2.37,1.96,.28,.14)
    }
    for (const x of [-4,-2,0,2]) box('finish','tile',x,y+.76,2.44,.32,1.46,.12)
    box('finish','brick',-4.1,y+.76,0,.16,1.43,4.86)
    for (const z of [-1.76,-.85,.06]) box('finish','tile',4.1,y+.75,z,.16,1.44,.88)
    box('windows','glass',4,y+.76,1.38,.1,1.33,1.62)
    box('windows','rail',4.08,y+.76,1.37,.06,1.38,.09)
    // Open service bay. Separate intake, branch pipes and distribution board.
    for (const x of [3.45,3.76]) {
      box('plumbing','pipe',x,y+.76,2.17,.16,h,.16)
      box('plumbing','slab',x,y+.42,2.17,.21,.17,.21)
    }
    box('plumbing','pipe',3.24,y+.28,2.17,.66,.13,.14)
    box('electric','wire',2.39,y+.76,2.21,.13,h,.12)
    box('electric','wire',2.78,y+1.29,2.22,.84,.11,.11)
    box('electric','rail',2.74,y+.78,2.19,.56,.63,.18)
    box('electric','wire',2.74,y+.78,2.31,.45,.5,.09)
    // Cantilevered balconies with zinc balusters.
    box('frame','slab',-3,y,2.99,2.24,.15,1.19)
    for (let j=0;j<=10;j++) box('finish','rail',-4+j*.2,y+.36,3.54,.034,.65,.034)
    box('finish','rail',-3,y+.7,3.54,2.1,.07,.07)
    for (const x of [-4, -2]) box('finish','rail',x,y+.7,3,.06,.07,1.14)
  }
  box('roof','rail',0,7.62,0,8.64,.24,5.08)
  box('roof','concrete',0,7.76,0,8.34,.09,4.88)
  for (const z of [-2.48,2.48]) box('roof','tile',0,7.87,z,8.58,.22,.11)
  for (const x of [-4.26,4.26]) box('roof','tile',x,7.87,0,.1,.22,4.9)
  box('roof','slab',-1.6,8.1,-.38,2.6,.68,2.3)
  box('roof','rail',-1.6,8.48,-.38,2.75,.11,2.46)
  for (const x of [1,1.8,2.6]) {
    box('roof','tile',x,8,-.72,.46,.54,.52)
    box('roof','rail',x,8.29,-.72,.56,.09,.62)
  }
  return blocks
}
