@group(0) @binding(4) var shadeMap: texture_2d<u32>;
@group(0) @binding(15) var<storage, read> banks: array<u32>;

fn cloudCover(pos: vec2f, z: f32) -> f32 {
  let uv = (pos - view.drift.xy - view.direction.xy * (128.0 - z)) * 0.125;
  let mass = textureLoad(shadeMap, vec2i(round(uv)) & vec2i(255), 0).rg;
  return select(0.0, f32(mass.x) / 255.0, f32(mass.y) * 2.0 > z);
}

fn gradeSurface(color: vec3f, pos: vec3f, distance: f32) -> vec3f {
  let cover = cloudCover(pos.xy, pos.z);
  let surface = textureLoad(shadeMap, vec2i(round(pos.xy * 0.125)) & vec2i(255), 0);
  let wet = min(1.0, view.weather.z + f32(surface.a) / 255.0);
  var rain = view.weather.y;
  if (view.skyLayer.z > 0.0) {
    let cloud = textureLoad(shadeMap, vec2i(round((pos.xy - view.drift.xy) * 0.125)) & vec2i(255), 0);
    rain -= view.skyLayer.z * (1.0 - f32(cloud.b) / 255.0);
  }
  let dim = view.weather.x;
  let shade = floor(cover * 5.0 + 0.5) * 0.2 * (1.0 - 0.66 * dim);
  var light = view.wind.w * 0.17;
  var c = color * (vec3f(1) - vec3f(0.32, 0.265, 0.16) * shade - vec3f(0.38, 0.31, 0.19) * dim);
  let neutral = dot(c, vec3f(0.23, 0.63, 0.14));
  c = mix(c, vec3f(0.94, 1.02, 1.16) * neutral, dim * 0.42);
  if (max(wet, rain) > 0.004 && distance < 1100.0) {
    let uv = vec2i(floor(pos.xy));
    let materialId = material(terrainPoint(pos.xy));
    let wave = i32(view.origin.w * 7.0);
    let ripple = detail((uv.x + wave) >> 1, uv.y + wave);
    let water = materialId < 4u;
    if (water) {
      let crest = step(231.0, ripple) * step(130.0, detail(uv.x >> 3, uv.y + wave));
      c = mix(c, vec3f(0.61, 0.78, 0.84) * (1.0 - 0.65 * view.light.x), crest * rain * 0.48);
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
  shower: u32,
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
  let storm = smoothstep(0.42, 0.98, shade);
  let daylight = mix(vec3f(166, 181, 194), vec3f(95, 111, 132), storm);
  let overcast = mix(daylight, vec3f(26, 35, 57), view.light.x) / 255.0;
  let offset = vec2f(pixel) - view.lightning.xy;
  let glow = view.lightning.w * (0.16 + 1.46 / (1.0 + dot(offset, offset) * view.lightning.z * 3.0));
  let haze = mix(paint(273u), overcast, shade * 0.94 + 0.04) + glow * vec3f(0.21, 0.29, 0.53);
  let code = banks[rasterIndex(pixel)];
  let depth = (60000.0 - f32(code >> 16u)) * 0.125;
  let tone = code & 15u;
  var color = paint(256u + tone);
  if (code != 0u) {
    let height = view.origin.z + point.y + (point.y * view.lens.y - view.lens.z) * depth;
    let light = smoothstep(-42.0, 40.0, height - view.skyLayer.y);
    color = mix(color, paint(266u + tone % 5u), light);
  }
  let fog = clamp(floor((depth - 180.0) / 95.0) * 0.0625, 0.0, 0.78);
  let glowBand = f32(code & 15u) * 0.027 + 0.82;
  let cloud = mix(color, haze, fog) + glow * glowBand * vec3f(0.56, 0.62, 0.96);
  let alpha = f32((code >> 8u) & 255u) / 255.0;
  var shower = 0u;
  if (view.skyLayer.z > 0.0) {
    shower = banks[u32(view.size.z * view.size.w) + rasterIndex(pixel)];
  }
  return Atmosphere(point, near, damp, overcast, haze, cloud, depth, alpha, vaporLight(pixel, haze, glow), glow, shower);
}

fn deckNoise(uv: vec2f) -> f32 {
  let coord = (vec2i(floor(uv * 2.0)) & vec2i(511)) + vec2i(0, 512);
  return f32(textureLoad(noise, coord, 0).r) / 255.0;
}

fn upperClouds(air: Atmosphere, limit: f32, color: vec3f) -> vec3f {
  let cover = view.skyLayer.x;
  let slope = air.pixel.y * view.lens.y - view.lens.z;
  if (cover <= 0.42 || abs(slope) < 0.0001 || (slope > 0.0 && limit > 50000.0)) { return color; }
  let depth = (view.skyLayer.y - view.origin.z - air.pixel.y) / slope;
  if (depth >= limit || depth <= air.near) { return color; }
  let side = air.pixel.x * (1.0 + view.lens.y * depth);
  let point = view.origin.xy + vec2f(view.rotation.x, -view.rotation.y) * side - view.rotation.yx * depth;
  let uv = (point - view.drift.xy) * 0.125;
  let mass = deckNoise(uv);
  let cloud = 0.89 * smoothstep(0.42, 0.87, cover) * smoothstep(0.6, 0.85, mass + cover * 0.36);
  let alpha = cloud * smoothstep(0.0, 64.0, depth - air.near) * smoothstep(0.0, 40.0, limit - depth);
  if (alpha <= 0.0) { return color; }
  if (slope >= 0.0) { return mix(color, air.overcast, alpha); }
  let edge = mass - deckNoise(uv - 4.0 * view.direction.xy);
  let tone = u32(clamp(round(2.0 + (mass - 0.5) * 5.0 + edge * 6.0), 0.0, 4.0));
  let horizon = clamp((depth - 400.0) / 2500.0, 0.0, 0.88);
  return mix(color, mix(paint(266u + tone), paint(273u), horizon), alpha);
}

fn throughAir(air: Atmosphere, limit: f32, input: vec3f) -> vec3f {
  let distance = max(0.0, limit - air.near);
  let slope = air.pixel.y * view.lens.y - view.lens.z;
  let reach = 1850.0 - 1250.0 * view.skyLayer.x * smoothstep(0.03, 0.3, slope);
  let mist = exp(-air.damp * view.weather.w * 0.0027 * min(distance, reach));
  let cloudMist = clamp(distance * 0.017, 0.0, 0.96) * view.layer.x;
  let core = view.layer.y * smoothstep(21.0, 59.0, distance);
  let color = mix(mix(air.haze, input, mist), air.vapor, max(core, cloudMist));
  let k = air.opacity * saturate((limit - air.depth) * 0.032);
  let base = mix(color, air.cloud, k * (1.0 - view.layer.y));
  let result = upperClouds(air, select(limit, min(air.depth, limit), air.opacity > 0.0), base);
  if (air.shower == 0u) { return result; }
  let start = (60000.0 - f32(air.shower >> 16u)) * 0.125;
  let span = clamp(min(limit, air.depth) - start, 0.0, f32((air.shower >> 8u) & 255u));
  let strength = f32(air.shower & 255u) / 255.0;
  let depth = span * strength * 0.0115;
  let veil = (1.0 - exp(-depth)) * (1.0 - view.layer.y);
  let rain = mix(air.haze, paint(262u), 0.8 - 0.39 * smoothstep(140.0, 1100.0, start));
  return mix(result, rain + air.glow * vec3f(0.32, 0.45, 0.7), veil);
}

fn ceiling(air: Atmosphere, color: vec3f) -> vec3f {
  let deck = view.skyLayer.x;
  let altitude = view.skyLayer.y - view.origin.z;
  let layer = deck * smoothstep(-40.0, 42.0, altitude);
  if (layer <= 0.0 || view.lens.y < 0.00001) { return color; }
  let slope = air.pixel.y * view.lens.y - view.lens.z;
  let level = smoothstep(-0.018, 0.222, slope);
  let base = mix(color, air.overcast, view.weather.x * 0.89 * layer);
  if (level <= 0.0) { return base; }
  let depth = max(42.0, altitude - air.pixel.y) * inverseSqrt(0.0144 + slope * slope);
  let across = air.pixel.x * (1.0 + view.lens.y * depth);
  let xy = view.origin.xy + vec2f(view.rotation.x, -view.rotation.y) * across - view.rotation.yx * depth;
  let uv = (xy - view.drift.xy) * 0.125;
  var mass = deckNoise(uv);
  let detailWeight = 1.0 - smoothstep(36.0, 322.0, depth);
  if (detailWeight > 0.0) {
    mass += detailWeight * (0.44 * deckNoise(uv * 5.0) + 0.29 * deckNoise(uv * 14.0 + vec2f(-uv.y, uv.x)) - 0.73 * mass);
  }
  let alpha = level * smoothstep(0.75, 0.91, mass + deck * 0.7) * min(1.0, layer * 1.45);
  let tone = round((0.5 - mass) * 17.0 - level * 2.7 + (0.8 - view.weather.x) * 4.0);
  let tint = air.overcast + vec3f(9, 9, 8) * (tone * (1.0 - view.light.x * 0.68) / 255.0);
  return mix(base, saturate(tint), alpha * (252.0 / 256.0));
}

fn backgroundLight(air: Atmosphere, distance: f32, sky: bool, color: vec3f) -> vec3f {
  if (sky) {
    return ceiling(air, color) + air.glow * vec3f(0.31, 0.43, 0.69);
  }
  let d = 1.0 + distance * view.lens.y;
  let xy = view.origin.xy + vec2f(view.rotation.x, -view.rotation.y) * air.pixel.x * d - view.rotation.yx * distance;
  let z = view.origin.z + air.pixel.y * d - view.lens.z * distance;
  return gradeSurface(color, vec3f(xy, z), distance - air.near);
}

fn objectLight(air: Atmosphere, color: vec3f) -> vec3f {
  return color * (1.0 - view.weather.x * air.damp * 0.14) + air.glow * vec3f(0.35, 0.46, 0.74);
}
