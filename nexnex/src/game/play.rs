//! Runs the simulation: loads levels, reads the controls, steps the world.

use super::{Screen, save::Best, save::Save};
use bevy::{
    input::gamepad::GamepadConnectionEvent,
    prelude::*,
    window::{WindowFocused, WindowOccluded},
};
use nexnex::{
    level::{Level, parse_project},
    replay,
    sim::{Event, Input, World as Sim},
};

const PROJECT: &str = include_str!("../../assets/nexnex.ldtk");
const DEMO: &str = include_str!("../../levels/runs/01.run");

#[derive(Resource)]
pub struct Levels(pub &'static [Level]);

impl Levels {
    pub fn load() -> Self {
        // The file on disk wins, so levels saved in LDtk show up without
        // building again.
        let levels = from_disk().unwrap_or_else(|| {
            parse_project(PROJECT).expect("the built-in levels are checked by the tests")
        });
        // Levels live as long as the program; the running world borrows them.
        Self(Vec::leak(levels))
    }
}

#[cfg(target_arch = "wasm32")]
fn from_disk() -> Option<Vec<Level>> {
    None
}

#[cfg(not(target_arch = "wasm32"))]
fn from_disk() -> Option<Vec<Level>> {
    let path = bevy::asset::io::file::FileAssetReader::get_base_path().join("assets/nexnex.ldtk");
    let text = std::fs::read_to_string(&path).ok()?;
    match parse_project(&text) {
        Ok(levels) if !levels.is_empty() => Some(levels),
        Ok(_) => None,
        Err(error) => {
            // Logging is not set up yet.
            eprintln!("{}: {error}; using the built-in levels", path.display());
            None
        }
    }
}

/// The level being played.
#[derive(Resource)]
pub struct Session {
    pub index: usize,
    pub sim: Sim<'static>,
    /// Ticks played, without pauses.
    pub ticks: u32,
    pub paused: bool,
    /// Recorded input; `demo` runs behind the title.
    pub replay: Option<(Vec<Input>, usize)>,
    pub demo: bool,
    /// Positions before the last tick, for smooth motion between ticks.
    pub before: Before,
    /// Ticks since the level was won.
    pub won_for: u32,
    pub held: Input,
}

#[derive(Default, Clone)]
pub struct Before {
    pub player: (f32, f32),
    pub things: Vec<(u32, f32, f32)>,
    pub boss: (f32, f32),
}

impl Session {
    pub fn new(levels: &Levels, index: usize) -> Self {
        Self {
            index,
            sim: Sim::new(&levels.0[index]),
            ticks: 0,
            paused: false,
            replay: None,
            demo: false,
            before: Before::default(),
            won_for: 0,
            held: Input::default(),
        }
    }

    pub fn demo(levels: &Levels) -> Self {
        let mut session = Self::new(levels, 0);
        session.replay = replay::decode(DEMO).ok().map(|run| (run, 0));
        session.demo = true;
        session
    }

    fn remember(&mut self) {
        self.before = Before {
            player: self.sim.player.body.center(),
            things: self
                .sim
                .things
                .iter()
                .map(|t| {
                    let (x, y) = t.body.center();
                    (t.id, x, y)
                })
                .collect(),
            boss: self
                .sim
                .boss
                .as_ref()
                .map_or((0.0, 0.0), |b| b.body.center()),
        };
    }

    pub fn result(&self) -> Best {
        let stars = self
            .sim
            .stars()
            .iter()
            .enumerate()
            .fold(0, |bits, (i, taken)| bits | (*taken as u32) << i);
        Best {
            done: true,
            ticks: self.ticks,
            glimmers: self.sim.glimmers().0,
            stars,
        }
    }
}

/// Events of all ticks since the last frame.
#[derive(Resource, Default)]
pub struct Happened(pub Vec<Event>);

/// Controls of this frame, from keyboard and gamepads.
#[derive(Resource, Default)]
pub struct Pad {
    pub game: Input,
    /// Pressed since the last tick, so quick taps are never lost.
    tapped: u8,
    /// Keys that chose something in a menu, until they are let go.
    muted: u8,
    pub up: bool,
    pub down: bool,
    pub left: bool,
    pub right: bool,
    pub confirm: bool,
    pub back: bool,
    pub pause: bool,
    pub restart: bool,
}

impl Pad {
    /// What is held now belongs to the menu, not to the game.
    pub fn mute(&mut self) {
        self.muted |= self.game.0 & (Input::JUMP | Input::SWAP);
        self.game.0 &= !self.muted;
        self.tapped = 0;
    }
}

pub fn read_input(
    keys: Res<ButtonInput<KeyCode>>,
    pads: Query<&Gamepad>,
    mut pad: ResMut<Pad>,
    mut stick: Local<u8>,
) {
    use KeyCode::*;
    let mut held = 0;
    let mut hit = 0;
    for (bit, codes) in [
        (Input::LEFT, &[ArrowLeft, KeyA][..]),
        (Input::RIGHT, &[ArrowRight, KeyD]),
        (Input::UP, &[ArrowUp, KeyW]),
        (Input::DOWN, &[ArrowDown, KeyS]),
        (Input::JUMP, &[Space, KeyC, KeyK]),
        (Input::SWAP, &[KeyX, KeyJ, ShiftLeft, ShiftRight]),
    ] {
        if keys.any_pressed(codes.iter().copied()) {
            held |= bit;
        }
        if keys.any_just_pressed(codes.iter().copied()) {
            hit |= bit;
        }
    }
    let mut confirm = keys.any_just_pressed([Enter, NumpadEnter, Space, KeyX]);
    let mut back = keys.just_pressed(Escape);
    let mut pause = keys.any_just_pressed([Escape, KeyP]);
    let mut restart = keys.just_pressed(KeyR);
    let mut tilt = 0;
    for g in &pads {
        let s = g.left_stick();
        for (bit, on) in [
            (
                Input::LEFT,
                s.x < -0.4 || g.pressed(GamepadButton::DPadLeft),
            ),
            (
                Input::RIGHT,
                s.x > 0.4 || g.pressed(GamepadButton::DPadRight),
            ),
            (Input::UP, s.y > 0.5 || g.pressed(GamepadButton::DPadUp)),
            (
                Input::DOWN,
                s.y < -0.5 || g.pressed(GamepadButton::DPadDown),
            ),
        ] {
            if on {
                tilt |= bit;
            }
        }
        let swap = [
            GamepadButton::West,
            GamepadButton::East,
            GamepadButton::RightTrigger,
            GamepadButton::RightTrigger2,
        ];
        if g.pressed(GamepadButton::South) {
            held |= Input::JUMP;
        }
        if g.any_pressed(swap) {
            held |= Input::SWAP;
        }
        if g.just_pressed(GamepadButton::South) {
            hit |= Input::JUMP;
            confirm = true;
        }
        if g.any_just_pressed(swap) {
            hit |= Input::SWAP;
        }
        back |= g.just_pressed(GamepadButton::East);
        pause |= g.just_pressed(GamepadButton::Start);
        restart |= g.just_pressed(GamepadButton::Select);
    }
    held |= tilt;
    hit |= tilt & !*stick;
    *stick = tilt;
    pad.muted &= held;
    pad.game = Input(held & !pad.muted);
    pad.tapped |= hit & !pad.muted;
    pad.up = hit & Input::UP != 0;
    pad.down = hit & Input::DOWN != 0;
    pad.left = hit & Input::LEFT != 0;
    pad.right = hit & Input::RIGHT != 0;
    pad.confirm = confirm;
    pad.back = back;
    pad.pause = pause;
    pad.restart = restart;
}

/// Pauses when the player looks elsewhere or the gamepad drops out. Runs
/// before the simulation, so nothing happens in the first frame back.
pub fn pause_when_away(
    mut focus: MessageReader<WindowFocused>,
    mut hidden: MessageReader<WindowOccluded>,
    mut gamepads: MessageReader<GamepadConnectionEvent>,
    session: Option<ResMut<Session>>,
    screen: Res<State<Screen>>,
) {
    // Read all of them, or old ones would pause a later level.
    let away = focus.read().filter(|e| !e.focused).count()
        + hidden.read().filter(|e| e.occluded).count()
        + gamepads.read().filter(|e| e.disconnected()).count();
    if let Some(mut session) = session
        && away > 0
        && *screen.get() == Screen::Play
        && session.replay.is_none()
        && !session.sim.won
    {
        session.paused = true;
    }
}

pub fn step(
    mut session: ResMut<Session>,
    mut pad: ResMut<Pad>,
    mut happened: ResMut<Happened>,
    mut save: ResMut<Save>,
    screen: Res<State<Screen>>,
    levels: Res<Levels>,
    mut next: ResMut<NextState<Screen>>,
) {
    let tapped = std::mem::take(&mut pad.tapped);
    if session.paused {
        return;
    }
    let mut input = Input(pad.game.0 | tapped);
    if let Some((run, at)) = &mut session.replay {
        input = run.get(*at).copied().unwrap_or_default();
        *at += 1;
    } else if *screen.get() != Screen::Play {
        input = Input::default();
    }
    session.remember();
    session.held = input;
    session.sim.step(input);
    if session
        .sim
        .events
        .iter()
        .any(|e| matches!(e, Event::Die(..)))
        && !session.demo
    {
        save.died();
    }
    happened.0.extend(session.sim.events.iter().copied());
    if !session.sim.won {
        session.ticks += 1;
        return;
    }
    session.won_for += 1;
    if session.demo {
        if session.won_for > 60 {
            *session = Session::demo(&levels);
        }
        return;
    }
    if session.won_for == 1 && session.replay.is_none() {
        // At once, so leaving early loses nothing.
        save.record(&session.sim.level.id, session.result());
        save.store();
    }
    if session.won_for == 50 && *screen.get() == Screen::Play {
        next.set(Screen::Done);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use bevy::{
        ecs::{message::Message, system::RunSystemOnce},
        input::gamepad::GamepadConnection,
    };

    /// Whether playing goes on or pauses when this happens.
    fn pauses(message: impl Message, recorded: bool) -> bool {
        let mut world = World::new();
        world.init_resource::<Messages<WindowFocused>>();
        world.init_resource::<Messages<WindowOccluded>>();
        world.init_resource::<Messages<GamepadConnectionEvent>>();
        world.insert_resource(State::new(Screen::Play));
        let levels = Levels(Vec::leak(parse_project(PROJECT).unwrap()));
        let mut session = Session::new(&levels, 0);
        session.replay = recorded.then(|| (Vec::new(), 0));
        world.insert_resource(session);
        world.write_message(message);
        world.run_system_once(pause_when_away).unwrap();
        world.resource::<Session>().paused
    }

    #[test]
    fn pauses_when_the_player_is_away() {
        let window = Entity::PLACEHOLDER;
        let focus = |focused| WindowFocused { window, focused };
        let hidden = |occluded| WindowOccluded { window, occluded };
        let lost = GamepadConnection::Disconnected;
        assert!(pauses(focus(false), false));
        assert!(pauses(hidden(true), false));
        assert!(pauses(GamepadConnectionEvent::new(window, lost), false));
        assert!(!pauses(focus(true), false));
        assert!(!pauses(hidden(false), false));
        // Films are recorded in the background.
        assert!(!pauses(focus(false), true));
    }
}
