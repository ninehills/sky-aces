export const TAKEOFF_HEADING = 0.9
export const NSHIFT = 13
export const N = 1 << NSHIFT
export const NM = N - 1
export const indexOf = (x, y) => ((y & NM) << NSHIFT) | (x & NM)
export const distanceTo = (a, b) => ((a - b + N / 2) & NM) - N / 2
export const PEAK = 92
export const REGION_SHIFT = 3
export const REGION_N = N >> REGION_SHIFT
export const regionOf = (x, y) => ((Math.floor(y) & NM) >> REGION_SHIFT) * REGION_N + ((Math.floor(x) & NM) >> REGION_SHIFT)
export const terrains = ['mixed', 'alpine', 'ocean', 'forest', 'city', 'islands', 'canyon', 'dunes', 'valley', 'fjord']
export const [MIXED, ALPINE, OCEAN, FOREST, CITY, ISLANDS, CANYON, DUNES, VALLEY, FJORD] = terrains.map((_, i) => i)
