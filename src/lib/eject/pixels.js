export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

/** one colour over another, k parts in 256 */
export function blend(bg, fg, k) {
  const r = ((bg & 255) * (256 - k) + (fg & 255) * k) >> 8
  const g = (((bg >> 8) & 255) * (256 - k) + ((fg >> 8) & 255) * k) >> 8
  const b = (((bg >> 16) & 255) * (256 - k) + ((fg >> 16) & 255) * k) >> 8
  const a = 255 - (((255 - (bg >>> 24)) * (256 - k)) >> 8)
  return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0
}
