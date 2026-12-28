import { ASSET_CREDITS, EDUCATION, HONOURS, JOBS, OWNER, PAPERS, PROJECTS, SKILLS } from '@/lib/resume'

/**
 * Everything in the city, as a page. For anyone who would rather read, for
 * screen readers and search engines, and for machines that cannot draw it.
 */
export function PlainPage({ onEnter, note }: { onEnter?: () => void; note?: string }) {
  const h2 = 'text-[26px] font-semibold leading-tight [font-stretch:88%]'
  const link = 'underline decoration-[#ffb35c]/60 underline-offset-4 hover:decoration-[#ffb35c]'
  return (
    <main className="min-h-dvh bg-[#0b0e15] font-city text-[#eef1f6]">
      <div className="mx-auto max-w-3xl px-5 py-12 md:py-20">
        <h1 className="text-[44px] font-semibold leading-none [font-stretch:85%] md:text-[68px]">{OWNER.name}</h1>
        <p className="mt-3 text-[18px] text-[#b4bcc9]">{OWNER.role}</p>
        <p className="mt-6 max-w-[58ch] text-[21px] leading-relaxed">{OWNER.summary}</p>
        <p className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-[17px]">
          <a className={link} href={`mailto:${OWNER.email}`}>
            {OWNER.email}
          </a>
          <a className={link} href={OWNER.linkedin}>
            LinkedIn
          </a>
          <a className={link} href={OWNER.github}>
            GitHub
          </a>
          <a className={link} href={OWNER.resumeUrl}>
            Résumé (PDF)
          </a>
          {onEnter ? (
            <button type="button" className={link} onClick={onEnter}>
              Walk the 3D city
            </button>
          ) : (
            // A full load on purpose: the city sets up its own shaders.
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a className={link} href="/">
              Walk the 3D city
            </a>
          )}
        </p>
        {note && <p className="mt-4 text-[15px] text-[#98a1b0]">{note}</p>}

        <section className="mt-16">
          <h2 className={h2}>Work</h2>
          {JOBS.map((j) => (
            <article key={j.id} className="mt-8 border-t border-white/12 pt-6">
              <h3 className="text-[21px] font-semibold leading-snug">
                {j.role}, {j.org}
              </h3>
              <p className="mt-1 text-[16px] text-[#98a1b0]">
                {j.dates}. {j.place}
              </p>
              <p className="mt-3 text-[18px] font-medium leading-relaxed">{j.lead}</p>
              <ul className="mt-4 list-disc space-y-3 pl-5 text-[17px] leading-relaxed text-[#dde2ea] marker:text-[#77808f]">
                {j.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </article>
          ))}
        </section>

        <section className="mt-16">
          <h2 className={h2}>Papers and patent</h2>
          <ul className="mt-6 space-y-7">
            {PAPERS.map((p) => (
              <li key={p.id} className="border-t border-white/12 pt-5">
                <h3 className="text-[19px] font-semibold leading-snug">
                  {p.href ? (
                    <a className={link} href={p.href}>
                      {p.title}
                    </a>
                  ) : (
                    p.title
                  )}
                </h3>
                <p className="mt-2 text-[17px] leading-relaxed text-[#dde2ea]">{p.gist}</p>
                <p className="mt-1.5 text-[15.5px] leading-relaxed text-[#98a1b0]">
                  {p.authors}. {p.venue}. {p.status}, {p.date}.
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-16">
          <h2 className={h2}>Projects</h2>
          <ul className="mt-6 space-y-7">
            {PROJECTS.map((p) => (
              <li key={p.id} className="border-t border-white/12 pt-5">
                <h3 className="text-[19px] font-semibold">
                  <a className={link} href={p.href}>
                    {p.name}
                  </a>
                </h3>
                <p className="mt-2 text-[17px] leading-relaxed text-[#dde2ea]">{p.body}</p>
                <p className="mt-1.5 text-[15.5px] text-[#98a1b0]">{p.stack.replaceAll(' · ', ', ')}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-16 grid gap-12 md:grid-cols-2">
          <div>
            <h2 className={h2}>Education</h2>
            <p className="mt-4 text-[17px] leading-relaxed">
              {EDUCATION.degree}
              <br />
              <span className="text-[#dde2ea]">{EDUCATION.school}</span>
              <br />
              <span className="text-[#98a1b0]">
                {EDUCATION.dates}. {EDUCATION.grade}
              </span>
            </p>
          </div>
          <div>
            <h2 className={h2}>Leadership and awards</h2>
            <ul className="mt-4 space-y-3 text-[17px] leading-snug">
              {HONOURS.map((h) => (
                <li key={h.title}>
                  {h.title}
                  <span className="block text-[15.5px] text-[#98a1b0]">{h.detail}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mt-16">
          <h2 className={h2}>Skills</h2>
          <dl className="mt-5 space-y-4">
            {SKILLS.map((s) => (
              <div key={s.name} className="grid gap-1 md:grid-cols-[14rem_1fr]">
                <dt className="text-[17px] font-medium">{s.name}</dt>
                <dd className="text-[17px] leading-relaxed text-[#b4bcc9]">{s.items.join(', ')}</dd>
              </div>
            ))}
          </dl>
        </section>

        <footer className="mt-20 border-t border-white/12 pt-6">
          <Credits />
        </footer>
      </div>
    </main>
  )
}

/** Required by the licences, so it appears wherever the assets do. */
export function Credits() {
  return (
    <div className="text-[14.5px] leading-relaxed text-[#98a1b0]">
      <p>The city also uses work by other people:</p>
      <ul className="mt-2 space-y-1.5">
        {ASSET_CREDITS.map((c) => (
          <li key={c.name}>
            <a href={c.href} target="_blank" rel="noreferrer" className="text-[#dde2ea] underline decoration-white/30 underline-offset-2">
              {c.name}
            </a>
            , {c.by}. {c.licence}.
          </li>
        ))}
      </ul>
    </div>
  )
}
