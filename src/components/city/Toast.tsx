'use client'

import { useEffect } from 'react'
import { FACTS } from '@/city/facts'
import { city, useCity } from '@/city/store'
import { OWNER } from '@/lib/resume'
import { Button, Close, PLATE } from './ui'

/** What a vending machine just handed you, or a line of advice. Both leave by themselves. */
export function Toast() {
  const fact = useCity((s) => s.fact)
  const facts = useCity((s) => s.facts)
  const note = useCity((s) => s.note)
  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => city.set({ note: null }), 3600)
    return () => clearTimeout(t)
  }, [note])
  useEffect(() => {
    if (fact === null) return
    const t = setTimeout(() => city.set({ fact: null }), 11000)
    return () => clearTimeout(t)
  }, [fact, facts])
  if (note)
    return (
      <p role="status" className={`sheet-in absolute inset-x-4 top-24 mx-auto w-fit max-w-[26rem] rounded-lg px-4 py-3 text-center text-[16px] ${PLATE}`}>
        {note}
      </p>
    )
  if (fact === null) return null
  const f = FACTS[fact]
  const last = facts === FACTS.length
  return (
    <div key={facts} role="status" className={`sheet-in absolute inset-x-4 top-24 mx-auto max-w-[25rem] rounded-xl py-5 pl-6 pr-14 ${PLATE}`}>
      <span className="absolute right-2 top-2">
        <Close label="Dismiss" onClick={() => city.set({ fact: null })} />
      </span>
      <p className="text-[54px] font-semibold leading-none tabular-nums text-[#ffb35c] [font-stretch:82%]">{f.value}</p>
      <p className="mt-2.5 text-[17px] leading-snug">{f.label}</p>
      <p className="mt-2 text-[14.5px] text-[#b4bcc9]">
        {f.org}. {last ? 'That is all of them.' : `Result ${Math.min(facts, FACTS.length)} of ${FACTS.length}: the next machine has another.`}
      </p>
      <div className="mt-3 flex gap-2">
        <Button onClick={() => city.set({ fact: null, panel: { place: f.place } })}>How it was measured</Button>
        {last && <Button href={OWNER.resumeUrl}>Résumé</Button>}
      </div>
    </div>
  )
}
