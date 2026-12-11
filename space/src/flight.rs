use crate::math::*;
use core::f64::consts::LN_2;

const CARRY_TIME: f64 = 0.18;

/// Exponential zoom out of the start scale, then into the goal scale, at a constant rate per
/// doubling of distance; `mid` makes both halves meet at the same speed. The braking half is
/// windowed by (1 - x)^2 so it lands with exactly zero velocity instead of snapping to a stop.
#[derive(Clone, Copy)]
struct Ease {
    split: f64,
    mid: f64,
    k_in: f64,
    k_out: f64,
}

impl Ease {
    fn new(distance: f64, from_scale: f64, to_scale: f64) -> Ease {
        let doublings = |scale: f64| (distance / scale.max(1e-3)).log2().clamp(4.0, 24.0);
        let (k_in, k_out) = (doublings(from_scale), doublings(to_scale));
        let split = (0.9 * k_in / (k_in + k_out)).clamp(0.18, 0.45);
        let a = k_in * LN_2 / (1.0 - 2f64.powf(-k_in)) / split;
        let b = (k_out * LN_2 + 2.0) / (1.0 - split);
        Ease {
            split,
            mid: b / (a + b),
            k_in,
            k_out,
        }
    }

    fn at(&self, u: f64) -> f64 {
        if u < self.split {
            self.mid * (2f64.powf(self.k_in * u / self.split) - 1.0) / (2f64.powf(self.k_in) - 1.0)
        } else {
            let x = (u - self.split) / (1.0 - self.split);
            let remaining = 2f64.powf(-self.k_out * x) * (1.0 - x) * (1.0 - x);
            self.mid + (1.0 - self.mid) * (1.0 - remaining)
        }
    }
}

/// A flight in three phases, like a ship that cannot steer at warp:
/// turn in place toward the destination, warp along a straight line with the nose locked,
/// then settle: orbit round to the viewing side of a planet, or turn to face the scene.
#[derive(Clone, Copy)]
pub struct Flight {
    from: V3,
    from_dir: V3,
    carry: V3,
    start: f64,
    turn: f64,
    warp: f64,
    settle: f64,
    ease: Ease,
    from_scale: f64,
    to_scale: f64,
    orbit: bool,
}

/// Remaps warp progress so it starts from rest: quadratic for the first `A`, then linear,
/// matched in slope so the exponential cruise is reached without a jump in speed.
fn spool(u: f64) -> f64 {
    const A: f64 = 0.2;
    let v = if u < A {
        u * u / (2.0 * A)
    } else {
        u - A / 2.0
    };
    v / (1.0 - A / 2.0)
}

fn turn_time(angle: f64, base: f64, per_pi: f64) -> f64 {
    if angle < 0.05 {
        0.0
    } else {
        base + per_pi * angle / core::f64::consts::PI
    }
}

fn angle(a: V3, b: V3) -> f64 {
    a.dot(b).clamp(-1.0, 1.0).acos()
}

impl Flight {
    pub fn intro(from: V3, goal: V3, to_scale: f64) -> Flight {
        let d = (goal - from).len();
        Flight {
            from,
            from_dir: (goal - from).norm(),
            carry: V3::default(),
            start: 0.0,
            turn: 0.0,
            warp: 1.5,
            settle: 0.0,
            ease: Ease {
                split: 0.0,
                mid: 0.0,
                k_in: 1.0,
                k_out: (d / to_scale).log2() + 2.0,
            },
            from_scale: d,
            to_scale,
            orbit: false,
        }
    }

    pub fn jump(
        pos: V3,
        fwd: V3,
        vel: V3,
        goal: V3,
        look: V3,
        from_scale: f64,
        now: f64,
    ) -> Flight {
        let to_scale = (look - goal).len();
        let orbit = to_scale < (goal - pos).len() * 0.25;
        let arrive = if orbit {
            look + (pos - look).norm() * to_scale
        } else {
            goal
        };
        let travel = (arrive - pos).norm();
        let d = (arrive - pos).len().max(1e-3);
        let ease = Ease::new(d, from_scale, to_scale);
        let settle = if orbit {
            turn_time(
                angle((arrive - look).norm(), (goal - look).norm()),
                0.35,
                0.9,
            )
        } else {
            0.0
        };
        let face = if orbit { travel } else { (look - goal).norm() };
        Flight {
            from: pos,
            from_dir: fwd,
            carry: vel,
            start: now,
            turn: turn_time(angle(fwd, face), 0.3, 0.6),
            warp: 0.5 + 0.06 * (ease.k_in + ease.k_out),
            settle,
            ease,
            from_scale,
            to_scale,
            orbit,
        }
    }

    fn duration(&self) -> f64 {
        self.turn + self.warp + self.settle
    }

    pub fn scale(&self, pos: V3, goal: V3) -> f64 {
        ((goal - pos).len() + self.to_scale).min((self.from - pos).len() + self.from_scale)
    }

    pub fn warping(&self, t: f64) -> f64 {
        let e = t - self.start - self.turn;
        smoothstep(0.0, 0.4_f64.min(self.warp * 0.4), e)
            * (1.0 - smoothstep(self.warp - 0.25, self.warp + 0.05, e))
    }

    pub fn done(&self, t: f64) -> bool {
        t >= self.start + self.duration()
    }

    pub fn remaining(&self, t: f64) -> f64 {
        (self.start + self.duration() - t).max(0.0)
    }

    pub fn sample(&self, t: f64, goal: V3, look: V3) -> (V3, V3) {
        let r = (look - goal).len();
        let arrive = if self.orbit {
            look + (self.from - look).norm() * r
        } else {
            goal
        };
        let travel = (arrive - self.from).norm();
        let face = if self.orbit {
            travel
        } else {
            (look - goal).norm()
        };
        let e = t - self.start;
        let drift = self.carry * (CARRY_TIME * (1.0 - (-e.max(0.0) / CARRY_TIME).exp()));

        if e < self.turn {
            let k = smoothstep(0.0, 1.0, e / self.turn);
            let fade = 1.0 - smoothstep(0.0, 1.0, e / self.turn);
            return (
                self.from + drift * fade,
                yaw_pitch_lerp(self.from_dir, face, k),
            );
        }
        let e = e - self.turn;
        if e < self.warp {
            let s = self.ease.at(spool(e / self.warp));
            return (self.from + (arrive - self.from) * s, face);
        }
        let k = if self.settle > 0.0 {
            smoothstep(0.0, 1.0, (e - self.warp) / self.settle)
        } else {
            1.0
        };
        if self.orbit {
            let a = (arrive - look).norm();
            let b = (goal - look).norm();
            let pos = look + slerp(a, b, k) * r;
            (pos, (look - pos).norm())
        } else {
            (goal, face)
        }
    }
}

/// Turns like a ship: yaw around world up by the shorter way and pitch separately, so a large turn
/// swings across the horizon instead of diving through the floor or ceiling.
fn yaw_pitch_lerp(a: V3, b: V3, t: f64) -> V3 {
    let angles = |d: V3| (d.x.atan2(-d.z), d.y.clamp(-1.0, 1.0).asin());
    let (ya, pa) = angles(a);
    let (yb, pb) = angles(b);
    let mut dy = yb - ya;
    if dy > core::f64::consts::PI {
        dy -= core::f64::consts::TAU;
    } else if dy < -core::f64::consts::PI {
        dy += core::f64::consts::TAU;
    }
    let (y, p) = (ya + dy * t, pa + (pb - pa) * t);
    v3(y.sin() * p.cos(), p.sin(), -y.cos() * p.cos())
}

fn slerp(a: V3, b: V3, t: f64) -> V3 {
    let d = a.dot(b).clamp(-1.0, 1.0);
    if d > 0.9995 {
        return (a + (b - a) * t).norm();
    }
    let ortho = if d < -0.9995 {
        a.cross(v3(0.0, 1.0, 0.0)).norm()
    } else {
        (b - a * d).norm()
    };
    let angle = d.acos() * t;
    a * angle.cos() + ortho * angle.sin()
}
