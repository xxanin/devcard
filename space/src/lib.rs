mod flight;
mod gpu;
mod math;
mod scene;

use flight::Flight;
use gpu::Gpu;
use math::*;
use scene::{LAYERS, Scene};
use wasm_bindgen::prelude::*;

const UP: V3 = v3(0.0, 1.0, 0.0);
const HOME_LOOK: V3 = v3(0.0, 0.0, -600.0 * scene::SCALE);
const INTRO_FROM: V3 = v3(0.0, 0.0, 4.0e7);
const SHUTTER: f64 = 0.03;
const WARP_RATE: f64 = 5.0;
const BLEND: f64 = 0.55;
const MAX_TRAIL: usize = 4;

#[wasm_bindgen]
pub struct Space {
    gpu: Gpu,
    scene: Scene,
    flight: Flight,
    trail: Vec<(Flight, (i32, i32), f64)>,
    leg_start: f64,
    gain: f64,
    hidden: Vec<bool>,
    pos: V3,
    fwd: V3,
    vel: V3,
    roll: f64,
    warp: f64,
    focus: (i32, i32),
    epoch: Option<f64>,
    time: f64,
    css: (f64, f64),
    px: (f64, f64),
    dpr: f64,
    panel: f64,
    bodies: Vec<(V3, [u8; 40])>,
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
        focus: (-1, -1),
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
        self.focus = (-1, -1);
        self.epoch = None;
        self.time = 0.0;
    }

    pub fn focus(&mut self, link: i32, moon: i32) {
        if self.focus == (link, moon) {
            return;
        }
        let from_scale = (self.target(self.time).1 - self.pos).len();
        self.trail.push((self.flight, self.focus, self.leg_start));
        if self.trail.len() > MAX_TRAIL {
            self.trail.remove(0);
        }
        self.focus = (link, moon);
        self.leg_start = self.time;
        let (goal, look) = self.target(self.time);
        self.gain = smoothstep(200.0, 5000.0, (goal - self.pos).len());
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

    /// Fills `out` with (x, y, alpha) per galaxy, then per moon, then
    /// speed, camera xyz, range to target, flight time left, warp and the radar cone half-angle,
    /// then (x, y, kind) radar blips per galaxy, sun, planet and moon.
    /// Returns whether the scene is in motion and wants full frame rate.
    pub fn frame(&mut self, now_ms: f64, out: &mut [f64]) -> Result<bool, JsValue> {
        let now = now_ms / 1000.0;
        let t = now - *self.epoch.get_or_insert(now);
        let dt = (t - self.time).clamp(0.0, 0.05);
        self.time = t;
        let starts: Vec<f64> = self
            .trail
            .iter()
            .skip(1)
            .map(|l| l.2)
            .chain([self.leg_start])
            .collect();
        let settled = starts
            .iter()
            .rposition(|&s| t - s >= BLEND + SHUTTER)
            .map_or(0, |i| i + 1);
        self.trail.drain(..settled.min(self.trail.len()));

        let pose = self.pose(t);
        let prev = self.pose(t - SHUTTER);
        let right = pose.fwd.cross(UP).norm();
        let bank = (-(pose.fwd - prev.fwd).dot(right) / SHUTTER * 0.15).clamp(-0.25, 0.25);
        self.roll += (bank - self.roll) * (dt * 4.0).min(1.0);
        let view = self.view(&pose);
        let prev_view = self.view(&prev);

        self.pos = pose.pos;
        self.fwd = pose.fwd;
        self.vel = pose.vel;
        self.warp = pose.warp();

        let v = pose.vel;
        let (vx, vy, vz) = (v.dot(view.right), v.dot(view.up), v.dot(view.fwd));
        let foe = if vz.abs() > 1e-9 {
            (
                (view.fx * vx / vz + view.shift).clamp(-2.5, 2.5),
                (view.fy * vy / vz).clamp(-2.5, 2.5),
            )
        } else {
            (0.0, 0.0)
        };
        let blur = (vz.abs() / pose.scale / WARP_RATE).min(1.0) * pose.gain;

        let p = pose.pos;
        let hi = v3(p.x as f32 as f64, p.y as f32 as f64, p.z as f32 as f64);
        let lo = p - hi;
        let delta = prev.pos - pose.pos;
        let exposure = smoothstep(0.0, 0.35, t) * (1.0 + 0.2 * self.warp);
        let mut uniforms = Vec::with_capacity(84);
        uniforms.extend([hi.x, hi.y, hi.z, t]);
        uniforms.extend(view.uniform());
        uniforms.extend([
            delta.x, delta.y, delta.z, exposure, self.px.0, self.px.1, self.warp, self.dpr,
        ]);
        uniforms.extend([lo.x, lo.y, lo.z, blur]);
        uniforms.extend(prev_view.uniform());
        uniforms.extend([foe.0, foe.1, if vz < 0.0 { -1.0 } else { 1.0 }, 0.0]);
        for &(size, _) in &LAYERS {
            let origin = scene::wrap(p, size);
            uniforms.extend([
                origin.x,
                origin.y,
                origin.z,
                smoothstep(size / 3.0, size / 12.0, pose.scale),
            ]);
        }
        for &(size, _) in &LAYERS {
            uniforms.extend([size, 0.0, 0.0, 0.0]);
        }
        let uniforms: Vec<f32> = uniforms.into_iter().map(|x| x as f32).collect();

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
        self.bodies.sort_by(|a, b| b.0.len().total_cmp(&a.0.len()));
        self.body_bytes.clear();
        for (_, b) in &self.bodies {
            self.body_bytes.extend_from_slice(b);
        }
        self.gpu.render(&uniforms, &self.body_bytes)?;

        let n = self.write_labels(&view, t, exposure.min(1.0), out);
        if let Some(tail) = out.get_mut(n..n + 11) {
            let cone = (1.0 / view.fx).atan();
            let eta = self.flight.remaining(t);
            let (px, py, pr) = self.focused_planet(&view);
            tail.copy_from_slice(&[
                v.len(),
                p.x,
                p.y,
                p.z,
                (pose.look - p).len(),
                eta,
                self.warp,
                cone,
                px,
                py,
                pr,
            ]);
        }
        if let Some(rest) = out.get_mut(n + 11..) {
            self.write_blips(&view, t, rest);
        }
        let rate = v.len() / pose.scale;
        Ok(rate > 0.02 || !self.flight.done(t) || !self.trail.is_empty() || t < 2.0)
    }
}

impl Space {
    /// Samples every live flight and folds them newest-last, each fading in over `BLEND`
    /// from its start, so retargets keep the momentum and turn of the flight they interrupt.
    fn pose(&self, t: f64) -> Pose {
        let leg = |flight: &Flight, focus: (i32, i32), t: f64| {
            let (goal, look) = self.target_for(focus, t);
            let (pos, fwd) = flight.sample(t, goal, look);
            (pos, fwd, flight.scale(pos, goal).ln(), look)
        };
        let sample = |t: f64| {
            let (first, rest) = match self.trail.first() {
                Some(&(f, focus, _)) => (leg(&f, focus, t), &self.trail[1..]),
                None => (leg(&self.flight, self.focus, t), &self.trail[..0]),
            };
            let current =
                (!self.trail.is_empty()).then_some((self.flight, self.focus, self.leg_start));
            rest.iter().copied().chain(current).fold(
                first,
                |(p, f, s, _), (flight, focus, start)| {
                    let (np, nf, ns, nl) = leg(&flight, focus, t);
                    let w = smoothstep(0.0, BLEND, t - start);
                    (
                        p + (np - p) * w,
                        (f + (nf - f) * w).norm(),
                        s + (ns - s) * w,
                        nl,
                    )
                },
            )
        };
        let h = 1.0 / 240.0;
        let (pos, fwd, scale, look) = sample(t);
        let vel = (pos - sample(t - h).0) * (1.0 / h);
        let warping = self
            .trail
            .iter()
            .map(|l| l.0.warping(t))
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
        let fy = 1.0 / ((55.0 + 22.0 * pose.warp()).to_radians() * 0.5).tan();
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

    fn target_for(&self, focus: (i32, i32), t: f64) -> (V3, V3) {
        let (link, moon) = focus;
        let Some(s) = usize::try_from(link)
            .ok()
            .and_then(|i| self.scene.systems.get(i))
        else {
            let drift = v3(
                (t * 0.07).sin() * 6.0,
                (t * 0.05).sin() * 3.0,
                (t * 0.06).cos() * 4.0,
            ) * scene::SCALE;
            return (drift, HOME_LOOK);
        };
        match usize::try_from(moon).ok().filter(|&m| m < s.moons.len()) {
            Some(m) => {
                let mp = s.moon_pos(m, t);
                let dir = ((mp - s.planet).norm() + s.view * 0.6 + s.galaxy.n * 0.35).norm();
                (mp + dir * (s.moons[m].radius * 9.0), mp)
            }
            None => (s.planet + s.view * (s.radius * 7.0), s.planet),
        }
    }

    fn focused_planet(&self, view: &View) -> (f64, f64, f64) {
        let (link, moon) = self.focus;
        let Some(s) = usize::try_from(link)
            .ok()
            .and_then(|i| self.scene.systems.get(i))
            .filter(|_| moon < 0)
        else {
            return (0.0, 0.0, 0.0);
        };
        let z = (s.planet - self.pos).dot(view.fwd);
        match self.project(view, s.planet) {
            Some((x, y)) => (x, y, s.radius * view.fy * self.css.1 * 0.5 / z.max(1e-3)),
            None => (0.0, 0.0, 0.0),
        }
    }

    fn project(&self, view: &View, p: V3) -> Option<(f64, f64)> {
        let d = p - self.pos;
        let z = d.dot(view.fwd);
        if z < 0.5 {
            return None;
        }
        let x = view.fx * d.dot(view.right) / z + view.shift;
        let y = view.fy * d.dot(view.up) / z;
        Some(((x * 0.5 + 0.5) * self.css.0, (0.5 - y * 0.5) * self.css.1))
    }

    /// Top-down, camera-relative positions with distance on a log scale from 1 to 1e8 units;
    /// kind is 0 galaxy, 1 sun, 2 planet, 3 moon, plus 4 when it belongs to the focused link.
    fn write_blips(&self, view: &View, t: f64, out: &mut [f64]) {
        let mut slots = out.chunks_exact_mut(3);
        for (i, s) in self.scene.systems.iter().enumerate() {
            let flag = if self.focus.0 == i as i32 { 4.0 } else { 0.0 };
            let moons = (0..s.moons.len()).map(|m| (s.moon_pos(m, t), 3.0));
            for (p, kind) in [(s.galaxy.center, 0.0), (s.sun, 1.0), (s.planet, 2.0)]
                .into_iter()
                .chain(moons)
            {
                let Some(slot) = slots.next() else { return };
                if self.hidden[i] {
                    slot.copy_from_slice(&[0.0, 0.0, -1.0]);
                    continue;
                }
                let d = p - self.pos;
                let (x, y) = (d.dot(view.right), d.dot(view.fwd));
                let r = ((1.0 + d.len()).log10() / 8.0).min(1.0) / x.hypot(y).max(1e-9);
                slot.copy_from_slice(&[x * r, y * r, kind + flag]);
            }
        }
    }

    fn write_labels(&self, view: &View, t: f64, exposure: f64, out: &mut [f64]) -> usize {
        let calm = exposure * (1.0 - self.warp).powi(2);
        let mut written = 0;
        let mut put = |p: Option<(f64, f64)>, alpha: f64| {
            if let Some(slot) = out.get_mut(written..written + 3) {
                let (x, y) = p.unwrap_or_default();
                slot.copy_from_slice(&[x, y, if p.is_some() { alpha } else { 0.0 }]);
                written += 3;
            }
        };
        for (s, &hidden) in self.scene.systems.iter().zip(&self.hidden) {
            let g = &s.galaxy;
            if hidden {
                put(None, 0.0);
                continue;
            }
            let dist = (g.center - self.pos).len();
            let px = g.radius * view.fy * self.css.1 * 0.5
                / (g.center - self.pos).dot(view.fwd).max(1.0);
            let alpha =
                smoothstep(g.radius * 1.8, g.radius * 3.0, dist) * smoothstep(25.0, 70.0, px);
            put(self.project(view, g.center), alpha * calm);
        }
        for (i, s) in self.scene.systems.iter().enumerate() {
            let near = smoothstep(60.0, 25.0, (s.planet - self.pos).len());
            let own = if self.focus.0 == i as i32 && !self.hidden[i] {
                near * calm
            } else {
                0.0
            };
            for m in 0..s.moons.len() {
                put(self.project(view, s.moon_pos(m, t)), own);
            }
        }
        written
    }
}
