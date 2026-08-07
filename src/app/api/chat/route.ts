import { NextResponse } from 'next/server'
import {
  MAX_CHARS_PER_MESSAGE,
  MAX_MESSAGES,
  MAX_OUTPUT_TOKENS,
  systemPrompt,
} from '@/lib/agent'

/**
 * Proxy for the carriage agent.
 *
 * The whole reason this exists: the API key must never reach the browser.
 * Anything shipped to the client is readable in devtools, and a key on a public
 * portfolio gets scraped and billed within days.
 *
 * Gemini rather than Grok — Google runs a genuine indefinite free tier with no
 * card, where xAI offers credits tied to a data-sharing programme. Flash-Lite
 * has the highest free daily request cap of the Gemini models.
 *
 * Set GEMINI_API_KEY in .env.local for development, and in the Vercel project's
 * environment variables for production.
 */

/**
 * Flash-Lite: fastest and cheapest of the current family, which is what a
 * public endpoint on a free tier wants. Override with GEMINI_MODEL to try
 * gemini-3.6-flash if replies feel thin.
 *
 * Model ids do expire — 2.5-flash-lite was retired for new keys and returns a
 * 404 with a note to upgrade. If the agent starts 502ing out of nowhere, check
 * the server log for that message before assuming the key is wrong.
 */
const MODEL = process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite'
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`

/**
 * Coarse per-IP throttle.
 *
 * In-memory, so on serverless it only holds within a warm instance — it stops
 * one person hammering the endpoint, not a distributed effort. If this ever
 * gets real traffic, move it to Upstash or Vercel KV. Something imperfect is
 * still worth having in front of a metered API on a public URL.
 */
const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 12
const hits = new Map<string, number[]>()

function rateLimited(ip: string): boolean {
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS)
  recent.push(now)
  hits.set(ip, recent)

  // Keep the map from growing without bound across a long-lived instance.
  if (hits.size > 500) {
    for (const [k, v] of hits) if (v.every((t) => now - t > WINDOW_MS)) hits.delete(k)
  }
  return recent.length > MAX_PER_WINDOW
}

type Turn = { role: 'user' | 'model'; text: string }

export async function POST(req: Request) {
  const key = process.env.GEMINI_API_KEY
  if (!key) {
    return NextResponse.json(
      { error: 'The agent is not configured. Set GEMINI_API_KEY.' },
      { status: 503 },
    )
  }

  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    req.headers.get('x-real-ip') ??
    'unknown'

  if (rateLimited(ip)) {
    return NextResponse.json({ error: 'Slow down a moment.' }, { status: 429 })
  }

  let turns: Turn[]
  try {
    const body = await req.json()
    turns = Array.isArray(body?.messages) ? body.messages : []
  } catch {
    return NextResponse.json({ error: 'Bad request.' }, { status: 400 })
  }

  const clean = turns
    .filter((t) => (t?.role === 'user' || t?.role === 'model') && typeof t.text === 'string')
    .slice(-MAX_MESSAGES)
    .map((t) => ({ role: t.role, parts: [{ text: t.text.slice(0, MAX_CHARS_PER_MESSAGE) }] }))

  if (clean.length === 0 || clean[clean.length - 1].role !== 'user') {
    return NextResponse.json({ error: 'Nothing to reply to.' }, { status: 400 })
  }

  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt() }] },
        contents: clean,
        generationConfig: {
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          temperature: 0.85,
          topP: 0.95,
        },
      }),
      // Fail fast rather than leaving someone staring at a thinking indicator.
      signal: AbortSignal.timeout(20_000),
    })

    if (!res.ok) {
      // Deliberately not forwarding the upstream body — it can echo the key
      // back in some error shapes.
      console.error('gemini error', res.status, await res.text().catch(() => ''))
      return NextResponse.json(
        { error: res.status === 429 ? 'Out of free quota for now.' : 'The line went quiet.' },
        { status: res.status === 429 ? 429 : 502 },
      )
    }

    const data = await res.json()
    const text: string =
      data?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p.text ?? '')
        .join('')
        .trim() ?? ''

    if (!text) {
      const reason = data?.candidates?.[0]?.finishReason
      return NextResponse.json(
        { error: reason === 'SAFETY' ? 'Let us talk about something else.' : 'No reply came back.' },
        { status: 502 },
      )
    }

    return NextResponse.json({ text })
  } catch (err) {
    console.error('chat route failed', err)
    return NextResponse.json({ error: 'The line went quiet.' }, { status: 502 })
  }
}
