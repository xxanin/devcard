const SKY_SIZE = vec2f(2048.0, 1024.0);
const BAND = vec3f(0.28, 0.93, 0.19);

@vertex fn vs(@builtin(vertex_index) vi: u32) -> @builtin(position) vec4f {
  return vec4f(fullscreen(vi), 0.0, 1.0);
}

@fragment fn fs(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let uv = pos.xy / SKY_SIZE;
  let phi = (uv.x - 0.5) * 6.2831853;
  let theta = uv.y * 3.1415927;
  let d = vec3f(sin(theta) * cos(phi), cos(theta), sin(theta) * sin(phi));

  let warp = vec3f(fbm(d * 2.0, 5), fbm(d * 2.0 + 5.2, 5), fbm(d * 2.0 + 9.1, 5));
  let cloud = fbm(d * 3.0 + warp * 2.2, 6);
  let wisps = fbm(d * 4.5 - warp * 1.6 + 3.3, 6);
  let b = dot(d, normalize(BAND));
  let band = exp(-b * b * 16.0);
  let dust = smoothstep(0.42, 0.72, fbm(d * 7.0 + warp, 5));

  var c = vec3f(0.003, 0.003, 0.004);
  c += vec3f(0.11, 0.06, 0.035) * pow(cloud, 4.5) * 1.5;
  c += vec3f(0.015, 0.065, 0.085) * pow(wisps, 5.5) * 2.6;
  c += vec3f(0.5, 0.45, 0.4) * band * (0.2 + 0.8 * cloud) * 0.07 * (1.0 - dust * 0.9);
  c += vec3f(0.6, 0.26, 0.12) * pow(max(cloud * wisps * 2.0 - 0.5, 0.0), 2.0) * 0.45;
  return vec4f(c, 1.0);
}
