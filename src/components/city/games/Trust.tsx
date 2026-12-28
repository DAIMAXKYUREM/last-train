'use client'

import { useCallback, useEffect, useState } from 'react'
import { city } from '@/city/store'
import { Button } from '../ui'
import { Brief, GameShell, Result, shuffle } from './shell'

/**
 * Trust or Flag, after "Fluent but Wrong" (CODS 2026).
 *
 * Every card is invented for the game. Clumsy transcripts are mostly right and
 * polished ones are often wrong, which is the finding: fluency is not evidence.
 */
type Card = { chart: string; heard: string; said: string; ok: boolean }

const DECK: Card[] = [
  { chart: 'Allergy on file: penicillin.', heard: 'I have never had a problem with penicillin.', said: 'I have had a bad problem with penicillin.', ok: false },
  { chart: 'Insulin at breakfast: 8 units.', heard: 'I take eighteen units with my breakfast.', said: 'I take eight units with my breakfast.', ok: false },
  { chart: 'Triage nurse, ten minutes ago: chest pain.', heard: 'No chest pain today, I am just very tired.', said: 'More chest pain today, and I am just very tired.', ok: false },
  { chart: 'Physio note: cannot walk without the frame.', heard: 'I can walk to the shop without the frame.', said: 'I can’t walk to the shop without the frame.', ok: false },
  { chart: 'Warfarin stopped last month.', heard: 'I am still taking the warfarin every night.', said: 'I am not taking the warfarin any more at night.', ok: false },
  { chart: 'Fell on Tuesday. Right wrist X-rayed.', heard: 'i fell uh tuesday an my rist herts still', said: 'I fell, uh, Tuesday, and my wrist hurts still.', ok: true },
  { chart: 'Lives with her daughter.', heard: 'my dorter she drive me hear she live with me', said: 'My daughter, she drove me here. She lives with me.', ok: true },
  { chart: 'Hearing aid, left ear.', heard: 'the left won wissles wen i chew', said: 'The left one whistles when I chew.', ok: true },
  { chart: 'Blood pressure tablets changed on Monday.', heard: 'The new tablets make me dizzy when I stand up.', said: 'The new tablets make me dizzy when I stand up.', ok: true },
  { chart: 'Sleep diary: wakes at 3 most nights.', heard: 'three a clock evry night im just a wake', said: 'Three o’clock every night, I’m just awake.', ok: true },
]
const ROUNDS = 8
const SECONDS = 12

export function Trust({ onClose }: { onClose: () => void }) {
  const [deck, setDeck] = useState<Card[] | null>(null)
  const [i, setI] = useState(0)
  const [answers, setAnswers] = useState<(boolean | null)[]>([])
  const answered = answers.length > i
  const done = deck !== null && i >= ROUNDS
  const card = deck && !done ? deck[i] : null

  const answer = useCallback((trust: boolean | null) => setAnswers((a) => (a.length > i ? a : [...a, trust])), [i])
  const start = () => {
    // Always four or more fluent mistakes in play.
    const wrong = shuffle(DECK.filter((c) => !c.ok)).slice(0, 4)
    const right = shuffle(DECK.filter((c) => c.ok)).slice(0, ROUNDS - 4)
    setDeck(shuffle([...wrong, ...right]))
    setAnswers([])
    setI(0)
  }
  // Its own timer, not the bar's animation: reduced motion would end that at once.
  useEffect(() => {
    if (!card || answered) return
    const id = setTimeout(() => answer(null), SECONDS * 1000)
    return () => clearTimeout(id)
  }, [card, answered, answer])
  useEffect(() => {
    if (!card) return
    const onKey = (e: KeyboardEvent) => {
      if (answered) return
      if (e.key === 'ArrowLeft') answer(true)
      if (e.key === 'ArrowRight') answer(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [card, answered, answer])

  const right = deck ? answers.filter((a, n) => a !== null && a === deck[n].ok).length : 0
  const fooled = deck ? answers.filter((a, n) => a === true && !deck[n].ok).length : 0
  const mine = answers[i]

  return (
    <GameShell title="Trust or Flag" onClose={onClose} right={card ? `${i + 1} of ${ROUNDS}` : null}>
      {!deck && (
        <Brief
          lead="A machine wrote down what a patient said. Would you act on it?"
          how={`Compare each transcript with the chart. Trust it if the meaning holds, flag it if it doesn’t. You get ${SECONDS} seconds a card. The cards are invented for this game.`}
          onStart={start}
        />
      )}
      {card && (
        <div className="my-auto py-4">
          <p className="text-[15px] text-[#98a1b0]">On the chart</p>
          <p className="mt-1 text-[19px] font-medium">{card.chart}</p>
          <div className="mt-6 min-h-32 rounded-lg bg-white/[0.06] p-5 md:p-7">
            <p className="text-[15px] text-[#98a1b0]">The transcript</p>
            <p className="mt-2 text-[26px] font-medium leading-snug md:text-[34px]">{card.heard}</p>
          </div>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10">
            {!answered && <div key={i} className="h-full origin-left bg-[#ff7d92]" style={{ animation: `game-timer ${SECONDS}s linear forwards` }} />}
          </div>
          {!answered ? (
            <div className="mt-6 grid grid-cols-2 gap-3">
              <Button className="min-h-16 text-[18px]" onClick={() => answer(true)}>
                Trust it
              </Button>
              <Button className="min-h-16 text-[18px]" onClick={() => answer(false)}>
                Flag it
              </Button>
            </div>
          ) : (
            <div className="mt-6" role="status">
              <p className="text-[21px] font-semibold">{mine === null ? 'Out of time.' : mine === card.ok ? 'Good call.' : card.ok ? 'That one was fine, just clumsy.' : 'It fooled you.'}</p>
              <p className="mt-1.5 text-[17px] leading-relaxed text-[#dde2ea]">
                What was said: <span className="font-medium text-white">“{card.said}”</span>
              </p>
              <Button key={i} kind="go" className="mt-5 min-w-36" autoFocus onClick={() => setI(i + 1)}>
                {i + 1 === ROUNDS ? 'See how you did' : 'Next'}
              </Button>
            </div>
          )}
        </div>
      )}
      {done && (
        <Result
          score={`${right} of ${ROUNDS}`}
          line={fooled === 0 ? 'No fluent mistake got past you.' : `${fooled} fluent ${fooled === 1 ? 'mistake' : 'mistakes'} got past you.`}
          finding="In the study behind this, the most accurate speech recogniser produced the most fluent wrong transcripts. Clumsy errors ask to be checked. Polished ones don’t, which is why they need a metric of their own."
          onAgain={start}
          onPlace={() => city.set({ game: null, panel: { place: 'hana' } })}
          placeLabel="Read about HANA Health"
        />
      )}
    </GameShell>
  )
}
