const star = 'M4 0h1v2h1v1h3v1H8v1H7v1H6v1h1v2H6V8H5V7H4v1H3v1H2V7h1V6H2V5H1V4H0V3h3V2h1z'

export function Insignia({ rank, scale = 1 }) {
  const stars = rank >= 8 ? rank - 7 : rank >= 4 ? rank - 3 : rank
  const stripes = rank >= 8 || !rank ? 0 : rank >= 4 ? 2 : 1
  return (
    <svg className="rank-badge" width={42 * scale} height={16 * scale} viewBox="0 0 42 16" shapeRendering="crispEdges" fill="currentColor" aria-hidden="true">
      {!rank && <path d="M3 5h10v1h4v2h-4V7H5zm4 4h8v2h-6zm18-3h4V5h10l-2 2h-8v1h-4zm2 3h8v2h-6zM20 4h2v2h2v4h-2v2h-2v-2h-2V6h2z" />}
      {stripes > 0 && <path d="M1 1h40v1H1z" />}
      {stripes > 1 && <path d="M1 14h40v1H1z" />}
      {Array.from({ length: stars }, (_, i) => (
        <path key={i} transform={`translate(${17 - 5 * (stars - 1) + 10 * i},4)`} d={star} />
      ))}
    </svg>
  )
}

function Wing() {
  return (
    <g className="medal-feathers">
      <path fill="#050e23" d="M0 0h43v2h7v2h7v2h6v3h7v21h-9v-2H51v-2h-8v-2h-6v-2h-6v-2h-6v-2h-4v-3h-4v-3h-6V9H8V7H5V5H2V3H0z" />
      <path fill="var(--wing-edge)" d="M3 2h40v2h7v2h7v2h6v3h7v5h-6v-2h-6v-2h-8v-2h-7V8H16V7h-6V6H7V4H5V3H3zm13 9h17v1h10v1h7v2h8v2h7v3h5v2h-6v-2h-8v-2h-8v-2h-6v-2H26v-1h-5zm13 7h12v1h7v2h8v2h8v1h4v4h-6v-2H51v-2h-8v-2h-6v-2h-5z" />
      <path fill="var(--wing)" d="M3 1h40v2h7v2h7v2h6v2h7v5h-6v-3h-7V9h-7V7h-7V5H10V4H7V3H5zm12 9h21v1h7v1h7v2h8v2h7v2h4v2h-5v-2h-8v-1h-8v-2h-6v-2H26v-1h-6zm13 7h13v1h7v2h8v2h8v2h4v2h-5v-1h-8v-2h-7v-1h-5v-2h-6v-1h-6z" />
      <path fill="#fffde5" d="M3 1h35v1H4zM16 10h16v1H17zM30 17h10v1h-8zM44 3h6v1h-6zm7 2h6v1h-6z" />
      <path fill="#477499" d="M11 6h27v1H12zM21 13h19v1H23zM37 20h6v1h-6z" />
      <path fill="var(--wing-edge)" d="M24 2h2v1h2v2h-2V4h-2zm5 0h2v1h2v2h-2V4h-2z" />
    </g>
  )
}

function Shield({ lit }) {
  return (
    <g>
      <path fill="#050e23" d="M0 0h3v2h6v2h6v2h7v2h5v24h-2v6h-3v4h-4v4h-5v4H8v3H4v3H0z"/>
      <path fill="#a95724" d="M0 3h3v2h6v2h7v2h8v22h-2v6h-3v4h-5v4H9v3H4v3H1v2H0z" />
      <path fill={lit ? '#ffe07e' : '#f7ac35'} d="M0 2h3v2h6v2h6v2h7v2h2v18h-2v6h-3v4h-5v4H9v3H4v3H1v2H0z" />
      <path fill="#ffffdd" d="M0 2h3v2H0zM3 4h6v2H3zM9 6h6v2H9zm6 2h7v2h-7zm7 2h2v13h-2z" />
      <path fill={lit ? '#274c74' : '#172845'} d="M0 6h3v2h6v2h6v2h6v16h-2v5h-3v4h-5v3H6v3H2v2H0z" />
      <path fill="#7296b6" d="M0 8h3v2h5v1H3v-1H0zm13 6h6v11h-1V15h-5zM11 37H7v1H4v2h3v-1h4z" />
    </g>
  )
}

export function PromotionCrest({ rank }) {
  return (
    <svg className="medal-art" data-general={rank >= 8} viewBox="0 0 180 57" shapeRendering="crispEdges" aria-hidden="true">
      <g transform="translate(1,12)"><Wing /></g>
      <g transform="translate(179,12) scale(-1,1)"><Wing /></g>
      <g className="medal-center">
        <g transform="translate(90,0) scale(-1,1)"><Shield lit /></g>
        <g transform="translate(90,0)"><Shield /></g>
        <path fill="#050e23" d="M88 11h4v5h2v4h12v4h-3v2h-3v2h-3v3h2v5h-4v-2h-3v-2h-4v2h-3v2h-4v-5h2v-3h-3v-2h-3v-2h-3v-4h12v-4h2z" />
        <path fill="#dc7e28" d="M89 11h2v4h2v4h2v1h10v2h-3v2h-3v2h-3v2h1v3h1v3h-2v-1h-3v-2h-2v-1h-2v1h-2v2h-3v1h-2v-3h1v-3h1v-2h-3v-2h-3v-2h-3v-2h10v-1h2v-4h2z" />
        <path fill="#ffce48" d="M89 10h2v5h2v3h1v2h10v1h-3v2h-3v2h-3v3h1v3h1v1h-2v-1h-3v-2h-4v1h-3v2h-2v-3h1v-3h1v-1h-3v-2h-3v-2h-3v-1h10v-2h1v-3h2z" />
        <path fill="#ffffbf" d="M89 10h2v14h-5v-1h-4v-1h-4v-1h-3v-1h11v-2h1v-3h2zm1 14v5h-2v1h-3v2h-2v-2h2v-2h2v-2h1v-2z" />
        <path fill="#fff2a3" d="M90 23h2v-2h3v-1h9v1h-3v1h-3v2h-8z" />
        {rank === 10 && <path fill="#fff2a3" d="M58 4h2v3h-2zM54 8h9v1h-9zm66-4h2v3h-2zm-3 4h9v1h-9z" />}
      </g>
    </svg>
  )
}
