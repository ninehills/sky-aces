import { NODES, ENGINES, BAYS, aft, fore, thickness, chord, KEEL, SPAN } from './layout.js'

const ink = 0, graphite = 1, casing = 2, metal = 3, slate = 4, plate = 5, ivory = 6, frost = 7
const rust = 8, stripe = 9, gold = 10, glass = 11, black = 12, bronze = 13
const lamp = 16, arc = 17, red = 18, sun = 19, white = 20, hot = 21, fire = 22, purple = 23

export const paint = [
  0x0b1426, 0x1a273c, 0x2c3b53, 0x445772, 0x647b92, 0x93a7b7, 0xd0dce0, 0xf2f5ed,
  0x802e28, 0xde4b24, 0xf6912d, 0x13628b, 0x070c17, 0x744230, 0x355fad, 0x6f828c,
  0x42eeff, 0x409bff, 0xff3527, 0xffbb35, 0xfffee3, 0xff7130, 0xffde58, 0x6275ff,
]

export function builder() {
  const points = [], triangles = [], colors = [], index = new Map()
  function vertex(p) {
    const key = p.join(',')
    if (index.has(key)) return index.get(key)
    const i = points.length / 3
    points.push(...p)
    index.set(key, i)
    return i
  }
  function face(color, ...corners) {
    const a = vertex(corners[0])
    let b = vertex(corners[1])
    for (let i = 2; i < corners.length; i++) {
      const c = vertex(corners[i])
      triangles.push(a, b, c)
      colors.push(color)
      b = c
    }
  }
  function bridge(a, b, scheme) {
    for (let i = 0; i < a.length; i++) {
      const next = (i + 1) % a.length
      face(scheme[i % scheme.length], a[i], a[next], b[next], b[i])
    }
  }
  function box(x, y, z, w, l, h, color, side) {
    const layer = dz => [[x-w,y+l,z+dz],[x+w,y+l,z+dz],[x+w,y-l,z+dz],[x-w,y-l,z+dz]]
    const top = layer(h), base = layer(-h)
    face(color, ...top)
    face(side, ...base)
    bridge(top, base, [side, Math.max(0, side - 1), side, Math.max(0, side - 1)])
  }
  function ring(x, y, z, radius, sides, upright) {
    return Array.from({ length: sides }, (_, i) => {
      const angle = (i + 0.5) * Math.PI * 2 / sides
      const t = Math.cos(angle) * radius
      return [x + Math.sin(angle) * radius, y + (upright ? 0 : t), z + (upright ? t : 0)]
    })
  }
  const finish = () => ({ vertices: new Float32Array(points), indices: new Uint16Array(triangles), colors: new Uint8Array(colors) })
  return { face, box, bridge, ring, finish }
}

function wingSection(x) {
  const z = thickness(x), front = fore(x), rear = aft(x)
  return [[x,front,1],[x,front-13,z-3],[x,chord(x)+14,z],[x,rear+14,z-1],[x,rear,3],
    [x,rear,-4],[x,rear+13,1-z],[x,chord(x)+8,-z],[x,front-9,-z+3],[x,front,-2]]
}

function airship() {
  const { face, box, bridge, ring, finish } = builder()
  for (const side of [-1,1]) {
    const beams = [0, 33, 41, 68, 82, 104, 121, 144, 150, 174, 190, 206, 211, 241, 259, 276, SPAN / 2]
    for (let i = 0; i < beams.length - 1; i++) {
      const a = beams[i] * side, b = beams[i+1] * side
      const accent = [1,7,12].includes(i)
      const top = i % 4 ? ivory : plate
      const band = accent ? stripe : top
      bridge(wingSection(a), wingSection(b), [accent ? gold : frost, band, i % 3 ? slate : plate,
        metal, graphite, metal, accent ? rust : casing, metal, accent ? stripe : slate, ink])
      for (const sign of [-1,1]) {
        const panel = (x, y) => [x, chord(x) + y, (thickness(x) + 0.3) * sign]
        const l = a + 2 * side, r = b - 2 * side
        const base = -29 + Math.abs(a) * 0.045
        face(accent ? rust : graphite, panel(l, 11), panel(r, 11), panel(r, base), panel(l, base))
        face(accent ? gold : i % 2 ? glass : casing, panel(l, 9), panel(r, 9), panel(r, base + 3), panel(l, base + 3))
        for (let t = -10; t < 10; t += 9) {
          face(metal, panel(l,t), panel(r,t), panel(r,t-1.5), panel(l,t-1.5))
        }
      }
      const tail = (x, z) => [x, aft(x) - 1, z]
      const x = a + side * 2, u = b - side * 2
      face(accent ? hot : i % 3 ? arc : metal, tail(x,1), tail(u,1), tail(u,-1), tail(x,-1))
    }
    const tip = SPAN / 2 * side
    face(metal, ...wingSection(tip))
    const fin = (x, y, z) => [side * x, y, z]
    face(slate, fin(270,-38,5), fin(293,-39,7), fin(315,-85,36), fin(300,-89,35), fin(268,-89,5))
    face(ink, fin(268,-89,5), fin(300,-89,35), fin(315,-85,36), fin(314,-85,30), fin(289,-95,-3))
    face(ivory, fin(270,-38,5), fin(315,-85,36), fin(299,-77,26), fin(267,-69,8))
    face(stripe, fin(299,-77,26), fin(315,-85,36), fin(300,-89,35), fin(287,-87,24))
    box(side*305,-86,34,6,3,2,side < 0 ? red : lamp,red)
  }
  for (const x of ENGINES) {
    const y = aft(x)
    const outer = Math.abs(x) > 200
    const r = outer ? 11 : 14
    const rim = (along, scale) => ring(x, y+along, 0, r*scale, 10, true)
    const cowl = rim(-15, 1.13)
    bridge(rim(39, 0.65), rim(11, 1.24), [ivory,plate,slate,metal,casing,metal,slate,plate,ivory,ivory])
    bridge(rim(11, 1.24), rim(4,1.24), [gold,stripe,stripe,rust,rust,rust,stripe,stripe,gold,gold])
    bridge(rim(4, 1.24), cowl, [slate,plate,metal,casing,graphite,graphite,casing,metal,slate,ivory])
    bridge(cowl, rim(-16,0.9), [ink])
    bridge(rim(-16,0.91),rim(-16,0.72),[arc,lamp,arc,arc])
    face(black,...rim(-14,0.9))
    box(x,y-20,0,3,9,3,metal,graphite)
  }
  for (const x of BAYS) {
    const y = chord(x) - 14
    box(x,y,-10,11,18,4,metal,ink)
    box(x,y,-14.5,9,16,1,graphite,black)
    for (const off of [-7,7]) box(x+off,y,-16,0.9,12,0.7,sun,sun)
  }
  const deck = (y, w, z) => [[-w*0.64,y,z],[w*0.64,y,z],[w,y,z*0.46],[w,y,-z*0.46],
    [w*0.61,y,-z],[-w*0.61,y,-z],[-w,y,-z*0.46],[-w,y,z*0.46]]
  const stations = [[KEEL,8,6],[81,37,19],[39,45,22],[5,42,25],[-34,37,19],[-67,24,12],[-79,18,9]]
  const skin = [ivory,plate,metal,graphite,casing,graphite,metal,plate]
  for (let i = 1; i < stations.length; i++) {
    bridge(deck(...stations[i-1]), deck(...stations[i]), i === 5 ? [stripe,rust,metal,ink,casing,ink,metal,rust] : skin)
  }
  face(ink, ...deck(...stations[0]))
  face(black, ...deck(...stations.at(-1)))
  for (const side of [-1,1]) {
    box(side*9, -80, 0, 6, 2, 4, arc, lamp)
    box(side*15, -13, 21, 5, 19, 4, slate, graphite)
    box(side*15, -18, 25, 4, 11, 1, graphite, ink)
    for (let i=0; i<4; i++) box(side*15,-10-i*5,26,3,1,0.6,metal,casing)
    const rudder = (x,y,z) => [side*x,y,z]
    face(plate, rudder(34, -6, 12),rudder(48,-46,48), rudder(49,-62,47),rudder(30,-51,5))
    face(metal, rudder(49,-62,47), rudder(30,-51,5),rudder(22,-51,6),rudder(46,-60,46))
    face(stripe, rudder(45,-41,42),rudder(49,-47,51),rudder(50,-64,50),rudder(46,-61,39))
    box(side*49,-57,50,1.5,5,1,red,red)
  }
  box(0, -9, -24, 14, 34, 7, graphite, metal)
  box(0, -11, -32, 10, 29, 2, glass, ink)
  box(0, -11, -34, 3, 22, 1, lamp, arc)
  box(0, 83, 15, 15, 5, 4, graphite, metal)
  for (let x = -12; x <= 12; x += 4) box(x, 86, 18, 1.3, 3, 1.4, lamp, arc)
  for (const x of NODES) {
    const z = thickness(x), y = chord(x)
    for (const side of [-1,1]) {
      const rim = (r, h) => ring(x, y, (z + h) * side, r, 8, false)
      bridge(rim(24,-4), rim(21,3), [graphite,metal])
      bridge(rim(21,3), rim(16,5), [ivory, stripe])
      face(ink, ...rim(16,5))
    }
    box(x, y-25, z+2, 9, 8, 4, graphite, ink)
    for (const side of [-1,1]) box(x + side*7, y-25, z+6, 1, 7, 1, gold, rust)
  }
  return finish()
}

function turbine() {
  const { face, ring, bridge, finish } = builder()
  for (let i=0; i<6; i++) {
    const a = Math.PI * i / 3
    const p = (x,z) => [Math.cos(a)*x - Math.sin(a)*z, 0, Math.sin(a)*x + Math.cos(a)*z]
    face(i % 2 ? metal : graphite, p(-2,2),p(2,2),p(5,19),p(0,20))
    face(ivory, p(5,19),p(0,20),p(0,23),p(5,22))
    face(stripe, p(0,23),p(5,22),p(5,25),p(0,26))
  }
  const hub = ring(0,0,0,6,8,true)
  const lid = ring(0,-6,0,4,8,true)
  bridge(hub,lid,[slate,metal])
  face(gold,...lid)
  face(white,...ring(0,-7,0,2,8,true))
  return finish()
}

function generator() {
  const { ring, face, bridge, finish } = builder()
  for (const side of [-1,1]) {
    const r = (size, z) => ring(0,0,side*z,size,8,false)
    bridge(r(15,0),r(15,6),[bronze,gold])
    bridge(r(15,6),r(10,12),[sun,hot])
    bridge(r(10,12),r(6,16),[fire,white])
    face(white,...r(6,16))
  }
  return finish()
}

function turret() {
  const { box, finish } = builder()
  box(0,0,0,5,5,3,slate,casing)
  box(0,1,2,4,4,2,ivory,metal)
  for (const x of [-2,2]) box(x,7,1,1,6,1,metal,ink)
  box(0,4,4,1,1,1,red,red)
  return finish()
}

function drone() {
  const { face, box, finish } = builder()
  for (const side of [-1,1]) {
    const v = (x,y,z) => [x*side,y,z]
    face(plate, v(0,8,0),v(2,-3,1.4),v(12,-5,0))
    face(casing, v(0,8,0),v(0,-4,-1),v(12,-5,0))
    face(stripe, v(12,-5,0),v(8,-2,0.7),v(7,0,0.5))
    face(slate, v(0,8,0),v(0,-4,2),v(2,-3,1.4))
    face(graphite,v(0,-4,-1),v(0,-4,2),v(12,-5,0))
    face(black,v(2,-3,1.4),v(6,-6,3.6),v(5,0,0.5))
  }
  box(0,-4,0,1.6,1,1,purple,arc)
  box(0,2,1.6,0.9,2,0.4,red,red)
  return finish()
}

export function carrierModels() {
  return { ship: airship(), rotor: turbine(), generator: generator(), turret: turret(), drone: drone() }
}
