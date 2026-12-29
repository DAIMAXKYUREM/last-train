import type { NextConfig } from 'next'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

/**
 * A fingerprint for every file the city loads. It goes into the file's address,
 * so browsers can keep each one for a year and still fetch a new version the
 * moment the file changes.
 */
const CITY = path.resolve(__dirname, 'public/city')
const prints = Object.fromEntries(readdirSync(CITY).map((f) => [f, createHash('sha256').update(readFileSync(path.join(CITY, f))).digest('hex').slice(0, 10)]))

const nextConfig: NextConfig = {
  // Pin the workspace root. There is a stray package-lock.json further up the
  // filesystem, and without this Turbopack walks up to it and warns on every
  // build.
  turbopack: {
    root: path.resolve(__dirname),
  },
  env: { CITY_FILES: JSON.stringify(prints) },
  async headers() {
    // Only addresses that carry a fingerprint, and not while developing, when files change under one.
    if (process.env.NODE_ENV !== 'production') return []
    return [
      {
        source: '/city/:file*',
        has: [{ type: 'query', key: 'v' }],
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ]
  },
}

export default nextConfig
