function Feather() {
  return (
    <g>
      <path fill="#091426" d="M0 7h27v3h9v19H24v-2h-6v-4h-6v-4H7v-4H4v-4H0z" />
      <path fill="#4987ac" d="M4 11h25v4h-5v2h9v5h-6v2h6v3h-9v-3h-5v-4h-6v-4H8v-2H4z" />
      <path fill="#8fd6df" d="M2 9h25v3H5v-1H2zm8 6h19v3H14v-2h-4zm7 5h13v2H19v-1h-2zm7 4h9v1h-9z" />
      <path fill="#e2feff" d="M2 9h23v1H2zm8 6h16v1H10zm7 5h10v1H17z" />
    </g>
  )
}

export function ScoreEmblem() {
  return (
    <svg className="score-emblem" aria-hidden="true" viewBox="0 0 90 38" shapeRendering="crispEdges">
      <Feather />
      <g transform="translate(90 0) scale(-1 1)"><Feather /></g>
      <path fill="#071123" d="M32 1h26v3h6v11h-2v3h-3v2h-5v3h-4v6h4v2h3v6H33v-6h3v-2h4v-6h-4v-3h-5v-2h-3v-3h-2V4h6z" />
      <path fill="#d67525" d="M28 6h34v9h-2v2h-3v2h-4v2h-4v2h-2v7h5v3h3v2H35v-3h3v-2h5v-7h-3v-2h-3v-2h-4v-2h-3v-2h-2z" />
      <path fill="#ffd259" d="M28 5h34v7h-2v3h-2v2h-6v2h-2v2H40v-2h-2v-2h-6v-2h-2v-3h-2zM43 22h2v8h-2zm-5 8h13v2H38zm-3 3h20v1H35z" />
      <path fill="#321f27" d="M31 8h3v6h-2v-2h-1zm25 0h3v4h-1v2h-2z" />
      <path fill="#aa4a21" d="M34 3h22v3h-1v11h-2v2h-3v2h-4v-3H36v-2h-1V6h-1z" />
      <path fill="#ed8d28" d="M36 5h17v9h-1v3h-3v2h-8v-2h-3v-3h-2z" />
      <path fill="#ffd859" d="M35 5h15v9h-1v3H39v-2h-2v-3h-2z" />
      <path fill="#fffcbb" d="M34 3h22v2H34zm3 3h2v7h-2zm2 8h2v2h-2zm-11-9h4v1h-4zm10 25h7v1h-7zm-3 3h8v1h-8z" />
      <path fill="#9a4725" d="M44 7h2v3h3v2h-2v2h1v2h-2v-1h-2v1h-2v-2h1v-2h-2v-2h3z" />
      <path className="cup-shine" fill="#fff" d="M31 1h1v3h3v1h-3v3h-1V5h-3V4h3zm26 22h2v2h2v1h-2v2h-2v-2h-2v-1h2z" />
    </svg>
  )
}
