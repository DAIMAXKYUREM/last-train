import { JOBS } from '@/lib/resume'

/** What the vending machines give out: one measured result from the résumé at a time. */
export const FACTS = JOBS.flatMap((j) => j.stats.map((s) => ({ ...s, org: j.org, place: j.id })))
