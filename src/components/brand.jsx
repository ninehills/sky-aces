const strokes = [
  [
    '...##...........',
    '...##.......###.',
    '...##.....####..',
    '...##...####....',
    '...##.####......',
    '...##.##........',
    '################',
    '################',
    '...##..###......',
    '...##...###.....',
    '...##....###....',
    '...##..#..###...',
    '...#####...####.',
    '...####......###',
    '...##.........##',
  ],
  [
    '......###.......',
    '.......###......',
    '###############.',
    '###############.',
    '##..###.###..##.',
    '...###...###....',
    '.####.....####..',
    '.##.........##..',
    '..###########...',
    '..###########...',
    '......###.......',
    '......###.......',
    '......###.......',
    '###############.',
    '###############.',
  ],
  [
    '................',
    '.##############.',
    '.##############.',
    '......###.......',
    '......###.......',
    '......###.......',
    '..############..',
    '..############..',
    '......###.......',
    '......###.......',
    '......###.......',
    '......###.......',
    '......###.......',
    '################',
    '################',
  ],
  [
    '...##....###....',
    '##.##...###.....',
    '##.##.#########.',
    '##.##.##..##.##.',
    '##.##.##..##.##.',
    '#####.#########.',
    '#####.##..##.##.',
    '##....##.##..##.',
    '##....#########.',
    '#####...##..##..',
    '#####..##...##..',
    '##.##.##########',
    '##.##.##########',
    '##.##.......##..',
    '#..##.......##..',
  ],
]

const wordmark = strokes.flatMap((glyph, column) => glyph.map((row, y) => {
  const x = column * 19 + Math.floor((14 - y) / 5)
  return [...row.matchAll(/#+/g)].map(run => 'M' + (x + run.index) + ' ' + y + 'h' + run[0].length + 'v1h-' + run[0].length + 'z').join('')
})).join('')

function Wing() {
  return (
    <>
      <path fill="#07142f" d="M0 0h20v5h-2v11h-5v-2h-3v-2H8v-2H6V8H4V6H2V4H0z" />
      <path fill="#e36736" d="M2 1h16v4H6V4H4V3H2zM7 6h10v3H9V8H7zM11 10h6v4h-2v-1h-2v-1h-2z" />
      <path fill="#ffcc54" d="M2 1h16v2H4V2H2zM7 6h10v2H9V7H7zM11 10h6v2h-4v-1h-2z" />
      <path fill="#fff4bd" d="M2 1h16v1H2zM7 6h10v1H7zM11 10h6v1h-6z" />
    </>
  )
}

export function Brand() {
  return (
    <h1 className="sky-logo" aria-label="长空王牌 SKY ACES">
      <svg viewBox="0 0 118 24" shapeRendering="crispEdges" aria-hidden="true">
        <defs>
          <linearGradient id="letter-face" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#fffde9" /><stop offset="44%" stopColor="#fffde9" />
            <stop offset="44%" stopColor="#ffe478" /><stop offset="73%" stopColor="#ffe478" />
            <stop offset="73%" stopColor="#ffb33c" /><stop offset="100%" stopColor="#ffb33c" />
          </linearGradient>
          <path id="title-mark" d={wordmark} />
        </defs>
        <g transform="translate(0 4)"><Wing /></g>
        <g transform="translate(118 4) scale(-1 1)"><Wing /></g>
        <g transform="translate(21 2)">
          <use href="#title-mark" stroke="#07142f" strokeWidth="2.9" fill="#07142f" y="3" />
          <use href="#title-mark" stroke="#07142f" strokeWidth="2.9" fill="#07142f" y="1" />
          <use href="#title-mark" stroke="#07142f" strokeWidth="2.9" fill="#07142f" />
          <use href="#title-mark" fill="#91402d" y="2" />
          <use href="#title-mark" fill="#ed6c33" y="1" />
          <use href="#title-mark" fill="url(#letter-face)" />
        </g>
      </svg>
      <span><i />SKY ACES<i /></span>
    </h1>
  )
}
