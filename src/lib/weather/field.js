export const SIDE = 2048
export const GRID = 256
export const COUNT = 25

export function generateClouds(seed) {
  let state = (seed * 7919 + 367) | 0
  const field = new Float32Array(COUNT * 8)
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0
    return (state >>> 0) / 4294967296
  }
  for (let i = 0; i < COUNT; i++) {
    const x = (i % 5 + 0.24 + random() * 0.52) * SIDE / 5
    const y = (Math.floor(i / 5) + 0.23 + random() * 0.54) * SIDE / 5
    const radius = 62 + 46 * random()
    const floor = 59 + random() * 35 + (i % 4 === 1 ? 80 : 0)
    const height = 42 + 38 * random()
    const rank = ((i * 17 + 7) % COUNT) / COUNT
    field.set([x, y, floor, radius, height, rank, random() * Math.PI, random()], i * 8)
  }
  return field
}
