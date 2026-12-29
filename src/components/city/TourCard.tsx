'use client'

import type { City } from '@/city/City'
import { STOPS } from '@/city/gl/tour'
import { placeById, type PlaceId } from '@/city/places'
import { city, useCity } from '@/city/store'
import { EDUCATION, HONOURS, JOBS, OWNER, PAPERS, PROJECTS, SKILLS, type Stat } from '@/lib/resume'
import { Button, PLATE } from './ui'

type Caption = { sub: string; body: string; stat?: Stat }

const job = (id: string): Caption => {
  const j = JOBS.find((q) => q.id === id)!
  return { sub: `${j.role}, ${j.dates}`, body: j.lead, stat: j.stats[0] }
}
const count = (s: string) => PAPERS.filter((p) => p.status === s).length
const list = (l: string[]) => l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]

/** What to say at each building, all of it taken from the résumé. */
const SAY: Partial<Record<PlaceId, Caption>> = {
  hana: job('hana'),
  c1x: job('c1x'),
  nit: job('nit'),
  workshop: { sub: 'Projects', body: `${list(PROJECTS.map((p) => p.name))}. Each one has its code or a live version behind it.` },
  reactor: { sub: 'Skills', body: `${list([...SKILLS[1].items.slice(0, 3), ...SKILLS[2].items.slice(4, 7), ...SKILLS[3].items.slice(0, 2).map((s) => s.toLowerCase())])}.` },
  archive: { sub: `${count('Published')} papers published, ${count('Accepted')} accepted, ${count('Patent application')} patent application`, body: `“${PAPERS[0].title}”, ${PAPERS[0].venue}. ${PAPERS[0].gist}` },
  campus: { sub: `${EDUCATION.degree}, ${EDUCATION.dates}`, body: `${EDUCATION.grade}. ${list(HONOURS.slice(0, 3).map((h) => h.title))}.`, },
  uplink: { sub: 'Contact', body: `${OWNER.tagline} Write to ${OWNER.email}.` },
}

export function TourCard({ engine }: { engine: City | null }) {
  const at = useCity((s) => s.tour)
  if (at === null) return null
  const id = STOPS[at]
  const p = placeById(id)!
  const say = SAY[id]!
  return (
    <section aria-label="Guided flight" className="absolute inset-x-3 bottom-3 md:inset-x-auto md:bottom-8 md:left-8 md:w-[29rem]">
      <div key={id} className={`sheet-in rounded-xl p-5 md:p-6 ${PLATE}`}>
        <div aria-live="polite">
          <h2 className="text-[27px] font-semibold leading-none [font-stretch:86%] md:text-[34px]">{p.name}</h2>
          <p className="mt-2 text-[15px] leading-snug" style={{ color: p.accent }}>
            {say.sub}
          </p>
          <p className="mt-3 text-[16px] leading-relaxed text-[#dde2ea]">{say.body}</p>
          {say.stat && (
            <p className="mt-3 hidden items-baseline gap-3 md:flex">
              <span className="shrink-0 text-[32px] font-semibold leading-none tabular-nums [font-stretch:85%]">{say.stat.value}</span>
              <span className="text-[14.5px] leading-snug text-[#b4bcc9]">{say.stat.label}</span>
            </p>
          )}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button kind="go" className="px-3.5" onClick={() => city.set({ panel: { place: id } })}>
            Read more
          </Button>
          <Button className="px-3.5" onClick={() => engine?.skipStop()}>
            {at < STOPS.length - 1 ? 'Next' : 'Finish'}
          </Button>
          <Button kind="bare" className="px-2" onClick={() => engine?.endTour()}>
            Take over
          </Button>
        </div>
        <ol className="mt-4 flex gap-1.5" aria-label={`Stop ${at + 1} of ${STOPS.length}`}>
          {STOPS.map((s, i) => (
            <li key={s} className="h-1 flex-1 rounded-full" style={{ background: i <= at ? placeById(s)!.accent : 'rgba(255,255,255,0.16)' }} />
          ))}
        </ol>
      </div>
    </section>
  )
}
