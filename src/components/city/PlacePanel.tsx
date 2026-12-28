'use client'

import { useEffect, type ReactNode } from 'react'
import { placeById, type PlaceId } from '@/city/places'
import { city, type GameId } from '@/city/store'
import { EDUCATION, HONOURS, JOBS, OWNER, PAPERS, PROJECTS, SKILLS, type Job } from '@/lib/resume'
import { Button, Close, PLATE, useDialog } from './ui'

/** What a building has to say, on a sheet beside it. */
export function PlacePanel({ place, focus, onClose }: { place: string; focus?: string; onClose: () => void }) {
  const p = placeById(place)
  const ref = useDialog<HTMLDivElement>(onClose)
  useEffect(() => {
    if (focus) document.getElementById(`item-${focus}`)?.scrollIntoView({ block: 'start' })
  }, [focus, place])
  if (!p) return null
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-label={p.name}
      style={{ '--accent': p.accent } as React.CSSProperties}
      className={`sheet-in sheet-in-side pointer-events-auto fixed inset-x-0 bottom-0 z-30 flex max-h-[78dvh] flex-col rounded-t-xl font-city outline-none md:inset-x-auto md:bottom-5 md:right-5 md:top-5 md:max-h-none md:w-[30rem] md:rounded-xl ${PLATE}`}
    >
      <header className="flex items-start justify-between gap-4 px-6 pb-4 pt-5">
        <div>
          <h2 className="text-[28px] font-semibold leading-[1.1] [font-stretch:88%]">{p.name}</h2>
          <p className="mt-1 text-[15px] text-[var(--accent)]">{p.holds}</p>
        </div>
        <Close onClick={onClose} />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-8">{CONTENT[p.id]()}</div>
    </div>
  )
}

const CONTENT: Record<PlaceId, () => ReactNode> = {
  c1x: () => <JobView id="c1x" game="denoise" gameLabel="Play Denoise" chart={<C1xChart />} />,
  hana: () => <JobView id="hana" game="trust" gameLabel="Play Trust or Flag" chart={<Runs />} />,
  nit: () => <JobView id="nit" game="zeroshot" gameLabel="Play Zero-Shot" chart={<NitChart />} />,
  reactor: () => (
    <>
      <p className="text-[17px] leading-relaxed text-[#dde2ea]">{OWNER.summary}</p>
      <dl className="mt-7 space-y-6">
        {SKILLS.map((s) => (
          <div key={s.name}>
            <dt className="text-[17px] font-semibold">{s.name}</dt>
            <dd className="mt-1.5 text-[15.5px] leading-relaxed text-[#b4bcc9]">{s.items.join(', ')}</dd>
          </div>
        ))}
      </dl>
    </>
  ),
  archive: () => (
    <ul className="space-y-8">
      {PAPERS.map((x) => (
        <li key={x.id} id={`item-${x.id}`} className="scroll-mt-2">
          <p className="text-[14px] text-[var(--accent)]">
            {x.status}, {x.date}
          </p>
          <h3 className="mt-1 text-[18px] font-semibold leading-snug">{x.title}</h3>
          <p className="mt-2 text-[16px] leading-relaxed text-[#dde2ea]">{x.gist}</p>
          <p className="mt-2 text-[14px] leading-relaxed text-[#98a1b0]">
            {x.authors}. {x.venue}
          </p>
          {x.href && (
            <Button href={x.href} className="mt-3">
              Read the paper
            </Button>
          )}
        </li>
      ))}
    </ul>
  ),
  campus: () => (
    <>
      <h3 className="text-[19px] font-semibold leading-snug">{EDUCATION.degree}</h3>
      <p className="mt-1 text-[16px] leading-relaxed text-[#dde2ea]">{EDUCATION.school}</p>
      <p className="mt-1 text-[15px] text-[#b4bcc9]">
        {EDUCATION.dates}. {EDUCATION.grade}
      </p>
      <List title="Leading" kind="lead" />
      <List title="Winning" kind="award" />
    </>
  ),
  workshop: () => (
    <ul className="space-y-9">
      {PROJECTS.map((x) => (
        <li key={x.id} id={`item-${x.id}`} className="scroll-mt-2">
          <h3 className="text-[20px] font-semibold leading-snug">{x.name}</h3>
          <p className="text-[15px] text-[var(--accent)]">{x.kind}</p>
          <p className="mt-2 text-[16px] leading-relaxed text-[#dde2ea]">{x.body}</p>
          <p className="mt-2 text-[14px] leading-relaxed text-[#98a1b0]">{x.stack.replaceAll(' · ', ', ')}</p>
          <Button href={x.href} className="mt-3">
            {x.linkLabel}
          </Button>
        </li>
      ))}
    </ul>
  ),
  uplink: () => (
    <>
      <p className="text-[17px] leading-relaxed text-[#dde2ea]">Email reaches {OWNER.name.split(' ')[0]} fastest.</p>
      <div className="mt-6 flex flex-col gap-3">
        <Button kind="go" href={`mailto:${OWNER.email}`}>
          {OWNER.email}
        </Button>
        <Button href={OWNER.linkedin}>LinkedIn</Button>
        <Button href={OWNER.github}>GitHub</Button>
        <Button href={OWNER.resumeUrl}>Résumé (PDF)</Button>
      </div>
    </>
  ),
  terminus: () => (
    <>
      <p className="text-[17px] leading-relaxed text-[#dde2ea]">{PROJECTS.find((x) => x.id === 'last-train')!.body}</p>
      <Button kind="go" href="/train" className="mt-6">
        Board the train
      </Button>
    </>
  ),
}

function List({ title, kind }: { title: string; kind: 'lead' | 'award' }) {
  return (
    <section className="mt-8">
      <h3 className="text-[17px] font-semibold">{title}</h3>
      <ul className="mt-3 divide-y divide-white/10 border-y border-white/10">
        {HONOURS.filter((h) => h.kind === kind).map((h) => (
          <li key={h.title} className="py-3">
            <p className="text-[16.5px] font-medium">{h.title}</p>
            <p className="text-[15px] text-[#b4bcc9]">{h.detail}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

function JobView({ id, game, gameLabel, chart }: { id: Job['id']; game: GameId; gameLabel: string; chart: ReactNode }) {
  const j = JOBS.find((x) => x.id === id)!
  return (
    <>
      <p className="text-[15px] text-[#b4bcc9]">
        {j.role}. {j.dates}
      </p>
      <p className="mt-4 text-[20px] font-medium leading-snug">{j.lead}</p>
      <div className="mt-7">{chart}</div>
      <Button kind="go" className="mt-7 w-full" onClick={() => city.set({ panel: null, game })}>
        {gameLabel}
      </Button>
      <h3 className="mt-8 text-[17px] font-semibold">What the work was</h3>
      <ul className="mt-3 space-y-4">
        {j.points.map((x) => (
          <li key={x} className="text-[16px] leading-relaxed text-[#dde2ea]">
            {x}
          </li>
        ))}
      </ul>
      <p className="mt-6 text-[14px] leading-relaxed text-[#98a1b0]">{j.tags.join(', ')}</p>
    </>
  )
}

/** One measure, two or three bars, every value printed. Grey is the comparison. */
export function Bars({ title, rows, max, unit = '%' }: { title: string; rows: { label: string; value: number; mine?: boolean }[]; max: number; unit?: string }) {
  return (
    <figure>
      <figcaption className="text-[15px] font-medium leading-snug">{title}</figcaption>
      <dl className="mt-3 space-y-2.5">
        {rows.map((r) => (
          <div key={r.label} title={`${r.label}: ${r.value}${unit}`}>
            <div className="flex items-baseline justify-between gap-4 text-[14.5px]">
              <dt className="text-[#b4bcc9]">{r.label}</dt>
              <dd className="font-semibold tabular-nums">
                {r.value}
                {unit}
              </dd>
            </div>
            <div className="mt-1 h-2 rounded-r-[4px] bg-white/[0.07]">
              <div className="h-2 min-w-[3px] rounded-r-[4px]" style={{ width: `${(r.value / max) * 100}%`, background: r.mine ? 'var(--accent)' : '#77808f' }} />
            </div>
          </div>
        ))}
      </dl>
    </figure>
  )
}

function C1xChart() {
  return (
    <div className="space-y-7">
      <Bars
        title="Accuracy on tissue from a hospital the model never saw"
        max={100}
        rows={[
          { label: 'Trained only on synthetic images', value: 90.1, mine: true },
          { label: 'Trained on real images', value: 91 },
        ]}
      />
      <Bars
        title="Accuracy points lost by image sets with near-identical FID"
        max={100}
        unit=""
        rows={[
          { label: 'Best case', value: 0.6 },
          { label: 'Worst case', value: 64.2, mine: true },
        ]}
      />
    </div>
  )
}

function NitChart() {
  return (
    <div className="space-y-7">
      <Bars
        title="Naming unseen animals (AwA2), top-1"
        max={100}
        rows={[
          { label: 'This framework', value: 65.5, mine: true },
          { label: 'Embedding baseline', value: 59.5 },
        ]}
      />
      <Bars
        title="Naming unseen birds (CUB), top-1"
        max={100}
        rows={[
          { label: 'This framework', value: 59.7, mine: true },
          { label: 'Embedding baseline', value: 55.7 },
        ]}
      />
    </div>
  )
}

/** Ninety-six runs, one lamp each, none of them lit. */
function Runs() {
  const j = JOBS.find((x) => x.id === 'hana')!
  return (
    <div>
      <div className="grid grid-cols-2 gap-5">
        {j.stats.slice(0, 2).map((s) => (
          <p key={s.value} className="text-[14.5px] leading-snug text-[#b4bcc9]">
            <span className="block text-[38px] font-semibold leading-none text-[#eef1f6] [font-stretch:85%]">{s.value}</span>
            <span className="mt-2 block">{s.label}</span>
          </p>
        ))}
      </div>
      <figure className="mt-7">
        <figcaption className="text-[15px] font-medium leading-snug">The agent was given a tool to correct its memory. In 96 runs it used it 0 times.</figcaption>
        <div className="mt-3 grid grid-cols-[repeat(24,minmax(0,1fr))] gap-1.5" role="img" aria-label="Ninety-six empty circles, one per run">
          {Array.from({ length: 96 }, (_, i) => (
            <span key={i} className="aspect-square rounded-full border border-white/35" />
          ))}
        </div>
      </figure>
    </div>
  )
}
