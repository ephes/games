//! The rules, tried out in small rooms.

use nexnex::{
    level::{Biome, Dir, Kind, Level, Spawn, TILE, Tile},
    sim::{Event, Input, ThingKind, World},
};

/// Builds a level from text: `#` wall, `G` glass, `^` spikes, `X` lock,
/// `P` player, `L` lantern, `B` crate, `w` walker, `E` exit, `p` plate and
/// `d` door with the same link, `S` a shooter to the right, `K` the Snuffer.
fn room(rows: &[&str]) -> Level {
    let (w, h) = (rows[0].len() as i32, rows.len() as i32);
    let mut tiles = Vec::new();
    let mut spawns = Vec::new();
    for (y, row) in rows.iter().enumerate() {
        for (x, c) in row.chars().enumerate() {
            tiles.push(match c {
                '#' => Tile::Wall,
                'G' => Tile::Glass,
                '^' => Tile::SpikeUp,
                'X' => Tile::Lock,
                _ => Tile::Empty,
            });
            let kind = match c {
                'P' => Kind::Player,
                'L' => Kind::Lantern,
                'B' => Kind::Crate,
                'w' => Kind::Walker { dir: Dir::Left },
                'E' => Kind::Exit,
                'p' => Kind::Plate { link: 1 },
                'd' => Kind::Door { link: 1 },
                'S' => Kind::Shooter {
                    dir: Dir::Right,
                    period: 60,
                    offset: 0,
                },
                'K' => Kind::Boss,
                _ => continue,
            };
            // The Snuffer is as big as in the game and stands on its cell.
            let (w, h) = if c == 'K' { (48, 40) } else { (TILE, TILE) };
            spawns.push(Spawn {
                kind,
                x: x as i32 * TILE,
                y: (y as i32 + 1) * TILE - h,
                w,
                h,
            });
        }
    }
    Level {
        id: "Test".into(),
        name_de: String::new(),
        name_en: String::new(),
        biome: Biome::Forest,
        dark_speed: 0.0,
        w,
        h,
        tiles,
        spawns,
        drawn: Vec::new(),
    }
}

fn hold(world: &mut World, keys: u8, ticks: usize) -> Vec<Event> {
    let mut events = Vec::new();
    for _ in 0..ticks {
        world.step(Input(keys));
        events.extend(world.events.iter().copied());
    }
    events
}

fn thing(world: &World, kind: ThingKind) -> (f32, f32) {
    let thing = world.things.iter().find(|t| t.kind == kind && !t.gone);
    thing.expect("still there").body.rect.center()
}

const FLOOR: &str = "####################";
const EMPTY: &str = "....................";

#[test]
fn swap_trades_places() {
    let level = room(&[EMPTY, EMPTY, ".P....L.............", FLOOR]);
    let mut world = World::new(&level);
    let me = world.player.body.rect.center();
    let it = thing(&world, ThingKind::Lantern);
    hold(&mut world, Input::SWAP, 1);
    let (now, there) = (
        world.player.body.rect.center(),
        thing(&world, ThingKind::Lantern),
    );
    assert!((now.0 - it.0).abs() < 2.0 && (there.0 - me.0).abs() < 2.0);
}

#[test]
fn light_returns_on_the_ground() {
    let level = room(&[
        EMPTY,
        EMPTY,
        "......L.............",
        EMPTY,
        ".P..................",
        FLOOR,
    ]);
    let mut world = World::new(&level);
    hold(&mut world, Input::SWAP, 5);
    assert!(world.things[0].spent);
    hold(&mut world, 0, 60);
    assert!(world.player.on_ground && !world.things[0].spent);
}

#[test]
fn light_returns_even_if_the_player_jumps_on_at_once() {
    let level = room(&[EMPTY, EMPTY, EMPTY, EMPTY, ".P....B.............", FLOOR]);
    let mut world = World::new(&level);
    // Jumping during the freeze is remembered and starts in the first tick.
    hold(&mut world, Input::SWAP, 2);
    assert!(world.things[0].spent);
    hold(&mut world, Input::JUMP, 15);
    assert!(!world.player.on_ground && !world.things[0].spent);
}

#[test]
fn walls_block_the_link_and_glass_does_not() {
    let wall = room(&[EMPTY, "....#...............", ".P..#.L.............", FLOOR]);
    let glass = room(&[EMPTY, "....G...............", ".P..G.L.............", FLOOR]);
    assert_eq!(World::new(&wall).target(Input(Input::RIGHT)), None);
    assert!(World::new(&glass).target(Input(Input::RIGHT)).is_some());
}

#[test]
fn a_falling_crate_kills_a_walker() {
    // The walker waits in a pit. The player steps over the edge and trades
    // with the crate, which then falls in instead.
    let level = room(&[
        EMPTY,
        EMPTY,
        EMPTY,
        ".........B..........",
        ".........#..........",
        EMPTY,
        ".P..................",
        "###.################",
        "###.################",
        "###w################",
        FLOOR,
    ]);
    let mut world = World::new(&level);
    while world.player.body.rect.center().0 < 54.0 {
        hold(&mut world, Input::RIGHT, 1);
    }
    let mut events = hold(&mut world, Input::RIGHT | Input::SWAP, 1);
    events.extend(hold(&mut world, 0, 40));
    assert!(events.iter().any(|e| matches!(
        e,
        Event::Swap {
            kind: ThingKind::Crate,
            ..
        }
    )));
    assert!(events.iter().any(|e| matches!(e, Event::WalkerDie(..))));
    assert_eq!(world.deaths, 0);
}

#[test]
fn a_crate_on_the_plate_holds_the_door() {
    let level = room(&[
        "...............#....",
        "...............#....",
        ".P..Bp.........d....",
        FLOOR,
    ]);
    let mut world = World::new(&level);
    assert_eq!(world.doors[0].open, 0);
    hold(&mut world, Input::RIGHT, 50);
    hold(&mut world, 0, 30);
    assert!(world.plates[0].down && world.doors[0].open > 0);
}

#[test]
fn a_spark_breaks_the_whole_lock() {
    let level = room(&[
        "#########X##########",
        "S........X..........",
        "#########X##########",
        "P...................",
        FLOOR,
    ]);
    let mut world = World::new(&level);
    hold(&mut world, 0, 240);
    assert_eq!(world.broken.len(), 3);
}

#[test]
fn spikes_kill_and_the_player_returns() {
    let level = room(&[EMPTY, EMPTY, ".P...^^^............", FLOOR]);
    let mut world = World::new(&level);
    let start = world.player.body.rect;
    let events = hold(&mut world, Input::RIGHT, 60);
    assert!(events.iter().any(|e| matches!(e, Event::Die(..))));
    hold(&mut world, 0, 60);
    assert_eq!((world.deaths, world.player.body.rect), (1, start));
}

/// Waits without moving until the player dies, or for this many ticks.
fn survives(world: &mut World, ticks: usize) -> bool {
    (0..ticks).all(|_| {
        hold(world, 0, 1);
        world.deaths == 0
    })
}

#[test]
fn walkers_hurt() {
    let level = room(&[EMPTY, EMPTY, ".P......w...........", FLOOR]);
    assert!(!survives(&mut World::new(&level), 300));
    let level = room(&[EMPTY, EMPTY, ".P..#...w...........", FLOOR]);
    assert!(survives(&mut World::new(&level), 300));
}

#[test]
fn sparks_hurt() {
    let level = room(&[EMPTY, EMPTY, "S.......P...........", FLOOR]);
    assert!(!survives(&mut World::new(&level), 200));
    let level = room(&[EMPTY, EMPTY, "S...#...P...........", FLOOR]);
    assert!(survives(&mut World::new(&level), 200));
}

#[test]
fn the_snuffer_hurts_once_awake() {
    let level = room(&[EMPTY, EMPTY, EMPTY, ".P........K.........", FLOOR]);
    let mut world = World::new(&level);
    assert!(survives(&mut world, 300), "asleep until the player moves");
    hold(&mut world, Input::LEFT, 1);
    assert!(!survives(&mut world, 600));
}

#[test]
fn beating_the_snuffer_cannot_be_undone() {
    let level = room(&[EMPTY, EMPTY, EMPTY, ".P........K.........", FLOOR]);
    let mut world = World::new(&level);
    world.boss.as_mut().unwrap().hp = 0;
    assert!(!world.restart());
    world.boss.as_mut().unwrap().hp = 1;
    assert!(world.restart());
}

#[test]
fn the_dark_rises_and_swallows() {
    let mut level = room(&[EMPTY, EMPTY, ".P..................", FLOOR]);
    level.dark_speed = 60.0;
    let mut world = World::new(&level);
    let start = world.dark_y.unwrap();
    assert!(survives(&mut world, 300));
    assert_eq!(world.dark_y, Some(start), "waits for the first step");
    hold(&mut world, Input::RIGHT, 1);
    hold(&mut world, 0, 30);
    assert!(world.dark_y.unwrap() < start - 20.0 && world.deaths == 0);
    assert!(!survives(&mut world, 200));
}

/// Pixels gained by holding jump for this many ticks.
fn jump(ticks: usize) -> i32 {
    let level = room(&[
        EMPTY,
        EMPTY,
        EMPTY,
        EMPTY,
        EMPTY,
        ".P..................",
        FLOOR,
    ]);
    let mut world = World::new(&level);
    let start = world.player.body.rect.y;
    let mut top = start;
    for i in 0..90 {
        hold(&mut world, if i < ticks { Input::JUMP } else { 0 }, 1);
        top = top.min(world.player.body.rect.y);
    }
    start - top
}

#[test]
fn jumps_are_as_high_as_the_docs_say() {
    assert_eq!((jump(1), jump(90)), (23, 58));
}
