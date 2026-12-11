// 84 f32s; must match UNIFORM_FLOATS in gpu.rs and the order written in Space::frame.
struct Frame {
  cam: vec3f, time: f32,
  right: vec3f, fx: f32,
  up: vec3f, fy: f32,
  fwd: vec3f, shift: f32,
  prev_delta: vec3f, exposure: f32,
  res: vec2f, warp: f32, dpr: f32,
  cam_lo: vec3f, blur: f32,
  prev_right: vec3f, prev_fx: f32,
  prev_up: vec3f, prev_fy: f32,
  prev_fwd: vec3f, prev_shift: f32,
  foe: vec4f,
  layers: array<vec4f, 5>,
  boxes: array<vec4f, 5>,
}

@group(0) @binding(0) var<uniform> F: Frame;

const NEAR: f32 = 0.05;

fn view_of(d: vec3f) -> vec3f {
  return vec3f(dot(d, F.right), dot(d, F.up), dot(d, F.fwd));
}

fn to_view(p: vec3f) -> vec3f {
  return view_of((p - F.cam) - F.cam_lo);
}

fn to_clip(v: vec3f) -> vec4f {
  return vec4f(v.x * F.fx + F.shift * v.z, v.y * F.fy, NEAR, v.z);
}

fn quad_corner(vi: u32) -> vec2f {
  return vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2.0 - 1.0;
}

fn fullscreen(vi: u32) -> vec2f {
  return vec2f(f32((vi << 1u) & 2u), f32(vi & 2u)) * 2.0 - 1.0;
}

fn hash1(n: f32) -> f32 {
  return fract(sin(n) * 43758.5453);
}

fn hash3(p: vec3f) -> f32 {
  var q = fract(p * 0.1031);
  q += dot(q, q.zyx + 31.32);
  return fract((q.x + q.y) * q.z);
}

fn noise(p: vec3f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i), hash3(i + vec3f(1, 0, 0)), u.x), mix(hash3(i + vec3f(0, 1, 0)), hash3(i + vec3f(1, 1, 0)), u.x), u.y),
    mix(mix(hash3(i + vec3f(0, 0, 1)), hash3(i + vec3f(1, 0, 1)), u.x), mix(hash3(i + vec3f(0, 1, 1)), hash3(i + vec3f(1, 1, 1)), u.x), u.y),
    u.z);
}

fn fbm(p: vec3f, octaves: i32) -> f32 {
  var sum = 0.0;
  var amp = 0.5;
  var q = p;
  for (var i = 0; i < octaves; i++) {
    sum += amp * noise(q);
    q = q * 2.03 + vec3f(1.7, 9.2, 3.1);
    amp *= 0.5;
  }
  return sum;
}
