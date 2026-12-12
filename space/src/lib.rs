mod flight;
mod gpu;
mod math;
mod scene;

use flight::Flight;
use gpu::{Gpu, UNIFORM_FLOATS};
use math::*;
use scene::{Body, LAYERS, Scene};
use wasm_bindgen::prelude::*;

const UP: V3 = v3(0.0, 1.0, 0.0);
const HOME_LOOK: V3 = v3(0.0, 0.0, -600.0 * scene::SCALE);
const INTRO_FROM: V3 = v3(0.0, 0.0, 4.0e7);
const SHUTTER: f64 = 0.03;
const WARP_RATE: f64 = 5.0;
const BLEND: f64 = 0.55;
const MAX_TRAIL: usize = 4;
const BANK_GAIN: f64 = 0.15;
const MAX_BANK: f64 = 0.25;
const ROLL_RATE: f64 = 4.0;
const FOV_DEGREES: f64 = 55.0;
const WARP_FOV_DEGREES: f64 = 22.0;
const SHORT_JUMP: f64 = 200.0;
const LONG_JUMP: f64 = 5000.0;
const FOE_LIMIT: f64 = 2.5;
const EXPOSURE_RAMP: f64 = 0.35;
const WARP_EXPOSURE: f64 = 0.2;
const POSE_STEP: f64 = 1.0 / 240.0;
const HOME_DRIFT_RATE: V3 = v3(0.07, 0.05, 0.06);
const HOME_DRIFT_REACH: V3 = v3(6.0, 3.0, 4.0);
const MOON_VIEW_PULL: f64 = 0.6;
const MOON_NORMAL_PULL: f64 = 0.35;
const MOON_STANDOFF: f64 = 9.0;
const PLANET_STANDOFF: f64 = 7.0;
const MOON_LABELS_FAR: f64 = 60.0;
const MOON_LABELS_NEAR: f64 = 25.0;
const GALAXY_LABEL_INSIDE: f64 = 1.8;
const GALAXY_LABEL_OUTSIDE: f64 = 3.0;
const GALAXY_LABEL_MIN_PX: f64 = 25.0;
const GALAXY_LABEL_FULL_PX: f64 = 70.0;
const NEAR_CLIP: f64 = 0.5;
const RADAR_DECADES: f64 = 8.0;
const BLIP_GALAXY: f64 = 0.0;
const BLIP_SUN: f64 = 1.0;
const BLIP_PLANET: f64 = 2.0;
const BLIP_MOON: f64 = 3.0;
const BLIP_FOCUSED: f64 = 4.0;
const BLIP_HIDDEN: f64 = -1.0;
const LABEL_STRIDE: usize = 4;
const BLIP_STRIDE: usize = 3;
const TELEMETRY_LENGTH: usize = 8;

#[derive(Clone, Copy, PartialEq)]
struct Focus {
    link: i32,
    moon: i32,
}

const HOME: Focus = Focus { link: -1, moon: -1 };

/// An earlier flight still blending out after a retarget.
#[derive(Clone, Copy)]
struct Leg {
    flight: Flight,
    focus: Focus,
    start: f64,
}

#[wasm_bindgen]
pub struct Space {
    gpu: Gpu,
    scene: Scene,
    flight: Flight,
    trail: Vec<Leg>,
    leg_start: f64,
    gain: f64,
    hidden: Vec<bool>,
    pos: V3,
    fwd: V3,
    vel: V3,
    roll: f64,
    warp: f64,
    focus: Focus,
    calm: bool,
    epoch: Option<f64>,
    time: f64,
    css: (f64, f64),
    px: (f64, f64),
    dpr: f64,
    panel: f64,
    bodies: Vec<Body>,
    body_bytes: Vec<u8>,
}

struct Pose {
    pos: V3,
    fwd: V3,
    vel: V3,
    look: V3,
    scale: f64,
    gain: f64,
}

impl Pose {
    fn warp(&self) -> f64 {
        (self.vel.len() / self.scale / WARP_RATE).min(1.0) * self.gain
    }
}

struct View {
    right: V3,
    up: V3,
    fwd: V3,
    fx: f64,
    fy: f64,
    shift: f64,
}

impl View {
    fn uniform(&self) -> [f64; 12] {
        let (r, u, f) = (self.right, self.up, self.fwd);
        [
            r.x, r.y, r.z, self.fx, u.x, u.y, u.z, self.fy, f.x, f.y, f.z, self.shift,
        ]
    }
}

#[wasm_bindgen]
pub async fn start(
    canvas: web_sys::HtmlCanvasElement,
    moons: Vec<u32>,
    style: Vec<u8>,
    rogue: Vec<u8>,
) -> Result<Space, JsValue> {
    let scene = Scene::new(&moons, &style, &rogue);
    let hidden = scene.systems.iter().map(|s| s.rogue).collect();
    let gpu = Gpu::new(&canvas, &scene).await?;
    let mut space = Space {
        gpu,
        scene,
        flight: Flight::intro(INTRO_FROM, V3::default(), 1.0),
        trail: Vec::new(),
        leg_start: 0.0,
        gain: 1.0,
        hidden,
        pos: INTRO_FROM,
        fwd: v3(0.0, 0.0, -1.0),
        vel: V3::default(),
        roll: 0.0,
        warp: 0.0,
        focus: HOME,
        calm: false,
        epoch: None,
        time: 0.0,
        css: (1.0, 1.0),
        px: (1.0, 1.0),
        dpr: 1.0,
        panel: 0.0,
        bodies: Vec::new(),
        body_bytes: Vec::new(),
    };
    space.intro();
    Ok(space)
}

#[wasm_bindgen]
impl Space {
    /// `panel` is the fraction of the width covered by the UI panel on the right.
    pub fn resize(&mut self, width: u32, height: u32, dpr: f64, panel: f64) -> Result<(), JsValue> {
        self.px = (width as f64, height as f64);
        self.css = (width as f64 / dpr, height as f64 / dpr);
        self.dpr = dpr;
        self.panel = panel;
        self.gpu.resize(width, height)
    }

    pub fn intro(&mut self) {
        let home_scale = HOME_LOOK.len();
        self.flight = Flight::intro(INTRO_FROM, V3::default(), home_scale);
        self.trail.clear();
        self.leg_start = 0.0;
        self.gain = 1.0;
        self.pos = INTRO_FROM;
        self.fwd = v3(0.0, 0.0, -1.0);
        self.vel = V3::default();
        self.focus = HOME;
        self.epoch = None;
        self.time = 0.0;
    }

    pub fn focus(&mut self, link: i32, moon: i32) {
        let focus = Focus { link, moon };
        if self.focus == focus {
            return;
        }
        let from_scale = (self.target(self.time).1 - self.pos).len();
        self.trail.push(Leg {
            flight: self.flight,
            focus: self.focus,
            start: self.leg_start,
        });
        if self.trail.len() > MAX_TRAIL {
            self.trail.remove(0);
        }
        self.focus = focus;
        self.leg_start = self.time;
        let (goal, look) = self.target(self.time);
        self.gain = smoothstep(SHORT_JUMP, LONG_JUMP, (goal - self.pos).len());
        self.flight = Flight::jump(
            self.pos, self.fwd, self.vel, goal, look, from_scale, self.time,
        );
    }

    pub fn reveal(&mut self, link: usize) {
        if let Some(h) = self.hidden.get_mut(link) {
            *h = false;
        }
    }

    pub fn blip_count(&self) -> usize {
        self.scene.systems.iter().map(|s| 3 + s.moons.len()).sum()
    }

    /// Reduced motion: the camera still flies, without the warp styling.
    pub fn set_calm(&mut self, on: bool) {
        self.calm = on;
    }

    pub fn is_lost(&self) -> bool {
        self.gpu.is_lost()
    }

    /// Fills `out` with (x, y, alpha, screen radius) per galaxy, then per moon, then 8 telemetry
    /// values: speed, range to target, flight time left, warp, radar cone half-angle, and the
    /// focused link's planet screen x, y and radius (all 0 when no link is focused),
    /// then (x, y, kind) radar blips per galaxy, sun, planet and moon.
    pub fn frame(&mut self, now_ms: f64, out: &mut [f64]) -> Result<(), JsValue> {
        let now = now_ms / 1000.0;
        let t = now - *self.epoch.get_or_insert(now);
        let dt = (t - self.time).clamp(0.0, 0.05);
        self.time = t;
        let starts = self
            .trail
            .iter()
            .skip(1)
            .map(|leg| leg.start)
            .chain([self.leg_start]);
        let settled = starts
            .enumerate()
            .filter(|&(_, s)| t - s >= BLEND + SHUTTER)
            .last()
            .map_or(0, |(i, _)| i + 1);
        self.trail.drain(..settled.min(self.trail.len()));

        let pose = self.pose(t);
        let prev = if self.calm {
            self.pose(t)
        } else {
            self.pose(t - SHUTTER)
        };
        let right = pose.fwd.cross(UP).norm();
        let bank = if self.calm {
            0.0
        } else {
            (-(pose.fwd - prev.fwd).dot(right) / SHUTTER * BANK_GAIN).clamp(-MAX_BANK, MAX_BANK)
        };
        self.roll += (bank - self.roll) * (dt * ROLL_RATE).min(1.0);
        let view = self.view(&pose);
        let prev_view = self.view(&prev);

        self.pos = pose.pos;
        self.fwd = pose.fwd;
        self.vel = pose.vel;
        self.warp = pose.warp();
        let styled_warp = if self.calm { 0.0 } else { self.warp };

        let v = pose.vel;
        let (vx, vy, vz) = (v.dot(view.right), v.dot(view.up), v.dot(view.fwd));
        let foe = if vz.abs() > 1e-9 {
            (
                (view.fx * vx / vz + view.shift).clamp(-FOE_LIMIT, FOE_LIMIT),
                (view.fy * vy / vz).clamp(-FOE_LIMIT, FOE_LIMIT),
            )
        } else {
            (0.0, 0.0)
        };
        let blur = if self.calm {
            0.0
        } else {
            (vz.abs() / pose.scale / WARP_RATE).min(1.0) * pose.gain
        };

        let p = pose.pos;
        let hi = v3(p.x as f32 as f64, p.y as f32 as f64, p.z as f32 as f64);
        let lo = p - hi;
        let delta = prev.pos - pose.pos;
        let exposure = smoothstep(0.0, EXPOSURE_RAMP, t) * (1.0 + WARP_EXPOSURE * styled_warp);
        let mut uniforms = [0.0f32; UNIFORM_FLOATS];
        let mut filled = 0;
        let mut put = |values: &[f64]| {
            for &x in values {
                uniforms[filled] = x as f32;
                filled += 1;
            }
        };
        put(&[hi.x, hi.y, hi.z, t]);
        put(&view.uniform());
        put(&[
            delta.x,
            delta.y,
            delta.z,
            exposure,
            self.px.0,
            self.px.1,
            styled_warp,
            self.dpr,
        ]);
        put(&[lo.x, lo.y, lo.z, blur]);
        put(&prev_view.uniform());
        put(&[foe.0, foe.1, if vz < 0.0 { -1.0 } else { 1.0 }, 0.0]);
        for &(size, _) in &LAYERS {
            let origin = scene::wrap(p, size);
            put(&[
                origin.x,
                origin.y,
                origin.z,
                smoothstep(size / 3.0, size / 12.0, pose.scale),
            ]);
        }
        for &(size, _) in &LAYERS {
            put(&[size, 0.0, 0.0, 0.0]);
        }

        self.bodies.clear();
        for (s, _) in self
            .scene
            .systems
            .iter()
            .zip(&self.hidden)
            .filter(|(_, h)| !**h)
        {
            s.bodies(t, p, &mut self.bodies);
        }
        self.bodies
            .sort_by(|a, b| b.center.len().total_cmp(&a.center.len()));
        let mut bytes = Bytes(core::mem::take(&mut self.body_bytes));
        bytes.0.clear();
        for body in &self.bodies {
            body.write(&mut bytes);
        }
        self.body_bytes = bytes.0;
        self.gpu.render(&uniforms, &self.body_bytes)?;

        let n = self.write_labels(&view, t, exposure.min(1.0), out);
        if let Some(tail) = out.get_mut(n..n + TELEMETRY_LENGTH) {
            let cone = (1.0 / view.fx).atan();
            let eta = self.flight.remaining(t);
            let planet = self.focused_planet(&view);
            tail.copy_from_slice(&[
                v.len(),
                (pose.look - p).len(),
                eta,
                self.warp,
                cone,
                planet.x,
                planet.y,
                planet.radius,
            ]);
        }
        if let Some(rest) = out.get_mut(n + TELEMETRY_LENGTH..) {
            self.write_blips(&view, t, rest);
        }
        Ok(())
    }
}

struct ScreenDisc {
    x: f64,
    y: f64,
    radius: f64,
}

const NO_DISC: ScreenDisc = ScreenDisc {
    x: 0.0,
    y: 0.0,
    radius: 0.0,
};

impl Space {
    /// Samples every live flight and folds them newest-last, each fading in over `BLEND`
    /// from its start, so retargets keep the momentum and turn of the flight they interrupt.
    fn pose(&self, t: f64) -> Pose {
        let leg = |flight: &Flight, focus: Focus, t: f64| {
            let (goal, look) = self.target_for(focus, t);
            let (pos, fwd) = flight.sample(t, goal, look);
            (pos, fwd, flight.scale(pos, goal).ln(), look)
        };
        let sample = |t: f64| {
            let (first, rest) = match self.trail.first() {
                Some(oldest) => (leg(&oldest.flight, oldest.focus, t), &self.trail[1..]),
                None => (leg(&self.flight, self.focus, t), &self.trail[..0]),
            };
            let current = (!self.trail.is_empty()).then_some(Leg {
                flight: self.flight,
                focus: self.focus,
                start: self.leg_start,
            });
            rest.iter()
                .copied()
                .chain(current)
                .fold(first, |(p, f, s, _), newer| {
                    let (np, nf, ns, nl) = leg(&newer.flight, newer.focus, t);
                    let w = smoothstep(0.0, BLEND, t - newer.start);
                    (
                        p + (np - p) * w,
                        (f + (nf - f) * w).norm(),
                        s + (ns - s) * w,
                        nl,
                    )
                })
        };
        let (pos, fwd, scale, look) = sample(t);
        let vel = (pos - sample(t - POSE_STEP).0) * (1.0 / POSE_STEP);
        let warping = self
            .trail
            .iter()
            .map(|leg| leg.flight.warping(t))
            .fold(self.flight.warping(t), f64::max);
        Pose {
            pos,
            fwd,
            vel,
            look,
            scale: scale.exp(),
            gain: self.gain * warping,
        }
    }

    fn view(&self, pose: &Pose) -> View {
        let right = pose.fwd.cross(UP).norm();
        let up = right.cross(pose.fwd);
        let (sin, cos) = self.roll.sin_cos();
        let warp = if self.calm { 0.0 } else { pose.warp() };
        let fy = 1.0 / ((FOV_DEGREES + WARP_FOV_DEGREES * warp).to_radians() * 0.5).tan();
        View {
            right: right * cos + up * sin,
            up: up * cos - right * sin,
            fwd: pose.fwd,
            fx: fy * self.px.1 / self.px.0,
            fy,
            shift: -self.panel,
        }
    }

    fn target(&self, t: f64) -> (V3, V3) {
        self.target_for(self.focus, t)
    }

    fn target_for(&self, focus: Focus, t: f64) -> (V3, V3) {
        let Some(s) = usize::try_from(focus.link)
            .ok()
            .and_then(|i| self.scene.systems.get(i))
        else {
            let (rate, reach) = (HOME_DRIFT_RATE, HOME_DRIFT_REACH);
            let drift = v3(
                (t * rate.x).sin() * reach.x,
                (t * rate.y).sin() * reach.y,
                (t * rate.z).cos() * reach.z,
            ) * scene::SCALE;
            return (drift, HOME_LOOK);
        };
        match usize::try_from(focus.moon)
            .ok()
            .filter(|&m| m < s.moons.len())
        {
            Some(m) => {
                let mp = s.moon_pos(m, t);
                let dir = ((mp - s.planet).norm()
                    + s.view * MOON_VIEW_PULL
                    + s.galaxy.n * MOON_NORMAL_PULL)
                    .norm();
                (mp + dir * (s.moons[m].radius * MOON_STANDOFF), mp)
            }
            None => (s.planet + s.view * (s.radius * PLANET_STANDOFF), s.planet),
        }
    }

    fn focused_planet(&self, view: &View) -> ScreenDisc {
        let Some(s) = usize::try_from(self.focus.link)
            .ok()
            .and_then(|i| self.scene.systems.get(i))
        else {
            return NO_DISC;
        };
        let z = (s.planet - self.pos).dot(view.fwd);
        match self.project(view, s.planet) {
            Some((x, y)) => ScreenDisc {
                x,
                y,
                radius: s.radius * view.fy * self.css.1 * 0.5 / z.max(1e-3),
            },
            None => NO_DISC,
        }
    }

    fn project(&self, view: &View, p: V3) -> Option<(f64, f64)> {
        let d = p - self.pos;
        let z = d.dot(view.fwd);
        if z < NEAR_CLIP {
            return None;
        }
        let x = view.fx * d.dot(view.right) / z + view.shift;
        let y = view.fy * d.dot(view.up) / z;
        Some(((x * 0.5 + 0.5) * self.css.0, (0.5 - y * 0.5) * self.css.1))
    }

    /// Top-down, camera-relative positions with distance on a log scale from 1 to 1e8 units;
    /// kind is 0 galaxy, 1 sun, 2 planet, 3 moon, plus 4 when it belongs to the focused link.
    fn write_blips(&self, view: &View, t: f64, out: &mut [f64]) {
        let mut slots = out.chunks_exact_mut(BLIP_STRIDE);
        for (i, s) in self.scene.systems.iter().enumerate() {
            let flag = if self.focus.link == i as i32 {
                BLIP_FOCUSED
            } else {
                0.0
            };
            let moons = (0..s.moons.len()).map(|m| (s.moon_pos(m, t), BLIP_MOON));
            let bodies = [
                (s.galaxy.center, BLIP_GALAXY),
                (s.sun, BLIP_SUN),
                (s.planet, BLIP_PLANET),
            ];
            for (p, kind) in bodies.into_iter().chain(moons) {
                let Some(slot) = slots.next() else { return };
                if self.hidden[i] {
                    slot.copy_from_slice(&[0.0, 0.0, BLIP_HIDDEN]);
                    continue;
                }
                let d = p - self.pos;
                let (x, y) = (d.dot(view.right), d.dot(view.fwd));
                let r = ((1.0 + d.len()).log10() / RADAR_DECADES).min(1.0) / x.hypot(y).max(1e-9);
                slot.copy_from_slice(&[x * r, y * r, kind + flag]);
            }
        }
    }

    fn write_labels(&self, view: &View, t: f64, exposure: f64, out: &mut [f64]) -> usize {
        let steady = exposure * (1.0 - self.warp).powi(2);
        let mut written = 0;
        let mut put = |p: Option<(f64, f64)>, alpha: f64, radius: f64| {
            if let Some(slot) = out.get_mut(written..written + LABEL_STRIDE) {
                let (x, y) = p.unwrap_or_default();
                let alpha = if p.is_some() { alpha } else { 0.0 };
                slot.copy_from_slice(&[x, y, alpha, radius]);
                written += LABEL_STRIDE;
            }
        };
        for (s, &hidden) in self.scene.systems.iter().zip(&self.hidden) {
            let g = &s.galaxy;
            if hidden {
                put(None, 0.0, 0.0);
                continue;
            }
            let dist = (g.center - self.pos).len();
            let px = g.radius * view.fy * self.css.1 * 0.5
                / (g.center - self.pos).dot(view.fwd).max(1.0);
            let alpha = smoothstep(
                g.radius * GALAXY_LABEL_INSIDE,
                g.radius * GALAXY_LABEL_OUTSIDE,
                dist,
            ) * smoothstep(GALAXY_LABEL_MIN_PX, GALAXY_LABEL_FULL_PX, px);
            put(self.project(view, g.center), alpha * steady, px);
        }
        for (i, s) in self.scene.systems.iter().enumerate() {
            let near = smoothstep(
                MOON_LABELS_FAR,
                MOON_LABELS_NEAR,
                (s.planet - self.pos).len(),
            );
            let own = if self.focus.link == i as i32 && !self.hidden[i] {
                near * steady
            } else {
                0.0
            };
            for m in 0..s.moons.len() {
                let pos = s.moon_pos(m, t);
                let z = (pos - self.pos).dot(view.fwd).max(NEAR_CLIP);
                let px = s.moons[m].radius * view.fy * self.css.1 * 0.5 / z;
                put(self.project(view, pos), own, px);
            }
        }
        written
    }
}
