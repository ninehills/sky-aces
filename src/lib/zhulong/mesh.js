import { builder } from '../carrier/mesh.js'

const voidBlack = 12, ink = 0, shadow = 1, iron = 2, slate = 3, grey = 4, silver = 5, bone = 6, white = 7
const oxblood = 8, scarlet = 9, brass = 10, copper = 13, cyan = 16, blue = 17, ember = 18, amber = 19, spark = 20, glow = 21

function forge() {
  const m = builder()
  const { box, ring, bridge, face } = m
  function plate(x, y, z, w, l, h, color, side, trim) {
    const slice = (a, b, height) => {
      const cut = Math.min(a,b) * 0.47
      return [[-a+cut,b],[a-cut,b],[a,b-cut],[a,-b+cut],[a-cut,-b],[-a+cut,-b],[-a,-b+cut],[-a,b-cut]]
        .map(([dx,dy]) => [x+dx, y+dy, z+height])
    }
    const lower = slice(w, l, -h), mid = slice(w, l, h * 0.44), top = slice(w * 0.78, l * 0.79, h)
    bridge(lower, mid, [side, trim, side, ink])
    bridge(mid, top, [color, trim, color, side])
    face(color, ...top)
    face(ink, ...lower)
  }
  function shaft(x, y, z, radius, length, body, rim, core, upright) {
    const layer = (s, k) => ring(x, y + (upright ? 0 : s), z + (upright ? s : 0), radius * k, 8, !upright)
    const a = layer(0, 1), b = layer(length * 0.82, 1)
    const c = layer(length, 0.87), d = layer(length, 0.61)
    bridge(a, b, [body, shadow, body, iron])
    bridge(b, c, [rim])
    bridge(c, d, [rim, body])
    face(core, ...d)
    face(ink, ...a)
  }
  function spine(x, y, z, w, l, h, rear, offset, color) {
    const foot = [[x-w,y+l,z],[x+w,y+l,z],[x+w,y-l,z],[x-w,y-l,z]]
    const cap = foot.map(([a,b]) => [x + offset + (a-x)*0.35, y - rear + (b-y)*0.3, z+h*0.8])
    bridge(foot, cap, [color, slate, iron, shadow])
    const tip = [x+offset*1.16, y-rear*1.23, z+h]
    for (let i = 0; i < 4; i++) face(i === 0 ? bone : color, cap[i], cap[(i+1)%4], tip)
  }
  return { ...m, plate, shaft, spine, box }
}

function carapace() {
  const { box, plate, shaft, spine, finish } = forge()
  plate(0,-8,-21,27,25,17,slate,shadow,iron)
  plate(0,-6,-11,30,27,5,scarlet,oxblood,brass)
  plate(0,0,3,36,28,19,grey,iron,slate)
  plate(0,-3,19,31,24,7,silver,slate,grey)
  plate(0,3,30,18,16,12,iron,shadow,slate)
  plate(0,12,40,18,17,9,grey,iron,silver)
  for (let i = 0; i < 4; i++) {
    box(0, 22 + i*2, 19 + 5*i, 11, 4, 1.7, slate, iron)
    box(0, 26 + i*2, 19 + 5*i, 7, 1, 0.65, amber, glow)
  }
  for (const sign of [-1,1]) {
    plate(sign*35,0,12,13,22,12,grey,iron,shadow)
    plate(sign*44,-1,19,13,17,7,bone,grey,silver)
    box(sign*38,16,11,5,5,7,scarlet,oxblood)
    for (let i = 0; i < 3; i++) {
      const x = sign * (22 + i*3)
      plate(x,-24-i*3,22,8,11,11,slate,shadow,iron)
      shaft(x,-25-i*4,31-i,5,8,iron,silver,ember,true)
    }
    for (let i = 0; i < 3; i++) {
      const y = -13-i*12
      spine(sign*10, y, 25 - i*6, 5.5, 9, 23 - 2*i, 16, sign*7, i ? grey : brass)
    }
    for (let i = 0; i < 4; i++) box(sign*33, 13-i*7, -6, 2.7,2.2,4, iron, ink)
    box(sign*22,24,0,5,4,14,slate,iron)
    box(sign*22,27,3,3,2,7,scarlet,oxblood)
    box(sign*38,9,-6,6,10,11,slate,iron)
    plate(sign*41,16,-17,9,14,8,silver,slate,grey)
    for (const claw of [-1, 1]) {
      box(sign*41+claw*4,27,-17,2.5,7,3,grey,iron)
      spine(sign*41+claw*4,33,-17,2.5,4,-8,-4,-claw*2,brass)
    }
  }
  shaft(0,20,0,18.8,10,shadow,slate,voidBlack,false)
  shaft(0,28,0,13,4,iron,copper,oxblood,false)
  return finish()
}

function head() {
  const { box, plate, spine, shaft, finish } = forge()
  plate(0,0,2,18,18,10,grey,iron,slate)
  plate(0,7,11,14,15,5,bone,slate,silver)
  plate(0,20,7,12.5,14,5,silver,iron,grey)
  box(0,26,7,9,8,2,slate,shadow)
  shaft(0,13,-1,8.1,17,ink,scarlet,ember,false)
  shaft(0,29,-1,5.3,1.2,iron,amber,spark,false)
  for (const side of [-1,1]) {
    plate(side*13,7,5,6,12,5,silver,iron,grey)
    for (let k = 0; k < 3; k++) {
      box(side*(15-k*2.3), 14+k*3, 5-k*0.6, 2.8, 2, 1.15, ember, ember)
      box(side*(15-k*2.3), 15+k*3, 5.7-k*0.6, 2, 1.3, 0.66, spark, amber)
      spine(side*(11+k*2.6), -4-k*3, 6-k*4, 4.5, 7, 7-k*3, 17, side*(8+k*3), k ? grey : silver)
    }
    spine(side*10,-4,12,5,7,25,21,side*10,brass)
    spine(side*14,-10,19,3,4,13,1,side*5,brass)
    box(side*8, 30, 11, 2.4, 3, 1.9, iron, shadow)
    spine(side*10,27,5,2.7,4,-9,-1,side*1.2,bone)
    spine(side*15,8,1,3,5,-10,3,side*1.6,grey)
  }
  spine(0,0,14,4,12,12,14,0,scarlet)
  box(0,15,13,2.5,9,1,brass,oxblood)
  return finish()
}

function lowerJaw() {
  const { plate, box, spine, finish } = forge()
  plate(0,17,-7,12,16,3,slate,iron,grey)
  box(0,21,-4.4,6.4,9,0.7,glow,scarlet)
  for (const side of [-1, 1]) {
    box(side*10,13,-6,2.8,12,3,scarlet,oxblood)
    spine(side*9,24,-5,2.2,4,4,-2,side*2,bone)
    spine(side*10,15,-6,3,6,-6,11,side*4,brass)
  }
  return finish()
}

function reactor(open) {
  const { shaft, box, finish } = forge()
  shaft(0,31,0,12,4,ink,open ? cyan : slate,open ? blue : ink,false)
  shaft(0,34,0,7,2,slate,open ? spark : copper,open ? cyan : ember,false)
  for (const side of [-1,1]) {
    for (let i = 0; i < 3; i++) {
      const x = side * ((open ? 17 : 8) + (i === 1 ? 0 : 2))
      box(x,35,7-i*7, 5,3,2.7,open ? cyan : grey,open ? blue : slate)
    }
  }
  return finish()
}

function emitter() {
  const { shaft, plate, box, finish } = forge()
  plate(0,-5,0,13,16,10,grey,iron,shadow)
  plate(0,-6,6,13,13,6,scarlet,oxblood,brass)
  shaft(0,3,1,10,13,iron,grey,voidBlack,false)
  shaft(0,11,1,7.6,9,slate,silver,blue,false)
  shaft(0,19,1,4.4,2,iron,cyan,spark,false)
  for (const s of [-1,1]) box(s*10,9,1,2,11,3,silver,iron)
  return finish()
}

function foot() {
  const { plate, box, spine, finish } = forge()
  plate(0,-4,0,13,16,13,slate,iron,grey)
  plate(0,5,-8,13,11,12,grey,shadow,slate)
  plate(0,11,-4,11,9,5,scarlet,oxblood,brass)
  box(0,3,-20,8,8,8,iron,shadow)
  plate(0,8,-29,14,19,6,grey,iron,slate)
  for (let i = -1; i <= 1; i++) {
    box(i*8,22,-30,3.7,8,4,silver,slate)
    spine(i*8,28,-31,4.1,7,-3,-10,i*3,brass)
  }
  return finish()
}

function tail() {
  const { plate, spine, box, finish } = forge()
  plate(0,-10,0,15,17,11,grey,iron,slate)
  plate(0,-10,6,16,11,6,silver,slate,grey)
  spine(0,-10,10,5,10,15,13,0,brass)
  for (const side of [-1,1]) box(side*12,-4,3,3,5,5,scarlet,oxblood)
  return finish()
}

function beast() {
  const { plate, box, shaft, spine, finish } = forge()
  plate(0,-3,-2,14,18,9,slate,iron,shadow)
  plate(0,-5,5,15,13,6,scarlet,oxblood,brass)
  plate(0,14,-3,9,10,6,silver,iron,grey)
  box(0,22,-3,7,2.6,2.4,iron,ink)
  box(0,24.5,-3,5,0.7,1,amber,ember)
  for (const s of [-1,1]) {
    for (let i = 0; i < 2; i++) {
      shaft(s*8,1-i*11,6,5,8,iron,silver,ember,true)
      spine(s*10,12,0,3,6,8,5,s*5,brass)
    }
    spine(s*6,18,0,2,4,-10,-4,s*2,white)
  }
  spine(0,-15,2,6,6,9,15,0,iron)
  return finish()
}

function paw() {
  const { plate, box, finish } = forge()
  plate(0,0,0,5,6,6,grey,shadow,slate)
  box(0,0,-5,3,4,6,iron,shadow)
  box(0,3,-10,4,7,2,silver,iron)
  return finish()
}

export function dragonModels() {
  return {
    shell: carapace(), head: head(), jaw: lowerJaw(), emitter: emitter(), foot: foot(), tail: tail(),
    sealed: reactor(false), core: reactor(true), beast: beast(), paw: paw(),
  }
}
