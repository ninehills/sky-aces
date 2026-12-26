const pearl = vec3f(255, 255, 231) / 255.0;
const gleam = vec3f(255, 249, 159) / 255.0;
const gold = vec3f(255, 219, 49) / 255.0;
const honey = vec3f(255, 176, 25) / 255.0;
const amber = vec3f(231, 109, 16) / 255.0;
const shieldScreen = array<f32, 16>(0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);

fn shieldLight(pixel: vec2i, color: vec3f) -> vec3f {
  let delta = pixel - vec2i(view.shield.xy);
  let radius = view.shield.z;
  let r2 = dot(vec2f(delta), vec2f(delta));
  if (r2 > radius * radius) { return color; }
  let n = vec2f(delta) / radius;
  let nz = sqrt(max(0.0, 1.0 - dot(n, n)));
  let edge = 1.0 - nz;
  let dither = (shieldScreen[(delta.x & 3) + (delta.y & 3) * 4] - 7.5) * 0.003;
  let light = view.shieldSun.xy;
  let key = dot(n, light);
  let side = dot(n, vec2f(light.y, -light.x));
  let reflection = key * 0.73 + nz * 0.683 - side * side * 0.36 + dither * 0.25;
  let shade = key + dither;
  var tint = select(select(amber, honey, shade > -0.45), gold, shade > 0.3);
  var alpha = 0.045 + 0.09 * max(0.0, shade) + edge * (0.18 + edge * 0.63);
  if (shade > 0.7 && nz < 0.5 + dither) {
    tint = gleam;
    alpha += 0.15;
  }
  let spot = vec2f(side + 0.39, key - 0.69);
  if (reflection > 0.945) {
    tint = select(gleam, pearl, reflection > 0.982);
    alpha += select(0.23, 0.64, reflection > 0.982) * view.shieldSun.z;
  } else if (dot(spot, spot) < 0.0037) {
    tint = pearl;
    alpha = 0.86;
  } else if (shade < -0.44 && abs(nz - 0.38 - side * 0.1) < 0.055 + dither) {
    tint = gold;
    alpha += 0.29;
  }
  if (nz < 0.21 + dither) {
    tint = select(select(honey, gold, shade > -0.65), pearl, shade > 0.27);
    alpha = 0.88 + 0.1 * key;
  }
  let ray = dot(n, view.shieldHit.xy) * 0.88 + nz * 0.475;
  let crest = max(0.0, 1.0 - abs(ray - view.shieldHit.z) * 8.0);
  let energy = view.shieldHit.w * (crest * 0.84 + max(0.0, ray - 0.68) * 2.4);
  if (energy > 0.08) {
    tint = select(gleam, pearl, energy > 0.45);
    alpha += energy;
  }
  let k = min(1.0, round((alpha + dither) * 16.0) / 16.0);
  return mix(color, tint, k * view.shield.w);
}

fn shieldGlass(pixel: vec2u, color: vec3f) -> vec3f {
  let size = view.size.xy;
  let bottom = round(size.y * 0.73);
  let y = f32(pixel.y);
  if (y >= bottom) { return color; }
  let curve = max(0.0, 1.0 - y / (size.y * 0.46));
  let span = round(size.x * (0.055 + 0.15 * curve * curve + 0.015 * view.visor.y));
  let x = min(f32(pixel.x), size.x - 1.0 - f32(pixel.x));
  if (x >= span) { return color; }
  let t = x / span;
  let shine = t > 0.43 && t < 0.57 && curve > 0.37;
  let left = f32(pixel.x) == x;
  let tint = select(select(honey, gold, left), select(gleam, pearl, left), shine);
  let glow = view.visor.x * min(1.0, (bottom - y) / (size.y * 0.24)) * (0.32 + 0.3 * view.visor.y);
  return mix(color, tint, round(glow * select(1.0 - t, 1.0, shine) * 12.0) * (20.0 / 256.0));
}
