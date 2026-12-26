struct Billow {
  center: vec3f,
  radius: f32,
  height: f32,
  density: f32,
  storm: f32,
  skirt: f32,
}

@group(0) @binding(1) var<storage, read> billows: array<Billow>;
@group(0) @binding(2) var<storage, read> tiles: array<vec2u>;
@group(0) @binding(3) var<storage, read_write> front: array<atomic<u32>>;
@group(0) @binding(4) var wake: texture_2d<u32>;

fn fleck(cell: vec2i) -> f32 {
  let a = bitcast<u32>(cell.x * 5731 + cell.y * 4013);
  let b = (a ^ (a >> 13u)) * 0x5bd1e995u;
  return f32(((b ^ (b >> 15u)) * 0x2c1b3c6du) >> 24u) / 255.0 - 0.5;
}

fn gap(cell: vec2i) -> f32 {
  return f32(textureLoad(wake, cell & vec2i(255), 0).r);
}

fn wakeCut(uv: vec2f) -> f32 {
  let i = vec2i(floor(uv));
  let k = fract(uv);
  return mix(mix(gap(i), gap(i + vec2i(1, 0)), k.x),
    mix(gap(i + vec2i(0, 1)), gap(i + vec2i(1, 1)), k.x), k.y);
}

fn rainShaft(pixel: vec2i, bank: Billow, side: f32, up: f32, q: f32) {
  let ray = vec2f(side * q, 1.0);
  let origin = vec2f(side - bank.center.x, -bank.center.y);
  let a = dot(ray, ray);
  let middle = -dot(origin, ray) / a;
  let nearest = origin + ray * middle;
  let edge = 1.0 - dot(nearest, nearest) / (bank.radius * bank.radius);
  if (edge <= 0.0) { return; }
  let reach = bank.radius * sqrt(edge / a);
  let slope = up * q - view.lens.z;
  let bottom = bank.center.z - up;
  let rise = select(slope, 0.00001, abs(slope) < 0.00001);
  let lo = bottom / rise;
  let hi = (bottom + bank.height) / rise;
  let clip = select(-18.0 - 46.0 * view.flight.y, up - 21.0, q < 0.00001);
  let first = max(max(clip, middle - reach), min(lo, hi));
  let last = min(middle + reach, max(lo, hi));
  if (last <= first) { return; }
  let across = side * (1.0 + q * bank.center.y) - bank.center.x;
  let height = up + slope * bank.center.y - bank.center.z;
  let wind = dot(view.wind.xy, vec2f(view.rotation.x, -view.rotation.y));
  let offset = across + height * wind * 0.003;
  let streak = fleck(vec2i(i32(floor(offset / 3.5)), 2)) + fleck(vec2i(floor(vec2f(offset / 1.7, (height + view.origin.w * 54.0) / 31.0)))) * 0.5;
  let shade = 0.86 + 0.22 * streak;
  let alpha = bank.density * bank.storm * view.skyLayer.z * edge * shade;
  let depth = u32(clamp(60000.0 - first * 8.0, 1.0, 65535.0)) << 16u;
  let span = u32(clamp(round(last - first), 1.0, 255.0)) << 8u;
  let strength = u32(round(255.0 * saturate(alpha)));
  if (strength == 0u) { return; }
  atomicMax(&front[u32(view.size.z * view.size.w) + rasterIndex(pixel)], depth | span | strength);
}

@compute @workgroup_size(16, 16)
fn pixelClouds(@builtin(workgroup_id) job: vec3u, @builtin(local_invocation_id) thread: vec3u) {
  let tile = job.x + job.y * 65535u;
  if (tile >= u32(view.storm.w)) { return; }
  let task = tiles[tile];
  let pixel = vec2i(thread.xy + vec2u(task.y & 65535u, task.y >> 16u));
  if (any(pixel >= vec2i(view.bounds.xy + view.size.zw))) { return; }
  let bank = billows[task.x];
  let q = view.lens.y;
  let r = bank.radius;
  let side = (f32(pixel.x) - view.bounds.z) / view.lens.x;
  let up = (view.bounds.w - f32(pixel.y)) / view.lens.x;
  if (bank.skirt < 0.0) { rainShaft(pixel, bank, side, up, q); return; }
  let factor = r / bank.height;
  let origin = vec3f(side - bank.center.x, -bank.center.y, (up - bank.center.z) * factor);
  let delta = vec3f(side * q, 1.0, (up * q - view.lens.z) * factor);
  let a = dot(delta, delta);
  let b = dot(origin, delta);
  let length2 = dot(origin, origin);
  if (b * b < a * (length2 - r * r * 1.16)) { return; }
  let face = vec2f(side * (1.0 + q * bank.center.y) - bank.center.x, up * (1.0 + q * bank.center.y) - bank.center.z - view.lens.z * bank.center.y);
  let big = fleck(vec2i(floor(face / vec2f(8.0, 4.0))));
  let small = fleck(vec2i(floor(face / vec2f(3.0, 1.6))));
  let grit = fleck(vec2i(floor(face / vec2f(1.6, 0.8))));
  let broken = big * 0.16 + small * 0.095 + grit * 0.055;
  let disc = b * b - a * (length2 - r * r * (1.0 + broken));
  if (disc <= 0.0) { return; }
  let root = sqrt(disc);
  let clip = select(-18.0 - 46.0 * view.flight.y, up - 21.0, q < 0.00001);
  var first = max(clip, (-b - root) / a);
  var last = (-b + root) / a;
  let floor = (-r * bank.skirt - origin.z) / select(delta.z, 0.00001, abs(delta.z) < 0.00001);
  if (delta.z > 0.0) { first = max(first, floor); }
  else { last = min(last, floor); }
  if (last <= first) { return; }
  let normal = (origin + delta * first) / r;
  let h = normal.z;
  let sun = -view.direction.xy;
  let n = view.rotation.xy;
  let lit = normal.x * dot(sun, vec2f(n.x, -n.y)) - normal.y * dot(sun, n.yx);
  let light = h + 0.39 * lit + broken * 1.32;
  let rim = light > 0.87 || (h > 0.62 && root < 0.23 * r);
  var tone = select(2u, 3u, light > 0.48);
  if (h < 0.08 || light < 0.11) { tone = 1u; }
  if (h < 0.01) { tone = 0u; }
  if (rim || (h > 0.22 && root < 0.29 * r && big > -0.1)) { tone = 4u; }
  if (h < 0.18 && small > 0.2 && big < -0.05) { tone = 2u; }
  if (h > 0.25 && small > 0.31 && big > 0.08) { tone = min(4u, tone + 1u); }
  if (bank.skirt == 0.0 && h < 0.36) { tone = min(tone, 1u); }
  var opacity = bank.density * (1.0 - 0.3 * view.layer.x);
  if (view.wind.z > 0.0 && first < 360.0) {
    let xy = view.origin.xy + vec2f(n.x, -n.y) * side * (1.0 + first * q) - n.yx * first;
    let channel = wakeCut((xy - view.drift.xy) * 0.125 + vec2f(small, grit) * 0.34);
    opacity *= 1.0 - channel / 255.0 * smoothstep(0.0, 24.0, first - clip);
  }
  let key = u32(clamp(60000.0 - first * 8.0, 1.0, 65535.0)) << 16u;
  let color = tone + select(0u, 5u, bank.storm > 0.44);
  let packed = key | (u32(round(opacity * 255.0)) << 8u) | color;
  atomicMax(&front[rasterIndex(pixel)], packed);
}
