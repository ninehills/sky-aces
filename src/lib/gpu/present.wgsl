@group(0) @binding(0) var pixels: texture_2d<f32>;
@group(0) @binding(1) var nearest: sampler;

struct Vertex {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}

@vertex
fn fullScreen(@builtin(vertex_index) vertex: u32) -> Vertex {
  let corner = vec2f(f32((vertex << 1u) & 2u), f32(vertex & 2u));
  var out: Vertex;
  out.uv = corner;
  out.position = vec4f(corner * vec2f(2, -2) + vec2f(-1, 1), 0, 1);
  return out;
}

@fragment
fn present(in: Vertex) -> @location(0) vec4f {
  return textureSampleLevel(pixels, nearest, in.uv, 0.0);
}
