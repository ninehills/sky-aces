@group(0) @binding(4) var shadeMap: texture_2d<u32>;
@group(0) @binding(15) var<storage, read> banks: array<u32>;

fn cloudCover(pos: vec2f, z: f32) -> f32 {
  let uv = (pos - view.drift.xy - view.direction.xy * (128.0 - z)) * 0.125;
  let mass = textureLoad(shadeMap, vec2i(round(uv)) & vec2i(255), 0).rg;
  return select(0.0, f32(mass.x) / 255.0, f32(mass.y) * 2.0 > z);
}

fn gradeSurface(color: vec3f, pos: vec3f, distance: f32) -> vec3f {
  let cover = cloudCover(pos.xy, pos.z);
  let wet = view.weather.z;
  let dim = view.weather.x;
  let shade = floor(cover * 5.0 + 0.5) * 0.2 * (1.0 - 0.66 * dim);
  var light = view.wind.w * 0.17;
  var c = color * (vec3f(1) - vec3f(0.32, 0.265, 0.16) * shade - vec3f(0.38, 0.31, 0.19) * dim);
  if (wet > 0.004 && distance < 1100.0) {
    let uv = vec2i(floor(pos.xy));
    let materialId = material(terrainPoint(pos.xy));
    let wave = i32(view.origin.w * 7.0);
    let ripple = detail((uv.x + wave) >> 1, uv.y + wave);
    let water = materialId < 4u;
    if (water) {
      let crest = step(231.0, ripple) * step(130.0, detail(uv.x >> 3, uv.y + wave));
      c = mix(c, vec3f(0.61, 0.78, 0.84) * (1.0 - 0.65 * view.light.x), crest * wet * 0.48);
    } else {
      let puddle = step(151.0, detail(uv.x >> 3, uv.y >> 2)) * (0.43 + ripple * 0.0015);
      let gloss = select(0.18, 0.63, materialId >= 24u && materialId <= 43u);
      c = mix(c * (1.0 - wet * 0.16), paint(273u), gloss * puddle * wet * 0.7);
    }
  }
  if (view.wind.w > 0.0) {
    let offset = pos.xy - view.storm.xy;
    let falloff = 1.0 / (1.0 + dot(offset, offset) * 0.000099);
    light += view.wind.w * falloff * (1.28 + wet * 0.54);
  }
  return c + light * vec3f(0.38, 0.48, 0.67) * (0.72 + 0.28 * cover);
}

struct Atmosphere {
  pixel: vec2f,
  near: f32,
  damp: f32,
  overcast: vec3f,
  haze: vec3f,
  cloud: vec3f,
  depth: f32,
  opacity: f32,
  vapor: vec3f,
  glow: f32,
}

fn vaporDensity(coord: vec2f) -> f32 {
  let cell = vec2i(floor(coord + view.motion.xy)) & vec2i(255);
  return f32(textureLoad(noise, cell + vec2i(0, 256), 0).r);
}

fn vaporLight(pixel: vec2i, haze: vec3f, glow: f32) -> vec3f {
  let middle = mix(paint(258u), paint(263u), view.layer.w * 0.73);
  var vapor = mix(middle, haze, 0.3) + glow * vec3f(0.42, 0.54, 0.8);
  if (view.layer.y > 0.0) {
    let uv = (vec2f(pixel) - view.bounds.zw) * (130.0 / view.size.y);
    let first = 1.6 - view.motion.z;
    let second = first + select(0.5, -0.5, view.motion.z < 0.5);
    let v = mix(vaporDensity(uv * second), vaporDensity(uv * first), view.motion.w);
    let tone = round((v - 126.0 - uv.y * 0.5) * 0.046);
    vapor += vec3f(0.022, 0.024, 0.026) * tone * view.layer.y;
  }
  return vapor;
}

fn sampleAir(pixel: vec2i) -> Atmosphere {
  let point = vec2f((f32(pixel.x) - view.bounds.z), view.bounds.w - f32(pixel.y)) / view.lens.x;
  let near = select(-18.0 - 46.0 * view.flight.y, point.y - 21.0, view.lens.y < 0.00001);
  let shade = view.weather.x;
  let damp = saturate((325.0 - view.origin.z) / 220.0);
  let overcast = mix(vec3f(0.55, 0.66, 0.78), vec3f(0.107, 0.155, 0.27), view.light.x);
  let offset = vec2f(pixel) - view.lightning.xy;
  let glow = view.lightning.w * (0.16 + 1.46 / (1.0 + dot(offset, offset) * view.lightning.z * 3.0));
  let haze = mix(paint(273u), overcast, shade * 0.83 + 0.08) + glow * vec3f(0.21, 0.29, 0.53);
  let code = banks[rasterIndex(pixel)];
  let depth = (60000.0 - f32(code >> 16u)) * 0.125;
  let color = paint(256u + (code & 15u));
  let fog = clamp(floor((depth - 180.0) / 95.0) * 0.0625, 0.0, 0.78);
  let glowBand = f32(code & 15u) * 0.027 + 0.82;
  let cloud = mix(color, haze, fog) + glow * glowBand * vec3f(0.56, 0.62, 0.96);
  let alpha = f32((code >> 8u) & 255u) / 255.0;
  return Atmosphere(point, near, damp, overcast, haze, cloud, depth, alpha, vaporLight(pixel, haze, glow), glow);
}

fn throughAir(air: Atmosphere, limit: f32, input: vec3f) -> vec3f {
  let distance = max(0.0, limit - air.near);
  let mist = exp(-air.damp * view.weather.w * 0.0027 * min(distance, 1850.0));
  let cloudMist = clamp(distance * 0.017, 0.0, 0.96) * view.layer.x;
  let core = view.layer.y * smoothstep(21.0, 59.0, distance);
  let color = mix(mix(air.haze, input, mist), air.vapor, max(core, cloudMist));
  if (limit < air.depth || air.opacity <= 0.0) { return color; }
  let k = air.opacity * clamp((limit - air.depth) * 0.032, 0.0, 1.0);
  return mix(color, air.cloud, k * (1.0 - view.layer.y));
}

fn backgroundLight(air: Atmosphere, distance: f32, sky: bool, color: vec3f) -> vec3f {
  if (sky) {
    return mix(color, air.overcast, view.weather.x * 0.76 * air.damp) + air.glow * vec3f(0.31, 0.43, 0.69);
  }
  let d = 1.0 + distance * view.lens.y;
  let xy = view.origin.xy + vec2f(view.rotation.x, -view.rotation.y) * air.pixel.x * d - view.rotation.yx * distance;
  let z = view.origin.z + air.pixel.y * d - view.lens.z * distance;
  return gradeSurface(color, vec3f(xy, z), distance - air.near);
}

fn objectLight(air: Atmosphere, color: vec3f) -> vec3f {
  return color * (1.0 - view.weather.x * air.damp * 0.14) + air.glow * vec3f(0.35, 0.46, 0.74);
}
