import type { NextConfig } from 'next'
import path from 'node:path'

const nextConfig: NextConfig = {
  // Pin the workspace root. There is a stray package-lock.json further up the
  // filesystem, and without this Turbopack walks up to it and warns on every
  // build.
  turbopack: {
    root: path.resolve(__dirname),
  },
}

export default nextConfig
