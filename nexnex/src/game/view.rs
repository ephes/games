//! Camera and everything visible in the level.

use super::{
    fx::Fx,
    light::LightList,
    painter::{Painter, Tex, z},
    play::Session,
    save::Save,
};
use bevy::{
    asset::RenderAssetUsages,
    camera::ScalingMode,
    mesh::{Indices, PrimitiveTopology},
    prelude::*,
    window::PrimaryWindow,
};
use nexnex::{
    decor::DECOR,
    level::{Biome, Dir, Kind, Level, TILE, Tile},
    sim::{BossState, Rect as Box, ThingKind, World as Sim},
};

/// The smallest part of a level that is always visible, in level pixels.
pub const VIEW: Vec2 = Vec2::new(480.0, 270.0);

pub const MINT: Color = Color::srgb(0.47, 1.0, 0.91);
pub const WARM: Color = Color::srgb(1.0, 0.82, 0.45);
pub const HOT: Color = Color::srgb(1.0, 0.45, 0.2);

/// What the camera shows, in level pixels with y pointing down.
#[derive(Resource)]
pub struct View {
    pub center: Vec2,
    pub size: Vec2,
    focus: Vec2,
    lead: f32,
    floor: f32,
    /// Level index and session start the camera was placed for.
    placed: Option<(usize, bool)>,
}

impl Default for View {
    fn default() -> Self {
        Self {
            center: VIEW / 2.0,
            size: VIEW,
            focus: Vec2::ZERO,
            lead: 0.0,
            floor: 0.0,
            placed: None,
        }
    }
}

impl View {
    /// Jumps to the player instead of gliding there.
    pub fn cut(&mut self) {
        self.placed = None;
    }
}

pub fn setup(mut commands: Commands) {
    commands.spawn((
        Camera2d,
        Msaa::Off,
        Projection::Orthographic(OrthographicProjection {
            scaling_mode: ScalingMode::AutoMin {
                min_width: VIEW.x,
                min_height: VIEW.y,
            },
            ..OrthographicProjection::default_2d()
        }),
    ));
}

/// Player centre between the last two ticks.
pub fn player_at(session: &Session, alpha: f32) -> Vec2 {
    blend(
        session.before.player,
        session.sim.player.body.center(),
        alpha,
    )
}

fn blend(before: (f32, f32), now: (f32, f32), alpha: f32) -> Vec2 {
    let (a, b) = (Vec2::from(before), Vec2::from(now));
    // Traded places or respawned: no gliding in between.
    if a.distance(b) > 14.0 {
        b
    } else {
        a.lerp(b, alpha)
    }
}

pub fn follow(
    session: Res<Session>,
    mut view: ResMut<View>,
    fx: Res<Fx>,
    time: Res<Time>,
    fixed: Res<Time<Fixed>>,
    window: Single<&Window, With<PrimaryWindow>>,
    mut camera: Single<&mut Transform, With<Camera2d>>,
) {
    let view = &mut *view;
    let level = session.sim.level;
    let player = player_at(&session, fixed.overstep_fraction());
    let p = &session.sim.player;
    let win = Vec2::new(window.width().max(1.0), window.height().max(1.0));
    let zoom = (win.x / VIEW.x).min(win.y / VIEW.y);
    view.size = win / zoom;

    let dt = time.delta_secs().min(0.05);
    let ease = |rate: f32| 1.0 - (-rate * dt).exp();
    // Look ahead in the direction of travel, but not on every little turn.
    let moving = p.body.vx.abs() > 40.0;
    let lead = if moving {
        p.facing as f32 * 46.0
    } else {
        view.lead
    };
    view.lead += (lead - view.lead) * ease(1.8);
    // The height only follows once the player stands, or gets far away.
    if p.on_ground {
        view.floor = player.y;
    }
    let slack = 46.0;
    view.floor = view.floor.clamp(player.y - slack, player.y + slack * 0.7);
    let goal = Vec2::new(player.x + view.lead, view.floor - 22.0);
    let place = (session.index, session.demo);
    if view.placed != Some(place) {
        view.placed = Some(place);
        view.lead = 30.0;
        view.floor = player.y;
        view.focus = Vec2::new(player.x + 30.0, player.y - 22.0);
    }
    view.focus.x += (goal.x - view.focus.x) * ease(7.0);
    view.focus.y += (goal.y - view.focus.y) * ease(5.0);

    let area = Vec2::new(level.width_px() as f32, level.height_px() as f32);
    let clamp = |c: f32, size: f32, area: f32| {
        if area <= size {
            area / 2.0
        } else {
            c.clamp(size / 2.0, area - size / 2.0)
        }
    };
    view.center.x = clamp(view.focus.x, view.size.x, area.x);
    view.center.y = clamp(view.focus.y, view.size.y, area.y);
    view.center += fx.shake_offset();
    // Whole screen pixels keep the picture crisp.
    let dots = zoom * window.scale_factor();
    view.center = (view.center * dots).round() / dots;
    camera.translation.x = view.center.x;
    camera.translation.y = -view.center.y;
}

// --- The still parts of a level -----------------------------------------------

#[derive(Component)]
pub struct Scenery;

#[derive(Component)]
pub struct SignText {
    at: Vec2,
}

/// Builds tiles and signs when another level (or language) is shown.
pub fn level_scene(
    mut commands: Commands,
    session: Res<Session>,
    save: Res<Save>,
    painter: Res<Painter>,
    assets: Res<AssetServer>,
    mut shown: Local<Option<(usize, bool)>>,
    old: Query<Entity, With<Scenery>>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<ColorMaterial>>,
    mut signs: Query<(&SignText, &mut TextColor)>,
    fixed: Res<Time<Fixed>>,
) {
    // Signs fade in when somebody comes close.
    let player = player_at(&session, fixed.overstep_fraction());
    for (sign, mut color) in &mut signs {
        let far = (sign.at.x - player.x)
            .abs()
            .max((sign.at.y - player.y).abs() * 0.8);
        let alpha = ((150.0 - far) / 40.0).clamp(0.0, 1.0);
        color.0 = Color::srgba(
            0.93,
            0.95,
            1.0,
            if session.demo || session.paused {
                0.0
            } else {
                alpha
            },
        );
    }
    let want = (session.index, save.german);
    if *shown == Some(want) || !painter.ready() {
        return;
    }
    *shown = Some(want);
    for entity in &old {
        commands.entity(entity).despawn();
    }
    let level = session.sim.level;
    commands.spawn((
        Scenery,
        Mesh2d(meshes.add(tile_mesh(level, painter.size(Tex::Tiles)))),
        MeshMaterial2d(materials.add(ColorMaterial {
            texture: Some(painter.handle(Tex::Tiles)),
            alpha_mode: bevy::sprite_render::AlphaMode2d::Blend,
            ..default()
        })),
        Transform::from_xyz(0.0, 0.0, z::TILES),
    ));
    let font: Handle<Font> = assets.load("fonts/PixelifySans-Medium.ttf");
    for spawn in &level.spawns {
        let Kind::Sign { de, en } = &spawn.kind else {
            continue;
        };
        let at = Vec2::new(
            spawn.x as f32 + spawn.w as f32 / 2.0,
            spawn.y as f32 + spawn.h as f32 / 2.0,
        );
        commands.spawn((
            Scenery,
            SignText { at },
            Text2d::new(save.text(de, en).to_owned()),
            TextLayout::justify(Justify::Center),
            TextFont {
                font: font.clone().into(),
                font_size: bevy::text::FontSize::Px(44.0),
                ..default()
            },
            TextColor(Color::NONE),
            // Large letters scaled down stay sharp at any window size.
            Transform::from_xyz(at.x, -at.y, z::TEXT).with_scale(Vec3::splat(0.25)),
        ));
    }
}

fn tile_mesh(level: &Level, atlas: Vec2) -> Mesh {
    let mut positions = Vec::new();
    let mut uvs = Vec::new();
    let mut indices = Vec::new();
    let t = TILE as f32;
    for d in &level.drawn {
        let tile = level.tile(d.x / TILE, d.y / TILE);
        if tile.is_dynamic() || tile == Tile::Lava {
            continue;
        }
        let n = positions.len() as u32;
        let (x, y) = (d.x as f32, -(d.y as f32));
        positions.extend([
            [x, y, 0.0],
            [x + t, y, 0.0],
            [x + t, y - t, 0.0],
            [x, y - t, 0.0],
        ]);
        // A sliver inside the tile, so neighbours in the atlas never show.
        let e = 0.02;
        let (mut u0, mut u1) = (d.src.0 as f32 + e, d.src.0 as f32 + t - e);
        let (mut v0, mut v1) = (d.src.1 as f32 + e, d.src.1 as f32 + t - e);
        if d.flip & 1 != 0 {
            std::mem::swap(&mut u0, &mut u1);
        }
        if d.flip & 2 != 0 {
            std::mem::swap(&mut v0, &mut v1);
        }
        let (w, h) = (atlas.x, atlas.y);
        uvs.extend([
            [u0 / w, v0 / h],
            [u1 / w, v0 / h],
            [u1 / w, v1 / h],
            [u0 / w, v1 / h],
        ]);
        indices.extend([n, n + 2, n + 1, n, n + 3, n + 2]);
    }
    let normals = vec![[0.0, 0.0, 1.0]; positions.len()];
    Mesh::new(
        PrimitiveTopology::TriangleList,
        RenderAssetUsages::default(),
    )
    .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION, positions)
    .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL, normals)
    .with_inserted_attribute(Mesh::ATTRIBUTE_UV_0, uvs)
    .with_inserted_indices(Indices::U32(indices))
}

// --- Everything that moves ------------------------------------------------------

/// Colour of the dark, how dense it is, and the sky behind everything.
fn mood(biome: Biome) -> (Color, f32, Color) {
    match biome {
        Biome::Forest => (
            Color::srgb(0.03, 0.05, 0.16),
            0.52,
            Color::srgb_u8(16, 20, 44),
        ),
        Biome::Ruins => (
            Color::srgb(0.03, 0.03, 0.12),
            0.48,
            Color::srgb_u8(24, 28, 58),
        ),
        Biome::Ember => (
            Color::srgb(0.09, 0.02, 0.07),
            0.46,
            Color::srgb_u8(38, 17, 32),
        ),
    }
}

/// Texture, how much it stays behind, and its tint.
fn layers(biome: Biome) -> &'static [(Tex, f32, [f32; 3])] {
    match biome {
        Biome::Forest => &[
            (Tex::ForestFar, 0.85, [1.0, 1.0, 1.0]),
            (Tex::ForestNear, 0.6, [1.0, 1.0, 1.0]),
        ],
        Biome::Ruins => &[
            (Tex::RuinsBack, 0.88, [0.6, 1.0, 1.5]),
            (Tex::RuinsFar, 0.72, [0.45, 0.95, 1.35]),
            (Tex::RuinsNear, 0.5, [0.4, 0.7, 0.9]),
        ],
        Biome::Ember => &[
            (Tex::EmberBack, 0.88, [1.2, 0.8, 0.8]),
            (Tex::EmberFar, 0.72, [1.0, 0.75, 0.7]),
            (Tex::EmberNear, 0.5, [0.72, 0.6, 0.6]),
        ],
    }
}

fn backdrop(p: &mut Painter, view: &View, level: &Level) {
    let area = level.height_px() as f32;
    let half = view.size / 2.0;
    // 0 at the top of the level, 1 at the bottom.
    let range = (area - view.size.y).max(1.0);
    let down = ((view.center.y - half.y) / range).clamp(0.0, 1.0);
    for (i, (tex, behind, shade)) in layers(level.biome).iter().enumerate() {
        let size = p.size(*tex);
        let z = z::SKY + i as f32 * 10.0;
        let scroll = view.center.x * behind;
        let left = view.center.x - half.x;
        let first = ((left - scroll) / size.x).floor();
        let sink = (1.0 - down) * range.min(120.0) * (1.0 - behind) * 0.6;
        // The bottom edge sits on the bottom of the view and sinks below it.
        // The wall at the very back is stretched to cover everything.
        let stretch = if i == 0 && level.biome != Biome::Forest {
            (view.size.y / size.y).max(1.0) * 1.35
        } else {
            1.0
        };
        let y = view.center.y + half.y - size.y * stretch / 2.0 + sink;
        let mut x = scroll + first * size.x + size.x / 2.0;
        while x - size.x / 2.0 < view.center.x + half.x {
            let d = p.frame(*tex, 0, x.round(), y.round(), z);
            d.color = Color::srgb_from_array(*shade);
            d.scale.y = stretch;
            // Rocks that hang down go on above the picture.
            let top = y.round() - size.y * stretch / 2.0;
            let gap = top - (view.center.y - half.y);
            if gap > 0.0 && level.biome != Biome::Forest {
                let edge = Rect::new(0.0, 0.0, size.x, 1.0);
                let d = p.part(*tex, edge, x.round(), top - gap / 2.0, z);
                d.color = Color::srgb_from_array(*shade);
                d.scale.y = gap + 2.0;
            }
            x += size.x;
        }
    }
}

fn visible(view: &View, x: f32, y: f32, margin: f32) -> bool {
    (x - view.center.x).abs() < view.size.x / 2.0 + margin
        && (y - view.center.y).abs() < view.size.y / 2.0 + margin
}

/// Feet position to sprite centre.
fn stand(y: f32, height: f32) -> f32 {
    y - height / 2.0
}

pub fn draw(
    session: Res<Session>,
    view: Res<View>,
    fx: Res<Fx>,
    time: Res<Time>,
    fixed: Res<Time<Fixed>>,
    mut p: ResMut<Painter>,
    mut lights: ResMut<LightList>,
    mut clear: ResMut<ClearColor>,
) {
    if !p.ready() {
        return;
    }
    let p = &mut *p;
    let sim = &session.sim;
    let level = sim.level;
    let t = time.elapsed_secs();
    let alpha = if session.paused {
        1.0
    } else {
        fixed.overstep_fraction()
    };
    let (dark, density, sky) = mood(level.biome);
    lights.dark = dark;
    // The light comes back after the last fight.
    let dawn = fx.dawn();
    lights.density = density * (1.0 - dawn);
    clear.0 = sky;
    backdrop(p, &view, level);

    let me = player_at(&session, alpha);
    for s in &level.spawns {
        let (x, y) = (s.x as f32 + s.w as f32 / 2.0, s.y as f32 + s.h as f32);
        if let Kind::Deco { sprite } = &s.kind
            && visible(&view, x, y, 100.0)
            && let Some((_, sx, w, h)) = DECOR.iter().find(|d| d.0 == sprite)
        {
            let (w, h) = (*w as f32, *h as f32);
            let rect = Rect::new(*sx as f32, 0.0, *sx as f32 + w, h);
            let big = h > 60.0;
            let d = p.part(
                Tex::Decor,
                rect,
                x,
                stand(y + 1.0, h),
                if big { z::DECOR } else { z::PROPS },
            );
            d.flip = (s.x / TILE) % 2 == 0;
            if !big && h > 12.0 {
                // Leaves move a little, more so when somebody runs through.
                let near = (1.0 - (me.x - x).abs() / 20.0).max(0.0)
                    * (me.y - y).abs().lt(&30.0) as i32 as f32;
                d.scale.y = 1.0 + 0.03 * (t * 1.7 + x * 0.05).sin() - 0.18 * near;
                d.y = stand(y + 1.0, h * d.scale.y);
            }
            if big {
                d.color = Color::srgb(0.7, 0.7, 0.78);
            }
        }
    }

    draw_tiles(p, &mut lights, &view, sim, t);
    draw_machines(p, &mut lights, &view, sim, &fx, t);
    draw_things(p, &mut lights, &session, &view, alpha, t);
    draw_player(p, &mut lights, &session, &fx, me, t);
    draw_boss(p, &mut lights, &session, alpha, t);
    draw_dark(p, &view, sim, t);
}

fn atlas(col: i32, row: i32, biome: Biome) -> Rect {
    let y = (row + 7 * biome as i32) * TILE;
    Rect::new(
        (col * TILE) as f32,
        y as f32,
        ((col + 1) * TILE) as f32,
        (y + TILE) as f32,
    )
}

/// Lava, crumbling floors and locks.
fn draw_tiles(p: &mut Painter, lights: &mut LightList, view: &View, sim: &Sim, t: f32) {
    let level = sim.level;
    let half = view.size / 2.0 + 24.0;
    let x0 = ((view.center.x - half.x) as i32).div_euclid(TILE).max(0);
    let x1 = ((view.center.x + half.x) as i32)
        .div_euclid(TILE)
        .min(level.w - 1);
    let y0 = ((view.center.y - half.y) as i32).div_euclid(TILE).max(0);
    let y1 = ((view.center.y + half.y) as i32)
        .div_euclid(TILE)
        .min(level.h - 1);
    for cy in y0..=y1 {
        for cx in x0..=x1 {
            let (mut x, y) = ((cx * TILE + 8) as f32, (cy * TILE + 8) as f32);
            match level.tile(cx, cy) {
                Tile::Lava => {
                    let top = level.tile(cx, cy - 1) != Tile::Lava;
                    let col = if top { 4 + (t * 5.0) as i32 % 4 } else { 8 };
                    p.part(Tex::Tiles, atlas(col, 5, level.biome), x, y, z::TILES - 1.0);
                    if top && cx % 3 == 0 {
                        let glow = 0.75 + 0.1 * (t * 2.0 + cx as f32).sin();
                        lights.add(x, y, 62.0, glow, HOT, 0.16);
                    }
                }
                Tile::Crumble => {
                    if sim.crumbled((cx, cy)) {
                        continue;
                    }
                    if sim.crumbling.iter().any(|c| c.cell == (cx, cy)) {
                        x += (t * 70.0).sin().round();
                    }
                    p.part(Tex::Tiles, atlas(9, 5, level.biome), x, y, z::TILES);
                }
                Tile::Lock if !sim.broken.contains(&(cx, cy)) => {
                    p.part(Tex::Tiles, atlas(10, 5, level.biome), x, y, z::TILES);
                    lights.add(x, y, 26.0, 0.5, HOT, 0.2);
                }
                _ => {}
            }
        }
    }
}

fn draw_machines(p: &mut Painter, lights: &mut LightList, view: &View, sim: &Sim, fx: &Fx, t: f32) {
    let feet = |r: &Box| (r.x as f32 + r.w as f32 / 2.0, (r.y + r.h) as f32);
    for pickup in &sim.pickups {
        let (x, y) = pickup.rect.center();
        if pickup.taken || !visible(view, x, y, 20.0) {
            continue;
        }
        let bob = (t * 2.4 + x * 0.06).sin() * 1.5;
        let beat = (t * 7.0 + x * 0.1) as usize % 4;
        if pickup.star {
            p.frame(Tex::Star, beat, x, y + bob, z::GLOW);
            lights.add(x, y, 54.0, 0.8, WARM, 0.22);
        } else {
            p.frame(Tex::Glimmer, beat, x, y + bob, z::GLOW);
            lights.add(x, y, 24.0, 0.55, WARM, 0.2);
        }
    }
    for (i, c) in sim.checkpoints.iter().enumerate() {
        let (x, y) = feet(c);
        let lit = sim.checkpoint == Some(i);
        p.frame(Tex::Lamp, lit as usize, x, stand(y, 20.0), z::PROPS);
        if lit {
            lights.add(x, y - 16.0, 74.0, 0.85 + 0.05 * (t * 9.0).sin(), WARM, 0.16);
        }
    }
    for plate in &sim.plates {
        let (x, y) = feet(&plate.rect);
        p.frame(Tex::Plate, plate.down as usize, x, stand(y, 6.0), z::PROPS);
        lights.add(x, y, 20.0, 0.4, WARM, if plate.down { 0.3 } else { 0.1 });
    }
    for door in &sim.doors {
        let r = door.solid();
        let x = r.x as f32 + 6.0;
        let bottom = (r.y + r.h) as f32;
        // The lowest piece is whole, the top one disappears into the ceiling.
        let mut y = bottom;
        while y > r.y as f32 {
            let h = (y - r.y as f32).min(16.0);
            p.part(
                Tex::Door,
                Rect::new(0.0, 16.0 - h, 12.0, 16.0),
                x,
                y - h / 2.0,
                z::TILES - 2.0,
            );
            y -= h;
        }
        lights.add(x, bottom - 10.0, 24.0, 0.45, WARM, 0.1);
    }
    for s in &sim.springs {
        let (x, y) = feet(s);
        let up = fx.sprung(x, y);
        p.frame(Tex::Spring, up as usize, x, stand(y, 14.0), z::PROPS);
        lights.add(x, y - 6.0, 26.0, 0.45, Color::srgb(1.0, 0.5, 0.8), 0.15);
    }
    for s in &sim.shooters {
        let (x, y) = s.rect.center();
        let wait = (s.offset + s.period - sim.tick % s.period) % s.period;
        let d = p.frame(Tex::Shooter, (wait < 22) as usize, x, y, z::TILES + 1.0);
        match s.dir {
            Dir::Left => d.flip = true,
            Dir::Up => d.angle = -std::f32::consts::FRAC_PI_2,
            Dir::Down => d.angle = std::f32::consts::FRAC_PI_2,
            Dir::Right => {}
        }
        lights.add(x, y, 28.0, if wait < 22 { 0.8 } else { 0.4 }, HOT, 0.15);
    }
    for e in &sim.exits {
        // A gate of light: an arch, brightest in the middle, with sparks
        // rising through it.
        let (x, y) = feet(e);
        let cy = y - 22.0;
        let arch = |row: f32, grow: f32| {
            // Half the width of the arch at this height above the ground.
            let (w, h) = (13.0 + grow, 44.0 + grow);
            let over = row - (h - w);
            if over <= 0.0 {
                w
            } else {
                (w * w - over * over).max(0.0).sqrt()
            }
        };
        for (i, (grow, color)) in [
            (4.0, WARM.with_alpha(0.16)),
            (2.0, WARM.with_alpha(0.45)),
            (0.0, Color::srgb(0.45, 0.27, 0.2)),
            (-3.0, Color::srgb(0.95, 0.66, 0.34)),
            (-6.0, Color::srgb(1.0, 0.86, 0.58)),
            (-9.0, Color::srgb(1.0, 0.98, 0.88)),
        ]
        .into_iter()
        .enumerate()
        {
            let wave = if i > 2 {
                (t * 2.2 + i as f32).sin() * 0.8
            } else {
                0.0
            };
            let mut row = 1.0;
            while row < 44.0 + grow {
                let half = arch(row, grow + wave).round();
                if half > 0.0 {
                    let z = z::PROPS + 0.1 * i as f32;
                    p.dot(x, y - row, z, Vec2::new(half * 2.0, 2.0), color);
                }
                row += 2.0;
            }
        }
        for i in 0..12 {
            let f = (t * 0.35 + i as f32 / 12.0).fract();
            let px = x + (i as f32 * 2.4).sin() * 15.0 + (t * 1.5 + i as f32).sin() * 3.0;
            p.dot(
                px.round(),
                (y - f * 58.0).round(),
                z::GLOW,
                Vec2::splat(2.0),
                WARM.with_alpha((1.0 - f) * 0.9),
            );
        }
        lights.add(x, cy, 110.0, 1.0, WARM, 0.28);
    }
}

fn draw_things(
    p: &mut Painter,
    lights: &mut LightList,
    session: &Session,
    view: &View,
    alpha: f32,
    t: f32,
) {
    let sim = &session.sim;
    let target = if session.demo && session.replay.is_none() {
        None
    } else {
        sim.target(session.held)
    };
    for (i, thing) in sim.things.iter().enumerate() {
        if thing.gone {
            continue;
        }
        let now = thing.body.center();
        let before = session
            .before
            .things
            .iter()
            .find(|b| b.0 == thing.id)
            .map_or(now, |b| (b.1, b.2));
        let at = blend(before, now, alpha);
        if !visible(view, at.x, at.y, 60.0) {
            continue;
        }
        let r = &thing.body.rect;
        let bottom = at.y + r.h as f32 / 2.0;
        let lit = !thing.spent && !thing.drifting;
        let (tex, outline, frame, mut y) = match thing.kind {
            ThingKind::Lantern => {
                let bob = (t * 1.8 + thing.id as f32).sin() * 1.5;
                (Tex::Lantern, Tex::LanternLit, 0, at.y + bob)
            }
            ThingKind::Crate => (Tex::Crate, Tex::CrateLit, 0, at.y),
            ThingKind::Walker => {
                let frame = if thing.on_ground {
                    (t * 9.0) as usize % 6
                } else {
                    3
                };
                (Tex::Walker, Tex::WalkerLit, frame, bottom - 12.5)
            }
            ThingKind::Moth => (
                Tex::Moth,
                Tex::MothLit,
                (t * 11.0 + thing.id as f32) as usize % 4,
                at.y,
            ),
            ThingKind::Orb => (Tex::Orb, Tex::OrbLit, 0, at.y),
        };
        y = y.round();
        let x = at.x.round();
        let ghost = if thing.drifting { 0.35 } else { 1.0 };
        // The walker is drawn looking left.
        let flip = match thing.kind {
            ThingKind::Walker => thing.dir > 0,
            _ => thing.dir < 0,
        };
        let layer = if thing.kind == ThingKind::Orb {
            z::GLOW
        } else {
            z::THINGS
        };
        let d = p.frame(tex, frame, x, y, layer);
        d.flip = flip;
        d.color = Color::WHITE.with_alpha(ghost);
        if lit {
            let pulse = 0.65 + 0.35 * (t * 4.0 + thing.id as f32).sin();
            let aimed = target == Some(i);
            let d = p.frame(outline, frame, x, y, z::GLOW);
            d.flip = flip;
            d.color = if aimed {
                Color::WHITE
            } else {
                Color::WHITE.with_alpha(0.45 + 0.3 * pulse)
            };
            if aimed {
                mark(p, at, r, t);
                link(p, player_at(session, alpha), at, t);
            }
        }
        let (radius, strength) = match thing.kind {
            ThingKind::Lantern => (66.0, 0.85),
            ThingKind::Orb => (40.0, 0.85),
            _ => (44.0, 0.65),
        };
        let dim = if lit { 1.0 } else { 0.45 };
        let color = if thing.kind == ThingKind::Orb {
            HOT
        } else {
            MINT
        };
        lights.add(at.x, at.y, radius, strength * dim, color, 0.14 * dim);
    }
}

/// Four corners around the thing the link would reach.
fn mark(p: &mut Painter, at: Vec2, r: &Box, t: f32) {
    let grow = 5.0 + (t * 6.0).sin();
    let (w, h) = (r.w as f32 / 2.0 + grow, r.h as f32 / 2.0 + grow);
    for (sx, sy) in [(-1.0, -1.0), (1.0, -1.0), (-1.0, 1.0), (1.0, 1.0)] {
        let (x, y) = ((at.x + sx * w).round(), (at.y + sy * h).round());
        p.dot(x - sx * 1.5, y, z::GLOW, Vec2::new(4.0, 1.0), MINT);
        p.dot(x, y - sy * 1.5, z::GLOW, Vec2::new(1.0, 4.0), MINT);
    }
}

/// Beads of light running along the link.
fn link(p: &mut Painter, from: Vec2, to: Vec2, t: f32) {
    let length = from.distance(to);
    let gap = 9.0;
    let shift = (t * 34.0) % gap;
    let mut d = 12.0 + shift;
    while d < length - 10.0 {
        let at = from.lerp(to, d / length);
        let fade = ((d - 12.0) / 20.0).min(1.0) * 0.6;
        p.dot(
            at.x.round(),
            at.y.round(),
            z::GLOW,
            Vec2::splat(1.0),
            MINT.with_alpha(fade),
        );
        d += gap;
    }
}

fn draw_player(
    p: &mut Painter,
    lights: &mut LightList,
    session: &Session,
    fx: &Fx,
    at: Vec2,
    t: f32,
) {
    let sim = &session.sim;
    let player = &sim.player;
    if player.dying > 0 && player.dying < 26 || fx.hidden() {
        return;
    }
    let speed = player.body.vx.abs();
    let frame = if player.dying > 0 {
        12
    } else if !player.on_ground {
        if player.body.vy < 0.0 { 10 } else { 11 }
    } else if speed > 14.0 {
        4 + (at.x.abs() / 11.0) as usize % 6
    } else {
        (t * 5.0) as usize % 4
    };
    let leaving = (session.won_for as f32 / 40.0).min(1.0);
    let squash = fx.squash() * (1.0 - leaving);
    let bottom = at.y + player.body.rect.h as f32 / 2.0 + 1.0;
    let glow = fx.flash();
    let d = p.frame(Tex::Player, frame, at.x.round(), 0.0, z::PLAYER);
    d.y = (bottom - 17.0 * squash.y - leaving * 14.0).round();
    d.scale = squash;
    d.flip = player.facing < 0;
    if glow > 0.0 {
        d.color = Color::srgb(1.0 + 2.0 * glow, 1.0 + 3.0 * glow, 1.0 + 3.0 * glow);
    }
    lights.add(
        at.x,
        at.y,
        92.0,
        0.95,
        Color::srgb(0.8, 0.95, 1.0),
        0.05 + 0.3 * glow,
    );
}

fn draw_boss(p: &mut Painter, lights: &mut LightList, session: &Session, alpha: f32, t: f32) {
    let Some(boss) = &session.sim.boss else {
        return;
    };
    let at = blend(session.before.boss, boss.body.center(), alpha);
    let frame = match boss.state {
        BossState::Asleep => 8,
        BossState::Walk => (t * 6.0) as usize % 4,
        BossState::Crouch => 4,
        BossState::Leap => 5,
        BossState::Spit => 6,
        BossState::Hurt | BossState::Dying => 7,
    };
    let bottom = at.y + boss.body.rect.h as f32 / 2.0 + 1.0;
    let mut x = at.x;
    let mut color = Color::WHITE;
    let mut size = 1.0;
    if matches!(boss.state, BossState::Hurt | BossState::Dying) {
        x += (t * 60.0).sin() * 2.0;
        if (t * 14.0) as i32 % 2 == 0 {
            color = Color::srgb(2.5, 2.5, 2.8);
        }
    }
    if boss.state == BossState::Dying {
        size = (1.0 - boss.timer as f32 / 150.0).max(0.0);
        lights.add(at.x, at.y, 60.0 + boss.timer as f32 * 2.0, 1.0, WARM, 0.3);
    }
    let d = p.frame(
        Tex::Boss,
        frame,
        x.round(),
        (bottom - 24.0 * size).round(),
        z::THINGS + 1.0,
    );
    d.flip = boss.dir > 0;
    d.color = color;
    d.scale = Vec2::splat(size);
    lights.add(at.x, at.y, 60.0, 0.55, Color::srgb(0.6, 0.4, 1.0), 0.12);
}

/// The rising darkness.
fn draw_dark(p: &mut Painter, view: &View, sim: &Sim, t: f32) {
    let Some(dark) = sim.dark_y else { return };
    let bottom = view.center.y + view.size.y / 2.0 + 4.0;
    if dark - 16.0 > bottom {
        return;
    }
    let left = view.center.x - view.size.x / 2.0;
    let n = (view.size.x / 8.0) as i32 + 2;
    let first = (left / 8.0).floor();
    for i in 0..n {
        let x = (first + i as f32) * 8.0;
        for (k, (speed, height, shade)) in [(1.3, 9.0, 0.16), (-1.9, 6.0, 0.09), (2.6, 3.0, 0.02)]
            .into_iter()
            .enumerate()
        {
            let wave = (x * 0.045 + t * speed).sin() * height * 0.6
                + (x * 0.11 - t * speed * 1.7).sin() * height * 0.4;
            let top = (dark - 6.0 + k as f32 * 7.0 + wave).round();
            let h = (bottom - top).max(0.0);
            p.dot(
                x + 4.0,
                top + h / 2.0,
                z::GLOW + 1.0 + k as f32,
                Vec2::new(8.0, h),
                Color::srgb(shade * 1.2, shade * 0.5, shade * 2.2),
            );
        }
    }
    // Eyes that blink in the dark.
    for i in 0..7 {
        let x = (first * 8.0 + (i as f32 * 83.0) % view.size.x + 20.0).round();
        let y = dark + 30.0 + (i as f32 * 37.0) % 40.0;
        if (t * 0.7 + i as f32 * 1.3).sin() > -0.4 && y < bottom {
            for dx in [-4.0, 4.0] {
                p.dot(
                    x + dx,
                    y.round(),
                    z::GLOW + 5.0,
                    Vec2::new(3.0, 4.0),
                    Color::srgb(1.0, 0.75, 0.5),
                );
            }
        }
    }
}
