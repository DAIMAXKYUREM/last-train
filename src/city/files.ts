const PRINTS: Record<string, string> = JSON.parse(process.env.CITY_FILES ?? '{}')

/** The address of a file in public/city, fingerprinted so it can be cached for good. See next.config.ts. */
export const cityFile = (name: string) => `/city/${name}${PRINTS[name] ? `?v=${PRINTS[name]}` : ''}`
