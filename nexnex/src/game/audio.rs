//! Sounds answer events of the simulation, music follows the place.

use super::{
    Screen,
    play::{Happened, Session},
    save::Save,
};
use bevy::{
    audio::{PlaybackMode, Volume},
    prelude::*,
};
use nexnex::{level::Biome, sim::Event};
use std::collections::HashMap;

/// File name and loudness.
const SOUNDS: &[(&str, f32)] = &[
    ("jump", 0.4),
    ("land", 0.35),
    ("swap", 0.75),
    ("fail", 0.4),
    ("die", 0.7),
    ("respawn", 0.4),
    ("glimmer", 0.45),
    ("star", 0.7),
    ("lamp", 0.6),
    ("spring", 0.6),
    ("plate", 0.5),
    ("door", 0.45),
    ("crumble", 0.45),
    ("lock", 0.7),
    ("orb", 0.22),
    ("pop", 0.25),
    ("squish", 0.6),
    ("thud", 0.55),
    ("break", 0.6),
    ("roar", 0.9),
    ("boss_hit", 0.9),
    ("boom", 0.7),
    ("dawn", 0.9),
    ("win", 0.7),
    ("move", 0.35),
    ("pick", 0.5),
];

#[derive(Resource)]
pub struct Sounds {
    files: HashMap<&'static str, (Handle<AudioSource>, f32)>,
    /// Glimmers picked up in a row climb a scale.
    streak: u32,
    last: f32,
}

/// File ending and a factor that makes all tracks equally loud.
fn track(name: &str) -> (&'static str, f32) {
    match name {
        "title" => ("mp3", 0.42),
        "ruins" => ("mp3", 0.53),
        "chase" => ("ogg", 0.26),
        _ => ("ogg", 0.95),
    }
}

/// Menu sounds to play.
#[derive(Message)]
pub struct Beep(pub &'static str);

#[derive(Component)]
pub struct Track {
    name: &'static str,
    level: f32,
}

pub fn load(mut commands: Commands, assets: Res<AssetServer>) {
    commands.insert_resource(Sounds {
        files: SOUNDS
            .iter()
            .map(|(name, loud)| (*name, (assets.load(format!("audio/{name}.wav")), *loud)))
            .collect(),
        streak: 0,
        last: -9.0,
    });
}

fn play(commands: &mut Commands, sounds: &Sounds, save: &Save, name: &str, speed: f32, loud: f32) {
    let Some((file, base)) = sounds.files.get(name) else {
        return;
    };
    let volume = base * loud * (save.sound as f32 / 10.0).powf(1.5);
    if volume <= 0.001 {
        return;
    }
    commands.spawn((
        AudioPlayer::new(file.clone()),
        PlaybackSettings {
            mode: PlaybackMode::Despawn,
            volume: Volume::Linear(volume),
            speed,
            ..default()
        },
    ));
}

pub fn react(
    mut commands: Commands,
    mut sounds: ResMut<Sounds>,
    happened: Res<Happened>,
    session: Option<Res<Session>>,
    save: Res<Save>,
    time: Res<Time>,
    mut beeps: MessageReader<Beep>,
) {
    for beep in beeps.read() {
        play(&mut commands, &sounds, &save, beep.0, 1.0, 1.0);
    }
    let Some(session) = session else { return };
    if session.demo {
        return;
    }
    let me = session.sim.player.body.center();
    // Quieter with distance, silent beyond the screen.
    let near = |x: f32, y: f32| {
        let d = ((x - me.0).powi(2) + (y - me.1).powi(2)).sqrt();
        (1.0 - (d - 120.0).max(0.0) / 200.0).clamp(0.0, 1.0)
    };
    let mut played: Vec<&str> = Vec::new();
    for event in &happened.0 {
        let (name, speed, loud) = match *event {
            Event::Jump => ("jump", 1.0, 1.0),
            Event::Land(v) if v > 90.0 => ("land", 1.0, (v / 260.0).min(1.0)),
            Event::Land(_) | Event::PlateUp(..) => continue,
            Event::Swap { .. } => ("swap", 1.0, 1.0),
            Event::SwapFail => ("fail", 1.0, 1.0),
            Event::Relight => continue,
            Event::Die(..) => ("die", 1.0, 1.0),
            Event::Respawn => ("respawn", 1.0, 1.0),
            Event::Glimmer(..) => {
                let now = time.elapsed_secs();
                sounds.streak = if now - sounds.last < 1.2 {
                    (sounds.streak + 1).min(9)
                } else {
                    0
                };
                sounds.last = now;
                // A pentatonic scale.
                let step = [0.0, 2.0, 4.0, 7.0, 9.0][sounds.streak as usize % 5]
                    + 12.0 * (sounds.streak / 5) as f32;
                ("glimmer", 2f32.powf(step / 12.0), 1.0)
            }
            Event::Star(..) => ("star", 1.0, 1.0),
            Event::Checkpoint(..) => ("lamp", 1.0, 1.0),
            Event::Spring(..) => ("spring", 1.0, 1.0),
            Event::PlateDown(x, y) => ("plate", 1.0, near(x, y)),
            Event::DoorMove(x, y) => ("door", 1.0, near(x, y)),
            Event::Crumble(..) => ("crumble", 1.0, 1.0),
            Event::LockBreak(x, y) => ("lock", 1.0, near(x, y)),
            Event::OrbFire(x, y) => ("orb", 1.0, near(x, y)),
            Event::OrbPop(x, y) => ("pop", 1.0, near(x, y)),
            Event::WalkerDie(x, y) => ("squish", 1.0, near(x, y)),
            Event::CrateLand(x, y) => ("thud", 1.0, near(x, y)),
            Event::CrateBreak(x, y) => ("break", 1.0, near(x, y)),
            Event::Appear(..) => continue,
            Event::BossWake => ("roar", 1.0, 1.0),
            Event::BossHit(..) => ("boss_hit", 1.0, 1.0),
            Event::BossLand(..) => ("boom", 1.0, 1.0),
            Event::BossDie(..) => ("dawn", 1.0, 1.0),
            Event::Win => ("win", 1.0, 1.0),
        };
        // The same sound twice at once is only loud.
        if !played.contains(&name) {
            played.push(name);
            play(&mut commands, &sounds, &save, name, speed, loud);
        }
    }
}

pub fn music(
    mut commands: Commands,
    assets: Res<AssetServer>,
    session: Option<Res<Session>>,
    screen: Res<State<Screen>>,
    save: Res<Save>,
    time: Res<Time>,
    mut tracks: Query<(Entity, &mut Track, Option<&mut AudioSink>)>,
) {
    let wanted = match (screen.get(), &session) {
        (Screen::Loading, _) => return,
        (Screen::Title | Screen::Map | Screen::End, _) | (_, None) => "title",
        (_, Some(s)) if s.sim.boss.is_some() || s.sim.level.dark_speed > 0.0 => "chase",
        (_, Some(s)) => match s.sim.level.biome {
            Biome::Forest => "forest",
            Biome::Ruins => "ruins",
            Biome::Ember => "ember",
        },
    };
    let full = 0.55 * (save.music as f32 / 10.0).powf(1.5);
    let duck = if session.is_some_and(|s| s.paused) {
        0.4
    } else {
        1.0
    };
    let dt = time.delta_secs().min(0.05);
    let mut found = false;
    for (entity, mut track, sink) in &mut tracks {
        let on = track.name == wanted;
        found |= on;
        track.level = (track.level + if on { dt } else { -dt } * 0.9).clamp(0.0, 1.0);
        if let Some(mut sink) = sink {
            sink.set_volume(Volume::Linear(
                full * track.level * duck * self::track(track.name).1,
            ));
        }
        if !on && track.level <= 0.0 {
            commands.entity(entity).despawn();
        }
    }
    if !found {
        commands.spawn((
            Track {
                name: wanted,
                level: 0.0,
            },
            AudioPlayer::new(assets.load(format!("audio/music_{wanted}.{}", track(wanted).0))),
            PlaybackSettings {
                mode: PlaybackMode::Loop,
                volume: Volume::Linear(0.0),
                ..default()
            },
        ));
    }
}
