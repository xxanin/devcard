@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var samp: sampler;

const THRESHOLD: f32 = 1.1;
const KNEE: f32 = 0.6;
const TAPS: i32 = 6;
const SPREAD_CSS_PX: f32 = 1.5;
const SIGMA: f32 = 3.2;

@vertex fn vs(@builtin(vertex_index) vi: u32) -> @builtin(position) vec4f {
  return vec4f(fullscreen(vi), 0.0, 1.0);
}

// Soft-knee bright pass: a quadratic ramp across the knee, linear above it, so the glow
// fades in instead of switching on at the threshold.
@fragment fn bright(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let c = textureSampleLevel(src, samp, pos.xy / vec2f(textureDimensions(src) / 2u), 0.0).rgb * F.exposure;
  let peak = max(c.r, max(c.g, c.b));
  let soft = clamp(peak - THRESHOLD + KNEE, 0.0, 2.0 * KNEE);
  let weight = max(soft * soft / (4.0 * KNEE), peak - THRESHOLD) / max(peak, 1e-4);
  return vec4f(c * weight, 1.0);
}

fn blur(pos: vec2f, dir: vec2f) -> vec4f {
  let texel = 1.0 / vec2f(textureDimensions(src));
  let step = dir * texel * SPREAD_CSS_PX * F.dpr * 0.5;
  var sum = vec3f(0.0);
  var total = 0.0;
  for (var i = -TAPS; i <= TAPS; i++) {
    let w = exp(-f32(i * i) / (2.0 * SIGMA * SIGMA));
    sum += textureSampleLevel(src, samp, pos * texel + step * f32(i), 0.0).rgb * w;
    total += w;
  }
  return vec4f(sum / total, 1.0);
}

@fragment fn blur_x(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  return blur(pos.xy, vec2f(1.0, 0.0));
}

@fragment fn blur_y(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  return blur(pos.xy, vec2f(0.0, 1.0));
}
