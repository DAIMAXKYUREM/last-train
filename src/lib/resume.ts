/**
 * The résumé, typed. Everything the site says about Shreyas starts here.
 *
 * The city, the train at /train, the plain page and the guide's system prompt
 * all read this file, so a change here reaches all four and none of them can
 * contradict another. Source: Shreyas_Changder_Resume_Dec_2026.
 */

export const OWNER = {
  name: 'Shreyas Changder',
  role: 'ML engineer · IIIT Bhubaneswar',
  summary:
    'ML engineer building evaluation harnesses and metrics that expose failures standard benchmarks miss, from ASR that is fluent but wrong to agent memory that entrenches false facts.',
  tagline: 'I build the metrics that catch what benchmarks miss.',
  email: 'shreyaschangder.hsms@gmail.com',
  github: 'https://github.com/DAIMAXKYUREM',
  linkedin: 'https://linkedin.com/in/shreyas-changder',
  resumeUrl: '/resume.pdf',
}

export const EDUCATION = {
  school: 'International Institute of Information Technology, Bhubaneswar',
  short: 'IIIT Bhubaneswar',
  degree: 'B.Tech, Information Technology',
  dates: 'Sep 2024 – Jun 2028',
  grade: 'CGPA 8.02 / 10',
}

export type Stat = { value: string; label: string }

export type Job = {
  id: 'c1x' | 'hana' | 'nit'
  org: string
  role: string
  dates: string
  place: string
  current?: boolean
  /** One sentence that earns the visitor's next thirty seconds. */
  lead: string
  stats: Stat[]
  points: string[]
  tags: string[]
}

export const JOBS: Job[] = [
  {
    id: 'c1x',
    org: 'C1X',
    role: 'Data Science Intern',
    dates: 'Dec 2026 – present',
    place: 'Remote',
    current: true,
    lead: 'Can a model trained only on synthetic tissue read a real slide from a hospital it has never seen? Almost as well as one trained on the real thing.',
    stats: [
      { value: '90.1%', label: 'accuracy on another hospital’s tissue, trained only on synthetic images' },
      { value: '91.0%', label: 'the same test, trained on real images' },
      { value: '0.507', label: 'membership-inference AUC, where 0.5 is a coin toss' },
    ],
    points: [
      'Trained a 27.7M-parameter diffusion model (PyTorch, EDM, U-Net) on PathMNIST and generated 45,000 images of nine tissue types.',
      'A classifier trained only on synthetic images scored 90.1% on tissue from a different hospital, against 91.0% with real training images. A membership-inference attack stayed near chance (AUC 0.507).',
      'Found that FID is a poor guide to usefulness: image sets with near-identical FID lost anywhere from 0.6 to 64.2 accuracy points.',
      'Designed the Azure version of the pipeline (Azure ML, Microsoft Fabric) and registered the trained model in Azure ML.',
    ],
    tags: ['PyTorch', 'EDM', 'U-Net', 'PathMNIST', 'Azure ML', 'Microsoft Fabric'],
  },
  {
    id: 'hana',
    org: 'HANA Health',
    role: 'Undergraduate Research Intern',
    dates: 'May 2026 – present',
    place: 'Remote',
    current: true,
    lead: 'The most accurate speech recogniser made the most believable mistakes. In a clinic, those are the ones nobody catches.',
    stats: [
      { value: '3×', label: 'and more: the rise in word error rate from control to impaired speakers' },
      { value: '4.67×', label: 'odds that structured memory entrenched a false fact, against a rolling summary' },
      { value: '0 of 96', label: 'runs in which an agent used the correction tool it was given' },
    ],
    points: [
      'Led a 3-person team benchmarking Whisper large-v3, wav2vec2 and Parakeet-TDT on dysarthric (TORGO) and Parkinsonian (MDVR-KCL) speech. Word error rate rose more than 3× from control to impaired speakers and climbed steeply with clinical severity.',
      'Found a WER inversion: the most accurate system produced the most fluent wrong transcripts. Designed three metrics to isolate it (a corpus-relative fluency score, a parameter-free deception index and the Fluent Misrecognition Rate), with a fluency control on correct output to rule out a tautology.',
      'Built a longitudinal benchmark of three LLM agent memory designs (flat context, lossy rolling summary, and a structured append-only notebook with ReAct retrieval) on a synthetic five-session counselling corpus with one injected fabrication. Structured memory entrenched it at 4.67× and 4.12× the odds of the rolling summary (mixed-effects odds ratios, both CIs excluding 1).',
      'Traced the structured arm’s apparent recovery to its retrieval loop failing to look, not to structure. Caught a defect in our own pre-registered scorer with an oracle arm, and showed that an agent given an explicit correction tool never invoked it in 96 runs.',
      'Architected a multi-agent clinical voice AI system (patient, specialist and observer-panel agents), auto-refining its scoring rubrics against human labels with GEPA.',
    ],
    tags: ['Whisper', 'wav2vec2', 'Parakeet-TDT', 'ReAct', 'Mixed-effects models', 'GEPA'],
  },
  {
    id: 'nit',
    org: 'National Institute of Technology, Durgapur',
    role: 'Undergraduate Research Intern',
    dates: 'May 2025 – Aug 2025',
    place: 'Durgapur, India',
    lead: 'Recognising animals the model was never shown, from a description alone.',
    stats: [
      { value: '65.5%', label: 'top-1 on AwA2, 6.0 points over the embedding baseline' },
      { value: '59.7%', label: 'top-1 on CUB, 4.0 points over the embedding baseline' },
    ],
    points: [
      'Built a PyTorch zero-shot learning framework on EfficientNet-B0 with Boltzmann-distribution refinement, benchmarked against Inception-v4 and Inception-ResNet.',
      'Reached top-1 accuracy of 65.5% on AwA2 and 59.7% on CUB, +6.0 and +4.0 points over embedding baselines. First-author paper at IEEE AESPC 2025.',
    ],
    tags: ['PyTorch', 'EfficientNet-B0', 'Zero-shot learning', 'AwA2', 'CUB'],
  },
]

export type Project = {
  id: string
  name: string
  kind: string
  stack: string
  body: string
  href: string
  linkLabel: string
}

export const PROJECTS: Project[] = [
  {
    id: 'lorebot',
    name: 'LoreBot',
    kind: 'Stateful RAG conversational agent',
    stack: 'Python · LangGraph · LangChain · FAISS · Mistral-7B · Streamlit',
    body: 'A cyclic LangGraph agent that holds state and persona across multi-turn dialogue, grounded by RAG over FAISS and MiniLM embeddings with Mistral-7B.',
    href: 'https://github.com/DAIMAXKYUREM/Lorebot',
    linkLabel: 'Code on GitHub',
  },
  {
    id: 'telegram',
    name: 'Telegram Profile Automator',
    kind: 'Face-aware cropping, on a schedule',
    stack: 'Python · YOLOv11 · OpenCV · Telethon · cron',
    body: 'A custom-trained YOLOv11n face detector for aspect-ratio-aware cropping. A Telethon backend manages MTProto sessions with rate limiting under Linux cron.',
    href: 'https://github.com/DAIMAXKYUREM/Telegram-Profile-Picture',
    linkLabel: 'Code on GitHub',
  },
  {
    id: 'last-train',
    name: 'The Last Train',
    kind: 'Procedural 3D portfolio',
    stack: 'Next.js · React Three Fiber · TypeScript · WebGL',
    body: 'A cel-shaded train carriage and four-layer parallax city generated entirely in code, with device-tier detection and a no-WebGL 2D fallback from one typed content source. It still runs from the terminus.',
    href: '/train',
    linkLabel: 'Board the train',
  },
]

export type Paper = {
  id: string
  title: string
  authors: string
  venue: string
  date: string
  status: 'Published' | 'Accepted' | 'Patent application'
  /** Plain-language version of what it says, for anyone not in the field. */
  gist: string
  href?: string
}

export const PAPERS: Paper[] = [
  {
    id: 'fluent',
    title: 'Fluent but Wrong: Deceptive ASR Errors Grow with Model Quality and Speaker Impairment',
    authors: 'S. Changder, R. C. Balabantaray, P. Sinha, S. P. Pujari, M. Grassi',
    venue: 'ACM IKDD CODS 2026, Main Track',
    date: '2026',
    status: 'Accepted',
    gist: 'Better recognisers make mistakes that read like perfect sentences, and more of them when the speaker is impaired.',
  },
  {
    id: 'forgetting',
    title: 'Only Forgetting Protects: Structured Memory Entrenches Errors in Longitudinal Clinical Summarization',
    authors: 'V. Majhi, S. Changder, R. C. Balabantaray, P. Sinha, S. P. Pujari, M. Grassi',
    venue: 'ACM IKDD CODS 2026, Main Track',
    date: '2026',
    status: 'Accepted',
    gist: 'Give an agent a tidy notebook and it will keep a false fact for good. A lossy summary lets it fade.',
  },
  {
    id: 'patent',
    title: 'A System and a Method for Quantum Multi-Measurement Image Reconstruction for Low-Light Image Enhancement and Adaptive Denoising',
    authors: 'A. Chatterjee, S. Sarkar, S. Changder, S. Changder',
    venue: 'Indian Patent Application IN202631089486 A1',
    date: 'Jul 2026',
    status: 'Patent application',
    gist: 'Reconstructing a dark photograph from several quantum measurements of it. Applicant: NIT Durgapur.',
  },
  {
    id: 'quantum',
    title: 'Low Light Image Enhancement using Improved Simple Quantum Representation',
    authors: 'A. Chatterjee, S. Sarkar, S. Changder, S. Changder',
    venue: 'Physica Scripta (IOP), 101(9)',
    date: '2026',
    status: 'Published',
    gist: 'Brightening low-light images by encoding them in a quantum representation.',
    href: 'https://iopscience.iop.org/article/10.1088/1402-4896/ae4949/meta',
  },
  {
    id: 'zeroshot',
    title: 'Boosting Zero-Shot Learning using a Combination of EfficientNet and Deep Visual-Semantic Embeddings',
    authors: 'S. Changder, D. R. Kisku',
    venue: 'IEEE AESPC 2025',
    date: '2025',
    status: 'Published',
    gist: 'A smaller, better-scaled backbone makes it easier to name things the model has never seen.',
    href: 'https://ieeexplore.ieee.org/document/11326674/',
  },
]

export const SKILLS: { name: string; items: string[] }[] = [
  {
    name: 'Languages & tooling',
    items: ['Python', 'C++', 'C', 'SQL', 'TypeScript', 'Git', 'Linux', 'Docker', 'Kubernetes', 'LaTeX'],
  },
  {
    name: 'ML & deep learning',
    items: ['PyTorch', 'TensorFlow', 'Hugging Face Transformers', 'scikit-learn', 'OpenCV', 'YOLOv11', 'EfficientNet'],
  },
  {
    name: 'Speech & LLM systems',
    items: ['Whisper', 'wav2vec2', 'Parakeet-TDT', 'ASR evaluation', 'LangGraph', 'LangChain', 'RAG', 'FAISS', 'ReAct agents', 'GEPA'],
  },
  {
    name: 'Evaluation & statistics',
    items: ['Benchmark design', 'Metric construction', 'Mixed-effects regression', 'Cohen’s κ agreement audits'],
  },
  {
    name: 'Backend & web',
    items: ['FastAPI', 'Flask', 'Streamlit', 'Next.js', 'React', 'React Three Fiber', 'WebGL', 'Telethon'],
  },
]

export type Honour = { title: string; detail: string; stamp: string; kind: 'lead' | 'award' }

export const HONOURS: Honour[] = [
  { title: 'AI/ML Lead', detail: 'Tech Society, IIIT Bhubaneswar', stamp: 'LEAD', kind: 'lead' },
  { title: 'Joint Treasurer', detail: 'IIIT Bhubaneswar, appointed Sep 2026', stamp: 'TREAS.', kind: 'lead' },
  { title: '3rd prize, HackPitch 2024', detail: 'Jadavpur University, 100+ teams', stamp: '3rd', kind: 'award' },
  { title: 'Top 25 nationally, BuzzOnEarth India Hackathon', detail: 'IIT Kanpur', stamp: 'TOP 25', kind: 'award' },
  { title: 'Finalist, D3 Hackathon', detail: 'IIIT Bhubaneswar', stamp: 'FINAL', kind: 'award' },
]

/** Third-party work on the site, and what each licence asks for. See ASSETS.md. */
export const ASSET_CREDITS: { name: string; by: string; licence: string; href: string }[] = [
  {
    name: 'Car Concept',
    by: 'Eric Chadwick, Darmstadt Graphics Group (compressed for the web, licence plate removed)',
    licence: 'CC BY 4.0',
    href: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept',
  },
  {
    name: 'AvatarSample_C',
    by: 'pixiv VRoid Project',
    licence: 'VRoid sample model terms',
    href: 'https://vroid.pixiv.help/hc/en-us/articles/4402394424089',
  },
  {
    name: 'Sky, asphalt, paving, metal, concrete, pachira and anthurium',
    by: 'Poly Haven',
    licence: 'CC0',
    href: 'https://polyhaven.com',
  },
]
