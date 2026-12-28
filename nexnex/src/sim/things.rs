//! Everything the player can trade places with.

use super::{DT, Event, GRAVITY, MAX_FALL, Rect, TICKS, World, approach};
use crate::level::{Dir, Kind, Level, TILE, Tile};

const WALK: f32 = 32.0;
const ORB: f32 = 95.0;
const ORB_LIFE: u16 = 480;
const MOTH: f32 = 46.0;
/// How long a lantern waits before it drifts back home.
const LANTERN_WAIT: u16 = 210;
const BACK: u16 = 150;

#[derive(Clone, Copy, PartialEq, Eq, Debug, Hash)]
pub enum ThingKind {
    Lantern,
    Crate,
    Walker,
    Moth,
    Orb,
}

impl ThingKind {
    /// Whether it stands on the ground, as opposed to floating.
    pub fn stands(self) -> bool {
        matches!(self, Self::Crate | Self::Walker)
    }
    fn size(self) -> (i32, i32) {
        match self {
            Self::Lantern => (10, 12),
            Self::Crate => (14, 14),
            Self::Walker => (16, 13),
            Self::Moth => (12, 10),
            Self::Orb => (8, 8),
        }
    }
}

/// A rectangle on whole pixels with speed and fractional remainder.
#[derive(Clone, Debug)]
pub struct Body {
    pub rect: Rect,
    pub rx: f32,
    pub ry: f32,
    pub vx: f32,
    pub vy: f32,
}

impl Body {
    pub fn new(rect: Rect) -> Self {
        Self {
            rect,
            rx: 0.0,
            ry: 0.0,
            vx: 0.0,
            vy: 0.0,
        }
    }

    /// Centre including the remainder, for smooth drawing.
    pub fn center(&self) -> (f32, f32) {
        let (x, y) = self.rect.center();
        (x + self.rx, y + self.ry)
    }

    pub(crate) fn place(&mut self, rect: Rect) {
        self.rect = rect;
        self.rx = 0.0;
        self.ry = 0.0;
    }

    pub(crate) fn stop_x(&mut self) {
        self.vx = 0.0;
        self.rx = 0.0;
    }

    pub(crate) fn stop_y(&mut self) {
        self.vy = 0.0;
        self.ry = 0.0;
    }

    /// Adds one tick of speed and returns the whole pixels to move.
    pub(crate) fn advance(&mut self) -> (i32, i32) {
        self.nudge(self.vx * DT, self.vy * DT)
    }

    fn nudge(&mut self, dx: f32, dy: f32) -> (i32, i32) {
        self.rx += dx;
        self.ry += dy;
        let (x, y) = (self.rx.round(), self.ry.round());
        self.rx -= x;
        self.ry -= y;
        (x as i32, y as i32)
    }
}

#[derive(Clone, Debug)]
pub struct Thing {
    /// Stays the same while the thing exists.
    pub id: u32,
    pub kind: ThingKind,
    pub body: Body,
    pub dir: i8,
    /// Its light is used up until the player stands on the ground again.
    pub spent: bool,
    /// Gone for now; `timer` counts until it returns.
    pub gone: bool,
    /// A lantern on its way home, or a thing moved by a swap.
    pub away: bool,
    pub drifting: bool,
    pub timer: u16,
    pub home: Rect,
    path: ((f32, f32), (f32, f32)),
    pub on_ground: bool,
}

impl Thing {
    fn new(kind: ThingKind, cell: Rect) -> Self {
        let (w, h) = kind.size();
        let x = cell.x + (cell.w - w) / 2;
        let y = if kind.stands() {
            cell.y + cell.h - h
        } else {
            cell.y + (cell.h - h) / 2
        };
        let home = Rect::new(x, y, w, h);
        Self {
            id: 0,
            kind,
            body: Body::new(home),
            dir: 1,
            spent: false,
            gone: false,
            away: false,
            drifting: false,
            timer: 0,
            home,
            path: (home.center(), home.center()),
            on_ground: false,
        }
    }

    /// Present and touchable.
    pub fn active(&self) -> bool {
        !self.gone && !self.drifting
    }

    pub(super) fn hurts(&self, r: &Rect) -> bool {
        self.active()
            && match self.kind {
                ThingKind::Walker => self.body.rect.shrunk(2).hits(r),
                ThingKind::Orb => self.body.rect.shrunk(1).hits(r),
                _ => false,
            }
    }

    pub(super) fn vanish(&mut self) {
        self.gone = true;
        self.timer = 0;
        self.body.vx = 0.0;
        self.body.vy = 0.0;
    }

    fn come_back(&mut self) {
        self.gone = false;
        self.away = false;
        self.timer = 0;
        self.body = Body::new(self.home);
    }

    /// Where a moth is on its way there and back at this tick.
    fn path_at(&self, tick: u32) -> (f32, f32) {
        let (a, b) = self.path;
        let (dx, dy) = (b.0 - a.0, b.1 - a.1);
        let leg = ((dx * dx + dy * dy).sqrt() / MOTH * TICKS as f32).max(1.0) as u32;
        let t = tick % (leg * 2);
        let f = if t < leg { t } else { leg * 2 - t } as f32 / leg as f32;
        let f = f * f * (3.0 - 2.0 * f);
        (a.0 + dx * f, a.1 + dy * f)
    }
}

pub(super) fn spawn_all(level: &Level) -> Vec<Thing> {
    let mut things = Vec::new();
    for s in &level.spawns {
        let cell = Rect::new(s.x, s.y, s.w, s.h);
        let kind = match s.kind {
            Kind::Lantern => ThingKind::Lantern,
            Kind::Crate => ThingKind::Crate,
            Kind::Walker { .. } => ThingKind::Walker,
            Kind::Moth { .. } => ThingKind::Moth,
            _ => continue,
        };
        let mut thing = Thing::new(kind, cell);
        match s.kind {
            Kind::Walker { dir: Dir::Left } => thing.dir = -1,
            Kind::Moth { to } => thing.path.1 = (to.0 as f32, to.1 as f32),
            _ => {}
        }
        thing.id = things.len() as u32;
        things.push(thing);
    }
    things
}

impl World<'_> {
    pub(super) fn update_things(&mut self) {
        self.fire_orbs();
        for i in 0..self.things.len() {
            self.things[i].timer = self.things[i].timer.saturating_add(1);
            if self.things[i].gone {
                self.wait(i);
                continue;
            }
            match self.things[i].kind {
                ThingKind::Lantern => self.update_lantern(i),
                ThingKind::Crate => self.update_crate(i),
                ThingKind::Walker => self.update_walker(i),
                ThingKind::Moth => self.update_moth(i),
                ThingKind::Orb => self.update_orb(i),
            }
        }
        self.things
            .retain(|t| !(t.gone && t.kind == ThingKind::Orb));
    }

    fn wait(&mut self, i: usize) {
        let t = &self.things[i];
        if t.timer < BACK || t.home.hits(&self.player.body.rect) {
            return;
        }
        let (x, y) = t.home.center();
        self.things[i].come_back();
        self.events.push(Event::Appear(x, y));
    }

    fn update_lantern(&mut self, i: usize) {
        let t = &mut self.things[i];
        if !t.away || t.timer < LANTERN_WAIT {
            return;
        }
        t.drifting = true;
        let (hx, hy) = t.home.center();
        let (x, y) = t.body.center();
        let (dx, dy) = (hx - x, hy - y);
        let dist = (dx * dx + dy * dy).sqrt();
        if dist < 5.0 {
            t.body.place(t.home);
            t.away = false;
            t.drifting = false;
            return;
        }
        let (mx, my) = t.body.nudge(dx / dist * 4.0, dy / dist * 4.0);
        t.body.rect = t.body.rect.moved(mx, my);
    }

    /// Falls one tick. Returns the speed it landed with.
    fn fall(&mut self, i: usize) -> Option<f32> {
        let body = &mut self.things[i].body;
        body.vy = approach(body.vy, MAX_FALL, GRAVITY * DT);
        let speed = body.vy;
        let (_, dy) = body.advance();
        for _ in 0..dy.abs() {
            let now = self.things[i].body.rect;
            let next = now.moved(0, dy.signum());
            let blocked = self.solid(&next)
                || dy > 0 && (self.crate_at(&next, &now, i).is_some() || self.one_way_below(&now));
            if blocked {
                self.things[i].body.stop_y();
                let was = std::mem::replace(&mut self.things[i].on_ground, true);
                return (!was).then_some(speed);
            }
            self.things[i].body.rect = next;
        }
        if dy != 0 {
            self.things[i].on_ground = false;
        }
        None
    }

    fn update_crate(&mut self, i: usize) {
        self.things[i].body.vx = 0.0;
        let speed = self.things[i].body.vy;
        let landed = self.fall(i);
        let r = self.things[i].body.rect;
        let (x, y) = r.center();
        if speed > 90.0 {
            for j in 0..self.things.len() {
                let t = &self.things[j];
                if t.kind == ThingKind::Walker && t.active() && t.body.rect.hits(&r) {
                    self.kill_walker(j);
                }
            }
            if self.hit_boss(&r) {
                self.things[i].vanish();
                self.events.push(Event::CrateBreak(x, y));
                return;
            }
        }
        if landed.is_some_and(|v| v > 60.0) {
            self.events.push(Event::CrateLand(x, y + 7.0));
        }
        if self.in_lava(&r) || r.y > self.level.height_px() + 8 {
            self.things[i].vanish();
            self.events.push(Event::CrateBreak(x, y));
        }
    }

    fn in_lava(&self, r: &Rect) -> bool {
        super::cells(r).any(|(cx, cy)| {
            self.level.tile(cx, cy) == Tile::Lava
                && Rect::new(cx * TILE, cy * TILE + 8, TILE, 8).hits(r)
        })
    }

    pub(super) fn push_crate(&mut self, i: usize, dir: i32) -> bool {
        let now = self.things[i].body.rect;
        let next = now.moved(dir, 0);
        if !self.things[i].on_ground || self.solid(&next) || self.crate_at(&next, &now, i).is_some()
        {
            return false;
        }
        self.things[i].body.rect = next;
        self.things[i].away = true;
        true
    }

    fn kill_walker(&mut self, i: usize) {
        let (x, y) = self.things[i].body.rect.center();
        self.things[i].vanish();
        self.events.push(Event::WalkerDie(x, y));
    }

    fn update_walker(&mut self, i: usize) {
        self.fall(i);
        let r = self.things[i].body.rect;
        if self.deadly(&r) || r.y > self.level.height_px() + 8 {
            self.kill_walker(i);
            return;
        }
        if !self.things[i].on_ground {
            return;
        }
        let dir = self.things[i].dir as i32;
        let next = r.moved(dir, 0);
        // The point just in front of the feet.
        let ahead = Rect::new(if dir > 0 { r.x + r.w } else { r.x - 1 }, r.y + r.h, 1, 1);
        let floor = self.solid(&ahead)
            || self.crate_at(&ahead, &r, i).is_some()
            || self
                .level
                .tile(ahead.x.div_euclid(TILE), ahead.y.div_euclid(TILE))
                == Tile::OneWay;
        if self.solid(&next) || self.crate_at(&next, &r, i).is_some() || !floor {
            self.things[i].dir = -self.things[i].dir;
            self.things[i].body.rx = 0.0;
            return;
        }
        let (dx, _) = self.things[i].body.nudge(dir as f32 * WALK * DT, 0.0);
        self.things[i].body.rect = r.moved(dx, 0);
    }

    fn update_moth(&mut self, i: usize) {
        let to = self.things[i].path_at(self.tick);
        let t = &mut self.things[i];
        let (x, y) = t.body.center();
        let (dx, dy) = (to.0 - x, to.1 - y);
        let dist = (dx * dx + dy * dy).sqrt();
        t.away = dist > 3.0;
        // Fast enough to keep up with the path, slow enough to be seen flying
        // back after a swap.
        let step = dist.min(1.6);
        if dist > 0.01 {
            let (mx, my) = t.body.nudge(dx / dist * step, dy / dist * step);
            t.body.rect = t.body.rect.moved(mx, my);
        }
        if dx.abs() > 0.2 {
            t.dir = dx.signum() as i8;
        }
    }

    fn fire_orbs(&mut self) {
        for s in 0..self.shooters.len() {
            let shooter = &self.shooters[s];
            if self.tick % shooter.period != shooter.offset % shooter.period {
                continue;
            }
            let (dx, dy) = shooter.dir.vec();
            let (x, y) = shooter.rect.center();
            self.spawn_orb((x + dx * 13.0, y + dy * 13.0), (dx * ORB, dy * ORB));
        }
    }

    pub(super) fn spawn_orb(&mut self, at: (f32, f32), speed: (f32, f32)) {
        let mut orb = Thing::new(
            ThingKind::Orb,
            Rect::new(at.0 as i32 - 4, at.1 as i32 - 4, 8, 8),
        );
        // Things from the map have small ids, orbs follow after them.
        orb.id = 1000 + self.orbs;
        self.orbs += 1;
        orb.body.vx = speed.0;
        orb.body.vy = speed.1;
        orb.dir = if speed.0 < 0.0 { -1 } else { 1 };
        self.things.push(orb);
        self.events.push(Event::OrbFire(at.0, at.1));
    }

    fn update_orb(&mut self, i: usize) {
        let (dx, dy) = self.things[i].body.advance();
        let r = self.things[i].body.rect.moved(dx, dy);
        self.things[i].body.rect = r;
        let (x, y) = r.center();
        let mut pop = self.things[i].timer > ORB_LIFE
            || r.x < -8
            || r.x > self.level.width_px()
            || r.y < -200
            || r.y > self.level.height_px();
        for cell in super::cells(&r.shrunk(1)) {
            if self.level.tile(cell.0, cell.1) == Tile::Glass || !self.cell_solid(cell.0, cell.1) {
                continue;
            }
            self.break_lock(cell);
            pop = true;
        }
        pop |= self.doors.iter().any(|d| d.solid().hits(&r));
        for j in 0..self.things.len() {
            let t = &self.things[j];
            if t.active() && t.kind.stands() && t.body.rect.hits(&r) {
                if t.kind == ThingKind::Walker {
                    self.kill_walker(j);
                }
                pop = true;
            }
        }
        if pop {
            self.things[i].vanish();
            self.events.push(Event::OrbPop(x, y));
        }
    }
}
