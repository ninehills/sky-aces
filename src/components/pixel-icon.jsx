const controls = {
  dice: '7e 81 a5 81 99 a5 81 7e',
  'sky-clear': '18 81 3c 7e 7e 3c 81 18',
  'sky-moon': '1c 38 70 70 71 7e 3c 00',
  'sky-cloudy': '40 a2 5c 3e 7f ff 7e 00',
  'sky-overcast': '00 38 7c fe ff 7e 00 3c',
  'sky-fog': '00 7e 00 f3 00 cf 00 7e',
  'sky-rain': '18 3c 7e ff 00 24 48 90',
  'sky-cells': '0c 3c 7e ff 3c 04 38 10',
  'sky-thunder': '18 3c 7e ff 30 3c 18 10',
  radio: '00 42 99 a5 a5 99 42 00',
  map: '0c 73 a5 bd a5 b9 c6 30',
  heading: '18 18 3c 3c 7e 66 c3 00',
  clock: '3c 52 91 91 8d 81 42 3c',
  pause: '00 66 66 66 66 66 66 00',
  full: 'e7 e7 c3 00 00 c3 e7 e7',
  window: '00 24 e7 e7 00 e7 e7 24',
  sound: '08 19 3a fb fb 3a 19 08',
  mute: '08 18 3a fd fd 3a 18 08',
  home: '18 3c 7e ff c3 db db db',
  left: '02 06 0e 1e 1e 0e 06 02',
  right: '40 60 70 78 78 70 60 40',
  target: '66 81 99 24 24 99 81 66',
  fire: '08 18 1c 5e 7e e7 e7 7e',
  sealed: '3c 66 66 ff e7 e7 ff 7e',
  trophy: '7e db db 7e 3c 18 18 7e',
  medal: '42 66 3c 18 3c 66 66 3c',
  restart: '0e 31 40 dc f8 60 01 3e',
  panel: '00 24 ff 24 00 48 ff 48',
  down: '00 00 c3 66 3c 18 00 00',
  check: '00 01 03 86 cc 78 30 00',
  search: '3c 42 81 81 81 42 3e 03',
  remix: '00 7f 03 07 0e 5c 78 70',
  help: '7e c3 c3 06 1c 00 18 18',
  training: '00 18 3c 7e ff 18 3c 24',
  close: '00 c3 66 3c 3c 66 c3 00',
  play: '40 60 70 78 7c 78 70 60',
  hull: '00 66 ff ff ff 7e 3c 18',
  kills: '18 7e db 99 99 db 7e 18',
  gun: '00 00 03 3f 7e f0 c0 00',
  view: '00 3c 66 db db 66 3c 00',
  stamina: '3fc 402 8b1 9b1 bb1 bb1 bb1 bb1 b81 801 402 3fc',
  loop: '3c 66 c3 03 6b 7e 78 60',
  boost: '00 88 cc 66 33 66 cc 88',
  key: '00 fe 82 aa 82 ba 82 fe',
}

const rewards = {
  super: '060 0f0 198 999 d9b fff 7fe 7fe 3fc 000 3fc 3fc',
  repair: '000 0f0 0f0 0f0 7fe 7fe 7fe 7fe 0f0 0f0 0f0 000',
  supply: '000 1f8 108 7fe c03 c03 fff c63 c03 c03 7fe 000',
  salvo: '060 0f0 0f0 6f6 fff f6f f6f 606 666 060 606 000',
  shock: '7de 818 838 878 0f0 1fc 038 071 063 6c6 38c 198',
  shield: '060 1f8 7fe 606 606 606 606 30c 30c 198 0f0 060',
  immune: '060 1f8 7fe 606 616 636 766 3cc 38c 198 0f0 060',
  regen: '0fc 386 603 60b c3f c00 003 fc3 d86 c06 61c 3f0',
  armor: '000 fff fff 606 30c 198 0f0 c60 600 30c 198 0f0',
  rapid: '03c 078 078 0f0 1e0 3fe 7fc 078 0f0 0e0 1c0 180',
  power: '060 0f0 1f8 198 198 198 1f8 000 1f8 000 198 108',
  spread: '060 0f0 1f8 060 867 c63 e67 f6f 666 360 06c 060',
  precision: '060 0f0 368 666 402 c63 c63 402 666 16c 0f0 060',
  rounds: '000 000 000 39c 7fe e67 e67 7fe 39c 000 000 000',
  bomb: '0f0 1f8 1f8 1f8 1f8 1f8 0f0 060 060 168 1f8 198',
  dragon: '801 c03 66e 77c 3fc fff 7fe 3fc 18c 1fc 0a8 070',
  missiles: '00f 01f 03f 07b 0ff 3fe 7fc 078 0f8 1c8 380 700',
  reload: '1fe 306 600 c30 c30 cf0 c00 607 30f 1ff 007 003',
  lock: 'f0f c03 c03 060 0f0 1f8 1f8 0f0 060 c03 c03 f0f',
  jam: '801 c03 626 334 198 0f0 0f0 198 2cc 466 803 001',
  speed: '000 888 ccc 666 333 199 333 666 ccc 888 000 000',
  afterburn: '008 01c 038 06c 0e6 1f2 3b3 713 e36 67c 3c8 180',
  agility: '0f8 39c 306 603 600 f80 f83 f06 60c 018 030 060',
  'ally-fighter': '060 060 060 0f0 1f8 3fc 7fe fff 060 0f0 1f8 108',
  'ally-interceptor': '060 060 060 0f0 0f0 1f8 3fc 7fe 666 0f0 198 198',
  'ally-bomber': '060 060 060 666 fff fff 666 060 060 0f0 1f8 060',
  life: '104 10e 104 100 380 7c0 fe0 ff0 540 100 380 280',
  carrier: '000 000 060 168 3fc 7fe fff fff 5fa 264 060 000',
  drone: '000 000 060 0f0 1f8 3fc 7fe f9f e07 402 000 000',
  jet: '060 060 060 0f0 1f8 3fc 7fe fff 666 060 1f8 108',
}

function glyph(rows) {
  const grid = rows.split(' ')
  const size = grid.length
  const bits = grid.map(row => parseInt(row, 16))
  const paths = ['', '']
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const mask = 1 << (size - x - 1)
      if (!(bits[y] & mask)) continue
      const shine = size === 12 && !(bits[y - 1] & mask)
      paths[Number(shine)] += `M${x} ${y}h1v1h-1z`
    }
  }
  return { size, paths }
}

const icons = Object.fromEntries(Object.entries({ ...controls, ...rewards }).map(([id, rows]) => [id, glyph(rows)]))

export function PixelIcon({ name, scale = 2, className }) {
  const { size, paths } = icons[name]
  return (
    <svg
      className={className}
      width={size * scale}
      height={size * scale}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d={paths[0]} />
      {paths[1] && <path d={paths[1]} fill="#f2fcff" />}
    </svg>
  )
}
