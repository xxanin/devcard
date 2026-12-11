use crate::math::*;
use core::f64::consts::TAU;

pub const SCALE: f64 = 250.0;
/// Wrapped star boxes (size, star count), one per travel scale, crossfaded by the camera's scale.
pub const LAYERS: [(f64, usize); 5] = [
    (300.0, 5000),
    (8000.0, 3000),
    (2.0e5, 5000),
    (5.0e6, 14000),
    (1.2e8, 6000),
];
/// Planet/moon instance bytes: center xyz, radius, sun xyz, seed (f32 each), surface rgba, detail rgba.
pub const BODY_BYTES: usize = 40;
const MOON_STYLE_BYTES: usize = 5;
const MOON_SEED_STEP: f64 = 3.7;
const MOON_DETAIL_LIFT: u8 = 60;
const GALAXY_STAR_TINT: f64 = 0.6;
const GALAXY_STARS: usize = 15000;
const GALAXY_BRIGHT: f64 = 0.45;
const BAND: V3 = v3(0.28, 0.93, 0.19);

const STAR_COLORS: [[u8; 3]; 5] = [
    [160, 185, 255],
    [205, 218, 255],
    [255, 247, 240],
    [255, 222, 180],
    [255, 190, 140],
];

struct Look {
    surface: [u8; 3],
    detail: [u8; 3],
    kind: u8,
    atmosphere: u8,
    tint: [u8; 3],
}

const RING: u8 = 4;
const HOLO: Look = Look {
    surface: [3, 16, 11],
    detail: [63, 214, 160],
    kind: 3,
    atmosphere: 150,
    tint: [63, 214, 160],
};

const LOOKS: [Look; 6] = [
    Look {
        surface: [150, 108, 68],
        detail: [228, 208, 172],
        kind: RING,
        atmosphere: 80,
        tint: [240, 196, 122],
    },
    Look {
        surface: [12, 34, 64],
        detail: [96, 98, 66],
        kind: 1,
        atmosphere: 170,
        tint: [120, 162, 240],
    },
    Look {
        surface: [84, 124, 134],
        detail: [202, 216, 210],
        kind: 0,
        atmosphere: 120,
        tint: [112, 214, 196],
    },
    Look {
        surface: [108, 48, 28],
        detail: [216, 166, 112],
        kind: 1,
        atmosphere: 80,
        tint: [240, 138, 118],
    },
    Look {
        surface: [96, 106, 92],
        detail: [206, 200, 178],
        kind: RING,
        atmosphere: 100,
        tint: [186, 214, 130],
    },
    Look {
        surface: [118, 58, 56],
        detail: [222, 182, 160],
        kind: 0,
        atmosphere: 110,
        tint: [214, 140, 200],
    },
];

pub struct Galaxy {
    pub center: V3,
    pub radius: f64,
    pub u: V3,
    pub v: V3,
    pub n: V3,
    pub arms: f64,
    pub twist: f64,
    pub tint: [u8; 3],
}

pub struct Moon {
    pub radius: f64,
    orbit: f64,
    speed: f64,
    phase: f64,
    tilt: f64,
    color: [u8; 3],
    glow: u8,
    kind: u8,
}

pub struct Body {
    pub center: V3,
    radius: f64,
    sun: V3,
    seed: f64,
    surface: [u8; 4],
    detail: [u8; 4],
}

impl Body {
    pub fn write(&self, w: &mut Bytes) {
        w.v(self.center)
            .f(self.radius)
            .v(self.sun)
            .f(self.seed)
            .rgba(self.surface)
            .rgba(self.detail);
    }
}

pub struct System {
    pub galaxy: Galaxy,
    pub planet: V3,
    pub radius: f64,
    pub sun: V3,
    pub view: V3,
    pub moons: Vec<Moon>,
    seed: f64,
    look: &'static Look,
    /// No galaxy around it; drawn as a wireframe hologram.
    pub rogue: bool,
}

pub fn wrap(p: V3, size: f64) -> V3 {
    v3(
        p.x.rem_euclid(size),
        p.y.rem_euclid(size),
        p.z.rem_euclid(size),
    )
}

pub fn planet_axis(seed: f64) -> V3 {
    v3((seed * 7.0).sin() * 0.35, 1.0, (seed * 7.0).cos() * 0.35).norm()
}

impl System {
    pub fn moon_pos(&self, i: usize, t: f64) -> V3 {
        let m = &self.moons[i];
        let axis = planet_axis(self.seed);
        let e1 = axis.cross(v3(0.0, 0.0, 1.0)).norm();
        let e2 = axis.cross(e1);
        let a = m.phase + t * m.speed;
        let tilted = e2 * m.tilt.cos() + axis * m.tilt.sin();
        self.planet + (e1 * a.cos() + tilted * a.sin()) * m.orbit
    }

    /// Planet and moons relative to the camera.
    pub fn bodies(&self, t: f64, cam: V3, out: &mut Vec<Body>) {
        let l = self.look;
        let sun = self.sun - cam;
        let [r, g, b] = l.surface;
        let [dr, dg, db] = l.detail;
        out.push(Body {
            center: self.planet - cam,
            radius: self.radius,
            sun,
            seed: self.seed,
            surface: [r, g, b, l.atmosphere],
            detail: [dr, dg, db, l.kind],
        });
        for (i, m) in self.moons.iter().enumerate() {
            let [r, g, b] = m.color;
            let lift = |c: u8| c / 2 + MOON_DETAIL_LIFT;
            out.push(Body {
                center: self.moon_pos(i, t) - cam,
                radius: m.radius,
                sun,
                seed: self.seed + i as f64 * MOON_SEED_STEP + 1.0,
                surface: [r, g, b, m.glow],
                detail: [lift(r), lift(g), lift(b), m.kind],
            });
        }
    }
}

pub struct Scene {
    pub systems: Vec<System>,
}

impl Scene {
    /// `style` holds MOON_STYLE_BYTES per moon in order: rgb, glow, size (128 = default).
    pub fn new(moon_counts: &[u32], style: &[u8], rogue: &[u8]) -> Scene {
        let mut rng = Rng(0x9e37_79b9);
        let mut styles = style.chunks_exact(MOON_STYLE_BYTES);
        let n = moon_counts.len().max(1) as f64;
        let systems = moon_counts
            .iter()
            .enumerate()
            .map(|(i, &moons)| {
                let r = ((i as f64 + 0.6) / n).sqrt();
                let a = i as f64 * 2.399_96 + 0.4;
                let depth = (480.0 + rng.f() * 280.0) * SCALE;
                let center = v3(
                    r * a.cos() * 0.6 * depth,
                    r * a.sin() * 0.34 * depth,
                    -depth,
                );
                let is_rogue = rogue.get(i).is_some_and(|&r| r != 0);
                let look = if is_rogue {
                    &HOLO
                } else {
                    &LOOKS[i % LOOKS.len()]
                };

                let normal = (-center.norm() * 0.85 + rng.unit() * 0.5).norm();
                let u = normal.cross(v3(0.0, 1.0, 0.0)).norm();
                let galaxy = Galaxy {
                    center,
                    radius: (60.0 + rng.f() * 22.0) * SCALE,
                    u,
                    v: normal.cross(u),
                    n: normal,
                    arms: (2.0 + rng.f() * 3.0).floor(),
                    twist: (2.2 + rng.f() * 1.6) * if rng.f() < 0.5 { -1.0 } else { 1.0 },
                    tint: look.tint,
                };

                let b = rng.f() * TAU;
                let planet = center
                    + (galaxy.u * b.cos() + galaxy.v * b.sin()) * (galaxy.radius * 0.6)
                    + normal * (galaxy.radius * 0.05);
                let out = (planet - center).norm();
                let side = out.cross(normal).norm();
                let view = (out + side * 0.35 + normal * 0.18).norm();
                let sun = planet + (side - view * 0.25 + normal * 0.35).norm() * 45.0;
                let radius = if look.kind == 1 { 1.8 } else { 2.3 };

                let moons = (0..moons)
                    .map(|j| {
                        let grey = 120 + (rng.f() * 80.0) as u8;
                        let size = rng.f();
                        let (color, glow, scale) = match styles.next() {
                            Some(&[r, g, b, glow, s]) => ([r, g, b], glow, s as f64 / 128.0),
                            _ => ([grey, grey - 10, grey - 25], 0, 1.0),
                        };
                        Moon {
                            radius: radius * (0.15 + size * 0.08) * scale,
                            orbit: radius * (2.4 + 0.8 * j as f64),
                            speed: 0.3 / (1.0 + j as f64 * 0.6),
                            phase: rng.f() * TAU,
                            tilt: (rng.f() - 0.5) * 0.35,
                            color,
                            glow,
                            kind: if is_rogue { 3 } else { 2 },
                        }
                    })
                    .collect();

                System {
                    galaxy,
                    planet,
                    radius,
                    sun,
                    view,
                    moons,
                    seed: i as f64 * 1.618 + 0.3,
                    look,
                    rogue: is_rogue,
                }
            })
            .collect();
        Scene { systems }
    }

    pub fn body_count(&self) -> usize {
        self.systems.iter().map(|s| 1 + s.moons.len()).sum()
    }

    /// Star instance: position, world radius, brightness, rgb + kind in alpha
    /// (0 fixed, 1 sun, 2.. wrapped layer).
    pub fn stars(&self) -> (Vec<u8>, u32) {
        let mut rng = Rng(0x1234_5677);
        let mut w = Bytes::default();
        let mut count = 0;
        let mut star =
            |w: &mut Bytes, p: V3, size: f64, bright: f64, [r, g, b]: [u8; 3], kind: u8| {
                w.v(p).f(size).f(bright).rgba([r, g, b, kind]);
                count += 1;
            };

        for (layer, &(size, n)) in LAYERS.iter().enumerate() {
            for i in 0..n {
                let mut p = v3(rng.f(), rng.f(), rng.f()) * size;
                if layer >= 3 && i % 2 == 0 {
                    let c = v3(0.5, 0.5, 0.5) * size;
                    p = c + (p - c) - BAND * ((p - c).dot(BAND) * 0.85);
                }
                let bright = 0.5 + 3.0 * rng.f().powi(8);
                let c = STAR_COLORS[(rng.f() * 5.0) as usize % 5];
                star(
                    &mut w,
                    p,
                    0.07 * size / LAYERS[0].0,
                    bright,
                    c,
                    2 + layer as u8,
                );
            }
        }

        for s in &self.systems {
            let g = &s.galaxy;
            for _ in 0..if s.rogue { 0 } else { GALAXY_STARS } {
                let roll = rng.f();
                if roll < 0.16 {
                    let p =
                        g.center + v3(rng.gauss(), rng.gauss(), rng.gauss()) * (g.radius * 0.07);
                    star(
                        &mut w,
                        p,
                        0.25 * SCALE,
                        (0.8 + rng.f()) * GALAXY_BRIGHT,
                        [255, 225, 180],
                        0,
                    );
                    continue;
                }
                let mut r = -(1.0 - rng.f()).ln() * 0.3;
                if r > 1.0 {
                    r = rng.f();
                }
                let r = r.max(0.03) * g.radius;
                let arm = (rng.f() * 2.0).floor();
                let a = arm * TAU / 2.0 + g.twist * (r / g.radius).ln() + rng.gauss() * 0.16;
                let h = rng.gauss() * g.radius * 0.025 * (1.0 - r / g.radius);
                let p = g.center + (g.u * a.cos() + g.v * a.sin()) * r + g.n * h;
                let (c, bright) = if roll > 0.95 {
                    ([255, 120, 160], 2.2)
                } else {
                    let k = rng.f() * 0.6;
                    let mix = |a: f64, b: f64, k: f64| a + (b - a) * k;
                    let [tr, tg, tb] = g.tint.map(f64::from);
                    let star = [(150.0, 235.0, tr), (180.0, 240.0, tg), (255.0, 255.0, tb)].map(
                        |(cool, warm, tint)| mix(mix(cool, warm, k), tint, GALAXY_STAR_TINT) as u8,
                    );
                    (star, 0.6 + rng.f())
                };
                star(&mut w, p, 0.25 * SCALE, bright * GALAXY_BRIGHT, c, 0);
            }
            star(&mut w, s.sun, 1.2, 6.0, [255, 236, 210], 1);
        }
        (w.0, count)
    }

    /// Galaxy haze instance: center, radius, u axis, arms, v axis, twist, tint.
    pub fn galaxies(&self) -> (Vec<u8>, u32) {
        let mut w = Bytes::default();
        let mut n = 0;
        for s in self.systems.iter().filter(|s| !s.rogue) {
            let g = &s.galaxy;
            let [r, gr, b] = g.tint;
            w.v(g.center)
                .f(g.radius)
                .v(g.u)
                .f(g.arms)
                .v(g.v)
                .f(g.twist)
                .rgba([r, gr, b, 255]);
            n += 1;
        }
        (w.0, n)
    }
}
