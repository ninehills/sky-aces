@group(0) @binding(1) var<storage, read> rows: array<vec4f>;
@group(0) @binding(2) var hills: texture_2d<u32>;
@group(0) @binding(3) var surface: texture_2d<u32>;

fn worldPoint(x: f32, row: vec4f) -> vec2f {
  let c = view.rotation.x;
  let s = view.rotation.y;
  return view.origin.xy + (x - view.bounds.z) * row.w * vec2f(c, -s) - row.x * vec2f(s, c);
}
fn terrainPoint(pos: vec2f) -> vec2i { return (vec2i(floor(pos)) + vec2i(view.mapOffset.xy)) & vec2i(view.mapOffset.zz); }
fn altitude(coords: vec2i) -> i32 { return i32(textureLoad(hills, coords, 0).x); }
fn material(coords: vec2i) -> u32 { return textureLoad(surface, coords, 0).x; }
fn lineAt(row: vec4f, z: i32) -> i32 { return i32(floor(row.z - row.y * f32(z))); }
