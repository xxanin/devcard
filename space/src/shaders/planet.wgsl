struct In {
  @location(0) center: vec3f,
  @location(1) radius: f32,
  @location(2) sun: vec3f,
  @location(3) seed: f32,
  @location(4) surface: vec4f,
  @location(5) detail: vec4f,
}

struct Out {
  @builtin(position) pos: vec4f,
  @location(0) world: vec3f,
  @location(1) @interpolate(flat) center: vec4f,
  @location(2) @interpolate(flat) sun: vec4f,
  @location(3) @interpolate(flat) surface: vec4f,
  @location(4) @interpolate(flat) detail: vec4f,
  @location(5) @interpolate(flat) fade: f32,
}

const GAS: u32 = 0u;
const TERRAN: u32 = 1u;
const RING: u32 = 4u;
const HOLO: u32 = 3u;

fn planet_axis(seed: f32) -> vec3f {
  return normalize(vec3f(sin(seed * 7.0) * 0.35, 1.0, cos(seed * 7.0) * 0.35));
}

fn kind_of(detail: vec4f) -> u32 {
  return u32(detail.a * 255.0 + 0.5);
}

@vertex fn vs(@builtin(vertex_index) vi: u32, i: In) -> Out {
  let extent = select(1.35, 2.7, (kind_of(i.detail) & RING) != 0u) * i.radius;
  let d = max(length(i.center), extent * 1.05);
  let s = extent * d / sqrt(d * d - extent * extent) * 1.15;
  let c = quad_corner(vi);
  let world = i.center + (F.right * c.x + F.up * c.y) * s;
  let px = i.radius * F.fy * F.res.y * 0.5 / d;
  let fade = smoothstep(2.0, 6.0, px / F.dpr);
  return Out(to_clip(view_of(world)), world, vec4f(i.center, i.radius), vec4f(i.sun, i.seed), i.surface, i.detail, fade);
}

fn surface_color(n: vec3f, rd: vec3f, light: vec3f, i: Out) -> vec3f {
  let seed = i.sun.w;
  let kind = kind_of(i.detail) & 3u;
  let axis = planet_axis(seed);
  let tx = normalize(cross(axis, vec3f(0.0, 0.0, 1.0)));
  let tz = cross(axis, tx);
  let spin = F.time * 0.04 + seed * 10.0;
  let x = dot(n, tx);
  let z = dot(n, tz);
  let lp = vec3f(x * cos(spin) - z * sin(spin), dot(n, axis), x * sin(spin) + z * cos(spin));

  let ndl = dot(n, light);
  let diffuse = smoothstep(-0.12, 0.5, ndl) * (0.3 + 0.7 * max(ndl, 0.0));
  var base: vec3f;
  var emit = vec3f(0.0);

  if (kind == GAS) {
    let w = fbm(lp * 2.5 + seed, 4);
    let streaks = fbm(vec3f(lp.x * 2.0, lp.y * 28.0 + w * 3.0, lp.z * 2.0) + seed, 4);
    let band = 0.5 + 0.5 * sin(lp.y * 18.0 + w * 5.0 + seed);
    base = mix(i.surface.rgb, i.detail.rgb, smoothstep(0.15, 0.85, band * 0.6 + streaks * 0.7 - 0.15));
    base *= 0.8 + 0.4 * streaks;
  } else if (kind == TERRAN) {
    let h = fbm(lp * 2.2 + seed, 5);
    let land = smoothstep(0.5, 0.54, h);
    base = mix(i.surface.rgb * (0.6 + 0.8 * h), i.detail.rgb * (0.7 + 0.9 * (h - 0.5)), land);
    let clouds = smoothstep(0.52, 0.78, fbm(lp * 3.4 + vec3f(F.time * 0.012, 0.0, 7.0), 4));
    base = mix(base, vec3f(0.92), clouds * 0.85);
    let spec = pow(max(dot(reflect(light, n), rd), 0.0), 40.0) * (1.0 - land) * (1.0 - clouds);
    emit += vec3f(0.9, 0.9, 1.0) * spec * 0.6 * step(0.0, ndl);
    let night = smoothstep(0.05, -0.25, ndl);
    let cluster = smoothstep(0.45, 0.75, noise(lp * 10.0 + seed));
    let city = cluster * smoothstep(0.7, 0.95, noise(lp * 160.0)) * land * (1.0 - clouds);
    let neon = mix(vec3f(1.0, 0.55, 0.18), vec3f(0.85, 0.9, 1.0), smoothstep(0.62, 0.8, noise(lp * 6.0)));
    emit += neon * city * night * 3.0;
  } else if (kind == HOLO) {
    let lat = asin(clamp(lp.y, -1.0, 1.0)) * 5.73;
    let lon = atan2(lp.z, lp.x) * 3.82;
    let dl = min(fract(lat), 1.0 - fract(lat));
    let dm = min(fract(lon), 1.0 - fract(lon));
    let grid = max(1.0 - smoothstep(0.02, 0.07, dl), (1.0 - smoothstep(0.02, 0.07, dm)) * sqrt(max(1.0 - lp.y * lp.y, 0.0)));
    let band = exp(-pow((lp.y - sin(F.time * 0.5 + seed)) * 7.0, 2.0));
    let scan = 0.85 + 0.15 * sin(dot(n, axis) * 220.0 - F.time * 6.0);
    let rim = pow(1.0 - max(dot(n, -rd), 0.0), 2.0);
    return i.surface.rgb + i.detail.rgb * (grid * 1.6 + band * 0.35 + rim * 0.6) * scan;
  } else {
    let h = fbm(lp * 5.0 + seed, 6);
    base = mix(i.surface.rgb * 0.5, i.detail.rgb, smoothstep(0.3, 0.7, h)) * (0.75 + 0.5 * fbm(lp * 18.0, 3));
  }

  let atmo = mix(i.detail.rgb, vec3f(0.6, 0.8, 1.0), 0.4) * i.surface.a;
  let rim = pow(1.0 - max(dot(n, -rd), 0.0), 3.0) * smoothstep(-0.3, 0.4, ndl);
  return base * (diffuse + 0.012) + emit + atmo * rim * 1.6;
}

@fragment fn fs(i: Out) -> @location(0) vec4f {
  let center = i.center.xyz;
  let r = i.center.w;
  let rd = normalize(i.world);
  let oc = -center;
  let b = dot(oc, rd);
  let h = b * b - (dot(oc, oc) - r * r);
  let light = normalize(i.sun.xyz - center);
  let atmo = mix(i.detail.rgb, vec3f(0.6, 0.8, 1.0), 0.4) * i.surface.a;

  // Coverage from the ray's closest approach to the centre, measured in pixels at that depth,
  // so the limb fades over one pixel instead of stepping.
  let closest = oc - rd * b;
  let miss = length(closest);
  let pixel = max(-b, 1e-3) / (F.fy * F.res.y * 0.5);
  let cover = select(0.0, clamp((r - miss) / pixel + 0.5, 0.0, 1.0), b < 0.0);

  var out = vec4f(0.0);
  var t_hit = 1e9;
  if (cover > 0.0) {
    let t_surface = -b - sqrt(max(h, 0.0));
    let n = normalize(oc + rd * t_surface);
    out = vec4f(surface_color(n, rd, light, i) * cover, cover);
    if (cover > 0.5) {
      t_hit = t_surface;
    }
  }
  if (b < 0.0 && cover < 1.0) {
    let dm = max(miss / r, 1.0);
    let lit = smoothstep(-0.4, 0.6, dot(closest / max(miss, 1e-6), light));
    out += vec4f(atmo * exp(-(dm - 1.0) * 14.0) * lit * 0.9 * (1.0 - cover), 0.0);
  }

  if ((kind_of(i.detail) & RING) != 0u) {
    let axis = planet_axis(i.sun.w);
    let tr = -dot(oc, axis) / dot(rd, axis);
    if (tr > 0.0 && tr < t_hit) {
      let q = oc + rd * tr;
      let rr = length(q) / r;
      let bands = 0.55 + 0.45 * sin(rr * 38.0 + sin(rr * 11.0) * 2.0);
      let density = bands * smoothstep(1.45, 1.6, rr) * smoothstep(2.6, 2.35, rr) * (0.6 + 0.4 * noise(vec3f(rr * 90.0)));
      let bq = dot(q, light);
      let shadow = select(1.0, 0.08, bq < 0.0 && bq * bq - dot(q, q) + r * r > 0.0);
      let shade = (0.25 + 0.75 * abs(dot(axis, light))) * shadow;
      let a = density * 0.65;
      out = vec4f(i.detail.rgb * 0.8 * shade * a, a) + out * (1.0 - a);
    }
  }
  return out * i.fade;
}
