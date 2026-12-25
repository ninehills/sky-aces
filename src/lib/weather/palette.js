import { pack } from '../palette.js'

const lit = [0x7490bf, 0x9ebcdb, 0xc4daef, 0xe5f1fa, 0xfffdf3]
const sunset = [0x694671, 0x995683, 0xd57279, 0xffa56d, 0xffdf92]
const midnight = [0x182343, 0x23305b, 0x334374, 0x4a6091, 0x748ab7]
const dawn = [0x664b7a, 0x995e8b, 0xcd8293, 0xffaf93, 0xffddb9]
const rain = [0x33445e, 0x495e79, 0x687e97, 0x92a6b5, 0xb7c6d0]
const charged = [0x222d43, 0x334660, 0x50637e, 0x71859c, 0xa5b6c9]
const twilight = [0x2f2e49, 0x44415c, 0x605975, 0x8d7e8b, 0xb7a3a1]
const stormNight = [0x0d1425, 0x151f35, 0x202d49, 0x334468, 0x505f84]

export function cloudPalette(out, light, shade) {
  for (let i = 0; i < 10; i++) {
    const k = i % 5
    const clear = light.color(lit[k], sunset[k], midnight[k], dawn[k])
    if (i < 5) out[266 + k] = clear
    const base = i < 5 ? rain[k] : charged[k]
    const edge = i < 5 ? k : Math.max(0, k - 1)
    const dark = light.color(base, twilight[edge], stormNight[edge])
    const t = i < 5 ? shade * 0.96 : 0.68 + shade * 0.32
    const channel = shift => ((clear >>> shift) & 255) * (1 - t) + ((dark >>> shift) & 255) * t
    out[256 + i] = pack(channel(0), channel(8), channel(16))
  }
}
