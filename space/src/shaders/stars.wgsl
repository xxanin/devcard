struct In {
  @location(0) pos: vec3f,
  @location(1) size: f32,
  @location(2) bright: f32,
  @location(3) color: vec4f,
}

struct Out {
  @builtin(position) pos: vec4f,
  @location(0) local: vec2f,
  @location(1) color: vec3f,
  @location(2) @interpolate(flat) shape: vec3f,
}

const FIXED: u32 = 0u;
const SUN: u32 = 1u;
const CLOSE: f32 = 0.2;

fn screen(v: vec3f, fx: f32, fy: f32, shift: f32) -> vec2f {
  return vec2f(v.x * fx + shift * v.z, v.y * fy) / v.z * F.res * 0.5;
}

@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32, i: In) -> Out {
  var out: Out;
  out.pos = vec4f(0.0, 0.0, 2.0, 1.0);
  let kind = u32(i.color.a * 255.0 + 0.5);

  var rel: vec3f;
  var fade = 1.0;
  if (kind >= 2u) {
    let layer = F.layers[kind - 2u];
    let size = F.boxes[kind - 2u].x;
    rel = (fract((i.pos - layer.xyz) / size + 0.5) - 0.5) * size;
    fade = smoothstep(size * 0.5, size * 0.3, length(rel)) * layer.w;
  } else {
    rel = (i.pos - F.cam) - F.cam_lo;
    if (kind == FIXED) {
      fade = smoothstep(i.size * 8.0, i.size * 40.0, length(rel));
    }
  }

  let head = view_of(rel);
  if (head.z < CLOSE || fade <= 0.0) {
    return out;
  }
  let hs = screen(head, F.fx, F.fy, F.shift);
  let before = rel - F.prev_delta;
  let tail = vec3f(dot(before, F.prev_right), dot(before, F.prev_up), dot(before, F.prev_fwd));
  var ts = hs;
  if (tail.z > CLOSE && kind != SUN) {
    ts = screen(tail, F.prev_fx, F.prev_fy, F.prev_shift);
  }

  let min_r = 0.9 * F.dpr;
  var r = i.size * F.fy * F.res.y * 0.5 / head.z;
  var intensity = fade * i.bright;
  if (r < min_r) {
    intensity *= max((r / min_r) * (r / min_r), select(0.0, 0.12, kind == SUN));
    r = min_r;
  }
  let cap = select(1.4, 260.0, kind == SUN) * F.dpr;
  if (r > cap && kind == FIXED) {
    intensity *= sqrt(cap / r);
    r = cap;
  } else if (r > cap) {
    intensity *= min(r / cap, 1.8);
    r = cap;
  }

  var seg = hs - ts;
  let max_len = F.res.y * 0.6;
  if (length(seg) > max_len) {
    seg *= max_len / length(seg);
  }
  let len = length(seg);
  let dir = select(vec2f(1.0, 0.0), seg / len, len > 0.01);
  let half_len = len * 0.5;
  let reach = r * select(2.5, 12.0, kind == SUN);
  let c = quad_corner(vi);
  let local = vec2f(c.x * (half_len + reach), c.y * reach);
  let center = hs - seg * 0.5;
  let p = center + dir * local.x + vec2f(-dir.y, dir.x) * local.y;

  if (kind >= 2u) {
    let k = f32(ii);
    intensity *= 0.75 + 0.25 * sin(F.time * (1.0 + 3.0 * hash1(k)) + 6.283 * hash1(k + 1.7));
  }
  intensity *= r / (r + half_len * 0.5);
  if (intensity < 0.004) {
    return out;
  }

  out.pos = vec4f(p / (F.res * 0.5), 0.5, 1.0);
  out.local = local;
  out.color = i.color.rgb * intensity;
  out.shape = vec3f(half_len, r, f32(kind == SUN));
  return out;
}

@fragment fn fs(in: Out) -> @location(0) vec4f {
  let q = vec2f(max(abs(in.local.x) - in.shape.x, 0.0), in.local.y) / in.shape.y;
  let d2 = dot(q, q);
  var v = exp(-d2 * 1.8) + 0.05 * exp(-sqrt(d2) * 1.3);
  if (in.shape.z > 0.5) {
    let a = abs(in.local) / in.shape.y;
    let window = pow(saturate(1.0 - length(a) / 12.0), 2.0);
    v += (0.5 * exp(-a.y * 4.0 - a.x * 0.45) + 0.12 / (1.0 + d2 * 0.6)) * window;
  }
  return vec4f(in.color * v, 0.0);
}
