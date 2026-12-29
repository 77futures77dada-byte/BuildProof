import { CheckIcon, Icon } from '../../components/icons'
import foundation from '../../../supabase/seed/photos/1.jpg'
import exterior from '../../../supabase/seed/photos/2.jpg'
import installation from '../../../supabase/seed/photos/3.jpg'
import { featured, type Job, type Status as State } from '../concept2/model'
import type { Words } from './words'

export function Photo({ job, t }: { job: Job & { localURL?: string }; t: Words }) {
  const sample = job.id === featured ? 'glass' : job.id === 'B-3-balconies' ? 'railing' :
    job.trade === 'facade' ? 'facade' : job.trade === 'windows' ? 'window' : job.trade === 'balconies' ? 'balcony' : null
  const src = sample ? '/astra-v2/' + sample + '-demo.webp' :
    job.trade === 'structure' ? foundation : job.trade === 'services' ? installation : exterior
  return job.percent > 0 ? <img className="f3-photo" src={job.localURL ?? src} width="600" height="400" alt={(job.localURL ? t.yourPhoto : t.photo) + ' · ' + t.location(job)}/> : null
}

export function Status({ status, t }: { status: State; t: Words }) {
  return <span className={'f3-state ' + status}>
    {status === 'confirmed' ? <CheckIcon/> :
      <Icon><circle cx="12" cy="12" r="9"/>{status === 'pending' ? <path d="M12 6v6l4 2"/> :
        status === 'work' ? <path d="M12 3v18a9 9 0 0 0 0-18Z" fill="currentColor"/> : null}</Icon>}
    {t.status[status]}</span>
}
