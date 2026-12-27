@group(0) @binding(17) var hull: texture_2d<u32>;

fn hullSample(at: vec2i) -> vec2u {
  if (any(vec2u(at) >= vec2u(view.size.zw))) { return vec2u(0); }
  return textureLoad(hull, at, 0).rg;
}

fn hullPixel(xy: vec2i, limit: ptr<function, f32>) -> u32 {
  let at = xy - vec2i(view.bounds.xy);
  let pixel = hullSample(at);
  if (pixel.x != 0u) {
    let distance = bitcast<f32>(pixel.y);
    if (distance > *limit) { return 0u; }
    *limit = distance;
    return pixel.x;
  }
  let delta = array<vec2i,4>(vec2i(-1,0), vec2i(1,0), vec2i(0,-1), vec2i(0,1));
  var rim = 0u;
  for (var i = 0; i < 4; i++) {
    let other = hullSample(at + delta[i]);
    let distance = bitcast<f32>(other.y);
    if (other.x != 0u && distance < *limit) {
      rim = other.x >> 24u;
      *limit = distance;
    }
  }
  if (rim > 3u) { return (rim << 24u) | 0x00152580u; }
  let edges = array<u32,4>(0u, 0xff231208u, 0xff52e2ffu, 0xffb9f9ffu);
  return edges[rim];
}
