@group(0) @binding(5) var<storage, read> hits: array<u32>;
@group(0) @binding(6) var<storage, read> palette: array<u32>;
@group(0) @binding(7) var noise: texture_2d<u32>;
@group(0) @binding(8) var skyline: texture_2d<u32>;
@group(0) @binding(9) var silhouettes: texture_2d<u32>;
@group(0) @binding(11) var<storage, read_write> picture: array<u32>;

struct Livery {
  depth: f32, opacity: f32, outline: u32, layers: u32, tones: array<u32, 288>,
}
@group(0) @binding(12) var<storage, read> aircraftInk: array<u32>;
@group(0) @binding(13) var<storage, read> paintwork: array<Livery>;
@group(0) @binding(14) var<storage, read> rear: array<u32>;

fn paint(index: u32) -> vec3f {
  return unpack4x8unorm(palette[index]).rgb;
}

fn hashed(a: u32) -> u32 {
  let h = (a ^ (a >> 13u)) * 0x5bd1e995u;
  return ((h ^ (h >> 15u)) * 0x2c1b3c6du) >> 24u;
}
fn detail(u: i32, v: i32) -> f32 {
  return f32(textureLoad(noise, vec2i(u, v) & vec2i(255), 0).r);
}
fn skyTex(u: i32, v: i32) -> u32 {
  return textureLoad(skyline, vec2i(u & 4095, v), 0).r;
}

fn atmosphere(pixel: vec2i) -> vec3f {
  let point = vec2f(pixel);
  let up = view.sky.y - point.y;
  let haze = paint(273u);
  if (up <= 0.0 || view.lens.y < 1e-7) { return haze; }
  let dx = point.x - view.bounds.z;
  let ray = atan2(dx, view.sky.w) - view.lens.w;
  let index = i32(floor(ray * 651.89865)) & 4095;
  let coord = up * 651.89865 * inverseSqrt(view.sky.w * view.sky.w + dx * dx);
  let bayer = array<u32, 16>(0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  let threshold = f32(bayer[(pixel.y & 3) * 4 + (pixel.x & 3)]);
  var col = paint(280u + min(27u, u32(up * view.sky.z + threshold / 32.0)));
  let uv = (point - view.sun.xy) / view.sun.z;
  let d = dot(uv, uv);
  let moon = view.light.y > 0.0;
  let glow = paint(325u);
  let time = view.origin.w;
  if (d < 1.0 && view.sun.w > 0.0) {
    let crater = moon && (d > 0.85 || length(uv + vec2f(0.31, -0.26)) < 0.249 ||
      length(uv + vec2f(-0.37, 0.37)) < 0.187);
    col = mix(col, paint(select(324u, 326u, crater)), view.sun.w);
  } else if (d < 35.0) {
    let shine = max(0.0, 1.0 - sqrt(d / 35.0));
    let strength = shine * shine * select(236.0, 169.0, moon) * view.sun.w;
    col = mix(col, glow, floor(strength / 12.0) * (12.0 / 256.0));
  } else if (view.light.x > 0.15 && coord > 80.0) {
    if (hashed(u32(index / 2) * 73u + u32(coord * 0.5) * 9973u) == 0u) {
      col = mix(col, paint(327u), view.light.x * (146.0 + 92.0 * sin(time * 1.7 + f32(index) * 3.0)) / 256.0);
    }
  }
  if (coord < 394.0 && view.light.w > 0.0) {
    let cv = skyTex(index - i32(time * 2.5), i32(coord));
    if (cv != 0u && cv >> 3u < u32(view.light.w)) {
      let tone = cv & 7u;
      let opacity = select(select(171.0, 215.0, tone == 4u), 92.0, tone > 4u);
      let cloud = mix(paint(308u + tone), glow, max(0.0, 36.0 - d) * 3.4 * view.sun.w / 256.0);
      col = mix(col, cloud, opacity / 256.0);
    }
  }
  if (coord < 160.0) {
    let mountain = f32(skyTex(index, 394)) * view.sky.x - 9.0;
    let distant = f32(skyTex(index + 1312, 394)) * view.sky.x * 0.91;
    if (coord < distant) { col = paint(328u); }
    if (coord < mountain) {
      let tone = skyTex(index, 395 + i32((coord + 9.0) / view.sky.x));
      col = paint(316u + select(tone, 2u, tone == 0u));
    }
    col = mix(haze, col, min(1.0, coord * 5.2 / 256.0));
  }
  return col;
}

fn shade(pos: vec2f, height: i32) -> bool {
  for (var i = 0u; i < u32(view.groundCount.x); i++) {
    let footprint = view.footprints[i];
    let d = (pos - footprint.xy) * footprint.zw;
    if (dot(d, d) < 1.0) { return true; }
  }
  let sun = view.direction.xy;
  for (var j = 0u; j < u32(view.sheet.w); j++) {
    let s = view.shadow[j];
    let d = pos - s.center + sun * f32(height);
    let xy = vec2f(dot(d, s.across) + s.size.x * 0.5, s.pivot - dot(d, s.forward));
    if (all(xy >= vec2f(0)) && all(xy < s.size)) {
      if (textureLoad(silhouettes, vec2i(xy) + vec2i(0, i32(s.row)), 0).x != 0u) { return true; }
    }
  }
  return false;
}

fn sea(color: vec3f, x: f32, row: vec4f, uv: vec2i, kind: u32, shadow: bool) -> vec3f {
  let time = view.origin.w;
  let a = i32(time * 6.0) & 1023;
  let b = i32(time * 4.0) & 1023;
  var out = color;
  if (kind == 3u) {
    if (((u32(detail(uv.x, uv.y)) + u32(view.drift.w)) & 255u) < 120u) {
      out = paint(select(276u, 66u, shadow));
    }
  } else if (!shadow && row.w < 1.8) {
    let n = detail((uv.x + a) >> 2u, uv.y);
    if (n > 255.0 - 12.0 * view.skyLayer.w && detail((uv.x + 1024 - b) >> 2u, uv.y + 91) > 128.0) {
      out = paint(select(274u, 275u, n > 252.0));
    }
  }
  if (shadow || kind == 3u || view.lens.y < 0.0001 || view.direction.z <= 0.1) { return out; }
  let height = view.origin.z + view.lens.z / view.lens.y;
  let angle = height / max(1.0, row.x + 1.0 / view.lens.y);
  let sheen = clamp(1.0 - abs(angle - view.direction.w / view.direction.z) * 1.55, 0.0, 1.0);
  let width = max(1.0, view.size.x * (0.036 + 0.085 * (1.0 - sheen)));
  let strength = max(0.0, 1.0 - abs(x - view.drift.z) / width) * sheen * view.skyLayer.w;
  let glint = detail((uv.x + b) >> 3u, uv.y);
  if (glint * strength > 46.0) {
    out = mix(out, paint(select(325u, 275u, glint > 193.0)), strength * (244.0 / 256.0));
  }
  return out;
}

fn groundColor(pixel: vec2i, code: u32, row: vec4f, near: vec4f) -> vec3f {
  if (code == 3u) { return paint(27u); }
  if (code == 4u) { return paint(151u); }
  let x = f32(pixel.x);
  let pos = floor(worldPoint(x, row));
  let uv = terrainPoint(pos);
  let h = altitude(uv);
  let kind = material(uv);
  let shaded = shade(pos, h);
  let windows = view.light.x + view.light.z * 0.65;
  let offset = select(0u, 64u, shaded);
  let roof = paint(offset + kind);
  if (kind < 4u) { return sea(roof, x, row, vec2i(pos), kind, shaded); }
  if (code == 1u) {
    if (kind == 28u && u32(view.origin.w * 2.0) % 3u == 0u) { return vec3f(1.0, 0.392, 0.251); }
    if (kind == 26u || kind == 29u) { return mix(roof, paint(277u), windows); }
    return roof;
  }
  var side = paint(128u + offset + kind);
  if (kind >= 30u && kind <= 35u) {
    if (altitude((uv + vec2i(-1, 0)) & vec2i(view.mapOffset.zz)) < h || altitude((uv + vec2i(1, 0)) & vec2i(view.mapOffset.zz)) < h) {
      side = paint(192u + kind);
    }
    if (((uv.x + uv.y) & 3) != 0 && row.w < 3.0) {
      let story = i32(f32(pixel.y - lineAt(near, h)) * row.w);
      let lit = detail(story * 7 + uv.y, uv.x + uv.y);
      if ((story & 3) == 2 && lit >= 100.0 * windows) {
        return paint(select(278u, 277u, lit > 201.0));
      }
    }
  }
  return side;
}

fn background(xy: vec2i, key: u32) -> vec3f {
  if (key == 0u) { return atmosphere(xy); }
  let i = 4097u - (key >> 8u);
  let row = rows[i];
  let color = groundColor(xy, key & 255u, row, rows[i - 1u]);
  let start = 300.0 + 2.0 * view.origin.z;
  if (view.lens.y <= 0.0 || row.x <= start) { return color; }
  let fog = sqrt((row.x - start) / (1200.0 + view.origin.z));
  return mix(color, paint(273u), min(1.0, floor(fog * 10.0 + 0.5) * 0.1));
}

fn trailColor(xy: vec2i, far: f32, address: f32, depth: ptr<function, f32>) -> vec4f {
  if (address == 0.0) { return vec4f(0); }
  let local = vec2u(xy - vec2i(view.bounds.xy));
  let base = u32(address) - 1u;
  let row = rear[base + local.y];
  if (row == 0u) { return vec4f(0); }
  let chunk = rear[base + row + (local.x >> 5u)];
  if (chunk == 0u) { return vec4f(0); }
  let mask = rear[base + chunk];
  let bit = 1u << (local.x & 31u);
  if ((mask & bit) == 0u) { return vec4f(0); }
  let index = base + chunk + 1u + countOneBits(mask & (bit - 1u)) * 2u;
  let color = unpack4x8unorm(rear[index]);
  *depth = bitcast<f32>(rear[index + 1u]);
  if (far < *depth) { return vec4f(0); }
  return color;
}

fn layerColor(air: Atmosphere, xy: vec2i, far: f32, address: f32, below: vec3f) -> vec3f {
  var depth = 0.0;
  let layer = trailColor(xy, far, address, &depth);
  if (layer.a < 0.001) { return below; }
  let tint = throughAir(air, depth, objectLight(air, layer.rgb / layer.a));
  return mix(below, tint, layer.a);
}

fn smokeColor(air: Atmosphere, xy: vec2i, far: f32, below: vec3f) -> vec3f {
  if (view.smoke.x == 0.0) { return below; }
  let tile = vec2u(xy - vec2i(view.bounds.xy)) >> vec2u(5);
  var cursor = rear[tile.y * u32(view.smoke.x) + tile.x];
  var depth = 0.0;
  var shade = 0.0;
  var opacity = 0.0;
  while (cursor != 0u && opacity < 0.996) {
    let i = rear[cursor + 1u];
    cursor = rear[cursor];
    let center = bitcast<vec2f>(vec2u(rear[i], rear[i + 1u]));
    let delta = vec2f(xy) - center;
    let d = dot(delta, delta) * bitcast<f32>(rear[i + 3u]);
    let z = bitcast<f32>(rear[i + 2u]);
    if (d >= 1.0 || z > far) { continue; }
    let alpha = bitcast<f32>(rear[i + 4u]) * (1.0 - d) * (1.0 - 0.45 * d);
    let w = (1.0 - opacity) * alpha;
    opacity += w;
    shade += bitcast<f32>(rear[i + 5u]) * w;
    depth += z * w;
  }
  if (opacity < 0.002) { return below; }
  let tint = (vec3f(shade / opacity) + vec3f(0, 1, 7)) / 255.0;
  return mix(below, throughAir(air, depth / opacity, objectLight(air, tint)), opacity);
}

fn fireCloud(air: Atmosphere, xy: vec2i, far: f32, address: f32, below: vec3f) -> vec3f {
  if (address == 0.0) { return below; }
  let base = u32(address) - 1u;
  let tile = vec2u(xy - vec2i(view.bounds.xy)) >> vec2u(5);
  let cols = (u32(view.size.z) + 31u) >> 5u;
  var at = rear[base + tile.y * cols + tile.x];
  if (at == 0u) { return below; }
  let mask = shieldScreen[(xy.y & 3) * 4 + (xy.x & 3)] * 0.025 + 0.6;
  var rgb = vec3f(0.0);
  var opacity = 0.0;
  var depth = 0.0;
  while (at != 0u && opacity < 0.996) {
    let i = base + rear[base + at + 1u];
    at = rear[base + at];
    let delta = vec2f(xy) - bitcast<vec2f>(vec2u(rear[i], rear[i + 1u]));
    let d = dot(delta, delta) * bitcast<f32>(rear[i + 3u]);
    let z = bitcast<f32>(rear[i + 2u]);
    let k = bitcast<f32>(rear[i + 4u]);
    if (z > far || d > select(1.0, mask, k > 0.0)) { continue; }
    let w = (1.0 - opacity) * abs(k);
    rgb += unpack4x8unorm(u32(bitcast<f32>(rear[i + 5u]))).rgb * w;
    opacity += w;
    depth += z * w;
  }
  if (opacity < 0.001) { return below; }
  let color = objectLight(air, rgb / opacity);
  return mix(below, throughAir(air, depth / opacity, color), opacity);
}

fn visiblePart(at: vec2i) -> u32 {
  if (any(vec2u(at - vec2i(view.bounds.xy)) >= vec2u(view.size.zw))) { return 0u; }
  let mark = aircraftInk[rasterIndex(at)];
  if ((mark & 511u) >= 256u) { return 0u; }
  return mark;
}

fn aircraftColor(air: Atmosphere, xy: vec2i, at: u32, far: f32, behind: vec3f) -> vec3f {
  let mark = aircraftInk[at];
  let a = visiblePart(xy + vec2i(1, 0));
  let b = visiblePart(xy - vec2i(1, 0));
  let c = visiblePart(xy + vec2i(0, 1));
  let d = visiblePart(xy - vec2i(0, 1));
  let near = max(max(a, b), max(c, d));
  let id = max(mark, near) >> unitShift;
  if (id == 0u) { return behind; }
  if (far < paintwork[id].depth - 1.0) { return behind; }
  let alpha = paintwork[id].opacity;
  let edge = unpack4x8unorm(paintwork[id].outline).rgb;
  if ((mark >> unitShift) != id) {
    if (paintwork[id].layers != 0u && alpha < 1.0) { return behind; }
    return mix(behind, throughAir(air, paintwork[id].depth, objectLight(air, edge)), alpha);
  }
  var color = unpack4x8unorm(paintwork[id].tones[mark & 511u]).rgb;
  if ((mark & 511u) < 256u && paintwork[id].layers == 0u && (near >> 9u) > (mark >> 9u) + 1536u) {
    color = mix(color, edge, 0.5);
  }
  return mix(behind, throughAir(air, paintwork[id].depth, objectLight(air, color)), alpha);
}

@compute @workgroup_size(8, 8)
fn composite(@builtin(global_invocation_id) gid: vec3u) {
  if (any(gid.xy >= vec2u(view.size.xy))) { return; }
  let xy = unroll(gid.xy);
  let at = rasterIndex(xy);
  let key = hits[at];
  let index = gid.x + gid.y * u32(view.size.x);
  let fg = cockpitLayer(vec2i(gid.xy), foregroundColor(index, 0u));
  var col = fg.rgb;
  if (fg.a < 1.0) {
    var dist = 1e9;
    if (key != 0u) { dist = rows[4097u - (key >> 8u)].x; }
    let air = sampleAir(xy);
    var scene = air.vapor;
    var material = 0u;
    let ground = dist;
    if (view.carrier.w > 0.0) { material = hullPixel(xy, &dist); }
    if (material != 0u) {
      let body = unpack4x8unorm(material);
      scene = throughAir(air, dist, objectLight(air, body.rgb));
      let rim = material >> 24u;
      if (rim > 3u && rim < 255u) {
        let base = backgroundLight(air, ground, key == 0u, background(xy, key));
        scene = mix(throughAir(air, ground, base), scene, body.a);
      }
    } else if (view.layer.y < 1.0) {
      let base = backgroundLight(air, dist, key == 0u, background(xy, key));
      scene = mix(throughAir(air, dist, base), air.vapor, view.layer.y * view.layer.y);
    }
    let plumes = smokeColor(air, xy, dist, scene);
    let wreckage = fireCloud(air, xy, dist, view.smoke.y, plumes);
    let rearLayer = layerColor(air, xy, dist, view.fx.z, wreckage);
    let aircraftLimit = select(dist, max(dist, view.sector.w), material != 0u);
    let model = aircraftColor(air, xy, at, aircraftLimit, rearLayer);
    let blasts = fireCloud(air, xy, dist, view.smoke.z, model);
    var front = layerColor(air, xy, dist, view.fx.w, blasts);
    if (view.shield.z > 0.0) { front = shieldLight(xy, front); }
    if (view.visor.x > 0.0) { front = shieldGlass(gid.xy, front); }
    col += front * (1.0 - fg.a);
  }
  if (view.fx.x > 0.01) {
    let k = floor(min(1.0, view.fx.x) * 150.0 + 0.5) / 256.0;
    col = floor(mix(round(col * 255.0), vec3f(255, 244, 214), k)) / 255.0;
  }
  picture[index] = pack4x8unorm(vec4f(col, 1.0));
}
