fn foregroundColor(index: u32, layer: u32) -> vec4f {
  let pixels = u32(view.size.x) * u32(view.size.y);
  return unpack4x8unorm(picture[index + layer * pixels]);
}

@group(0) @binding(16) var cockpit: texture_2d_array<f32>;

fn panelLayer(xy: vec2i, layer: i32, shift: vec4f) -> vec4f {
  let p = xy + vec2i(shift.xy);
  let extent = vec2i(textureDimensions(cockpit));
  if (any(p < vec2i(0)) || any(p >= extent)) { return vec4f(0); }
  var c = textureLoad(cockpit, p, layer, 0);
  if (shift.z > 0.004 && p.y > 0) {
    c = mix(c, textureLoad(cockpit, p - vec2i(0, 1), layer, 0), shift.z);
  }
  if (layer == 3 || c.a == 0.0 || view.beam.w == 0.0) { return c; }
  let center = view.beam.x + (f32(xy.y) - view.panel.w) * view.beam.y;
  let d = (f32(xy.x) - center) / view.beam.z;
  if (abs(d) >= 1.0) { return c; }
  let electric = view.glass.w > 0.5;
  if (!electric && d >= -0.22 && d < 0.02) { return c; }
  var gain = view.beam.w;
  if (electric) {
    gain *= 1.0 - d * d;
  } else {
    let bayer = array<f32, 16>(0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
    let edge = view.beam.z * (1.0 - abs(d));
    if (edge < 4.0 && bayer[((xy.y & 3) << 2) + (xy.x & 3)] > edge * 4.0) { return c; }
    if (layer == 0) { gain *= 0.5; }
  }
  return vec4f(mix(c.rgb, view.glass.rgb * c.a, gain), c.a);
}

fn over(front: vec4f, back: vec4f) -> vec4f {
  return front + back * (1.0 - front.a);
}

fn scopeColor(point: vec2i) -> vec4f {
  let p = vec2f(point - (vec2i(view.scope.zw) >> vec2u(1)));
  let axis = vec2f(cos(view.scan.w), sin(view.scan.w));
  let radius = min(view.scope.z, view.scope.w) * 0.47;
  let d = length(p);
  if (d > radius + 0.5) { return unpack4x8unorm(crt[u32(point.y & 1)]); }
  let reach = max(2.0, radius - 3.0);
  let units = view.scan.x / (reach + radarFocus * max(0.0, reach - d));
  let pos = view.scan.yz + (axis * p.x + vec2f(-axis.y, axis.x) * p.y) * units;
  let m = material(terrainPoint(pos));
  let ring = min(abs(d - radius), min(abs(d - 0.66 * radius), abs(d - 0.33 * radius))) < 0.5;
  var tone = select(u32(point.y & 1), 1u, m >= 2u);
  if (m >= 4u || p.x == 0.0 || p.y == 0.0) { tone = 2u; }
  if (m >= 12u || ring) { tone = 3u; }
  if (d <= radius && d > 0.0) {
    let tau = 6.283185307;
    let delta = fract((view.origin.w * 1.6 - atan2(p.x, -p.y)) / tau) * tau;
    if (delta < 0.12) { tone = 5u; }
    else if (delta < 0.7) { tone++; }
  }
  return unpack4x8unorm(crt[tone]);
}

fn glassPane(pixel: vec2i, marks: vec4f) -> vec4f {
  let y = f32(pixel.y);
  if (view.sheen.w == 0.0 || y < view.pane.y || y >= view.pane.z) { return marks; }
  let u = (view.pane.z - y) / max(1.0, view.pane.z - view.pane.y);
  let halfWidth = floor(mix(view.sheen.x, view.pane.w, u) + 0.5);
  if (abs(f32(pixel.x) - view.pane.x) > halfWidth) { return marks; }
  let x = f32(pixel.x) - max(0.0, view.pane.x - halfWidth);
  let drift = (y - view.pane.y) * 0.12;
  let lit = x > view.sheen.y + floor(drift) && x < view.sheen.z + ceil(drift);
  let k = floor(select(10.0, 30.0, lit) * view.sheen.w / 256.0) / 256.0;
  return over(marks, vec4f(vec3f(170, 226, 255) / 255.0, 1.0) * k);
}

fn cockpitLayer(xy: vec2i, controls: vec4f) -> vec4f {
  if (view.panel.z == 0.0) { return controls; }
  var c = panelLayer(xy, 3, view.hoop);
  c = over(c, controls);
  if (c.a >= 1.0) { return c; }
  c = over(c, panelLayer(xy, 2, view.deck));
  if (c.a >= 1.0) { return c; }
  let p = xy - vec2i(view.scope.xy);
  if (all(p >= vec2i(0)) && all(p < vec2i(view.scope.zw))) { return over(c, scopeColor(p)); }
  c = over(c, panelLayer(xy, 1, view.board));
  if (c.a >= 1.0) { return c; }
  c = over(c, panelLayer(xy, 0, view.canopy));
  if (f32(xy.x) < view.panel.x || f32(xy.x) >= view.panel.y || f32(xy.y) >= view.panel.z) { return c; }
  let at = u32(xy.x) + u32(xy.y) * u32(view.size.x);
  return over(c, glassPane(xy, foregroundColor(at, 1u)));
}
