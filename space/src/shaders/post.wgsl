@group(0) @binding(1) var hdr: texture_2d<f32>;
@group(0) @binding(2) var samp: sampler;
@group(0) @binding(3) var bloom: texture_2d<f32>;

const BLUR_TAPS: i32 = 8;
const BLOOM_STRENGTH: f32 = 0.5;

@vertex fn vs(@builtin(vertex_index) vi: u32) -> @builtin(position) vec4f {
  return vec4f(fullscreen(vi), 0.0, 1.0);
}

fn aces(x: vec3f) -> vec3f {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0));
}

fn tap(uv: vec2f) -> vec3f {
  return textureSampleLevel(hdr, samp, uv, 0.0).rgb;
}

fn ray_of(ndc: vec2f) -> vec3f {
  return normalize(vec3f((ndc.x - F.shift) / F.fx, ndc.y / F.fy, 1.0));
}

@fragment fn fs(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let uv0 = pos.xy / F.res;
  let center = vec2f(0.5 + F.shift * 0.5, 0.5);
  let foe = vec2f(F.foe.x * 0.5 + 0.5, 0.5 - F.foe.y * 0.5);

  // Relativistic aberration: the scene rendered in the rest frame is resampled at the angle
  // each observed ray came from, so everything crowds toward the direction of travel.
  let beta = 0.72 * pow(F.warp, 1.5);
  let gamma = inverseSqrt(max(1.0 - beta * beta, 1e-4));
  let ray = ray_of(vec2f(uv0.x * 2.0 - 1.0, 1.0 - uv0.y * 2.0));
  // foe.z < 0 means the camera is backing up: the projected point is where it is moving away from.
  let v = ray_of(F.foe.xy) * select(1.0, -1.0, F.foe.z < 0.0);
  let cos_obs = clamp(dot(ray, v), -1.0, 1.0);
  let cos_src = (cos_obs - beta) / (1.0 - beta * cos_obs);
  let side = ray - v * cos_obs;
  let perp = select(vec3f(0.0), normalize(side), length(side) > 1e-5);
  let src = v * cos_src + perp * sqrt(max(1.0 - cos_src * cos_src, 0.0));
  var uv = uv0;
  var seen = 1.0;
  if (beta > 0.001) {
    let z = max(src.z, 0.15);
    var ndc = vec2f(src.x / z * F.fx + F.shift, src.y / z * F.fy);
    // Squash anything that would sample off-screen back onto it with a soft knee instead of a hard clamp.
    let over = max(abs(ndc.x), abs(ndc.y));
    let knee = 0.55;
    if (over > knee) {
      let soft = knee + (1.0 - knee) * tanh((over - knee) / (1.0 - knee));
      ndc = F.foe.xy + (ndc - F.foe.xy) * (soft / over);
    }
    uv = vec2f(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5);
    seen = mix(0.55, 1.0, smoothstep(0.0, 0.4, src.z));
  }

  var c = tap(uv);
  if (F.blur > 0.01) {
    let reach = (uv - foe) * F.blur * (0.028 + 0.05 * beta);
    c = vec3f(0.0);
    for (var i = 0; i < BLUR_TAPS; i++) {
      let o = reach * f32(i) / f32(BLUR_TAPS - 1);
      c += vec3f(tap(uv - o * 1.2).r, tap(uv - o).g, tap(uv - o * 0.8).b);
    }
    c /= f32(BLUR_TAPS);
  }

  // Doppler factor seen along this ray: blueshift and beaming ahead, redshift and dimming aside.
  let dop = gamma * (1.0 + beta * cos_src);
  let shift = clamp(log2(dop), -1.5, 1.5);
  let tint = mix(vec3f(1.0), select(vec3f(1.5, 0.62, 0.32), vec3f(0.5, 0.78, 1.6), shift > 0.0), min(abs(shift), 1.0) * beta);
  c *= tint * clamp(pow(dop, 1.4), 0.45, 3.0) * seen;
  let glow = textureSampleLevel(bloom, samp, uv, 0.0).rgb * BLOOM_STRENGTH;
  c = aces(c * F.exposure + glow);

  let luma = dot(c, vec3f(0.2126, 0.7152, 0.0722));
  c = mix(vec3f(luma), c, 0.74);
  c *= mix(vec3f(0.86, 1.04, 1.0), vec3f(1.03, 1.01, 0.93), smoothstep(0.0, 0.5, luma));
  let vig = length((uv0 - center) * vec2f(F.res.x / F.res.y, 1.0));
  c *= 1.0 - 0.4 * smoothstep(0.3, 1.3, vig);

  c = pow(c, vec3f(1.0 / 2.2));
  c *= 1.0 - 0.045 * (0.5 + 0.5 * sin(pos.y * 3.1415927 / F.dpr));
  c += (hash3(vec3f(pos.xy, fract(F.time) * 61.0)) - 0.5) * 0.03;
  return vec4f(c, 1.0);
}
