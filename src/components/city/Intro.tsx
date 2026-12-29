'use client'

import { useCity } from '@/city/store'
import { OWNER } from '@/lib/resume'
import { Button } from './ui'

/** First paint, server-rendered: who this is, and a door that opens when the city is ready. */
export function Intro({ onEnter, onTour }: { onEnter: () => void; onTour: () => void }) {
  const phase = useCity((s) => s.phase)
  const progress = useCity((s) => s.progress)
  const step = useCity((s) => s.step)
  const ready = phase !== 'loading'
  return (
    <div className={`fixed inset-0 z-30 flex items-end font-city text-[#eef1f6] transition-opacity duration-700 ${phase === 'play' ? 'pointer-events-none opacity-0' : ''}`} inert={phase === 'play'}>
      <div className={`absolute inset-0 bg-[#0b0e15] transition-opacity duration-[1600ms] ${ready ? 'opacity-0' : ''}`} />
      <div className="absolute inset-0 bg-[linear-gradient(75deg,rgba(11,14,21,0.94)_0%,rgba(11,14,21,0.72)_34%,rgba(11,14,21,0)_68%)]" />
      <div className="relative w-full max-w-3xl px-6 pb-10 md:px-14 md:pb-16">
        <h1 className="text-[52px] font-semibold leading-[0.95] [font-stretch:80%] md:text-[104px]">{OWNER.name}</h1>
        <p className="mt-4 text-[17px] text-[#c3cad6] md:text-[19px]">{OWNER.role}</p>
        <p className="mt-4 max-w-[34ch] text-[22px] font-medium leading-snug md:text-[27px]">{OWNER.tagline}</p>
        <p className="mt-3 max-w-[52ch] text-[16.5px] leading-relaxed text-[#c3cad6]">The last train ends here. Walk the city, drive it or fly over it: each building holds a piece of the work, with four games along the way.</p>
        <div className="mt-7 flex min-h-12 flex-wrap items-center gap-x-6 gap-y-3">
          {ready ? (
            <span className="flex flex-wrap gap-3">
              <Button kind="go" className="sign-on min-h-12 px-6 text-[17px]" onClick={onEnter} autoFocus>
                Step off the train
              </Button>
              <Button className="sign-on min-h-12 px-5 text-[17px]" onClick={onTour}>
                Fly the 90-second tour
              </Button>
            </span>
          ) : (
            <div className="w-64" role="progressbar" aria-label="Loading the city" aria-valuenow={Math.round(progress * 100)}>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
                <div className="h-full origin-left rounded-full bg-[#ffb35c] transition-transform duration-500" style={{ transform: `scaleX(${Math.max(0.02, progress)})` }} />
              </div>
              <p className="mt-2 text-[14.5px] text-[#b4bcc9]">{step || 'Waiting for the train'}</p>
            </div>
          )}
          <a href="/read" className="text-[16px] text-[#dde2ea] underline decoration-white/35 underline-offset-4 hover:decoration-white">
            Read the plain page
          </a>
          <a href={OWNER.resumeUrl} className="text-[16px] text-[#dde2ea] underline decoration-white/35 underline-offset-4 hover:decoration-white">
            Résumé (PDF)
          </a>
        </div>
      </div>
    </div>
  )
}
