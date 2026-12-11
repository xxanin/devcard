struct In {
  @location(0) center: vec3f,
  @location(1) radius: f32,
  @location(2) u: vec3f,
  @location(3) arms: f32,
  @location(4) v: vec3f,
  @location(5) twist: f32,
  @location(6) tint: vec4f,
}

struct Out {
  @builtin(position) pos: vec4f,
  @location(0) p: vec2f,
  @location(1) @interpolate(flat) tint: vec3f,
  @location(2) @interpolate(flat) spiral: vec2f,
}

const EXTENT: f32 = 1.2;
const ARM_BLUE: f32 = 0.2;

@vertex fn vs(@builtin(vertex_index) vi: u32, i: In) -> Out {
  let c = quad_corner(vi) * EXTENT;
  let world = i.center + (i.u * c.x + i.v * c.y) * i.radius;
  let fade = smoothstep(i.radius * 0.3, i.radius * 0.8, length(i.center - F.cam));
  return Out(to_clip(to_view(world)), c, i.tint.rgb * fade, vec2f(i.arms, i.twist));
}

@fragment fn fs(in: Out) -> @location(0) vec4f {
  let r = length(in.p);
  let a = atan2(in.p.y, in.p.x);
  let phase = 2.0 * (a - in.spiral.y * log(max(r, 1e-3)));
  let dust = 0.45 + 0.55 * noise(vec3f(in.p * 9.0, in.spiral.x * 3.1));
  let arms = pow(0.5 + 0.5 * cos(phase), 5.0) * exp(-r * 3.0) * smoothstep(0.04, 0.22, r) * dust;
  let lane = pow(0.5 + 0.5 * cos(phase + 0.7), 10.0) * smoothstep(0.05, 0.3, r);
  let core = exp(-r * r * 30.0) * 1.5 + exp(-r * 6.0) * 0.3;
  let edge = 1.0 - smoothstep(0.75, EXTENT, r);
  let warm = vec3f(1.0, 0.86, 0.66) * length(in.tint);
  let c = (mix(in.tint, vec3f(0.5, 0.65, 1.0), ARM_BLUE) * arms * 1.1 + warm * core * 0.62) * (1.0 - lane * 0.75);
  return vec4f(c * edge * 0.9, 0.0);
}
