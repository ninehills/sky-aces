import { useLayoutEffect, useRef } from 'react'
import { aircraftIcon } from '../lib/airframes.js'

const ink = '#071427', white = '#fffad5', silver = '#cee7fa', steel = '#718db9', dark = '#415477'
const red = '#fd7050', orange = '#ed8724', gold = '#ffcd54', amber = '#ad5020'
const ice = '#9bfaff', cyan = '#44d7ee', blue = '#3882bb', green = '#7bff98', leaf = '#289565'
const tau = 2 * Math.PI

function paintBadge(context, key, type) {
  const w = 64, h = 40
  context.clearRect(0, 0, w, h)
  const box = (x, y, width, height, color) => {
    context.fillStyle = color
    context.fillRect(Math.round(x), Math.round(y), width, height)
  }
  const beam = (x, y, length, color) => {
    for (let i = 0; i < length; i++) box(x - i, y + i * 0.5, 2, 1, color)
  }
  const spark = (x, y, r, color) => {
    box(x - r, y, r * 2 + 1, 1, color)
    box(x, y - r, 1, r * 2 + 1, color)
    box(x, y, 1, 1, white)
  }
  const arc = (rx, ry, start, length, color, width) => {
    for (let i = 0; i <= 144; i++) {
      const a = start + length * i / 144
      box(32 + rx * Math.cos(a), 19 + ry * Math.sin(a), width, width, color)
    }
  }
  const jet = (scale, x, y) => {
    const image = aircraftIcon(type)
    const src = document.createElement('canvas')
    src.width = image.width
    src.height = image.height
    src.getContext('2d').putImageData(new ImageData(image.data, image.width, image.height), 0, 0)
    context.imageSmoothingEnabled = false
    context.drawImage(src, x, y, Math.round(scale * image.width), Math.round(scale * image.height))
  }
  const plus = (x, y, r, color) => {
    const thickness = Math.floor(r * 0.34)
    box(x - thickness, y - r, thickness * 2 + 1, r * 2 + 1, color)
    box(x - r, y - thickness, r * 2 + 1, thickness * 2 + 1, color)
  }
  function slug(x, y, length, fuel) {
    for (let i = -length; i < 15; i++) {
      const u = x + i, v = y - Math.floor(i / 2)
      if (i < 0) {
        if (i > -length + 5) box(u, v - 1, 1, 4, amber)
        box(u, v, 1, 2, i < -length + 5 ? orange : gold)
        if (i > -8) box(u, v, 1, 1, white)
        continue
      }
      const edge = i < 2 ? 3 : i < 10 ? 4 : i < 12 ? 3 : i < 14 ? 2 : 1
      box(u, v - edge, 1, edge * 2 + 2, ink)
      box(u, v - edge + 1, 1, edge * 2, i < 10 ? amber : fuel)
      box(u, v - edge + 1, 1, edge, i < 10 ? gold : orange)
      box(u, v - edge + 1, 1, 1, i === 2 ? amber : white)
      if (i === 2 || i === 9) box(u, v - 2, 1, 5, dark)
    }
  }
  function rocket(x, y) {
    for (let i = 0; i < 28; i++) {
      const u = x + i, v = y - Math.floor(i / 2)
      const edge = i < 22 ? 4 : Math.ceil((28 - i) * 0.57)
      const fins = i < 7 ? 10 - i : i >= 14 && i <= 17 ? 21 - i : edge
      box(u, v - fins, 1, fins * 2 + 1, ink)
      box(u, v - fins + 1, 1, fins * 2 - 1, dark)
      box(u, v - edge + 1, 1, edge * 2 - 1, i >= 20 || i === 8 ? red : steel)
      box(u, v - edge + 1, 1, edge, i >= 20 ? orange : i === 8 ? gold : silver)
      if (i < 20) box(u, v - edge + 1, 1, 1, white)
      if (i < 3) box(u, v - 1, 1, 3, dark)
    }
    beam(x - 1, y + 1, 11, red)
    beam(x - 1, y, 9, gold)
    beam(x - 2, y, 5, white)
  }

  context.clearRect(0, 0, w, h)
  if (key === 'rate') {
    slug(23, 14, 13, red)
    slug(39, 16, 24, red)
    slug(32, 29, 19, red)
    spark(46, 25, 2, gold)
  } else if (key === 'reload') {
    for (const offset of [0, Math.PI]) {
      arc(19, 15, offset + 0.25, 2.51, amber, 3)
      arc(19, 15, offset + 0.25, 2.51, gold, 2)
    }
    for (let i = 0; i < 7; i++) {
      box(10 + i, 13 + i, 10 - i, 1, gold)
      box(46 + i, 26 - i, 9 - i, 1, gold)
    }
    for (let x = 22; x <= 36; x += 7) {
      const y = 13
      box(x, y, 7, 15, ink)
      box(x + 1, y, 5, 13, orange)
      box(x + 2, y, 3, 12, gold)
      box(x + 2, y + 4, 1, 8, white)
      box(x + 2, y - 2, 3, 5, red)
      box(x + 3, y - 3, 1, 4, white)
      box(x + 1, y + 10, 5, 1, amber)
    }
  } else if (key === 'speed' || key === 'boost' || key === 'roll' || key === 'turn') {
    const hot = key === 'boost'
    if (key === 'speed' || hot) {
      for (const [x, y, n] of [[28, 13, 20], [26, 18, 23], [27, 24, 18], [39, 24, 25], [51, 22, 19]]) {
        beam(x, y, n, hot ? amber : blue)
        beam(x - 2, y, n - 9, hot ? gold : ice)
      }
    } else {
      const roll = key === 'roll'
      arc(23, roll ? 11 : 16, 0.4, 4.6, roll ? orange : blue, 3)
      arc(23, roll ? 11 : 16, 0.4, 4.6, roll ? white : cyan, 1)
    }
    jet(0.7, 8, 1)
    if (key === 'roll' || key === 'turn') {
      const roll = key === 'roll', y = roll ? 20 : 17
      const color = roll ? gold : ice
      arc(23, roll ? 11 : 16, roll ? 0 : 0.3, roll ? 2.65 : 1.35, roll ? orange : blue, 3)
      arc(23, roll ? 11 : 16, roll ? 0 : 0.3, roll ? 2.65 : 1.35, color, 1)
      for (let i = 0; i < 7; i++) box(55 - i, y - 4 + i, i * 2 + 1, 1, color)
    } else spark(46, 7, 3, hot ? gold : ice)
  } else if (key === 'stamina') {
    arc(23, 13, 0.22, tau - 0.66, '#6247a6', 3)
    arc(23, 13, 0.26, tau - 0.92, '#e1c6ff', 1)
    box(14, 11, 35, 17, ink)
    box(16, 13, 31, 13, dark)
    for (let i = 0; i < 5; i++) {
      box(17 + i * 6, 14, 5, 11, i < 3 ? '#af83ff' : cyan)
      box(17 + i * 6, 14, 5, 2, i < 3 ? '#ebdbff' : white)
    }
    plus(49, 11, 7, ink)
    plus(49, 11, 5, gold)
    spark(11, 29, 3, ice)
  } else if (key === 'life') {
    beam(18, 13, 13, blue)
    beam(26, 21, 20, cyan)
    jet(0.67, 5, 2)
    plus(48, 23, 11, ink)
    plus(48, 23, 9, leaf)
    plus(48, 21, 9, green)
    plus(48, 19, 6, '#d5ffbc')
    spark(51, 6, 3, white)
    spark(14, 31, 2, ice)
  } else if (key === 'hull') {
    for (let i = -16; i <= 16; i++) {
      const top = 2 + Math.floor(Math.abs(i) / 3), bottom = 37 - Math.floor(Math.abs(i) * 0.55) - Math.max(0, Math.abs(i) - 12)
      box(32 + i, top, 1, bottom - top + 1, ink)
      if (Math.abs(i) >= 16) continue
      box(32 + i, top + 1, 1, bottom - top - 2, i < 0 ? ice : steel)
      if (Math.abs(i) < 13) box(32 + i, top + 4, 1, bottom - top - 8, i < 0 ? blue : dark)
    }
    plus(32, 19, 9, ink)
    plus(32, 18, 8, leaf)
    plus(32, 17, 7, green)
    spark(21, 7, 3, white)
  } else if (key === 'recovery') {
    arc(15, 15, 0, tau, leaf, 2)
    plus(31, 21, 11, ink)
    plus(31, 20, 10, leaf)
    plus(31, 18, 9, green)
    plus(31, 17, 6, '#e2ffba')
    plus(15, 11, 5, green)
    plus(49, 25, 5, green)
    spark(44, 7, 3, white)
    spark(19, 33, 2, ice)
  } else if (key === 'payload' && type !== 'bomber') {
    beam(19, 15, 12, blue)
    beam(49, 23, 17, blue)
    rocket(20, 26)
    spark(46, 12, 3, white)
  } else if (key === 'payload') {
    for (let i = 0; i < 3; i++) {
      const x = 27 + i * 7
      box(x, 11 - i * 2, 5, 14, steel)
      box(x + 1, 11 - i * 2, 2, 12, white)
      spark(x + 2, 8 - i * 2, 3, gold)
    }
    box(17, 30, 35, 4, dark)
    for (let n = 0; n < 10; n++) box(24 - n / 2, 20 + n, 22 + n, 1, n < 2 ? silver : steel)
    box(27, 23, 15, 5, ink)
    box(28, 24, 8, 2, ice)
  } else {
    const seek = key === 'lock'
    if (seek) jet(0.45, 15, 7)
    for (const side of [-1, 1]) for (const end of [-1, 1]) {
      box(32 + side * 16 - (side > 0 ? 6 : 0), 18 + 14 * end, 8, 2, red)
      box(32 + side * 16, 18 + 14 * end - (end > 0 ? 6 : 0), 2, 8, red)
    }
    if (seek) {
      box(12, 18, 11, 1, gold)
      box(41, 18, 11, 1, gold)
      box(22, 18, 20, 1, red)
    } else {
      arc(12, 12, 0, tau, cyan, 2)
      arc(6, 6, 0, tau, white, 1)
      for (const n of [-17, 4]) {
        box(32 + n, 19, 14, 2, white)
        box(32, 19 + n, 2, 14, white)
      }
      box(31, 18, 4, 4, red)
    }
  }
}

export function PerkArt({ id, type }) {
  const ref = useRef(null)
  useLayoutEffect(() => paintBadge(ref.current.getContext('2d'), id, type), [id, type])
  return <canvas className="upgrade-art" width="64" height="40" ref={ref} aria-hidden="true" />
}
