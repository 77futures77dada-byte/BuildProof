import { PRICING } from '../../config/pricing'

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
  accepted: number
  person: string
  date: string
}
export interface Block {
  address: string
  floors: number
  sections: string[]
  jobs: Job[]
  published?: Job[]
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

export function makeBlock(address: string, floors: number, count: number): Block {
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
          id, floor, section, trade, percent, accepted: pending ? 40 : percent,
          status: pending ? 'pending' : percent === 100 ? 'confirmed' : percent ? 'work' : 'none',
          person: ['Jaan Tamm', 'Kaur Kask', 'Mart Sepp'][j % 3],
          date: pending ? '18.06.2026 · ' + (id === featured ? '14:30' : '11:25') : (10 + floor) + '.06.2026 · 10:15',
        })
      })
    })
  }
  return { address, floors, sections, jobs }
}
export const examples = [
  makeBlock('Veski 18, Tallinn', 6, 2),
  makeBlock('Kalda 8, Tartu', 4, 1),
  makeBlock('Pargi 12, Tallinn', 9, 3),
]

export function summary(jobs: Job[], includePending = false) {
  return Math.round(jobs.reduce((sum, job) => sum + (includePending ? job.percent : job.accepted), 0) / (jobs.length || 1))
}

export const isShared = (job: Job) => ['windows', 'facade', 'balconies'].includes(job.trade)

export function visibleToClient(block: Block) {
  // Keep the last published report if a subsequent claim still needs review.
  return (block.published ?? block.jobs).filter(j => j.status === 'confirmed' && isShared(j))
    .sort((a, b) => b.date.localeCompare(a.date))
}

export function revise(block: Block, job: Job): Block {
  const published = visibleToClient(block)
  if (job.status === 'confirmed' && isShared(job)) {
    const index = published.findIndex(j => j.id === job.id)
    if (index >= 0) published[index] = job
    else published.push(job)
  }
  return { ...block, jobs: block.jobs.map(j => j.id === job.id ? job : j), published }
}

// Equal active period for all N sites in one calendar month. Round once after the sum.
export function invoice(sites: number, days: number, monthLength: number) {
  return Math.round(Math.min(PRICING.capEur, PRICING.perObjectEur * sites) * days * 100 / monthLength) / 100
}

export function currentMonth(now = new Date()) {
  const local = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Tallinn' }).format(now)
  const [year, month] = local.split('-').map(Number)
  return { days: new Date(Date.UTC(year, month, 0)).getUTCDate(), year, month }
}
