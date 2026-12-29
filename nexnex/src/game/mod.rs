//! The Bevy side: input, pictures, sound and menus around the simulation.

mod audio;
#[cfg(not(target_arch = "wasm32"))]
mod capture;
mod fx;
mod light;
mod painter;
mod play;
mod save;
mod ui;
mod view;

use bevy::{prelude::*, sprite_render::Material2dPlugin, window::WindowResolution};

/// Which screen is shown. The level keeps running behind the title.
#[derive(States, Clone, Copy, PartialEq, Eq, Hash, Debug, Default)]
pub enum Screen {
    #[default]
    Loading,
    Title,
    Map,
    Play,
    /// Level finished.
    Done,
    /// The whole story is over.
    End,
}

/// What the command line asks for.
#[derive(Resource, Clone, Default)]
pub struct Options {
    /// Start in this level, counted from 1.
    pub level: Option<usize>,
    /// Play this recorded run instead of the keyboard.
    pub replay: Option<Vec<nexnex::sim::Input>>,
    /// Write every n-th frame to this folder, for pictures and films.
    pub shots: Option<(std::path::PathBuf, u32)>,
    /// Stop after this many frames.
    #[cfg_attr(target_arch = "wasm32", allow(dead_code))]
    pub frames: Option<u32>,
    pub screen: Option<Screen>,
}

/// Order of the work done each frame.
#[derive(SystemSet, Clone, PartialEq, Eq, Hash, Debug)]
enum Frame {
    Menu,
    Effects,
    Draw,
    Flush,
}

pub fn run(options: Options) {
    let mut app = App::new();
    let resolution = if options.shots.is_some() {
        WindowResolution::new(960, 540).with_scale_factor_override(1.0)
    } else {
        WindowResolution::new(1280, 720)
    };
    app.add_plugins(
        DefaultPlugins
            .set(ImagePlugin::default_nearest())
            .set(AssetPlugin {
                // No .meta files are used; asking for them only causes 404s on
                // the web.
                meta_check: bevy::asset::AssetMetaCheck::Never,
                ..default()
            })
            .set(WindowPlugin {
                primary_window: Some(Window {
                    title: "NexNex".into(),
                    resolution,
                    fit_canvas_to_parent: true,
                    prevent_default_event_handling: true,
                    canvas: Some("#nexnex".into()),
                    ..default()
                }),
                ..default()
            }),
    )
    .add_plugins(Material2dPlugin::<light::LightMaterial>::default())
    .add_message::<audio::Beep>()
    .init_state::<Screen>()
    .insert_resource(Time::<Fixed>::from_hz(nexnex::sim::TICKS as f64))
    // The same as the page around it, until the first level sets the sky.
    .insert_resource(ClearColor(Color::srgb_u8(0x0b, 0x0d, 0x1e)))
    .insert_resource(options.clone())
    .insert_resource(save::Save::load())
    .insert_resource(play::Levels::load())
    .init_resource::<painter::Painter>()
    .init_resource::<light::LightList>()
    .init_resource::<view::View>()
    .init_resource::<fx::Fx>()
    .init_resource::<play::Pad>()
    .init_resource::<play::Happened>()
    .init_resource::<ui::Menu>()
    .configure_sets(
        Update,
        (Frame::Menu, Frame::Effects, Frame::Draw, Frame::Flush).chain(),
    )
    .add_systems(
        Startup,
        (painter::load, light::setup, view::setup, audio::load),
    )
    .add_systems(
        PreUpdate,
        (play::pause_when_away, play::read_input).after(bevy::input::InputSystems),
    )
    .add_systems(
        FixedUpdate,
        play::step.run_if(resource_exists::<play::Session>),
    )
    .add_systems(
        Update,
        (
            (
                painter::measure,
                (ui::start, ui::trouble).run_if(in_state(Screen::Loading)),
                ui::navigate,
                ui::refresh,
            )
                .chain()
                .in_set(Frame::Menu),
            (fx::react, audio::react, fx::update)
                .chain()
                .in_set(Frame::Effects),
            (view::follow, view::level_scene, view::draw, fx::draw)
                .chain()
                .run_if(resource_exists::<play::Session>)
                .in_set(Frame::Draw),
            (audio::music, light::upload, painter::flush).in_set(Frame::Flush),
        ),
    );
    #[cfg(not(target_arch = "wasm32"))]
    app.add_plugins(capture::plugin);
    app.run();
}
