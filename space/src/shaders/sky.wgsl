@group(0) @binding(1) var sky: texture_2d<f32>;
@group(0) @binding(2) var samp: sampler;

struct Out {
  @builtin(position) pos: vec4f,
  @location(0) ndc: vec2f,
}

@vertex fn vs(@builtin(vertex_index) vi: u32) -> Out {
  let p = fullscreen(vi);
  return Out(vec4f(p, 0.0, 1.0), p);
}

@fragment fn fs(in: Out) -> @location(0) vec4f {
  let d = normalize(F.fwd + F.right * (in.ndc.x - F.shift) / F.fx + F.up * in.ndc.y / F.fy);
  let uv = vec2f(atan2(d.z, d.x) * 0.15915494 + 0.5, acos(clamp(d.y, -1.0, 1.0)) * 0.31830989);
  return vec4f(textureSampleLevel(sky, samp, uv, 0.0).rgb, 1.0);
}
