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

fn cockpitLayer(xy: vec2i, controls: vec4f) -> vec4f {
  if (view.panel.z == 0.0) { return controls; }
  var c = panelLayer(xy, 3, view.hoop);
  c = over(c, controls);
  if (c.a >= 1.0) { return c; }
  c = over(c, panelLayer(xy, 2, view.deck));
  if (c.a >= 1.0) { return c; }
  c = over(c, panelLayer(xy, 1, view.board));
  if (c.a >= 1.0) { return c; }
  c = over(c, panelLayer(xy, 0, view.canopy));
  if (f32(xy.x) < view.panel.x || f32(xy.x) >= view.panel.y || f32(xy.y) >= view.panel.z) { return c; }
  return over(c, textureLoad(cockpit, xy, 4, 0));
}
