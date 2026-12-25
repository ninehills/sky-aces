@group(0) @binding(1) var<storage, read> base: array<u32>;
@group(0) @binding(2) var<storage, read> weights: array<u32>;
@group(0) @binding(3) var<storage, read_write> glow: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> temp: array<vec4f>;
@group(0) @binding(5) var result: texture_storage_2d<rgba8unorm, write>;

fn halfSize() -> vec2u { return (vec2u(view.size.xy) + 1u) / 2u; }

fn bright(xy: vec2u) -> vec3f {
  if (any(xy >= vec2u(view.size.xy))) { return vec3f(0); }
  let pixel = base[xy.x + xy.y * u32(view.size.x)];
  let rgb = pixel & 0xfefefeu;
  var index = (rgb * 0x9e3779b1u) >> 20u;
  var word = weights[index];
  while (word != 0u && (word & 0xffffffu) != rgb) {
    index = (index + 1u) & 4095u;
    word = weights[index];
  }
  let k = word >> 24u;
  return unpack4x8unorm(pixel).rgb * (f32(k) / 255.0);
}

@compute @workgroup_size(8, 8)
fn highlights(@builtin(global_invocation_id) id: vec3u) {
  let size = halfSize();
  if (any(id.xy >= size)) { return; }
  let xy = 2u * id.xy;
  let shine = bright(xy) + bright(xy + vec2u(1, 0)) + bright(xy + vec2u(0, 1)) + bright(xy + 1u);
  glow[id.y * size.x + id.x] = vec4f(0.25 * shine, 0.0);
}

@compute @workgroup_size(16, 4)
fn horizontal(@builtin(global_invocation_id) id: vec3u) {
  let size = halfSize();
  if (any(id.xy >= size)) { return; }
  let n = 2 * max(2, i32(round(f32(size.x) / 70.0))) + 1;
  var total = vec3f(0.0);
  for (var i = 1 - n; i < n; i++) {
    let x = clamp(i32(id.x) + i, 0, i32(size.x) - 1);
    total += glow[id.y * size.x + u32(x)].xyz * f32(n - abs(i));
  }
  temp[id.y * size.x + id.x] = vec4f(total / f32(n * n), 0.0);
}

@compute @workgroup_size(16, 4)
fn vertical(@builtin(global_invocation_id) id: vec3u) {
  let size = halfSize();
  if (any(id.xy >= size)) { return; }
  let n = 2 * max(2, i32(round(f32(size.x) / 70.0))) + 1;
  var total = vec3f(0.0);
  for (var i = 1 - n; i < n; i++) {
    let y = clamp(i32(id.y) + i, 0, i32(size.y) - 1);
    total += temp[u32(y) * size.x + id.x].xyz * f32(n - abs(i));
  }
  glow[id.y * size.x + id.x] = vec4f(total / f32(n * n), 0.0);
}

@compute @workgroup_size(8, 8)
fn finish(@builtin(global_invocation_id) id: vec3u) {
  let xy = id.xy;
  if (any(xy >= vec2u(view.size.xy))) { return; }
  let index = xy.y * u32(view.size.x) + xy.x;
  var col = unpack4x8unorm(base[index]).rgb;
  if (view.finish.x > 0.01) {
    let s = glow[xy.y / 2u * halfSize().x + xy.x / 2u].rgb * (view.finish.x * 3.4);
    if (dot(s, vec3f(1)) >= 3.0 / 255.0) { col = min(vec3f(1.0), col + s); }
  }
  let vivid = saturate(view.finish.y);
  let luma = dot(col, vec3f(77.0, 150.0, 29.0) / 256.0);
  col = saturate(mix(vec3f(luma), col, 1.0 + 0.38 * vivid));
  col = saturate((col - 0.502) * (1.0 + 0.22 * vivid) + 0.502 + 0.01568 * vivid);
  let d = (vec2f(xy) + vec2f(0.5)) / view.size.xy - vec2f(0.5);
  col *= 1.0 - 0.586 * saturate(view.finish.z) * smoothstep(0.3, 1.8, dot(d, d) * 4.0);
  if (view.finish.w > 0.0) {
    var seed = index + u32(view.fx.y) * 131927u;
    seed = (seed ^ (seed >> 16u)) * 0x7feb352du;
    seed = (seed ^ (seed >> 15u)) * 0x846ca68bu;
    col += vec3f((f32(seed >> 24u) / 255.0 - 0.5) * (28.0 / 255.0) * view.finish.w);
  }
  textureStore(result, vec2i(xy), vec4f(col, 1.0));
}
