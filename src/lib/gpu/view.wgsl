const unitShift = 26u;

struct Shadow {
  center: vec2f, across: vec2f,
  forward: vec2f, size: vec2f,
  pivot: f32, row: f32, pad: vec2f,
}
struct View {
  size: vec4f,
  bounds: vec4f,
  lens: vec4f,
  origin: vec4f,
  rotation: vec4f,
  sheet: vec4f,
  sky: vec4f,
  sun: vec4f,
  light: vec4f,
  direction: vec4f,
  drift: vec4f,
  finish: vec4f,
  fx: vec4f,
  smoke: vec4f,
  panel: vec4f,
  motion: vec4f,
  shadow: array<Shadow, 3>,
  layer: vec4f,
  weather: vec4f,
  wind: vec4f,
  flight: vec4f,
  storm: vec4f,
  lightning: vec4f,
  canopy: vec4f,
  board: vec4f,
  deck: vec4f,
  hoop: vec4f,
  beam: vec4f,
  glass: vec4f,
  mapOffset: vec4f,
  skyLayer: vec4f,
  shield: vec4f,
  shieldSun: vec4f,
  shieldHit: vec4f,
  visor: vec4f,
  scope: vec4f,
  scan: vec4f,
  pane: vec4f,
  sheen: vec4f,
  carrier: vec4f,
  coating: vec4f,
  sector: vec4f,
  groundCount: vec4f,
  footprints: array<vec4f, 12>,
}
@group(0) @binding(0) var<uniform> view: View;

fn unroll(xy: vec2u) -> vec2i {
  if (view.sheet.x == 0.0) { return vec2i(xy); }
  let r = view.rotation.zw;
  let delta = vec2f(xy) - vec2f(floor(view.size.x * 0.5), view.sheet.y);
  return vec2i(floor(view.sheet.x + 0.5 + r * delta.x + vec2f(-r.y, r.x) * delta.y));
}
fn rasterIndex(xy: vec2i) -> u32 {
  let local = xy - vec2i(view.bounds.xy);
  return u32(local.y) * u32(view.size.z) + u32(local.x);
}
