
export const trades = ['structure', 'facade', 'windows', 'balconies', 'services', 'roof'] as const
export type Trade = typeof trades[number]
export type Status = 'none' | 'work' | 'pending' | 'confirmed'
export interface Job {
  id: string
  floor: number
  section: string
  trade: Trade
  status: Status
  percent: number
}
export interface Block {
  floors: number
  sections: string[]
  jobs: Job[]
}

// Illustrative claims, from the ground up. These percentages also drive the Blender poster.
const progress = [
  [[100,100,100,100,100], [100,100,100,100,100]],
  [[100,100,100,100,100], [100,100,100,100,100]],
  [[100,100,100,100,100], [100,100,100,75,60]],
  [[100,100,75,50,40], [100,70,50,20,20]],
  [[100,50,25,0,0], [100,20,0,0,0]],
  [[70,0,0,0,0], [0,0,0,0,0]],
]
export const featured = 'A-4-windows'

export function makeBlock(floors: number, count: number): Block {
  if (!Number.isInteger(floors) || floors < 4 || floors > 9 || !Number.isInteger(count) || count < 1 || count > 3)
    throw new RangeError('4–9 floors, 1–3 sections')
  const sections = 'ABC'.slice(0, count).split('')
  const jobs: Job[] = []
  for (let floor = 1; floor <= floors; floor++) {
    sections.forEach((section, i) => {
      const row = progress[Math.round((floor - 1) * 5 / (floors - 1))][i % 2]
      trades.forEach((trade, j) => {
        if (trade === 'roof' && floor !== floors) return
        const id = [section, floor, trade].join('-')
        const percent = row[j] ?? 0
        const pending = floors === 6 && count === 2 && (id === featured || id === 'B-3-balconies')
        jobs.push({
          id, floor, section, trade, percent,
          status: pending ? 'pending' : percent === 100 ? 'confirmed' : percent ? 'work' : 'none',
        })
      })
    })
  }
  return { floors, sections, jobs }
}
export const preview = makeBlock(6, 2)
