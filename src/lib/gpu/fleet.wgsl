struct Mesh {
  base: vec4f, right: vec4f, forward: vec4f, up: vec4f,
  light: vec4f, range: vec4u, grid: vec4f, fire: vec4f, jet: vec4f,
  layers: array<vec2f, 13>, pad: vec2f,
}

@group(0) @binding(1) var<storage, read> points: array<vec4f>;
@group(0) @binding(2) var<storage, read> parts: array<Mesh>;
@group(0) @binding(3) var<storage, read> jobs: array<vec2u>;
@group(0) @binding(4) var<storage, read> offsets: array<vec2f>;
@group(0) @binding(5) var<storage, read_write> ink: array<atomic<u32>>;

fn stamp(at: vec2i, key: u32) {
  let local = at - vec2i(view.bounds.xy);
  if (all(vec2u(local) < vec2u(view.size.zw))) {
    atomicMax(&ink[u32(local.y) * u32(view.size.z) + u32(local.x)], key);
  }
}

fn exhaust(id: u32, row: u32, lane: u32) {
  let y = row & 15u;
  let fire = parts[id].fire;
  let t = 0.5 * f32(lane) + f32((row & 0x7fffffffu) >> 5u);
  if (t >= fire.x) { return; }
  let data = parts[id].jet;
  let layer = parts[id].layers[y];
  let profile = (f32(y) + 0.5 - engineHeight) / (engineRadius * 1.25);
  let k = t / fire.x;
  let dyn = engineRadius * fire.y * pow(1.0 - k, 0.75) * sqrt(1.0 - profile * profile);
  let drift = t * k;
  let axis = parts[id].right.xyz;
  let base = parts[id].base.xyz + parts[id].forward.xyz * (nozzle - t)
           + parts[id].up.xyz * ((f32(y) - data.y) * parts[id].grid.w + drift * fire.w);
  let rank = select(u32(layer.y) + 1u, 16u + y, data.w > 0.0);
  let priority = (parts[id].range.z << unitShift) | ((rank * 4096u + 2048u + u32(t * 2.0)) << 9u);
  for (var engine = -1.0; engine <= 1.0; engine += 2.0) {
    let radius = dyn * (0.9 + 0.2 * sin(t * 1.9 - view.origin.w * 40.0 + engine));
    if (radius < 0.2) { continue; }
    for (var a = -radius; a <= radius; a += 0.5) {
      let p = base + (engine * engineOffset + a + drift * fire.z) * axis;
      let den = 1.0 + view.lens.y * p.y;
      if (den < 0.2) { continue; }
      let m = view.lens.x / den;
      let heat = k * 0.9 + abs(a) / (radius + 0.01) * 0.55 + abs(profile) * 0.3 - 0.16 * data.x;
      let color = u32(heat >= 0.28) + u32(heat >= 0.5) + u32(heat >= 0.75) + u32(heat >= 1.0) + u32(heat >= 1.25);
      let xy = vec2i(floor(view.bounds.zw + 0.5 + vec2f(m * p.x, layer.x - m * (p.z + view.lens.z * p.y))));
      let w = max(1, i32(ceil(m * parts[id].light.w * 0.55)));
      let h = max(w, i32(ceil(abs(data.z) * m * parts[id].grid.z * 1.1)));
      for (var b = 0; b < h; b++) {
        for (var x = 0; x < w; x++) {
          stamp(xy + vec2i(x, b - (h - w) / 2), priority | (256u + color));
        }
      }
    }
  }
}

fn aircraftColor(point: vec4f, grade: f32) -> u32 {
  let code = u32(point.w);
  let mask = code >> 19u;
  let damaged = grade * point.x > 0.0 && mask > 0u && (mask >> 2u) <= u32(abs(grade));
  return select(code & 127u, 56u + (mask & 3u), damaged);
}

fn jetSlice(id: u32, point: vec4f) {
  let lidUp = parts[id].up.w > 0.0;
  let inkIndex = u32(point.w) & 127u;
  if (lidUp && inkIndex > 32u && inkIndex <= 48u) { return; }
  let grid = parts[id].grid;
  let layer = parts[id].layers[u32(point.z)];
  let p = parts[id].base.xyz + point.x * parts[id].right.xyz + point.y * parts[id].forward.xyz
        + ((point.z - parts[id].jet.y) * grid.w) * parts[id].up.xyz;
  let den = 1.0 + view.lens.y * p.y;
  if (den < 0.2) { return; }
  let m = view.lens.x / den;
  let xy = view.bounds.zw + 0.5 + vec2f(m * p.x, layer.x - m * (p.z + view.lens.z * p.y));
  let color = aircraftColor(point, parts[id].base.w) + select(96u, 0u, point.x < 0.0);
  let order = (u32(layer.y) + 1u) * 4096u + ((u32(point.w) >> 7u) & 4095u);
  let mark = (parts[id].range.z << unitShift) | (order << 9u) | color;
  for (var i = u32(grid.x); i < u32(grid.x + grid.y); i++) {
    stamp(vec2i(floor(xy + offsets[i] * (m * grid.z))), mark);
  }
}

var<workgroup> grid: array<vec3f, 125>;

@compute @workgroup_size(64)
fn aircraft(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) lane: u32) {
  let batch = jobs[wg.x];
  let id = batch.x;
  let spec = parts[id].range;
  let axes = mat3x3f(parts[id].right.xyz, parts[id].forward.xyz, parts[id].up.xyz);
  let n = max(1u, spec.w);
  let count = n * n * n;
  for (var j = lane; j < count; j += 64u) {
    let coord = vec3u(j / (n * n), (j / n) % n, j % n);
    grid[j] = axes * ((vec3f(coord) + 0.5) / f32(n) - 0.5);
  }
  workgroupBarrier();
  if (spec.w == 0u) {
    if (batch.y >= 0x80000000u) {
      exhaust(id, batch.y, lane);
    } else if (batch.y + lane < spec.y) {
      jetSlice(id, points[spec.x + batch.y + lane]);
    }
    return;
  }
  if (batch.y + lane >= spec.y) { return; }
  let v = points[spec.x + batch.y + lane];
  let d = (u32(v.w) >> 7u) & 4095u;
  let normal = vec3f(f32(d % 3u), f32((d / 3u) % 3u), f32(d / 9u)) - 1.0;
  let direction = parts[id].light.xyz;
  let brightness = dot(normal, direction) * inverseSqrt(max(0.00001, dot(normal, normal) * dot(direction, direction)));
  let tone = select(select(96u, 192u, brightness > 0.62), 0u, brightness < -0.45);
  let base = aircraftColor(v, parts[id].base.w);
  let color = (spec.z << unitShift) | (base + select(tone, 192u, base >= 64u));
  let center = parts[id].base.xyz + axes * v.xyz;
  for (var i = 0u; i < count; i++) {
    let p = center + grid[i];
    let rank = u32(clamp(65536.0 - p.z * 512.0, 0.0, 131071.0));
    stamp(vec2i(floor(p.xy + 0.5)), color | (rank << 9u));
  }
}
