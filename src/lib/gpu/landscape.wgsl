@group(0) @binding(5) var<storage, read_write> hits: array<atomic<u32>>;

fn stripe(x: i32, first: i32, last: i32, key: u32) {
  let lo = i32(view.bounds.y);
  let hi = lo + i32(view.size.w);
  for (var y = max(lo, first); y < min(hi, last); y++) {
    atomicMax(&hits[rasterIndex(vec2i(x, y))], key);
  }
}

@compute @workgroup_size(32, 4)
fn landscape(@builtin(global_invocation_id) gid: vec3u) {
  let i = gid.y + 1u;
  if (gid.x >= u32(view.size.z) || i >= u32(view.sheet.z)) { return; }
  let x = i32(gid.x) + i32(view.bounds.x);
  let near = rows[i - 1u];
  let far = rows[i];
  let pos = worldPoint(f32(x), far);
  let uv = terrainPoint(pos);
  let key = (4097u - i) << 8u;
  var h1 = altitude(uv);
  var top = lineAt(far, h1);
  var wall = lineAt(near, h1);
  if (min(top, wall) >= i32(view.bounds.y + view.size.w)) { return; }
  let prev = terrainPoint(worldPoint(f32(x), near));
  var h0 = altitude(prev);
  if (h0 > 11 && material(prev) == 43u) { h0 = 11; }
  var stop = lineAt(near, h0);
  if (i == 1u) { stop = i32(view.bounds.y + view.size.w); }
  if (min(top, wall) >= stop) { return; }
  var part = 0u;
  if (h1 > 0 && material(uv) == 43u) {
    h1 = min(11, h1 - 1);
    let deck = lineAt(far, h1);
    stripe(x, min(top, wall), min(stop, select(wall + 1, deck, (uv.x & 7) == 0)), key | 5u);
    wall = lineAt(near, h1);
    top = deck;
    part = 2u;
  }
  if (wall < stop) { stripe(x, wall, stop, key | (part + 2u)); }
  if (top < min(wall, stop)) { stripe(x, top, min(wall, stop), key | (part + 1u)); }
}
