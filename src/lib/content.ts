/**
 * Single source of truth for everything the site says.
 *
 * Both the 3D poster rack and the 2D mobile fallback read from here, so the
 * content never drifts between them. Edit this file, not the components.
 *
 * Adding or removing a section changes the poster count. Slots are spaced by
 * POSTER_PITCH from POSTER_Z0 in layout.ts — if you add more, check the last
 * one still falls inside CAR.zStart.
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
  name: 'Shreyas Changder',
  role: 'AI Engineer · IIIT Bhubaneswar',
  tagline: 'Deep learning across vision, language and speech — LLM agents, RAG, and the systems around them',
  email: 'shreyaschangder.hsms@gmail.com',
  github: 'https://github.com/DAIMAXKYUREM',
  linkedin: 'https://linkedin.com/in/shreyas-changder',
  leetcode: 'https://leetcode.com/u/evildeity',
  resumeUrl: '/resume.pdf',
}

export const SECTIONS: Section[] = [
  {
    id: 'projects',
    label: 'Projects',
    labelJa: '作品',
    accent: '#ff8a5c',
    poster: 'bold',
    panel: 'list',
    stage: 'lcd',
    heading: 'Things I built',
    blurb: 'Retrieval, agents, and automation that has to survive contact with real data.',
    entries: [
      {
        title: 'LoreBot — conversational RAG agent',
        meta: 'Python · LangChain · LangGraph · FAISS',
        body: 'A cyclic conversational agent built on LangGraph that holds state across multi-turn dialogue and enforces persona consistency. FAISS similarity search with MiniLM embeddings cut hallucination on document queries; Mistral-7B served via Hugging Face Inference Endpoints behind a Streamlit app with session memory and async PDF ingestion.',
        tags: ['rag', 'langgraph', 'faiss', 'mistral-7b'],
        // TODO: point at the specific repo once it is public.
        href: OWNER.github,
      },
      {
        title: 'Pinterest→Telegram profile automator',
        meta: 'Python · YOLOv11 · OpenCV · Telethon',
        body: 'An end-to-end content pipeline: BeautifulSoup scrapes image feeds, a custom-trained YOLOv11n model detects faces so cropping stays aspect-ratio aware, and a Telethon backend manages MTProto sessions with rate-limiting and error handling. Scheduled through Linux crontab.',
        tags: ['yolov11', 'opencv', 'telethon', 'automation'],
        // TODO: point at the specific repo once it is public.
        href: OWNER.github,
      },
    ],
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
    entries: [
      {
        title: 'Hana — Health Voice AI',
        meta: 'Undergraduate Research Intern · May 2026 – present · Remote',
        body: 'Scoped and led a benchmarking study of ASR systems on dysarthric and neurodegenerative speech, establishing that models with lower word error rate produced more clinically dangerous, deceptively fluent misrecognitions. Designed evaluation metrics to quantify that semantic deception — clinical risk WER alone cannot see. Architected a multi-agent clinical conversational system with specialist support agents and an evaluation observer panel, using evolutionary prompt optimisation to refine rubrics against human-labelled data.',
        tags: ['asr', 'clinical ai', 'multi-agent', 'evaluation'],
      },
      {
        title: 'National Institute of Technology, Durgapur',
        meta: 'Undergraduate Research Intern · May – Aug 2025 · Durgapur',
        body: 'Built a zero-shot learning framework replacing ResNet backbones with EfficientNet-B0 for compound-scaled feature discriminability, benchmarked against Inception-v4 and Inception-ResNet with a Boltzmann-distribution refinement strategy. Reached 65.5% Top-1 on AwA2 and 59.7% on CUB — 6.0 and 4.0 points above embedding-based benchmarks. Presented at IEEE AESPC 2025.',
        tags: ['zero-shot', 'efficientnet', 'cv'],
      },
    ],
  },
  {
    id: 'publications',
    label: 'Papers',
    labelJa: '論文',
    accent: '#b9a3ff',
    poster: 'journal',
    panel: 'cite',
    stage: 'tickets',
    heading: 'Peer-reviewed work',
    blurb: 'Two published, both as an undergraduate.',
    entries: [
      {
        title: 'Boosting Zero-Shot Learning using a Combination of EfficientNet and Deep Visual-Semantic Embeddings',
        meta: 'Shreyas Changder, D. R. Kisku · IEEE AESPC · December 2025',
        body: 'IEEE International Conference on Applied Electromagnetics, Signal Processing and Communication.',
        href: 'https://ieeexplore.ieee.org/document/11326674/',
      },
      {
        title: 'Low Light Image Enhancement using Improved Simple Quantum Representation',
        meta: 'A. Chatterjee, S. Sarkar, Shreyas Changder, S. Changder · Physica Scripta · March 2026',
        body: 'IOP Publishing, Volume 101, Number 9.',
        href: 'https://iopscience.iop.org/article/10.1088/1402-4896/ae4949/meta',
      },
    ],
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
    entries: [
      { title: 'Languages', body: 'Python, C++, C, SQL, HTML, CSS, LaTeX' },
      {
        title: 'Machine learning & NLP',
        body: 'PyTorch, TensorFlow, Hugging Face Transformers, scikit-learn, OpenCV, NLTK, NumPy, Pandas. Deep learning, CNNs, NLP, automatic speech recognition, prompt engineering.',
      },
      {
        title: 'Frameworks & tools',
        body: 'LangChain, LangGraph, FAISS, Flask, FastAPI, Streamlit, Git, Docker, Kubernetes, Heroku, Linux',
      },
      {
        title: 'Fundamentals',
        body: 'Data structures & algorithms, OOP, operating systems, DBMS, computer networks',
      },
    ],
  },
  {
    id: 'achievements',
    label: 'Awards',
    labelJa: '実績',
    accent: '#ffcf5c',
    poster: 'rank',
    panel: 'ranked',
    stage: 'stamps',
    heading: 'Competitions & rankings',
    blurb: '',
    entries: [
      {
        title: 'LeetCode — contest rating 1793',
        meta: 'Top 8.5% globally · rank 72,951 of 877,230',
        href: 'https://leetcode.com/u/evildeity',
        stamp: '1793',
      },
      {
        title: 'HackPitch 2024 — 3rd prize',
        meta: 'Jadavpur University flagship hackathon · 100+ teams',
        stamp: '3rd',
      },
      {
        title: 'D3 Hackathon — finalist',
        meta: 'IIIT Bhubaneswar',
        stamp: 'FINAL',
      },
      {
        title: 'BuzzOnEarth India Hackathon — top 25 nationwide',
        meta: 'Organised by IIT Kanpur',
        stamp: 'TOP 25',
      },
    ],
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
      {
        title: 'Education',
        meta: 'B.Tech, Information Technology · Sept 2024 – Jun 2028',
        body: 'International Institute of Information Technology, Bhubaneswar. CGPA 8.02 / 10.',
      },
      {
        title: 'Past work',
        body: 'Two research internships so far. At Hana I benchmarked speech recognition on dysarthric and neurodegenerative speech, and built a multi-agent clinical conversational system with an evaluation observer panel. At NIT Durgapur I worked on zero-shot learning, swapping ResNet backbones for EfficientNet-B0. Both turned into published work: an IEEE AESPC paper on zero-shot visual-semantic embeddings, and a Physica Scripta paper on quantum representations for low-light image enhancement. Alongside that, personal projects — a conversational RAG agent on LangGraph, and an automated content pipeline built around a custom-trained YOLOv11 detector. The Experience, Papers and Projects boards have the detail.',
      },
      {
        title: 'What I work across',
        // TODO: worth rewriting in your own voice at some point — a portfolio
        // should not read like the skills section of a CV.
        body: 'Machine learning and deep learning broadly: CNNs, transfer learning, benchmarking and evaluation. LLM systems — retrieval-augmented generation, agentic and multi-agent architectures, prompt optimisation. Computer vision — object detection, zero-shot classification, image enhancement. And speech: automatic speech recognition and voice agents. I pick whichever modality the problem actually needs rather than staying in one.',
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
      { title: 'LeetCode', body: 'evildeity', href: OWNER.leetcode },
      { title: 'Résumé', body: 'PDF, one page', href: OWNER.resumeUrl },
    ],
  },
]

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
    role: 'B.Tech, Information Technology',
    dates: 'Sept 2024 – Jun 2028',
    note: 'Where the line starts. CGPA 8.02.',
  },
  {
    name: 'NIT Durgapur',
    nameJa: '研究',
    code: 'DGP',
    role: 'Undergraduate Research Intern',
    dates: 'May – Aug 2025',
    note: 'Zero-shot learning. EfficientNet-B0 over ResNet, +6.0 points on AwA2. Became an IEEE paper.',
  },
  {
    name: 'Hana',
    nameJa: '現在地',
    code: 'HNA',
    role: 'Undergraduate Research Intern · Health Voice AI',
    dates: 'May 2026 —',
    note: 'ASR on impaired speech, and a multi-agent clinical system with an observer panel grading it.',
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
    // `creditNotation: required` in the file's own VRM metadata — this entry is
    // a licence obligation, not decoration. Do not remove it while the model
    // is in use.
    title: 'The passenger opposite',
    meta: 'AvatarSample_C · VRM sample avatar',
    body: 'The agent you can talk to. Supplied under terms permitting redistribution and modification, with credit.',
  },
  {
    title: 'Character',
    meta: 'Made in VRoid Studio',
    body: 'Rendered with @pixiv/three-vrm. The seated pose and idle are procedural; the hair moves on VRM spring bones.',
    href: 'https://vroid.com/en/studio',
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
