use core::f64::consts::TAU;
use core::ops::{Add, Mul, Neg, Sub};

#[derive(Clone, Copy, Default)]
pub struct V3 {
    pub x: f64,
    pub y: f64,
    pub z: f64,
}

pub const fn v3(x: f64, y: f64, z: f64) -> V3 {
    V3 { x, y, z }
}

impl V3 {
    pub fn dot(self, o: V3) -> f64 {
        self.x * o.x + self.y * o.y + self.z * o.z
    }

    pub fn cross(self, o: V3) -> V3 {
        v3(
            self.y * o.z - self.z * o.y,
            self.z * o.x - self.x * o.z,
            self.x * o.y - self.y * o.x,
        )
    }

    pub fn len(self) -> f64 {
        self.dot(self).sqrt()
    }

    pub fn norm(self) -> V3 {
        self * (1.0 / self.len().max(1e-9))
    }
}

impl Add for V3 {
    type Output = V3;
    fn add(self, o: V3) -> V3 {
        v3(self.x + o.x, self.y + o.y, self.z + o.z)
    }
}

impl Sub for V3 {
    type Output = V3;
    fn sub(self, o: V3) -> V3 {
        v3(self.x - o.x, self.y - o.y, self.z - o.z)
    }
}

impl Mul<f64> for V3 {
    type Output = V3;
    fn mul(self, s: f64) -> V3 {
        v3(self.x * s, self.y * s, self.z * s)
    }
}

impl Neg for V3 {
    type Output = V3;
    fn neg(self) -> V3 {
        self * -1.0
    }
}

pub fn smoothstep(a: f64, b: f64, x: f64) -> f64 {
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

pub struct Rng(pub u32);

impl Rng {
    pub fn f(&mut self) -> f64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 17;
        self.0 ^= self.0 << 5;
        (self.0 >> 8) as f64 / 16_777_216.0
    }

    pub fn gauss(&mut self) -> f64 {
        let u = self.f().max(1e-7);
        (-2.0 * u.ln()).sqrt() * (TAU * self.f()).cos()
    }

    pub fn unit(&mut self) -> V3 {
        v3(self.gauss(), self.gauss(), self.gauss()).norm()
    }
}

#[derive(Default)]
pub struct Bytes(pub Vec<u8>);

impl Bytes {
    pub fn f(&mut self, x: f64) -> &mut Self {
        self.0.extend_from_slice(&(x as f32).to_le_bytes());
        self
    }

    pub fn v(&mut self, p: V3) -> &mut Self {
        self.f(p.x).f(p.y).f(p.z)
    }

    pub fn rgba(&mut self, c: [u8; 4]) -> &mut Self {
        self.0.extend_from_slice(&c);
        self
    }
}
