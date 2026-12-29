import foundation from '../../../supabase/seed/photos/1.jpg'
import exterior from '../../../supabase/seed/photos/2.jpg'
import installation from '../../../supabase/seed/photos/3.jpg'
import { featured, type Job, type Status as State } from './model'
import type { Words } from './words'

export function Photo({ job, t }: { job: Job; t: Words }) {
  const sample = job.id === featured ? 'window' : job.id === 'B-3-balconies' ? 'railing' :
    job.trade === 'facade' ? 'facade' : job.trade === 'windows' ? 'glass' : job.trade === 'balconies' ? 'balcony' : null
  const src = sample ? '/astra-v2/' + sample + '-demo.webp' :
    job.trade === 'structure' ? foundation : job.trade === 'services' ? installation : exterior
  return job.percent > 0 ? <img className="b-photo" src={src} width="600" height="400" alt={t.photo + ' · ' + t.location(job)}/> : null
}

export function Status({ status, t }: { status: State; t: Words }) {
  return <span className={'b-state ' + status}>{t.status[status]}</span>
}
