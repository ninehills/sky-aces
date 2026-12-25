import { pack } from '../palette.js'

const lit = [0x7490bf, 0x9ebcdb, 0xc4daef, 0xe5f1fa, 0xfffdf3]
const sunset = [0x694671, 0x995683, 0xd57279, 0xffa56d, 0xffdf92]
const midnight = [0x182343, 0x23305b, 0x334374, 0x4a6091, 0x748ab7]
const dawn = [0x664b7a, 0x995e8b, 0xcd8293, 0xffaf93, 0xffddb9]
const rain = [0x3a506c, 0x587292, 0x7795b5, 0xabc2d3, 0xd9e7f0]
const charged = [0x283451, 0x3a5275, 0x5b6f93, 0x8199b9, 0xbac8dd]

export function cloudPalette(out, light, shade) {
  for (let i = 0; i < 10; i++) {
    const k = i % 5
    const clear = light.color(lit[k], sunset[k], midnight[k], dawn[k])
    const base = i < 5 ? rain[k] : charged[k]
    const dark = light.color(base, 0x59496b, midnight[Math.max(0, k - 2)], 0x504469)
    const t = i < 5 ? shade * 0.75 : 0.63 + shade * 0.35
    const channel = shift => ((clear >>> shift) & 255) * (1 - t) + ((dark >>> shift) & 255) * t
    out[256 + i] = pack(channel(0), channel(8), channel(16))
  }
}
