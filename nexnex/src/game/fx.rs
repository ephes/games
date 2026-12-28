//! Sparks, rings, shaking and squashing: how the game answers.

use super::{
    painter::{Painter, Tex, z},
    play::{Happened, Session},
    view::{HOT, MINT, VIEW, View, WARM, player_at},
};
use bevy::prelude::*;
use nexnex::sim::{Event, ThingKind};

struct Spark {
    at: Vec2,
    speed: Vec2,
    gravity: f32,
    drag: f32,
    age: f32,
    life: f32,
    size: f32,
    color: Color,
    /// Drawn above the dark.
    glow: bool,
}

struct Ring {
    at: Vec2,
    age: f32,
    life: f32,
    radius: f32,
    color: Color,
}

/// A fading copy of the player.
struct Echo {
    at: Vec2,
    frame: usize,
    flip: bool,
    age: f32,
}

#[derive(Resource)]
pub struct Fx {
    sparks: Vec<Spark>,
    rings: Vec<Ring>,
    echoes: Vec<Echo>,
    beams: Vec<(Vec2, Vec2, f32)>,
    springs: Vec<(Vec2, f32)>,
    shake: f32,
    squash: Vec2,
    flash: f32,
    dawn: f32,
    dawning: bool,
    gone: bool,
    time: f32,
    seed: u32,
}

impl Default for Fx {
    fn default() -> Self {
        Self {
            sparks: Vec::new(),
            rings: Vec::new(),
            echoes: Vec::new(),
            beams: Vec::new(),
            springs: Vec::new(),
            shake: 0.0,
            squash: Vec2::ONE,
            flash: 0.0,
            dawn: 0.0,
            dawning: false,
            gone: false,
            time: 0.0,
            seed: 1,
        }
    }
}

impl Fx {
    pub fn reset(&mut self) {
        *self = Self::default();
    }
    pub fn squash(&self) -> Vec2 {
        self.squash
    }
    pub fn flash(&self) -> f32 {
        self.flash
    }
    /// How far the light has come back, 0 to 1.
    pub fn dawn(&self) -> f32 {
        self.dawn
    }
    /// The player has gone through the gate or into the dark.
    pub fn hidden(&self) -> bool {
        self.gone
    }
    pub fn sprung(&self, x: f32, y: f32) -> bool {
        self.springs
            .iter()
            .any(|(at, _)| at.distance(Vec2::new(x, y)) < 12.0)
    }
    pub fn shake_offset(&self) -> Vec2 {
        let s = self.shake * self.shake * 7.0;
        Vec2::new((self.time * 71.0).sin() * s, (self.time * 93.0).cos() * s)
    }

    /// A quick random number from 0 to 1; looks only.
    fn rand(&mut self) -> f32 {
        self.seed = self.seed.wrapping_mul(1664525).wrapping_add(1013904223);
        (self.seed >> 12) as f32 / (1u32 << 20) as f32
    }

    fn burst(
        &mut self,
        at: Vec2,
        n: usize,
        speed: f32,
        up: f32,
        gravity: f32,
        life: f32,
        color: Color,
        glow: bool,
    ) {
        for _ in 0..n {
            let a = self.rand() * std::f32::consts::TAU;
            let v = speed * (0.35 + 0.65 * self.rand());
            let life = life * (0.6 + 0.4 * self.rand());
            let size = 1.0 + (self.rand() * 2.0).floor();
            self.sparks.push(Spark {
                at,
                speed: Vec2::new(a.cos() * v, a.sin() * v - up),
                gravity,
                drag: 2.2,
                age: 0.0,
                life,
                size,
                color,
                glow,
            });
        }
    }

    fn ring(&mut self, at: Vec2, radius: f32, life: f32, color: Color) {
        self.rings.push(Ring {
            at,
            age: 0.0,
            life,
            radius,
            color,
        });
    }
}

const DUST: Color = Color::srgb(0.62, 0.62, 0.75);

pub fn react(
    session: Option<Res<Session>>,
    happened: Res<Happened>,
    mut fx: ResMut<Fx>,
    mut view: ResMut<View>,
) {
    let Some(session) = session else { return };
    let fx = &mut *fx;
    let player = &session.sim.player;
    let feet = Vec2::from(player.body.center()) + Vec2::new(0.0, 9.0);
    for event in &happened.0 {
        match *event {
            Event::Jump => {
                fx.squash = Vec2::new(0.8, 1.22);
                fx.burst(feet, 5, 32.0, 6.0, 60.0, 0.35, DUST, false);
            }
            Event::Land(speed) => {
                let hard = (speed / 260.0).clamp(0.0, 1.0);
                fx.squash = Vec2::new(1.0 + 0.3 * hard, 1.0 - 0.28 * hard);
                if hard > 0.4 {
                    fx.burst(
                        feet,
                        (hard * 8.0) as usize,
                        42.0,
                        8.0,
                        60.0,
                        0.4,
                        DUST,
                        false,
                    );
                }
            }
            Event::Swap { from, to, kind } => {
                let (from, to) = (Vec2::from(from), Vec2::from(to));
                let color = if kind == ThingKind::Orb { HOT } else { MINT };
                fx.beams.push((from, to, 0.0));
                fx.ring(from, 22.0, 0.3, color);
                fx.ring(to, 30.0, 0.36, color);
                fx.burst(from, 10, 70.0, 0.0, 0.0, 0.45, color, true);
                fx.burst(to, 16, 95.0, 0.0, 0.0, 0.5, color, true);
                fx.echoes.push(Echo {
                    at: from,
                    frame: 10,
                    flip: player.facing < 0,
                    age: 0.0,
                });
                fx.flash = 1.0;
                fx.squash = Vec2::new(0.7, 1.3);
                fx.shake = fx.shake.max(0.32);
            }
            Event::SwapFail => {
                fx.burst(
                    feet - Vec2::new(0.0, 9.0),
                    4,
                    30.0,
                    0.0,
                    0.0,
                    0.25,
                    DUST,
                    true,
                );
            }
            Event::Relight => {}
            Event::Die(x, y) => {
                let at = Vec2::new(x, y);
                fx.shake = 0.8;
                fx.ring(at, 40.0, 0.4, Color::WHITE);
                fx.burst(
                    at,
                    26,
                    130.0,
                    20.0,
                    160.0,
                    0.6,
                    Color::srgb(0.9, 0.95, 1.0),
                    true,
                );
                fx.burst(at, 12, 90.0, 20.0, 160.0, 0.6, MINT, true);
            }
            Event::Respawn => {
                view.cut();
                fx.squash = Vec2::new(0.4, 1.6);
                let at = Vec2::from(player.body.center());
                fx.ring(at, 26.0, 0.35, WARM);
            }
            Event::Glimmer(x, y) => {
                let at = Vec2::new(x, y);
                fx.burst(at, 7, 55.0, 10.0, 0.0, 0.4, WARM, true);
                fx.ring(at, 12.0, 0.22, WARM);
            }
            Event::Star(x, y) => {
                let at = Vec2::new(x, y);
                fx.burst(at, 26, 120.0, 10.0, 20.0, 0.8, WARM, true);
                fx.ring(at, 34.0, 0.45, WARM);
                fx.ring(at, 20.0, 0.3, Color::WHITE);
                fx.shake = fx.shake.max(0.3);
            }
            Event::Checkpoint(x, y) => {
                fx.burst(Vec2::new(x, y - 6.0), 14, 60.0, 25.0, 30.0, 0.7, WARM, true);
                fx.ring(Vec2::new(x, y - 6.0), 24.0, 0.4, WARM);
            }
            Event::Spring(x, y) => {
                fx.springs.push((Vec2::new(x, y + 3.5), 0.22));
                fx.squash = Vec2::new(0.68, 1.36);
                fx.burst(
                    Vec2::new(x, y),
                    9,
                    60.0,
                    30.0,
                    90.0,
                    0.45,
                    Color::srgb(1.0, 0.6, 0.85),
                    true,
                );
            }
            Event::PlateDown(x, y) => {
                fx.burst(Vec2::new(x, y), 6, 40.0, 12.0, 60.0, 0.35, WARM, true)
            }
            Event::PlateUp(..) => {}
            Event::DoorMove(x, y) => {
                fx.burst(Vec2::new(x, y), 6, 26.0, 0.0, 80.0, 0.5, DUST, false)
            }
            Event::Crumble(x, y) => {
                fx.burst(Vec2::new(x, y + 4.0), 6, 24.0, 0.0, 200.0, 0.6, DUST, false)
            }
            Event::LockBreak(x, y) => {
                let at = Vec2::new(x, y);
                fx.burst(at, 14, 100.0, 20.0, 220.0, 0.7, HOT, true);
                fx.burst(
                    at,
                    6,
                    60.0,
                    10.0,
                    220.0,
                    0.7,
                    Color::srgb(0.6, 0.35, 0.55),
                    true,
                );
                fx.shake = fx.shake.max(0.45);
            }
            Event::OrbFire(x, y) => fx.burst(Vec2::new(x, y), 5, 45.0, 0.0, 0.0, 0.25, HOT, true),
            Event::OrbPop(x, y) => {
                fx.burst(Vec2::new(x, y), 9, 70.0, 0.0, 60.0, 0.35, HOT, true);
                fx.ring(Vec2::new(x, y), 12.0, 0.2, HOT);
            }
            Event::WalkerDie(x, y) => {
                let at = Vec2::new(x, y);
                fx.burst(
                    at,
                    20,
                    90.0,
                    20.0,
                    60.0,
                    0.6,
                    Color::srgb(0.55, 0.35, 0.8),
                    true,
                );
                fx.burst(at, 8, 60.0, 30.0, 0.0, 0.8, MINT, true);
                fx.ring(at, 24.0, 0.3, Color::srgb(0.7, 0.5, 1.0));
                fx.shake = fx.shake.max(0.35);
            }
            Event::CrateLand(x, y) => {
                fx.burst(Vec2::new(x, y), 6, 38.0, 6.0, 60.0, 0.35, DUST, false);
                fx.shake = fx.shake.max(0.22);
            }
            Event::CrateBreak(x, y) => {
                fx.burst(
                    Vec2::new(x, y),
                    18,
                    110.0,
                    40.0,
                    260.0,
                    0.7,
                    Color::srgb(0.6, 0.55, 0.8),
                    true,
                );
                fx.burst(Vec2::new(x, y), 8, 80.0, 20.0, 60.0, 0.5, MINT, true);
            }
            Event::Appear(x, y) => fx.ring(Vec2::new(x, y), 18.0, 0.35, MINT),
            Event::BossWake => fx.shake = 0.9,
            Event::BossHit(x, y) => {
                let at = Vec2::new(x, y);
                fx.shake = 1.0;
                fx.ring(at, 70.0, 0.5, Color::WHITE);
                fx.burst(
                    at,
                    40,
                    170.0,
                    40.0,
                    120.0,
                    0.9,
                    Color::srgb(0.6, 0.4, 1.0),
                    true,
                );
            }
            Event::BossLand(x, y) => {
                fx.shake = fx.shake.max(0.75);
                fx.burst(Vec2::new(x, y), 18, 110.0, 10.0, 120.0, 0.5, DUST, true);
            }
            Event::BossDie(x, y) => {
                let at = Vec2::new(x, y);
                fx.shake = 1.0;
                fx.dawning = true;
                for i in 1..5 {
                    fx.ring(at, 70.0 * i as f32, 0.5 * i as f32, WARM);
                }
                fx.burst(at, 90, 220.0, 40.0, 10.0, 2.4, WARM, true);
            }
            Event::Win => {
                let at = Vec2::from(player.body.center());
                fx.burst(at, 40, 130.0, 40.0, -20.0, 1.1, WARM, true);
                fx.ring(at, 60.0, 0.6, WARM);
                fx.ring(at, 34.0, 0.4, Color::WHITE);
            }
        }
    }
}

pub fn update(
    mut fx: ResMut<Fx>,
    mut happened: ResMut<Happened>,
    session: Option<Res<Session>>,
    time: Res<Time>,
) {
    happened.0.clear();
    if session.as_ref().is_some_and(|s| s.paused) {
        return;
    }
    let dt = time.delta_secs().min(0.05);
    let fx = &mut *fx;
    fx.time += dt;
    fx.shake = (fx.shake - dt * 1.9).max(0.0);
    fx.flash = (fx.flash - dt * 5.0).max(0.0);
    let ease = 1.0 - (-14.0 * dt).exp();
    fx.squash = fx.squash.lerp(Vec2::ONE, ease);
    if fx.dawning {
        fx.dawn = (fx.dawn + dt * 0.45).min(1.0);
    }
    fx.gone = session.is_some_and(|s| s.won_for > 24 && s.sim.boss.is_none());
    for s in &mut fx.sparks {
        s.age += dt;
        s.speed *= 1.0 - (s.drag * dt).min(1.0);
        s.speed.y += s.gravity * dt;
        s.at += s.speed * dt;
    }
    fx.sparks.retain(|s| s.age < s.life);
    for r in &mut fx.rings {
        r.age += dt;
    }
    fx.rings.retain(|r| r.age < r.life);
    for e in &mut fx.echoes {
        e.age += dt;
    }
    fx.echoes.retain(|e| e.age < 0.35);
    for b in &mut fx.beams {
        b.2 += dt;
    }
    fx.beams.retain(|b| b.2 < 0.28);
    for s in &mut fx.springs {
        s.1 -= dt;
    }
    fx.springs.retain(|s| s.1 > 0.0);
}

pub fn draw(
    fx: Res<Fx>,
    session: Res<Session>,
    view: Res<View>,
    fixed: Res<Time<Fixed>>,
    mut p: ResMut<Painter>,
) {
    if !p.ready() {
        return;
    }
    let p = &mut *p;
    for s in &fx.sparks {
        let f = 1.0 - s.age / s.life;
        let layer = if s.glow { z::GLOW + 1.0 } else { z::FX };
        p.dot(
            s.at.x.round(),
            s.at.y.round(),
            layer,
            Vec2::splat((s.size * f.sqrt()).ceil()),
            s.color.with_alpha(f.min(0.5) * 2.0),
        );
    }
    for r in &fx.rings {
        let f = r.age / r.life;
        let radius = r.radius * (1.0 - (1.0 - f) * (1.0 - f));
        let n = (radius * 1.6) as usize + 8;
        for i in 0..n {
            let a = i as f32 / n as f32 * std::f32::consts::TAU;
            let at = r.at + Vec2::from_angle(a) * radius;
            p.dot(
                at.x.round(),
                at.y.round(),
                z::GLOW + 1.0,
                Vec2::splat(if f < 0.4 { 2.0 } else { 1.0 }),
                r.color.with_alpha(1.0 - f),
            );
        }
    }
    for e in &fx.echoes {
        let f = 1.0 - e.age / 0.35;
        let d = p.frame(
            Tex::Player,
            e.frame,
            e.at.x.round(),
            (e.at.y - 7.0).round(),
            z::GLOW,
        );
        d.flip = e.flip;
        d.color = Color::srgba(0.4, 1.6, 1.5, 0.6 * f);
    }
    for (a, b, age) in &fx.beams {
        let f = 1.0 - age / 0.28;
        let mid = (*a + *b) / 2.0;
        let d = *b - *a;
        for (width, color) in [
            (5.0, MINT.with_alpha(0.35 * f)),
            (2.0, Color::WHITE.with_alpha(0.9 * f)),
        ] {
            p.dot(
                mid.x,
                mid.y,
                z::GLOW,
                Vec2::new(d.length(), (width * f).max(0.5)),
                color,
            )
            .angle = d.y.atan2(d.x);
        }
    }
    // Specks drifting through the air.
    let t = fx.time;
    let boost = 1.0 + fx.dawn * 2.0;
    for i in 0..(34.0 * boost) as usize {
        let k = i as f32;
        let depth = 0.5 + (k * 0.37).fract() * 0.7;
        let x = k * 97.3 + (t * 0.31 + k).sin() * 14.0 - view.center.x * depth;
        let y = k * 53.9 - t * (3.0 + (k * 0.71).fract() * 5.0) - view.center.y * depth;
        let at = view.center - VIEW / 2.0 + Vec2::new(x.rem_euclid(VIEW.x), y.rem_euclid(VIEW.y));
        let alpha = 0.10 + 0.22 * (0.5 + 0.5 * (t * 1.3 + k * 2.1).sin());
        let color = if i % 5 == 0 || fx.dawn > 0.0 {
            WARM
        } else {
            Color::srgb(0.7, 0.85, 1.0)
        };
        p.dot(
            at.x.round(),
            at.y.round(),
            z::GLOW - 1.0,
            Vec2::splat(1.0),
            color.with_alpha(alpha),
        );
    }
    // A thread of light from the fox's tail while it runs.
    let player = &session.sim.player;
    if player.dying == 0 && !fx.gone {
        let at = player_at(&session, fixed.overstep_fraction());
        let back = -(player.facing as f32);
        for i in 0..4 {
            let k = i as f32;
            let wag = (t * 9.0 - k * 0.8).sin() * (1.0 + k * 0.5);
            let x = at.x + back * (9.0 + k * 2.0) - player.body.vx * 0.012 * k;
            p.dot(
                x.round(),
                (at.y + 1.0 + wag - player.body.vy * 0.008 * k).round(),
                z::GLOW - 1.0,
                Vec2::splat(if i < 2 { 2.0 } else { 1.0 }),
                MINT.with_alpha(0.55 - 0.12 * k),
            );
        }
    }
}
