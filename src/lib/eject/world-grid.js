export const N = 2048
export const NM = N - 1
export const NSHIFT = 11
export const indexOf = (x, y) => ((y & NM) << NSHIFT) | (x & NM)
export const distanceTo = (a, b) => ((a - b + N / 2) & NM) - N / 2
export const PEAK = 92
