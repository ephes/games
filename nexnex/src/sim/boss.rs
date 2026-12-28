//! The Snuffer: a lump of darkness that only falling light can hurt.

use super::{DT, Event, GRAVITY, MAX_FALL, Rect, ThingKind, World, approach};

pub const BOSS_HP: u8 = 4;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum BossState {
    Asleep,
    Walk,
    /// Crouches before a leap.
    Crouch,
    Leap,
    /// Opens its mouth, then spits orbs.
    Spit,
    Hurt,
    Dying,
}

#[derive(Clone, Debug)]
pub struct Boss {
    pub body: super::Body,
    pub hp: u8,
    pub state: BossState,
    pub timer: u16,
    pub dir: i8,
    turn: u8,
}

impl Boss {
    pub(super) fn new(rect: Rect) -> Self {
        Self {
            body: super::Body::new(rect),
            hp: BOSS_HP,
            state: BossState::Asleep,
            timer: 0,
            dir: -1,
            turn: 0,
        }
    }

    fn enter(&mut self, state: BossState) {
        self.state = state;
        self.timer = 0;
    }

    pub(super) fn hurts(&self, r: &Rect) -> bool {
        !matches!(
            self.state,
            BossState::Asleep | BossState::Hurt | BossState::Dying
        ) && self.body.rect.shrunk(4).hits(r)
    }
}

impl World<'_> {
    pub(super) fn hit_boss(&mut self, r: &Rect) -> bool {
        let Some(boss) = &mut self.boss else {
            return false;
        };
        let hit = boss.body.rect.hits(r)
            && r.y < boss.body.rect.y + 14
            && !matches!(
                boss.state,
                BossState::Asleep | BossState::Hurt | BossState::Dying
            );
        if hit {
            boss.hp -= 1;
            boss.enter(if boss.hp == 0 {
                BossState::Dying
            } else {
                BossState::Hurt
            });
            boss.body.vx = 0.0;
            let beaten = boss.hp == 0;
            let (x, y) = boss.body.rect.center();
            self.events.push(if boss.hp == 0 {
                Event::BossDie(x, y)
            } else {
                Event::BossHit(x, y)
            });
            if beaten {
                // The fight is over: nothing may spoil it now.
                for t in &mut self.things {
                    if t.kind == ThingKind::Orb && !t.gone {
                        let (x, y) = t.body.rect.center();
                        t.vanish();
                        self.events.push(Event::OrbPop(x, y));
                    }
                }
            }
        }
        hit
    }

    pub(super) fn update_boss(&mut self) {
        let Some(mut boss) = self.boss.take() else {
            return;
        };
        boss.timer = boss.timer.saturating_add(1);
        let player = self.player.body.rect.center();
        let (x, y) = boss.body.rect.center();
        let rage = super::boss::BOSS_HP - boss.hp;
        let mut orbs = Vec::new();
        match boss.state {
            BossState::Asleep => {
                if boss.timer > 70 && self.moved {
                    boss.enter(BossState::Walk);
                    self.events.push(Event::BossWake);
                }
            }
            BossState::Walk => {
                let wanted = if player.0 < x { -1 } else { 1 };
                if wanted != boss.dir {
                    // It takes a moment to turn around.
                    boss.turn += 1;
                    if boss.turn > 24 {
                        boss.dir = wanted;
                        boss.turn = 0;
                    }
                } else {
                    boss.turn = 0;
                }
                let speed = 30.0 + 9.0 * rage as f32;
                boss.body.vx = approach(boss.body.vx, boss.dir as f32 * speed, 240.0 * DT);
                if rage >= 1 && boss.timer > 170 - 15 * rage as u16 {
                    let leap = rage >= 2 && self.tick.is_multiple_of(2);
                    boss.enter(if leap {
                        BossState::Crouch
                    } else {
                        BossState::Spit
                    });
                }
            }
            BossState::Crouch => {
                boss.body.vx = 0.0;
                if boss.timer > 32 {
                    boss.enter(BossState::Leap);
                    boss.body.vy = -330.0;
                    boss.body.vx = ((player.0 - x) / 0.68).clamp(-150.0, 150.0);
                    boss.dir = if player.0 < x { -1 } else { 1 };
                }
            }
            BossState::Leap => {}
            BossState::Spit => {
                boss.body.vx = 0.0;
                boss.dir = if player.0 < x { -1 } else { 1 };
                let shots = 1 + rage as u16;
                if boss.timer >= 30 && (boss.timer - 30).is_multiple_of(26) {
                    let (dx, dy) = (player.0 - x, player.1 - y);
                    let len = (dx * dx + dy * dy).sqrt().max(1.0);
                    orbs.push(((x, y - 4.0), (dx / len * 105.0, dy / len * 105.0)));
                }
                if boss.timer > 30 + 26 * (shots - 1) {
                    boss.enter(BossState::Walk);
                }
            }
            BossState::Hurt => {
                boss.body.vx = 0.0;
                if boss.timer > 75 {
                    boss.enter(BossState::Walk);
                }
            }
            BossState::Dying => {
                boss.body.vx = 0.0;
                if boss.timer > 150 {
                    self.win();
                }
            }
        }
        let was_vy = boss.body.vy;
        boss.body.vy = approach(boss.body.vy, MAX_FALL, GRAVITY * DT);
        let (dx, dy) = boss.body.advance();
        for _ in 0..dx.abs() {
            let next = boss.body.rect.moved(dx.signum(), 0);
            if self.solid(&next) {
                boss.body.stop_x();
                break;
            }
            boss.body.rect = next;
        }
        for _ in 0..dy.abs() {
            let next = boss.body.rect.moved(0, dy.signum());
            if self.solid(&next) {
                boss.body.stop_y();
                if boss.state == BossState::Leap && dy > 0 {
                    boss.enter(BossState::Walk);
                    if was_vy > 100.0 {
                        let r = boss.body.rect;
                        self.events
                            .push(Event::BossLand(r.center().0, (r.y + r.h) as f32));
                    }
                }
                break;
            }
            boss.body.rect = next;
        }
        self.boss = Some(boss);
        for (at, speed) in orbs {
            self.spawn_orb(at, speed);
        }
    }
}
