import { useSyncExternalStore } from 'react'
import type { Zone } from './gl/kit'

/**
 * The seam between the engine and the interface.
 *
 * The engine writes a handful of slow-changing facts here and React renders
 * them. Anything that moves every frame (the minimap arrow, the race clock)
 * goes straight to the DOM through `City.onFrame` instead.
 */

export type GameId = 'trust' | 'denoise' | 'zeroshot'

export type Race = { state: 'idle' | 'count' | 'run' | 'done'; gate: number; gates: number; time: number; best: number | null; medal: string | null; count: number }

export type CityState = {
  phase: 'loading' | 'intro' | 'play'
  progress: number
  step: string
  zone: Zone | null
  panel: { place: string; focus?: string } | null
  game: GameId | null
  map: boolean
  board: boolean
  /** Behind the wheel. */
  driving: boolean
  /** The car is off the ground. */
  flying: boolean
  /** On autopilot, and which stop it is at. */
  tour: number | null
  /** The world stands still while you frame it. */
  photo: boolean
  /** How many results the vending machines have given out, and the one on show. */
  facts: number
  fact: number | null
  /** A line of advice, up for a few seconds. */
  note: string | null
  visited: string[]
  race: Race
  quality: 'high' | 'medium' | 'low'
  weather: 'clear' | 'showers' | 'rain'
  failed: boolean
}

export const IDLE_RACE: Race = { state: 'idle', gate: 0, gates: 0, time: 0, best: null, medal: null, count: 0 }

const initial: CityState = {
  phase: 'loading',
  progress: 0,
  step: '',
  zone: null,
  panel: null,
  game: null,
  map: false,
  board: false,
  driving: false,
  flying: false,
  tour: null,
  photo: false,
  facts: 0,
  fact: null,
  note: null,
  visited: [],
  race: IDLE_RACE,
  quality: 'high',
  weather: 'showers',
  failed: false,
}

let state = initial
const subs = new Set<() => void>()

export const city = {
  get: () => state,
  set(patch: Partial<CityState>) {
    state = { ...state, ...patch }
    subs.forEach((f) => f())
  },
  reset() {
    state = initial
    subs.forEach((f) => f())
  },
  visit(id: string) {
    if (!state.visited.includes(id)) city.set({ visited: [...state.visited, id] })
  },
}

export function useCity<T>(pick: (s: CityState) => T): T {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => pick(state),
    () => pick(initial),
  )
}
