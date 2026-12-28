//! Reads the part of an LDtk project the game needs.

use serde::Deserialize;
use serde_json::Value;

pub const TILE: i32 = 16;

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum Tile {
    #[default]
    Empty,
    Wall,
    /// Solid for bodies, but the link and orbs pass through.
    Glass,
    OneWay,
    SpikeUp,
    SpikeDown,
    SpikeLeft,
    SpikeRight,
    Lava,
    Crumble,
    Lock,
}

impl Tile {
    fn from_int(value: i64) -> Option<Self> {
        Some(match value {
            0 => Self::Empty,
            1 => Self::Wall,
            2 => Self::Glass,
            3 => Self::OneWay,
            4 => Self::SpikeUp,
            5 => Self::SpikeDown,
            6 => Self::SpikeLeft,
            7 => Self::SpikeRight,
            8 => Self::Lava,
            9 => Self::Crumble,
            10 => Self::Lock,
            _ => return None,
        })
    }

    /// Crumbling floors and locks change while playing, so the game draws them
    /// itself instead of using the baked auto-layer tile.
    pub fn is_dynamic(self) -> bool {
        matches!(self, Self::Crumble | Self::Lock)
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum Dir {
    #[default]
    Right,
    Left,
    Up,
    Down,
}

impl Dir {
    pub fn vec(self) -> (f32, f32) {
        match self {
            Self::Right => (1.0, 0.0),
            Self::Left => (-1.0, 0.0),
            Self::Up => (0.0, -1.0),
            Self::Down => (0.0, 1.0),
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default, Hash)]
pub enum Biome {
    #[default]
    Forest,
    Ruins,
    Ember,
}

/// What an entity is. Positions in [`Spawn`] are pixels, y pointing down.
#[derive(Clone, PartialEq, Debug)]
pub enum Kind {
    Player,
    Exit,
    Checkpoint,
    Glimmer,
    Star,
    Lantern,
    Crate,
    Walker { dir: Dir },
    Moth { to: (i32, i32) },
    Shooter { dir: Dir, period: u32, offset: u32 },
    Plate { link: i32 },
    Door { link: i32 },
    Spring,
    Boss,
    Sign { de: String, en: String },
    Deco { sprite: String },
}

#[derive(Clone, PartialEq, Debug)]
pub struct Spawn {
    pub kind: Kind,
    /// Top-left corner.
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

/// One tile picked by LDtk's auto-layer rules.
#[derive(Clone, Copy, Debug)]
pub struct Drawn {
    pub x: i32,
    pub y: i32,
    pub src: (i32, i32),
    pub flip: u8,
}

#[derive(Clone, Debug, Default)]
pub struct Level {
    pub id: String,
    pub name_de: String,
    pub name_en: String,
    pub biome: Biome,
    /// Speed of the rising darkness in pixels per second, 0 for none.
    pub dark_speed: f32,
    pub w: i32,
    pub h: i32,
    pub tiles: Vec<Tile>,
    pub drawn: Vec<Drawn>,
    pub spawns: Vec<Spawn>,
}

impl Level {
    /// Cells beside the level are walls, above and below it is open.
    pub fn tile(&self, cx: i32, cy: i32) -> Tile {
        if cx < 0 || cx >= self.w {
            return Tile::Wall;
        }
        if cy < 0 || cy >= self.h {
            return Tile::Empty;
        }
        self.tiles[(cy * self.w + cx) as usize]
    }

    pub fn width_px(&self) -> i32 {
        self.w * TILE
    }

    pub fn height_px(&self) -> i32 {
        self.h * TILE
    }

    pub fn count(&self, wanted: impl Fn(&Kind) -> bool) -> usize {
        self.spawns.iter().filter(|s| wanted(&s.kind)).count()
    }
}

#[derive(Deserialize)]
struct Project {
    levels: Vec<RawLevel>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawLevel {
    identifier: String,
    field_instances: Vec<RawField>,
    layer_instances: Option<Vec<RawLayer>>,
}

#[derive(Deserialize)]
struct RawField {
    #[serde(rename = "__identifier")]
    name: String,
    #[serde(rename = "__value")]
    value: Value,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawLayer {
    #[serde(rename = "__identifier")]
    name: String,
    #[serde(rename = "__cWid")]
    w: i32,
    #[serde(rename = "__cHei")]
    h: i32,
    #[serde(rename = "__gridSize")]
    grid: i32,
    int_grid_csv: Vec<i64>,
    auto_layer_tiles: Vec<RawTile>,
    entity_instances: Vec<RawEntity>,
}

#[derive(Deserialize)]
struct RawTile {
    px: [i32; 2],
    src: [i32; 2],
    f: u8,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawEntity {
    #[serde(rename = "__identifier")]
    name: String,
    #[serde(rename = "__pivot")]
    pivot: [f32; 2],
    px: [i32; 2],
    width: i32,
    height: i32,
    field_instances: Vec<RawField>,
}

struct Fields<'a>(&'a [RawField]);

impl Fields<'_> {
    fn get(&self, name: &str) -> Option<&Value> {
        self.0
            .iter()
            .find(|f| f.name == name)
            .map(|f| &f.value)
            .filter(|v| !v.is_null())
    }
    fn text(&self, name: &str) -> String {
        self.get(name)
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_owned()
    }
    fn int(&self, name: &str) -> Option<i32> {
        self.get(name)?.as_i64()?.try_into().ok()
    }
    fn dir(&self) -> Dir {
        match self.text("dir").as_str() {
            "Left" => Dir::Left,
            "Up" => Dir::Up,
            "Down" => Dir::Down,
            _ => Dir::Right,
        }
    }
}

/// Parses every level in project order. Mistakes made in the editor are
/// reported with the level they are in.
pub fn parse_project(json: &str) -> Result<Vec<Level>, String> {
    let project: Project = serde_json::from_str(json).map_err(|e| format!("LDtk file: {e}"))?;
    project
        .levels
        .into_iter()
        .map(|raw| {
            let id = raw.identifier.clone();
            parse_level(raw).map_err(|e| format!("level {id}: {e}"))
        })
        .collect()
}

fn parse_level(raw: RawLevel) -> Result<Level, String> {
    let fields = Fields(&raw.field_instances);
    let mut level = Level {
        id: raw.identifier.clone(),
        name_de: fields.text("name_de"),
        name_en: fields.text("name_en"),
        biome: match fields.text("biome").as_str() {
            "Ruins" => Biome::Ruins,
            "Ember" => Biome::Ember,
            _ => Biome::Forest,
        },
        dark_speed: fields
            .get("dark_speed")
            .and_then(Value::as_f64)
            .unwrap_or(0.0) as f32,
        ..Default::default()
    };
    let layers = raw
        .layer_instances
        .ok_or("levels must be stored inside the project file")?;
    for layer in layers {
        match layer.name.as_str() {
            "World" => {
                if layer.grid != TILE || layer.w <= 0 || layer.h <= 0 {
                    return Err(format!("the World layer needs a {TILE} px grid"));
                }
                level.w = layer.w;
                level.h = layer.h;
                level.tiles = layer
                    .int_grid_csv
                    .iter()
                    .map(|v| Tile::from_int(*v).ok_or(format!("unknown tile value {v}")))
                    .collect::<Result<_, _>>()?;
                if level.tiles.len() != (layer.w * layer.h) as usize {
                    return Err("the World layer has the wrong number of cells".into());
                }
                level.drawn = layer
                    .auto_layer_tiles
                    .iter()
                    .map(|t| Drawn {
                        x: t.px[0],
                        y: t.px[1],
                        src: (t.src[0], t.src[1]),
                        flip: t.f,
                    })
                    .collect();
            }
            "Entities" => {
                for raw in &layer.entity_instances {
                    level.spawns.push(parse_entity(raw)?);
                }
            }
            _ => {}
        }
    }
    if level.tiles.is_empty() {
        return Err("no World layer".into());
    }
    if level.count(|k| *k == Kind::Player) != 1 {
        return Err("exactly one Player is needed".into());
    }
    if level.count(|k| matches!(k, Kind::Exit | Kind::Boss)) == 0 {
        return Err("an Exit or a Boss is needed".into());
    }
    Ok(level)
}

fn parse_entity(raw: &RawEntity) -> Result<Spawn, String> {
    let f = Fields(&raw.field_instances);
    let link = || f.int("link").ok_or(format!("{} needs a link", raw.name));
    let kind = match raw.name.as_str() {
        "Player" => Kind::Player,
        "Exit" => Kind::Exit,
        "Checkpoint" => Kind::Checkpoint,
        "Glimmer" => Kind::Glimmer,
        "Star" => Kind::Star,
        "Lantern" => Kind::Lantern,
        "Crate" => Kind::Crate,
        "Walker" => Kind::Walker { dir: f.dir() },
        "Moth" => {
            let to = f.get("to").ok_or("Moth needs a point `to`")?;
            let at = |key: &str| {
                to.get(key)
                    .and_then(Value::as_i64)
                    .map(|c| c as i32 * TILE + TILE / 2)
                    .ok_or("Moth has a broken point `to`")
            };
            Kind::Moth {
                to: (at("cx")?, at("cy")?),
            }
        }
        "Shooter" => Kind::Shooter {
            dir: f.dir(),
            period: f.int("period").unwrap_or(120).max(20) as u32,
            offset: f.int("offset").unwrap_or(0).max(0) as u32,
        },
        "Plate" => Kind::Plate { link: link()? },
        "Door" => Kind::Door { link: link()? },
        "Spring" => Kind::Spring,
        "Boss" => Kind::Boss,
        "Sign" => Kind::Sign {
            de: f.text("de"),
            en: f.text("en"),
        },
        "Deco" => Kind::Deco {
            sprite: f.text("sprite"),
        },
        other => return Err(format!("unknown entity {other}")),
    };
    Ok(Spawn {
        kind,
        x: raw.px[0] - (raw.pivot[0] * raw.width as f32) as i32,
        y: raw.px[1] - (raw.pivot[1] * raw.height as f32) as i32,
        w: raw.width,
        h: raw.height,
    })
}
