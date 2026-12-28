//! Writes frames to disk for pictures and films (`--shots`).

use super::Options;
use bevy::{
    prelude::*,
    render::view::screenshot::{Screenshot, save_to_disk},
    time::TimeUpdateStrategy,
};
use std::time::Duration;

pub fn plugin(app: &mut App) {
    let options = app.world().resource::<Options>().clone();
    if options.shots.is_some() {
        // One tick per frame, however long writing takes.
        app.insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_secs_f64(
            1.0 / nexnex::sim::TICKS as f64,
        )));
    }
    app.add_systems(Last, shoot);
}

fn shoot(
    mut commands: Commands,
    options: Res<Options>,
    mut frame: Local<u32>,
    mut exit: MessageWriter<AppExit>,
) {
    *frame += 1;
    if let Some((folder, every)) = &options.shots
        && frame.is_multiple_of(*every)
        && options.frames.is_none_or(|n| *frame <= n)
    {
        commands
            .spawn(Screenshot::primary_window())
            .observe(save_to_disk(folder.join(format!("{:06}.png", *frame))));
    }
    if options.frames.is_some_and(|n| *frame > n + 5) {
        exit.write(AppExit::Success);
    }
}
