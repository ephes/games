//! Immediate-mode sprites: every frame systems push what they want to see, and
//! a pool of sprite entities is matched to that list.

use bevy::prelude::*;

macro_rules! textures {
    ($($name:ident => $file:literal, $cols:literal;)*) => {
        #[derive(Clone, Copy, PartialEq, Eq, Debug)]
        pub enum Tex { White, $($name,)* }
        impl Tex {
            /// Frames next to each other in the file.
            pub fn cols(self) -> u32 {
                match self { Self::White => 1, $(Self::$name => $cols,)* }
            }
        }
        const FILES: &[&str] = &[$($file,)*];
    };
}

textures! {
    Tiles => "gfx/tiles.png", 1;
    Decor => "gfx/decor.png", 1;
    Player => "gfx/player.png", 14;
    Walker => "gfx/walker.png", 6;
    WalkerLit => "gfx/walker_lit.png", 6;
    Moth => "gfx/moth.png", 4;
    MothLit => "gfx/moth_lit.png", 4;
    Lantern => "gfx/lantern.png", 1;
    LanternLit => "gfx/lantern_lit.png", 1;
    Crate => "gfx/crate.png", 1;
    CrateLit => "gfx/crate_lit.png", 1;
    Orb => "gfx/orb.png", 1;
    OrbLit => "gfx/orb_lit.png", 1;
    Glimmer => "gfx/glimmer.png", 4;
    Star => "gfx/star.png", 4;
    Spring => "gfx/spring.png", 2;
    Plate => "gfx/plate.png", 2;
    Door => "gfx/door.png", 1;
    Shooter => "gfx/shooter.png", 2;
    Lamp => "gfx/lamp.png", 2;
    Boss => "gfx/boss.png", 9;
    ForestFar => "gfx/bg_forest_far.png", 1;
    ForestNear => "gfx/bg_forest_near.png", 1;
    RuinsBack => "gfx/bg_ruins_back.png", 1;
    RuinsFar => "gfx/bg_ruins_far.png", 1;
    RuinsNear => "gfx/bg_ruins_near.png", 1;
    EmberBack => "gfx/bg_ember_back.png", 1;
    EmberFar => "gfx/bg_ember_far.png", 1;
    EmberNear => "gfx/bg_ember_near.png", 1;
}

/// Drawing order.
pub mod z {
    pub const SKY: f32 = -90.0;
    pub const DECOR: f32 = -20.0;
    pub const PROPS: f32 = -10.0;
    pub const TILES: f32 = 0.0;
    pub const THINGS: f32 = 10.0;
    pub const PLAYER: f32 = 20.0;
    pub const FX: f32 = 30.0;
    pub const LIGHT: f32 = 50.0;
    /// Not darkened.
    pub const GLOW: f32 = 60.0;
    pub const TEXT: f32 = 70.0;
}

#[derive(Clone, Copy)]
pub struct Draw {
    pub tex: Tex,
    /// Part of the texture; the whole of it if `None`.
    pub rect: Option<Rect>,
    /// Centre in level pixels, y pointing down.
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub size: Option<Vec2>,
    pub scale: Vec2,
    pub angle: f32,
    pub flip: bool,
    pub color: Color,
}

#[derive(Resource, Default)]
pub struct Painter {
    list: Vec<Draw>,
    images: Vec<Handle<Image>>,
    sizes: Vec<Option<Vec2>>,
}

impl Painter {
    pub fn handle(&self, tex: Tex) -> Handle<Image> {
        match tex {
            Tex::White => Handle::default(),
            _ => self.images[tex as usize - 1].clone(),
        }
    }

    pub fn ready(&self) -> bool {
        !self.sizes.is_empty() && self.sizes.iter().all(Option::is_some)
    }

    /// Size of one frame.
    pub fn size(&self, tex: Tex) -> Vec2 {
        match tex {
            Tex::White => Vec2::ONE,
            _ => {
                let s = self.sizes[tex as usize - 1].unwrap_or(Vec2::ONE);
                Vec2::new(s.x / tex.cols() as f32, s.y)
            }
        }
    }

    pub fn frame(&mut self, tex: Tex, index: usize, x: f32, y: f32, z: f32) -> &mut Draw {
        let s = self.size(tex);
        let left = index as f32 * s.x;
        self.part(tex, Rect::new(left, 0.0, left + s.x, s.y), x, y, z)
    }

    pub fn part(&mut self, tex: Tex, rect: Rect, x: f32, y: f32, z: f32) -> &mut Draw {
        self.push(Draw {
            tex,
            rect: Some(rect),
            x,
            y,
            z,
            size: None,
            scale: Vec2::ONE,
            angle: 0.0,
            flip: false,
            color: Color::WHITE,
        })
    }

    pub fn dot(&mut self, x: f32, y: f32, z: f32, size: Vec2, color: Color) -> &mut Draw {
        self.push(Draw {
            tex: Tex::White,
            rect: None,
            x,
            y,
            z,
            size: Some(size),
            scale: Vec2::ONE,
            angle: 0.0,
            flip: false,
            color,
        })
    }

    fn push(&mut self, draw: Draw) -> &mut Draw {
        self.list.push(draw);
        self.list.last_mut().unwrap()
    }
}

#[derive(Component)]
pub struct Pooled;

pub fn load(mut painter: ResMut<Painter>, assets: Res<AssetServer>) {
    painter.images = FILES.iter().map(|f| assets.load(*f)).collect();
    painter.sizes = vec![None; FILES.len()];
}

pub fn measure(mut painter: ResMut<Painter>, images: Res<Assets<Image>>) {
    if painter.ready() {
        return;
    }
    let painter = &mut *painter;
    for (handle, size) in painter.images.iter().zip(&mut painter.sizes) {
        if size.is_none() {
            *size = images.get(handle).map(|i| i.size_f32());
        }
    }
}

pub fn flush(
    mut commands: Commands,
    mut painter: ResMut<Painter>,
    mut pool: Query<(&mut Sprite, &mut Transform, &mut Visibility), With<Pooled>>,
) {
    let list = std::mem::take(&mut painter.list);
    let mut used = 0;
    let build = |d: &Draw| {
        (
            Sprite {
                image: painter.handle(d.tex),
                rect: d.rect,
                custom_size: d.size,
                flip_x: d.flip,
                color: d.color,
                ..default()
            },
            // A hair of depth keeps the push order within one layer.
            Transform {
                translation: Vec3::new(d.x, -d.y, d.z),
                rotation: Quat::from_rotation_z(-d.angle),
                scale: d.scale.extend(1.0),
            },
        )
    };
    for (mut sprite, mut transform, mut visibility) in &mut pool {
        if let Some(d) = list.get(used) {
            let (s, mut t) = build(d);
            t.translation.z += used as f32 * 0.0005;
            *sprite = s;
            *transform = t;
            visibility.set_if_neq(Visibility::Inherited);
        } else {
            visibility.set_if_neq(Visibility::Hidden);
        }
        used += 1;
    }
    for (i, d) in list.iter().enumerate().skip(used) {
        let (s, mut t) = build(d);
        t.translation.z += i as f32 * 0.0005;
        commands.spawn((Pooled, s, t));
    }
    // Keep the buffer for the next frame.
    let mut list = list;
    list.clear();
    painter.list = list;
}
