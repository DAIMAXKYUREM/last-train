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

export type Section = {
  id: string
  /** Short label rendered on the poster itself. One or two words. */
  label: string
  /** Japanese sub-label, decorative. Set to '' to omit. */
  labelJa: string
  accent: string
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
}

export const OWNER = {
  name: 'Shreyas Changder',
  role: 'AI Engineer · IIIT Bhubaneswar',
  tagline: 'Speech systems, multi-agent evaluation, and the plumbing underneath',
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
    heading: 'Things I built',
    blurb: 'Retrieval, agents, and automation that has to survive contact with real data.',
    entries: [
      {
        title: 'LoreBot — conversational RAG agent',
        meta: 'Python · LangChain · LangGraph · FAISS',
        body: 'A cyclic conversational agent built on LangGraph that holds state across multi-turn dialogue and enforces persona consistency. FAISS similarity search with MiniLM embeddings cut hallucination on document queries; Mistral-7B served via Hugging Face Inference Endpoints behind a Streamlit app with session memory and async PDF ingestion.',
        tags: ['rag', 'langgraph', 'faiss', 'mistral-7b'],
      },
      {
        title: 'Pinterest→Telegram profile automator',
        meta: 'Python · YOLOv11 · OpenCV · Telethon',
        body: 'An end-to-end content pipeline: BeautifulSoup scrapes image feeds, a custom-trained YOLOv11n model detects faces so cropping stays aspect-ratio aware, and a Telethon backend manages MTProto sessions with rate-limiting and error handling. Scheduled through Linux crontab.',
        tags: ['yolov11', 'opencv', 'telethon', 'automation'],
      },
    ],
  },
  {
    id: 'experience',
    label: 'Experience',
    labelJa: '経歴',
    accent: '#6fd3c7',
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
    heading: 'Peer-reviewed work',
    blurb: 'Two published, both as an undergraduate.',
    entries: [
      {
        title: 'Boosting Zero-Shot Learning using a Combination of EfficientNet and Deep Visual-Semantic Embeddings',
        meta: 'Shreyas Changder, D. R. Kisku · IEEE AESPC · December 2025',
        body: 'IEEE International Conference on Applied Electromagnetics, Signal Processing and Communication.',
      },
      {
        title: 'Low Light Image Enhancement using Improved Simple Quantum Representation',
        meta: 'A. Chatterjee, S. Sarkar, Shreyas Changder, S. Changder · Physica Scripta · March 2026',
        body: 'IOP Publishing, Volume 101, Number 9.',
      },
    ],
  },
  {
    id: 'skills',
    label: 'Skills',
    labelJa: '技術',
    accent: '#7fc8ff',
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
    heading: 'Competitions & rankings',
    blurb: '',
    entries: [
      {
        title: 'LeetCode — contest rating 1793',
        meta: 'Top 8.5% globally · rank 72,951 of 877,230',
        href: 'https://leetcode.com/u/evildeity',
      },
      {
        title: 'HackPitch 2024 — 3rd prize',
        meta: 'Jadavpur University flagship hackathon · 100+ teams',
      },
      {
        title: 'D3 Hackathon — finalist',
        meta: 'IIIT Bhubaneswar',
      },
      {
        title: 'BuzzOnEarth India Hackathon — top 25 nationwide',
        meta: 'Organised by IIT Kanpur',
      },
    ],
  },
  {
    id: 'about',
    label: 'About',
    labelJa: '自己紹介',
    accent: '#8fe08f',
    heading: 'Hello',
    blurb: '',
    entries: [
      {
        title: 'Education',
        meta: 'B.Tech, Information Technology · Sept 2024 – Jun 2028',
        body: 'International Institute of Information Technology, Bhubaneswar. CGPA 8.02 / 10.',
      },
      {
        title: 'What I care about',
        // TODO: replace with your own words — this is drawn from your resume,
        // and the one thing a portfolio should not sound like is a resume.
        body: 'Most of my work sits where speech systems meet consequences: ASR that is confidently wrong is more dangerous than ASR that is obviously wrong, and word error rate cannot tell the difference. I like evaluation problems for that reason — the interesting part is usually the metric nobody wrote yet.',
      },
    ],
  },
  {
    id: 'contact',
    label: 'Contact',
    labelJa: '連絡先',
    accent: '#ff9ecd',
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
  heading: 'Built with',
  blurb: '',
  entries: CREDITS,
}

export const ALL_SECTIONS = [...SECTIONS, CREDITS_SECTION]
