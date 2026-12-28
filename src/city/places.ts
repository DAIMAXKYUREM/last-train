/**
 * The map: what stands where.
 *
 * Pure data, no three.js, so the minimap and the directory can share it with the
 * engine. Metres, y up, north is -z. You arrive from the south.
 */

export type PlaceId =
  | 'terminus'
  | 'reactor'
  | 'hana'
  | 'c1x'
  | 'nit'
  | 'archive'
  | 'campus'
  | 'workshop'
  | 'uplink'

export type Place = {
  id: PlaceId
  /** Name on the building. */
  name: string
  /** What part of the résumé it holds, in plain words. */
  holds: string
  x: number
  z: number
  accent: string
  /** Radius of the forecourt drawn on the ground. */
  court: number
  /** How high the floating name sits. */
  tag: number
}

export const PLACES: Place[] = [
  { id: 'reactor', name: 'Skill Reactor', holds: 'Skills', x: 0, z: 0, accent: '#7fe7ff', court: 15, tag: 17 },
  { id: 'hana', name: 'HANA Health', holds: 'Speech and memory research', x: 0, z: -64, accent: '#ff7d92', court: 17, tag: 21 },
  { id: 'c1x', name: 'C1X', holds: 'Synthetic data research', x: 55, z: -34, accent: '#5b9dff', court: 15, tag: 21 },
  { id: 'nit', name: 'NIT Durgapur', holds: 'Zero-shot learning', x: 60, z: 24, accent: '#b9f06a', court: 16, tag: 18 },
  { id: 'archive', name: 'The Archive', holds: 'Papers and patent', x: -55, z: -34, accent: '#ffe0a3', court: 16, tag: 16 },
  { id: 'campus', name: 'IIIT Bhubaneswar', holds: 'Education and leadership', x: -60, z: 24, accent: '#4fe3bb', court: 16, tag: 27 },
  { id: 'workshop', name: 'The Workshop', holds: 'Projects', x: 33, z: 58, accent: '#ff9a4d', court: 13, tag: 13 },
  { id: 'uplink', name: 'Uplink', holds: 'Contact', x: -33, z: 58, accent: '#c9b8ff', court: 12, tag: 30 },
  { id: 'terminus', name: 'Terminus', holds: 'The Last Train', x: 0, z: 74, accent: '#ffb35c', court: 13, tag: 17 },
]

export const placeById = (id: string) => PLACES.find((p) => p.id === id)

export const SPAWN = { x: 0, z: 50, yaw: Math.PI }

/** Street geometry, shared by the ground shader and the minimap. */
export const RING = { r: 38, half: 3.6 }
export const PLAZA_R = 17
export const ROAD_HALF = 4.2
/** You can walk this far from the centre. */
export const BOUND = 92
