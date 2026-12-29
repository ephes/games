//! The rules of NexNex. One [`World::step`] is one sixtieth of a second.
//!
//! Bodies sit on whole pixels and carry a fractional remainder, so collisions
//! are exact and the same input always gives the same result. Only basic
//! arithmetic and square roots are used, which keeps recorded runs valid on
//! every platform.

mod boss;
mod things;

pub use boss::{Boss, BossState};
pub use things::{Body, Thing, ThingKind};

use crate::level::{Dir, Kind, Level, TILE, Tile};

pub const TICKS: u32 = 60;
pub const DT: f32 = 1.0 / TICKS as f32;

pub const PLAYER_W: i32 = 10;
pub const PLAYER_H: i32 = 18;

const RUN: f32 = 112.0;
const ACCEL: f32 = 1100.0;
const TURN: f32 = 1900.0;
const STOP: f32 = 1500.0;
const AIR: f32 = 0.75;
pub(crate) const GRAVITY: f32 = 1000.0;
pub(crate) const MAX_FALL: f32 = 260.0;
const JUMP: f32 = 205.0;
const JUMP_HOLD: u8 = 11;
const COYOTE: u8 = 6;
const BUFFER: u8 = 7;
const APEX: f32 = 40.0;
const CORNER: i32 = 5;
const SPRING: f32 = 440.0;

/// How far the link reaches, centre to centre.
pub const LINK_RANGE: f32 = 150.0;
const SWAP_FREEZE: u8 = 4;
const SWAP_COOLDOWN: u8 = 10;
const SWAP_SAFE: u8 = 8;
/// Trading places in the air ends with this small hop.
const SWAP_HOP: f32 = 90.0;

const DEATH_TICKS: u8 = 34;
const CRUMBLE_TICKS: u16 = 26;
const CRUMBLE_BACK: u16 = 150;

/// Keys held during one tick.
#[derive(Clone, Copy, PartialEq, Eq, Default, Debug, Hash)]
pub struct Input(pub u8);

impl Input {
    pub const LEFT: u8 = 1;
    pub const RIGHT: u8 = 2;
    pub const UP: u8 = 4;
    pub const DOWN: u8 = 8;
    pub const JUMP: u8 = 16;
    pub const SWAP: u8 = 32;

    pub fn has(self, key: u8) -> bool {
        self.0 & key != 0
    }
    fn axis(self, minus: u8, plus: u8) -> f32 {
        self.has(plus) as i32 as f32 - self.has(minus) as i32 as f32
    }
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Event {
    Jump,
    Land(f32),
    Swap {
        from: (f32, f32),
        to: (f32, f32),
        kind: ThingKind,
    },
    SwapFail,
    Relight,
    Die(f32, f32),
    Respawn,
    Glimmer(f32, f32),
    Star(f32, f32),
    Checkpoint(f32, f32),
    Spring(f32, f32),
    PlateDown(f32, f32),
    PlateUp(f32, f32),
    DoorMove(f32, f32),
    Crumble(f32, f32),
    LockBreak(f32, f32),
    OrbFire(f32, f32),
    OrbPop(f32, f32),
    WalkerDie(f32, f32),
    CrateLand(f32, f32),
    CrateBreak(f32, f32),
    Appear(f32, f32),
    BossWake,
    BossHit(f32, f32),
    BossLand(f32, f32),
    BossDie(f32, f32),
    Win,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

impl Rect {
    pub fn new(x: i32, y: i32, w: i32, h: i32) -> Self {
        Self { x, y, w, h }
    }
    pub fn hits(&self, o: &Rect) -> bool {
        self.x < o.x + o.w && o.x < self.x + self.w && self.y < o.y + o.h && o.y < self.y + self.h
    }
    pub fn center(&self) -> (f32, f32) {
        (
            self.x as f32 + self.w as f32 / 2.0,
            self.y as f32 + self.h as f32 / 2.0,
        )
    }
    fn moved(&self, dx: i32, dy: i32) -> Self {
        Self::new(self.x + dx, self.y + dy, self.w, self.h)
    }
    fn shrunk(&self, by: i32) -> Self {
        Self::new(self.x + by, self.y + by, self.w - 2 * by, self.h - 2 * by)
    }
}

#[derive(Clone, Debug)]
pub struct Player {
    pub body: Body,
    pub on_ground: bool,
    pub facing: i8,
    pub coyote: u8,
    pub jump_buffer: u8,
    pub swap_buffer: u8,
    pub hold: u8,
    pub cooldown: u8,
    pub safe: u8,
    /// Stood on the ground since the last swap.
    pub landed: bool,
    /// Counts down after dying; the world resets when it reaches zero.
    pub dying: u8,
}

#[derive(Clone, Debug)]
pub struct Plate {
    pub rect: Rect,
    pub link: i32,
    pub down: bool,
}

#[derive(Clone, Debug)]
pub struct Door {
    pub rect: Rect,
    pub link: i32,
    /// Pixels the door is pulled up.
    pub open: i32,
}

impl Door {
    pub fn solid(&self) -> Rect {
        Rect::new(
            self.rect.x,
            self.rect.y,
            self.rect.w,
            self.rect.h - self.open,
        )
    }
}

#[derive(Clone, Debug)]
pub struct Pickup {
    pub rect: Rect,
    pub star: bool,
    pub taken: bool,
}

#[derive(Clone, Debug)]
pub struct Shooter {
    pub rect: Rect,
    pub dir: Dir,
    pub period: u32,
    pub offset: u32,
}

/// A crumbling floor cell: solid while `timer` counts the shake, gone after.
#[derive(Clone, Copy, Debug)]
pub struct Crumbling {
    pub cell: (i32, i32),
    pub timer: u16,
}

#[derive(Clone, Debug)]
pub struct World<'a> {
    pub level: &'a Level,
    /// Counts while the world moves; stands still during freezes.
    pub tick: u32,
    pub player: Player,
    pub things: Vec<Thing>,
    pub plates: Vec<Plate>,
    pub doors: Vec<Door>,
    pub springs: Vec<Rect>,
    pub shooters: Vec<Shooter>,
    pub pickups: Vec<Pickup>,
    pub checkpoints: Vec<Rect>,
    pub exits: Vec<Rect>,
    pub crumbling: Vec<Crumbling>,
    pub broken: Vec<(i32, i32)>,
    pub boss: Option<Boss>,
    /// Upper edge of the rising darkness.
    pub dark_y: Option<f32>,
    pub freeze: u8,
    pub deaths: u32,
    pub won: bool,
    pub checkpoint: Option<usize>,
    pub events: Vec<Event>,
    spawn: (i32, i32),
    orbs: u32,
    moved: bool,
    last: Input,
}

impl<'a> World<'a> {
    pub fn new(level: &'a Level) -> Self {
        let mut world = Self {
            level,
            tick: 0,
            player: Player {
                body: Body::new(Rect::new(0, 0, PLAYER_W, PLAYER_H)),
                on_ground: true,
                facing: 1,
                coyote: 0,
                jump_buffer: 0,
                swap_buffer: 0,
                hold: 0,
                cooldown: 0,
                safe: 0,
                landed: true,
                dying: 0,
            },
            things: Vec::new(),
            plates: Vec::new(),
            doors: Vec::new(),
            springs: Vec::new(),
            shooters: Vec::new(),
            pickups: Vec::new(),
            checkpoints: Vec::new(),
            exits: Vec::new(),
            crumbling: Vec::new(),
            broken: Vec::new(),
            boss: None,
            dark_y: None,
            freeze: 0,
            deaths: 0,
            won: false,
            checkpoint: None,
            events: Vec::new(),
            spawn: (0, 0),
            orbs: 0,
            moved: false,
            last: Input::default(),
        };
        for s in &level.spawns {
            let r = Rect::new(s.x, s.y, s.w, s.h);
            match &s.kind {
                Kind::Player => world.spawn = feet_spawn(r),
                Kind::Exit => world.exits.push(r),
                Kind::Checkpoint => world.checkpoints.push(r),
                Kind::Glimmer => world.pickups.push(Pickup {
                    rect: r,
                    star: false,
                    taken: false,
                }),
                Kind::Star => world.pickups.push(Pickup {
                    rect: r,
                    star: true,
                    taken: false,
                }),
                Kind::Plate { link } => world.plates.push(Plate {
                    rect: Rect::new(r.x + 1, r.y + r.h - 4, r.w - 2, 4),
                    link: *link,
                    down: false,
                }),
                Kind::Door { link } => world.doors.push(Door {
                    rect: Rect::new(r.x + 2, r.y, r.w - 4, r.h),
                    link: *link,
                    open: 0,
                }),
                Kind::Spring => world
                    .springs
                    .push(Rect::new(r.x + 1, r.y + r.h - 7, r.w - 2, 7)),
                Kind::Shooter {
                    dir,
                    period,
                    offset,
                } => world.shooters.push(Shooter {
                    rect: r,
                    dir: *dir,
                    period: *period,
                    offset: *offset,
                }),
                _ => {}
            }
        }
        // Stars are numbered along the way, however the map file lists them.
        let tall = level.h > level.w;
        world.pickups.sort_by_key(|p| {
            if tall {
                (-p.rect.y, p.rect.x)
            } else {
                (p.rect.x, p.rect.y)
            }
        });
        world.reset();
        world.events.clear();
        world
    }

    /// Puts everything that moves back in place and the player at the last
    /// checkpoint. Collected lights and broken locks stay as they are.
    fn reset(&mut self) {
        self.things = things::spawn_all(self.level);
        self.boss = self
            .level
            .spawns
            .iter()
            .find(|s| s.kind == Kind::Boss)
            .map(|s| Boss::new(Rect::new(s.x, s.y, s.w, s.h)));
        for door in &mut self.doors {
            door.open = 0;
        }
        for plate in &mut self.plates {
            plate.down = false;
        }
        self.crumbling.clear();
        let (x, y) = match self.checkpoint {
            Some(i) => feet_spawn(self.checkpoints[i]),
            None => self.spawn,
        };
        self.player = Player {
            body: Body::new(Rect::new(x, y, PLAYER_W, PLAYER_H)),
            on_ground: true,
            facing: 1,
            coyote: 0,
            jump_buffer: 0,
            swap_buffer: 0,
            hold: 0,
            cooldown: 0,
            safe: 0,
            landed: true,
            dying: 0,
        };
        self.dark_y = (self.level.dark_speed > 0.0).then_some((y + 150) as f32);
        self.moved = false;
        self.freeze = 0;
    }

    /// Gives up and starts again from the last checkpoint. Returns whether it
    /// did: not while dying, and not once everything is won.
    pub fn restart(&mut self) -> bool {
        let beaten = self.boss.as_ref().is_some_and(|b| b.hp == 0);
        let can = !self.won && !beaten && self.player.dying == 0;
        if can {
            self.reset();
        }
        can
    }

    pub fn step(&mut self, input: Input) {
        self.events.clear();
        let pressed = Input(input.0 & !self.last.0);
        self.last = input;
        if self.won {
            return;
        }
        if self.player.dying > 0 {
            self.player.dying -= 1;
            if self.player.dying == 0 {
                self.reset();
                self.events.push(Event::Respawn);
            }
            return;
        }
        let p = &mut self.player;
        p.jump_buffer = p.jump_buffer.saturating_sub(1);
        p.swap_buffer = p.swap_buffer.saturating_sub(1);
        if pressed.has(Input::JUMP) {
            p.jump_buffer = BUFFER;
        }
        if pressed.has(Input::SWAP) {
            p.swap_buffer = BUFFER;
        }
        self.moved |= input.0 != 0;
        if self.freeze > 0 {
            self.freeze -= 1;
            return;
        }
        self.tick += 1;

        self.update_doors();
        self.update_crumbling();
        self.update_things();
        self.update_boss();
        self.move_player(input);
        self.try_swap(input);
        self.touch();
        self.update_dark();
    }

    // --- Collision ------------------------------------------------------

    fn cell_solid(&self, cx: i32, cy: i32) -> bool {
        match self.level.tile(cx, cy) {
            Tile::Wall | Tile::Glass => true,
            Tile::Crumble => !self.crumbled((cx, cy)),
            Tile::Lock => !self.broken.contains(&(cx, cy)),
            _ => false,
        }
    }

    pub fn crumbled(&self, cell: (i32, i32)) -> bool {
        self.crumbling
            .iter()
            .any(|c| c.cell == cell && c.timer >= CRUMBLE_TICKS)
    }

    /// Walls and doors, not crates.
    pub(crate) fn solid(&self, r: &Rect) -> bool {
        cells(r).any(|(cx, cy)| self.cell_solid(cx, cy))
            || self.doors.iter().any(|d| d.solid().hits(r))
            || self.shooters.iter().any(|s| s.rect.hits(r))
    }

    /// Whether a body with this rectangle stands on a one-way floor.
    pub(crate) fn one_way_below(&self, r: &Rect) -> bool {
        let feet = r.y + r.h;
        feet.rem_euclid(TILE) == 0
            && (r.x.div_euclid(TILE)..=(r.x + r.w - 1).div_euclid(TILE))
                .any(|cx| self.level.tile(cx, feet.div_euclid(TILE)) == Tile::OneWay)
    }

    /// Whether a crate other than `skip` supports or blocks this rectangle.
    /// Crates already overlapping `now` are ignored, so nobody gets stuck.
    pub(crate) fn crate_at(&self, r: &Rect, now: &Rect, skip: usize) -> Option<usize> {
        self.things.iter().enumerate().position(|(i, t)| {
            i != skip
                && t.kind == ThingKind::Crate
                && t.active()
                && t.body.rect.hits(r)
                && !t.body.rect.hits(now)
        })
    }

    fn player_blocked(&self, r: &Rect) -> bool {
        self.solid(r)
            || self
                .crate_at(r, &self.player.body.rect, usize::MAX)
                .is_some()
    }

    fn grounded(&self, r: &Rect) -> bool {
        self.player_blocked(&r.moved(0, 1)) || self.one_way_below(r)
    }

    // --- Player ---------------------------------------------------------

    fn move_player(&mut self, input: Input) {
        let axis = input.axis(Input::LEFT, Input::RIGHT);
        let was_grounded = self.player.on_ground;
        let rect = self.player.body.rect;
        let grounded = self.player.body.vy >= 0.0 && self.grounded(&rect);
        let droppable = self.one_way_below(&rect);

        let p = &mut self.player;
        p.cooldown = p.cooldown.saturating_sub(1);
        p.safe = p.safe.saturating_sub(1);
        if axis != 0.0 {
            p.facing = axis as i8;
        }
        p.coyote = if grounded {
            COYOTE
        } else {
            p.coyote.saturating_sub(1)
        };

        let air = if grounded { 1.0 } else { AIR };
        let rate = if axis == 0.0 {
            STOP
        } else if axis * p.body.vx < 0.0 {
            TURN
        } else {
            ACCEL
        };
        p.body.vx = approach(p.body.vx, axis * RUN, rate * air * DT);

        if p.jump_buffer > 0 && p.coyote > 0 {
            p.jump_buffer = 0;
            p.coyote = 0;
            if input.has(Input::DOWN) && droppable {
                // Drop through a one-way floor.
                p.body.rect.y += 1;
            } else {
                p.body.vy = -JUMP;
                p.hold = JUMP_HOLD;
                self.events.push(Event::Jump);
            }
        } else if !grounded {
            let held = input.has(Input::JUMP);
            let half = held && p.body.vy.abs() < APEX;
            let gravity = if half { GRAVITY * 0.5 } else { GRAVITY };
            p.body.vy = approach(p.body.vy, MAX_FALL, gravity * DT);
            if p.hold > 0 {
                p.hold = if held { p.hold - 1 } else { 0 };
                if p.hold > 0 {
                    p.body.vy = -JUMP;
                }
            }
        }

        let falling = self.player.body.vy;
        let (dx, dy) = self.player.body.advance();
        self.player_x(dx);
        self.player_y(dy);

        let rect = self.player.body.rect;
        self.player.on_ground = self.player.body.vy >= 0.0 && self.grounded(&rect);
        if self.player.on_ground {
            self.player.body.vy = 0.0;
            self.player.body.ry = 0.0;
            if !was_grounded {
                self.events.push(Event::Land(falling));
            }
        }
        // A buffered jump may leave the ground in the same tick.
        self.player.landed |= grounded || self.player.on_ground;
        if self.player.landed && self.player.cooldown == 0 && self.things.iter().any(|t| t.spent) {
            for t in &mut self.things {
                t.spent = false;
            }
            self.events.push(Event::Relight);
        }
    }

    fn player_x(&mut self, dx: i32) {
        let dir = dx.signum();
        for _ in 0..dx.abs() {
            let now = self.player.body.rect;
            let next = now.moved(dir, 0);
            if self.solid(&next) {
                // A foot just below a ledge is lifted onto it.
                let lift = (1..=3).find(|up| {
                    self.player.body.vy >= 0.0
                        && !self.player.on_ground
                        && !self.player_blocked(&next.moved(0, -up))
                });
                match lift {
                    Some(up) => {
                        self.player.body.rect = next.moved(0, -up);
                        self.player.body.vy = 0.0;
                        continue;
                    }
                    None => {
                        self.player.body.stop_x();
                        return;
                    }
                }
            }
            if let Some(i) = self.crate_at(&next, &now, usize::MAX) {
                // Push along the ground, at half speed.
                let pushed =
                    self.player.on_ground && self.tick.is_multiple_of(2) && self.push_crate(i, dir);
                if !pushed {
                    self.player.body.rx = 0.0;
                    if !self.player.on_ground {
                        self.player.body.vx = 0.0;
                    }
                    return;
                }
            }
            self.player.body.rect = next;
        }
    }

    fn player_y(&mut self, dy: i32) {
        let dir = dy.signum();
        for _ in 0..dy.abs() {
            let now = self.player.body.rect;
            let next = now.moved(0, dir);
            let blocked = if dir > 0 {
                self.player_blocked(&next) || self.one_way_below(&now)
            } else {
                self.solid(&next)
            };
            if !blocked {
                self.player.body.rect = next;
                continue;
            }
            if dir < 0 {
                // Slip around a corner instead of bumping the head.
                let slip = (1..=CORNER)
                    .flat_map(|d| [d, -d])
                    .find(|d| !self.solid(&next.moved(*d, 0)) && !self.solid(&now.moved(*d, 0)));
                if let Some(d) = slip {
                    self.player.body.rect = next.moved(d, 0);
                    continue;
                }
                self.player.hold = 0;
            }
            self.player.body.stop_y();
            return;
        }
    }

    // --- The link -------------------------------------------------------

    /// The thing the player would trade places with right now.
    pub fn target(&self, input: Input) -> Option<usize> {
        let (px, py) = self.player.body.rect.center();
        let (mut ax, mut ay) = (
            input.axis(Input::LEFT, Input::RIGHT),
            input.axis(Input::UP, Input::DOWN),
        );
        if ax == 0.0 && ay == 0.0 {
            ax = self.player.facing as f32;
        } else if ax != 0.0 && ay != 0.0 {
            ax *= std::f32::consts::FRAC_1_SQRT_2;
            ay *= std::f32::consts::FRAC_1_SQRT_2;
        }
        let mut best: Option<(f32, usize)> = None;
        for (i, t) in self.things.iter().enumerate() {
            if t.spent || !t.active() {
                continue;
            }
            let (tx, ty) = t.body.rect.center();
            let (dx, dy) = (tx - px, ty - py);
            let dist = (dx * dx + dy * dy).sqrt();
            if !(6.0..=LINK_RANGE).contains(&dist) {
                continue;
            }
            let cos = (dx * ax + dy * ay) / dist;
            let score = dist + 110.0 * (1.0 - cos);
            if best.is_none_or(|(s, _)| score < s) && self.sees((px, py), (tx, ty)) {
                best = Some((score, i));
            }
        }
        best.map(|(_, i)| i)
    }

    /// Whether the link passes from `a` to `b`. Glass lets it through.
    fn sees(&self, a: (f32, f32), b: (f32, f32)) -> bool {
        let (dx, dy) = (b.0 - a.0, b.1 - a.1);
        let steps = ((dx.abs().max(dy.abs()) / 3.0) as i32).max(1);
        (1..steps).all(|i| {
            let f = i as f32 / steps as f32;
            let (x, y) = ((a.0 + dx * f) as i32, (a.1 + dy * f) as i32);
            let cell = (x.div_euclid(TILE), y.div_euclid(TILE));
            (self.level.tile(cell.0, cell.1) == Tile::Glass || !self.cell_solid(cell.0, cell.1))
                && !self
                    .doors
                    .iter()
                    .any(|d| d.solid().hits(&Rect::new(x, y, 1, 1)))
        })
    }

    /// The free spot for a `w`×`h` body closest to `at`.
    fn fit(&self, at: Rect, skip: usize) -> Option<Rect> {
        let free = |r: &Rect| {
            !self.solid(r)
                && !self.things.iter().enumerate().any(|(i, t)| {
                    i != skip && t.kind == ThingKind::Crate && t.active() && t.body.rect.hits(r)
                })
        };
        if free(&at) {
            return Some(at);
        }
        let mut best: Option<(i32, Rect)> = None;
        for dy in -8i32..=8 {
            for dx in -8i32..=8 {
                let cost = dx * dx + dy * dy;
                let r = at.moved(dx, dy);
                if best.is_none_or(|(c, _)| cost < c) && free(&r) {
                    best = Some((cost, r));
                }
            }
        }
        best.map(|(_, r)| r)
    }

    fn try_swap(&mut self, input: Input) {
        if self.player.swap_buffer == 0 || self.player.cooldown > 0 {
            return;
        }
        let Some(i) = self.target(input) else {
            if self.player.swap_buffer == 1 {
                self.events.push(Event::SwapFail);
            }
            return;
        };
        self.player.swap_buffer = 0;
        let me = self.player.body.rect;
        let it = self.things[i].body.rect;
        let kind = self.things[i].kind;
        let place = |w: i32, h: i32, at: &Rect| {
            let x = at.x + (at.w - w).div_euclid(2);
            let y = if kind.stands() {
                at.y + at.h - h
            } else {
                at.y + (at.h - h).div_euclid(2)
            };
            Rect::new(x, y, w, h)
        };
        let mine = self.fit(place(me.w, me.h, &it), i);
        let its = self.fit(place(it.w, it.h, &me), i);
        let (Some(mine), Some(its)) = (mine, its) else {
            self.events.push(Event::SwapFail);
            return;
        };
        self.events.push(Event::Swap {
            from: me.center(),
            to: it.center(),
            kind,
        });
        let t = &mut self.things[i];
        t.body.place(its);
        t.spent = true;
        t.timer = 0;
        t.away = true;
        if kind.stands() {
            t.body.vy = 0.0;
        }
        let p = &mut self.player;
        let airborne = !p.on_ground;
        p.body.place(mine);
        p.hold = 0;
        p.coyote = 0;
        p.on_ground = false;
        p.landed = false;
        if airborne || !kind.stands() {
            p.body.vy = p.body.vy.min(-SWAP_HOP);
        }
        p.cooldown = SWAP_COOLDOWN;
        p.safe = SWAP_SAFE;
        self.freeze = SWAP_FREEZE;
    }

    // --- The rest of the world ------------------------------------------

    fn touch(&mut self) {
        let me = self.player.body.rect;
        let (cx, cy) = me.center();

        for i in 0..self.springs.len() {
            let s = self.springs[i];
            if self.player.body.vy >= 0.0 && s.hits(&me) {
                self.player.body.vy = -SPRING;
                self.player.hold = 0;
                self.player.coyote = 0;
                self.player.on_ground = false;
                let (x, y) = s.center();
                self.events.push(Event::Spring(x, y));
            }
        }
        for p in &mut self.pickups {
            if !p.taken && p.rect.hits(&me) {
                p.taken = true;
                let (x, y) = p.rect.center();
                self.events.push(if p.star {
                    Event::Star(x, y)
                } else {
                    Event::Glimmer(x, y)
                });
            }
        }
        for (i, c) in self.checkpoints.iter().enumerate() {
            if c.hits(&me) && self.checkpoint != Some(i) && self.player.on_ground {
                self.checkpoint = Some(i);
                let (x, y) = c.center();
                self.events.push(Event::Checkpoint(x, y));
            }
        }
        if self.exits.iter().any(|e| e.shrunk(6).hits(&me)) {
            self.win();
            return;
        }

        let harmed = self.player.safe == 0
            && (self.things.iter().any(|t| t.hurts(&me))
                || self.boss.as_ref().is_some_and(|b| b.hurts(&me)));
        if harmed || self.deadly(&me) || me.y > self.level.height_px() + 8 {
            self.die(cx, cy);
        }
    }

    pub(crate) fn win(&mut self) {
        self.won = true;
        self.events.push(Event::Win);
    }

    fn die(&mut self, x: f32, y: f32) {
        self.player.dying = DEATH_TICKS;
        self.deaths += 1;
        self.events.push(Event::Die(x, y));
    }

    /// Whether spikes or lava touch the rectangle. Spikes only cover the part
    /// of their cell that is drawn, and a little less.
    pub(crate) fn deadly(&self, r: &Rect) -> bool {
        cells(r).any(|(cx, cy)| {
            let (x, y) = (cx * TILE, cy * TILE);
            let zone = match self.level.tile(cx, cy) {
                Tile::SpikeUp => Rect::new(x + 2, y + 9, 12, 7),
                Tile::SpikeDown => Rect::new(x + 2, y, 12, 7),
                Tile::SpikeLeft => Rect::new(x + 9, y + 2, 7, 12),
                Tile::SpikeRight => Rect::new(x, y + 2, 7, 12),
                Tile::Lava => Rect::new(x, y + 5, 16, 11),
                _ => return false,
            };
            zone.hits(r)
        })
    }

    fn update_dark(&mut self) {
        let Some(dark) = &mut self.dark_y else {
            return;
        };
        if !self.moved {
            return;
        }
        let feet = (self.player.body.rect.y + PLAYER_H) as f32;
        // Never more than a screen behind.
        let speed = if *dark - feet > 170.0 { 2.5 } else { 1.0 } * self.level.dark_speed;
        *dark -= speed * DT;
        if feet > *dark + 6.0 && self.player.dying == 0 && !self.won {
            let (x, y) = self.player.body.rect.center();
            self.die(x, y);
        }
    }

    fn update_doors(&mut self) {
        for i in 0..self.plates.len() {
            let r = self.plates[i].rect;
            let down = self.player.body.rect.hits(&r)
                || self
                    .things
                    .iter()
                    .any(|t| t.kind.stands() && t.active() && t.body.rect.hits(&r));
            if down != self.plates[i].down {
                self.plates[i].down = down;
                let (x, y) = r.center();
                self.events.push(if down {
                    Event::PlateDown(x, y)
                } else {
                    Event::PlateUp(x, y)
                });
            }
        }
        for i in 0..self.doors.len() {
            let door = &self.doors[i];
            let wanted = self.plates.iter().any(|p| p.link == door.link && p.down);
            // A slit stays visible at the top.
            let full = door.rect.h - 3;
            let open = if wanted {
                (door.open + 4).min(full)
            } else {
                (door.open - 3).max(0)
            };
            if open == door.open {
                continue;
            }
            let (x, y) = door.rect.center();
            if door.open == 0 || (!wanted && door.open == full) {
                self.events.push(Event::DoorMove(x, y));
            }
            let mut moved = door.clone();
            moved.open = open;
            let r = moved.solid();
            let held = !wanted
                && (r.hits(&self.player.body.rect)
                    || self
                        .things
                        .iter()
                        .any(|t| t.kind.stands() && t.active() && t.body.rect.hits(&r)));
            if !held {
                self.doors[i].open = open;
            }
        }
    }

    fn update_crumbling(&mut self) {
        let feet = self.player.body.rect;
        if self.player.on_ground {
            let cy = (feet.y + feet.h).div_euclid(TILE);
            for cx in feet.x.div_euclid(TILE)..=(feet.x + feet.w - 1).div_euclid(TILE) {
                if self.level.tile(cx, cy) == Tile::Crumble
                    && !self.crumbling.iter().any(|c| c.cell == (cx, cy))
                {
                    self.crumbling.push(Crumbling {
                        cell: (cx, cy),
                        timer: 0,
                    });
                    self.events.push(Event::Crumble(
                        (cx * TILE + 8) as f32,
                        (cy * TILE + 8) as f32,
                    ));
                }
            }
        }
        let player = self.player.body.rect;
        self.crumbling.retain_mut(|c| {
            c.timer = (c.timer + 1).min(CRUMBLE_TICKS + CRUMBLE_BACK);
            let cell = Rect::new(c.cell.0 * TILE, c.cell.1 * TILE, TILE, TILE);
            c.timer < CRUMBLE_TICKS + CRUMBLE_BACK || cell.hits(&player)
        });
    }

    /// Breaks the lock at this cell and every lock touching it.
    pub(crate) fn break_lock(&mut self, cell: (i32, i32)) {
        let mut open = vec![cell];
        while let Some((cx, cy)) = open.pop() {
            if self.level.tile(cx, cy) != Tile::Lock || self.broken.contains(&(cx, cy)) {
                continue;
            }
            self.broken.push((cx, cy));
            self.events.push(Event::LockBreak(
                (cx * TILE + 8) as f32,
                (cy * TILE + 8) as f32,
            ));
            open.extend([(cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)]);
        }
    }

    pub fn glimmers(&self) -> (usize, usize) {
        let of = |taken: bool| {
            self.pickups
                .iter()
                .filter(|p| !p.star && (p.taken || !taken))
                .count()
        };
        (of(true), of(false))
    }

    pub fn stars(&self) -> Vec<bool> {
        self.pickups
            .iter()
            .filter(|p| p.star)
            .map(|p| p.taken)
            .collect()
    }
}

fn feet_spawn(r: Rect) -> (i32, i32) {
    (r.x + (r.w - PLAYER_W) / 2, r.y + r.h - PLAYER_H)
}

pub(crate) fn approach(from: f32, to: f32, by: f32) -> f32 {
    if from < to {
        (from + by).min(to)
    } else {
        (from - by).max(to)
    }
}

fn cells(r: &Rect) -> impl Iterator<Item = (i32, i32)> + use<> {
    let xs = r.x.div_euclid(TILE)..=(r.x + r.w - 1).div_euclid(TILE);
    let ys = r.y.div_euclid(TILE)..=(r.y + r.h - 1).div_euclid(TILE);
    ys.flat_map(move |y| xs.clone().map(move |x| (x, y)))
}
