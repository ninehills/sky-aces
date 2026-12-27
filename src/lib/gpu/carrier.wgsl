struct HullPoint {
  @builtin(position) clip: vec4f,
  @location(0) point: vec3f,
  @location(1) @interpolate(flat) paint: vec4f,
}

@vertex
fn hullVertex(@location(0) p: vec3f, @location(1) material: vec4f, @location(2) origin: vec4f,
              @location(3) across: vec4f, @location(4) forward: vec4f, @location(5) above: vec4f) -> HullPoint {
  let world = origin.xyz + (p.x * across.xyz + p.y * forward.xyz + p.z * above.xyz) * origin.w;
  let depth = -dot(world.xy, view.rotation.yx);
  let q = view.lens.y;
  let w = 1.0 + q * depth;
  let offset = vec2f(dot(world.xy, vec2f(view.rotation.x, -view.rotation.y)), -world.z - depth * view.lens.z);
  let pixel = (view.bounds.zw - view.bounds.xy + 0.5) * w + view.lens.x * offset;
  let near = -0.88 / max(q, 0.0001);
  let far = 6400.0;
  let z = (depth - near) * ((1.0 + q * far) / (far - near));
  var result: HullPoint;
  result.clip = vec4f((pixel / view.size.zw - 0.5 * w) * vec2f(2, -2), z, w);
  result.point = world;
  let night = view.light.x;
  let sun = 1.0 - 0.64 * night - 0.19 * view.weather.x;
  let color = round(material.bgr * 255.0);
  let base = select(floor(color * sun + vec3f(0, 0, 19.0 * night)), color, material.a > 0.0);
  result.paint = vec4f(floor(mix(base, vec3f(8, 18, 35), across.w * (177.0 / 256.0))), forward.w);
  return result;
}

fn generator(x: f32) -> u32 {
  let a = view.sector.y;
  let b = view.sector.z;
  return u32(x >= -b) + u32(x >= -a) + u32(x >= a) + u32(x >= b);
}

@fragment
fn hullSurface(in: HullPoint) -> @location(0) vec2u {
  let d = -dot(in.point.xy, view.rotation.yx);
  var color = in.paint.rgb;
  var outline = 1u;
  let parts = u32(view.carrier.w) - 1u;
  // 轮廓编号占用 1 至 3，激光复用其余取值保存不透明度，省去一张纹理。
  if (in.paint.w < 0.0 && view.lens.y > 0.0) {
    let size = -in.paint.w * view.lens.x / ((1.0 + view.lens.y*d) * view.size.y);
    let band = u32(clamp(floor((size - 0.48) * 7.0), 0.0, 7.0));
    outline = 255u - 30u * band;
  }
  if (in.paint.w > 0.0 && parts != 0u) {
    let relative = in.point - view.carrier.xyz;
    let x = dot(relative.xy, view.coating.xy);
    let sector = generator(x);
    if ((parts & (1u << sector)) != 0u) {
      let age = view.coating.w;
      var impact = 0.0;
      if (age < 0.36 && sector == generator(view.sector.x)) {
        impact = (1.0 - age / 0.36) * max(0.0, 1.0 - abs(abs(x - view.sector.x) - age * 145.0) / 22.0);
      }
      let glint = max(0.0, 1.0 - abs((x + 2048.0 - view.coating.z) % 380.0 - 46.0) / 21.0);
      let y = dot(relative.xy, vec2f(view.coating.y, -view.coating.x));
      let u = abs((x + 510.0) % 30.0 - 15.0);
      let v = abs((y + relative.z * 0.86 + 520.0) % 17.32 - 8.66);
      let seam = abs(u + v * 0.577 - 10.0) < 0.66 || (v < 0.7 && u > 10.0) || (v > 7.96 && u < 5.0);
      let wire = (1.0 + view.lens.y * d) < 3.3 * view.lens.x && seam;
      let k = round(93.0 + 43.0 * glint + 67.0 * impact + select(0.0, 45.0, wire));
      color = floor(mix(color, select(vec3f(255, 217, 19), vec3f(255, 249, 185), wire), k / 256.0));
      outline = select(2u, 3u, glint > 0.4 || impact > 0.5);
    }
  }
  return vec2u(pack4x8unorm(vec4f(color, 0) / 255.0) | (outline << 24u), bitcast<u32>(d));
}
