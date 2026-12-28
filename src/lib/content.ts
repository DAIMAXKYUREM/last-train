import {
  EDUCATION,
  HONOURS,
  JOBS,
  OWNER as RESUME_OWNER,
  PAPERS,
  PROJECTS,
  SKILLS,
} from './resume'

/**
 * How the train at /train presents the résumé.
 *
 * The facts live in resume.ts. This file only decides which poster, panel and
 * stage each part gets, so edit resume.ts to change what the site says and this
 * file to change how the carriage shows it.
 */

/** Poster artwork layout. Each section gets its own, not just its own colour. */
export type PosterVariant =
  | 'bold' //     oversized numeral, accent field
  | 'timeline' // stacked bars down the sheet
  | 'journal' //  centred and ruled, like a journal cover
  | 'grid' //     grid of tiles
  | 'rank' //     medal disc and a large figure
  | 'portrait' // framed portrait block
  | 'card' //     name-card layout
  | 'plain'

/** How the reading panel lays its entries out. */
export type PanelVariant = 'list' | 'chips' | 'ranked' | 'cite'

export type Section = {
  id: string
  /** Short label rendered on the poster itself. One or two words. */
  label: string
  /** Japanese sub-label, decorative. Set to '' to omit. */
  labelJa: string
  accent: string
  poster: PosterVariant
  panel: PanelVariant
  /**
   * Optional bespoke full-screen stage, opened once the train has stopped.
   * Sections without one fall back to the sliding panel, so stages can be
   * added a section at a time.
   */
  stage?: 'route' | 'stamps' | 'flap' | 'machine' | 'tickets' | 'pass' | 'lcd'
  heading: string
  blurb: string
  entries: Entry[]
}

export type Entry = {
  title: string
  meta?: string
  body?: string
  href?: string
  tags?: string[]
  /** Short text inked into the stamp, on the stamp-rally stage. 2–7 chars. */
  stamp?: string
}

export const OWNER = {
  ...RESUME_OWNER,
  tagline: RESUME_OWNER.tagline,
}

const PORTFOLIO_SECTIONS: Section[] = [
  {
    id: 'projects',
    label: 'Projects',
    labelJa: '作品',
    accent: '#ff8a5c',
    poster: 'bold',
    panel: 'list',
    stage: 'lcd',
    heading: 'Things I built',
    blurb: 'Agents, detectors, and the carriage you are sitting in.',
    entries: PROJECTS.map((p) => ({
      title: `${p.name} — ${p.kind.charAt(0).toLowerCase()}${p.kind.slice(1)}`,
      meta: p.stack,
      body: p.body,
      // You are already aboard this one; send people to the city instead.
      href: p.id === 'last-train' ? '/' : p.href,
    })),
  },
  {
    id: 'experience',
    label: 'Experience',
    labelJa: '経歴',
    accent: '#6fd3c7',
    poster: 'timeline',
    panel: 'list',
    stage: 'route',
    heading: 'Where I have worked',
    blurb: '',
    entries: JOBS.map((j) => ({
      title: j.org,
      meta: `${j.role} · ${j.dates} · ${j.place}`,
      body: j.points.join(' '),
      tags: j.tags,
    })),
  },
  {
    id: 'publications',
    label: 'Papers',
    labelJa: '論文',
    accent: '#b9a3ff',
    poster: 'journal',
    panel: 'cite',
    stage: 'tickets',
    heading: 'Papers and a patent',
    blurb: 'Four peer-reviewed papers and a published patent application.',
    entries: PAPERS.map((p) => ({
      title: p.title,
      meta: `${p.authors} · ${p.venue} · ${p.date}`,
      body: `${p.status}. ${p.gist}`,
      href: p.href,
    })),
  },
  {
    id: 'skills',
    label: 'Skills',
    labelJa: '技術',
    accent: '#7fc8ff',
    poster: 'grid',
    panel: 'chips',
    stage: 'flap',
    heading: 'What I work in',
    blurb: '',
    entries: SKILLS.map((s) => ({ title: s.name, body: s.items.join(', ') })),
  },
  {
    id: 'achievements',
    label: 'Awards',
    labelJa: '実績',
    accent: '#ffcf5c',
    poster: 'rank',
    panel: 'ranked',
    stage: 'stamps',
    heading: 'Awards and leadership',
    blurb: '',
    entries: HONOURS.map((h) => ({ title: h.title, meta: h.detail, stamp: h.stamp })),
  },
  {
    id: 'about',
    label: 'About',
    labelJa: '自己紹介',
    accent: '#8fe08f',
    poster: 'portrait',
    panel: 'list',
    stage: 'pass',
    heading: 'Hello',
    blurb: '',
    entries: [
      { title: 'What I do', body: `${OWNER.summary} Four peer-reviewed papers and a published patent application.` },
      {
        title: 'Education',
        meta: `${EDUCATION.degree} · ${EDUCATION.dates}`,
        body: `${EDUCATION.school}. ${EDUCATION.grade}.`,
      },
    ],
  },
  {
    id: 'contact',
    label: 'Contact',
    labelJa: '連絡先',
    accent: '#ff9ecd',
    poster: 'card',
    panel: 'list',
    stage: 'machine',
    heading: 'Say hello',
    blurb: 'Open to interesting problems.',
    entries: [
      { title: 'Email', body: OWNER.email, href: `mailto:${OWNER.email}` },
      { title: 'GitHub', body: 'DAIMAXKYUREM', href: OWNER.github },
      { title: 'LinkedIn', body: 'shreyas-changder', href: OWNER.linkedin },
      { title: 'Résumé', body: 'PDF, one page', href: OWNER.resumeUrl },
    ],
  },
]

export const SECTIONS = PORTFOLIO_SECTIONS

/**
 * Stops on the career line, oldest first.
 *
 * Drives the route-map stage. Kept separate from the Experience entries
 * because a line diagram needs different things than a prose list: a short
 * station name, a platform-style code, and a one-line reason it mattered.
 */
export type Stop = {
  /** Station name — keep it short enough to sit under a dot. */
  name: string
  nameJa: string
  /** Two-or-three letter code, as on a real line map. */
  code: string
  role: string
  dates: string
  note: string
  /** Marks the stop you are currently at. */
  current?: boolean
}

export const CAREER_LINE: Stop[] = [
  {
    name: 'IIIT Bhubaneswar',
    nameJa: '起点',
    code: 'BBS',
    role: EDUCATION.degree,
    dates: EDUCATION.dates,
    note: `Where the line starts. ${EDUCATION.grade}.`,
  },
  {
    name: 'NIT Durgapur',
    nameJa: '研究',
    code: 'DGP',
    role: 'Undergraduate Research Intern',
    dates: 'May – Aug 2025',
    note: 'Zero-shot learning on EfficientNet-B0. +6.0 points on AwA2, and a first-author IEEE paper.',
  },
  {
    name: 'HANA Health',
    nameJa: '現在地',
    code: 'HNA',
    role: 'Undergraduate Research Intern',
    dates: 'May 2026 – present',
    note: 'Speech recognition that is fluent but wrong, and agent memory that will not let go of a false fact. Two papers at CODS 2026.',
    current: true,
  },
  {
    name: 'C1X',
    nameJa: '現在地',
    code: 'C1X',
    role: 'Data Science Intern',
    dates: 'Dec 2026 – present',
    note: 'Synthetic tissue images good enough to train on: 90.1% against 91.0% with real ones.',
    current: true,
  },
]

/**
 * Attribution for CC-BY assets. Rendered by the credits poster.
 * Every entry here is a licence obligation, not decoration — do not trim it
 * without removing the corresponding asset. See ASSETS.md for the full record.
 *
 * Currently empty because the carriage is entirely procedural. Add a row here
 * the moment you drop in a downloaded model.
 */
export const CREDITS: Entry[] = [
  {
    title: 'This carriage is procedural',
    body: 'The car, seats, straps, poles, poster frames, props, and the city outside are all generated in code rather than modelled — which is why the whole scene loads in well under a megabyte, before the avatar.',
  },
  {
    title: 'The passenger opposite',
    meta: 'AvatarSample_C · VRM sample avatar',
    body: 'The one you can talk to, by the pixiv VRoid Project. Rendered with @pixiv/three-vrm — the seated pose, idle and head-turn are procedural, and the hair moves on VRM spring bones.',
  },
  {
    title: 'Built with',
    meta: 'Next.js · React Three Fiber · drei · Tailwind',
    body: 'Type is Zen Kaku Gothic New and JetBrains Mono, both SIL Open Font License.',
  },
]

export const CREDITS_SECTION: Section = {
  id: 'credits',
  label: 'Credits',
  labelJa: '謝辞',
  accent: '#b8c0cc',
  poster: 'plain',
  panel: 'list',
  heading: 'Built with',
  blurb: '',
  entries: CREDITS,
}

export const ALL_SECTIONS = [...SECTIONS, CREDITS_SECTION]
