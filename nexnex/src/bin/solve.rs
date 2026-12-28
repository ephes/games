//! Finds a way through each level by itself, to prove it can be done.
//!
//!     cargo run --release --bin solve -- [LEVEL...] [--width N] [--check] [--trace]
//!
//! A beam search tries short moves of at least a tenth of a second, so the
//! runs it finds do not depend on frame-perfect timing. Results are written
//! to levels/runs and replayed by the tests. The route takes in every star
//! and lamp from left to right, or upwards in
//! a tall level. `levels/runs/NN.way` can give another order:
//! one `x,y` cell per line, a star is taken when the cell holds one.
//! `--trace` prints where the recorded run goes instead of searching.

use nexnex::{
    level::{Kind, Level, TILE, Tile, parse_project},
    replay,
    sim::{Event, Input, World},
};
use std::{
    collections::{HashMap, HashSet, VecDeque},
    process::ExitCode,
    sync::Mutex,
};

/// Ticks one move is held.
const HOLD: usize = 7;
const MOVES: &[u8] = &[
    0,
    Input::LEFT,
    Input::RIGHT,
    Input::JUMP,
    Input::LEFT | Input::JUMP,
    Input::RIGHT | Input::JUMP,
    Input::SWAP,
    Input::LEFT | Input::SWAP,
    Input::RIGHT | Input::SWAP,
    Input::UP | Input::SWAP,
    Input::DOWN | Input::SWAP,
    Input::UP | Input::RIGHT | Input::SWAP,
    Input::UP | Input::LEFT | Input::SWAP,
    Input::DOWN | Input::RIGHT | Input::SWAP,
    Input::DOWN | Input::LEFT | Input::SWAP,
];

/// One move of the search tree: the move before it and the keys held.
type Step = (usize, u8);
const ROOT: usize = usize::MAX;

/// A situation and the step that led to it.
#[derive(Clone)]
struct State<'a> {
    world: World<'a>,
    step: usize,
}

#[derive(Clone, Copy)]
enum Goal {
    /// Stand on a cell.
    Cell(i32, i32),
    /// Take the star in this cell and land safely.
    Star(usize, i32, i32),
    Win,
}

fn main() -> ExitCode {
    let mut only = Vec::new();
    let mut width = 900;
    let (mut check, mut trace) = (false, false);
    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--width" => width = args.next().and_then(|v| v.parse().ok()).unwrap_or(width),
            "--check" => check = true,
            "--trace" => trace = true,
            n => only.push(n.parse::<usize>().expect("a level number")),
        }
    }
    let json = std::fs::read_to_string("assets/nexnex.ldtk").expect("run this in nexnex/");
    let levels = parse_project(&json).expect("a sound project");
    if trace {
        for n in only {
            print_trace(
                &levels[n - 1],
                &std::fs::read_to_string(format!("levels/runs/{n:02}.run")).expect("a run"),
            );
        }
        return ExitCode::SUCCESS;
    }
    let failed = Mutex::new(Vec::new());
    std::thread::scope(|scope| {
        for (i, level) in levels.iter().enumerate() {
            let n = i + 1;
            if !only.is_empty() && !only.contains(&n) {
                continue;
            }
            let (failed, only) = (&failed, &only);
            scope.spawn(move || {
                let file = format!("levels/runs/{n:02}.run");
                if let Ok(text) = std::fs::read_to_string(&file)
                    && let Some(ticks) = replay::decode(&text).ok().and_then(|r| wins(level, &r))
                    && (check || only.is_empty())
                {
                    println!(
                        "{n:2} {:<16} run still works, {:.1} s",
                        level.id,
                        ticks as f32 / 60.0
                    );
                    return;
                }
                if check {
                    println!("{n:2} {:<16} NO RUN", level.id);
                    failed.lock().unwrap().push(n);
                    return;
                }
                let way = std::fs::read_to_string(format!("levels/runs/{n:02}.way")).ok();
                match solve(n, level, way.as_deref(), width) {
                    Some(run) => {
                        println!(
                            "{n:2} {:<16} solved, {:.1} s",
                            level.id,
                            run.len() as f32 / 60.0
                        );
                        std::fs::write(&file, replay::encode(&run) + "\n").expect("levels/runs");
                    }
                    None => failed.lock().unwrap().push(n),
                }
            });
        }
    });
    let failed = failed.into_inner().unwrap();
    if failed.is_empty() {
        ExitCode::SUCCESS
    } else {
        println!("no way found: {failed:?}");
        ExitCode::FAILURE
    }
}

fn print_trace(level: &Level, run: &str) {
    let mut world = World::new(level);
    for (i, input) in replay::decode(run).expect("a sound run").iter().enumerate() {
        world.step(*input);
        let (x, y) = world.player.body.rect.center();
        if i % 3 == 0 {
            println!("at {x} {y}");
        }
        for event in &world.events {
            if let Event::Swap { from, to, .. } = event {
                println!("swap {} {} {} {}", from.0, from.1, to.0, to.1);
            }
        }
    }
}

fn wins(level: &Level, run: &[Input]) -> Option<usize> {
    let mut world = World::new(level);
    for (i, input) in run.iter().enumerate() {
        world.step(*input);
        if world.won {
            // Only a run with every star and no accident proves the level.
            return (world.deaths == 0 && world.stars().iter().all(|s| *s)).then_some(i);
        }
    }
    None
}

fn goals(level: &Level, way: Option<&str>) -> Vec<Goal> {
    let cells = |kind: Kind| {
        level
            .spawns
            .iter()
            .filter(move |s| s.kind == kind)
            .map(|s| ((s.x + s.w / 2) / TILE, (s.y + s.h - 1) / TILE))
            .collect::<Vec<_>>()
    };
    // In the order the world numbers them.
    let stars: Vec<_> = World::new(level)
        .pickups
        .iter()
        .filter(|p| p.star)
        .map(|p| {
            (
                (p.rect.x + p.rect.w / 2) / TILE,
                (p.rect.y + p.rect.h - 1) / TILE,
            )
        })
        .collect();
    let stops = match way {
        Some(way) => way
            .lines()
            .filter_map(|l| l.split('#').next()?.split_once(','))
            .map(|(x, y)| (x.trim().parse().unwrap(), y.trim().parse().unwrap()))
            .collect(),
        None => {
            let mut stops = cells(Kind::Checkpoint);
            stops.extend(&stars);
            if level.h > level.w {
                stops.sort_by_key(|s| -s.1);
            } else {
                stops.sort();
            }
            stops
        }
    };
    let mut goals: Vec<_> = stops
        .into_iter()
        .map(|(x, y)| match stars.iter().position(|s| *s == (x, y)) {
            Some(i) => Goal::Star(i, x, y),
            None => Goal::Cell(x, y),
        })
        .collect();
    goals.push(Goal::Win);
    goals
}

/// Steps from every open cell to the target, ignoring gravity.
fn distances(level: &Level, target: (i32, i32)) -> Vec<f32> {
    let mut far = vec![f32::MAX; (level.w * level.h) as usize];
    let at = |x: i32, y: i32| (y * level.w + x) as usize;
    let mut open = VecDeque::from([target]);
    far[at(target.0, target.1)] = 0.0;
    while let Some((x, y)) = open.pop_front() {
        for (dx, dy) in [(1, 0), (-1, 0), (0, 1), (0, -1)] {
            let (nx, ny) = (x + dx, y + dy);
            if nx < 0 || ny < 0 || nx >= level.w || ny >= level.h || far[at(nx, ny)] < f32::MAX {
                continue;
            }
            // The link passes through glass, so glass is on the way.
            if level.tile(nx, ny) == Tile::Wall {
                continue;
            }
            far[at(nx, ny)] = far[at(x, y)] + 1.0;
            open.push_back((nx, ny));
        }
    }
    far
}

fn solve(n: usize, level: &Level, way: Option<&str>, width: usize) -> Option<Vec<Input>> {
    let mut steps: Vec<Step> = Vec::new();
    let mut states = vec![State {
        world: World::new(level),
        step: ROOT,
    }];
    for goal in goals(level, way) {
        let target = match goal {
            Goal::Cell(x, y) | Goal::Star(_, x, y) => (x, y),
            Goal::Win => level
                .spawns
                .iter()
                .find(|s| s.kind == Kind::Exit)
                .map_or((level.w / 2, level.h / 2), |s| {
                    ((s.x + s.w / 2) / TILE, (s.y + s.h - 1) / TILE)
                }),
        };
        let far = distances(level, target);
        let from = feet_cell(&states[0].world);
        states = search(states, &mut steps, level, goal, &far, width);
        if states.is_empty() {
            println!(
                "{n:2} {:<16} stuck between {from:?} and {target:?}",
                level.id
            );
            return None;
        }
    }
    let mut keys = Vec::new();
    let mut step = states[0].step;
    while step != ROOT {
        keys.push(steps[step].1);
        step = steps[step].0;
    }
    let mut run: Vec<_> = keys.iter().rev().flat_map(|k| [Input(*k); HOLD]).collect();
    // A few quiet ticks for the walk through the gate.
    run.extend([Input::default(); 10]);
    if wins(level, &run).is_none() {
        println!(
            "{n:2} {:<16} the way in levels/runs leaves out a star",
            level.id
        );
        return None;
    }
    Some(run)
}

fn feet_cell(world: &World) -> (i32, i32) {
    let r = world.player.body.rect;
    (
        (r.x + r.w / 2).div_euclid(TILE),
        (r.y + r.h - 1).div_euclid(TILE),
    )
}

fn reached(world: &World, goal: Goal) -> bool {
    match goal {
        Goal::Win => world.won,
        Goal::Star(i, ..) => world.player.on_ground && world.stars()[i],
        Goal::Cell(x, y) => {
            world.player.on_ground && feet_cell(world) == (x, y) && world.freeze == 0
        }
    }
}

/// What makes two situations count as the same.
fn signature(world: &World, bucket: usize) -> u64 {
    let r = world.player.body.rect;
    let mut h = 1469598103934665603u64;
    let mut add = |v: i32| h = (h ^ v as u32 as u64).wrapping_mul(1099511628211);
    add(r.x.div_euclid(5));
    add(r.y.div_euclid(5));
    add((world.player.body.vx / 60.0) as i32);
    add((world.player.body.vy / 70.0) as i32);
    for t in &world.things {
        if t.kind.stands() || t.spent {
            add(t.body.rect.x.div_euclid(12));
            add(t.body.rect.y.div_euclid(12));
            add(t.spent as i32 + 2 * t.gone as i32);
        }
    }
    for d in &world.doors {
        add(d.open.div_euclid(12));
    }
    add(world.broken.len() as i32);
    add(world.stars().iter().filter(|s| **s).count() as i32);
    if let Some(b) = &world.boss {
        add(b.hp as i32);
        add(b.body.rect.x.div_euclid(12));
    }
    add(bucket as i32);
    h
}

/// Goes on until the goal is met, and a little longer to collect different
/// ways of meeting it: the first one may have left a crate in a bad place.
fn search<'a>(
    mut beam: Vec<State<'a>>,
    steps: &mut Vec<Step>,
    level: &Level,
    goal: Goal,
    far: &[f32],
    width: usize,
) -> Vec<State<'a>> {
    let mut seen = HashSet::new();
    let mut met = Vec::new();
    let mut extra = 14;
    let boss = beam[0].world.boss.is_some();
    for depth in 0..if boss { 700 } else { 220usize } {
        let mut fresh: Vec<(f32, State)> = Vec::new();
        for state in &beam {
            // A press needs a release before it.
            let old = if state.step == ROOT {
                0
            } else {
                steps[state.step].1
            };
            for &key in MOVES {
                if key & old & Input::SWAP != 0 {
                    continue;
                }
                let mut world = state.world.clone();
                for _ in 0..HOLD {
                    world.step(Input(key));
                    if world.player.dying > 0 || world.won {
                        break;
                    }
                }
                // The boss fight needs its time to count.
                if world.player.dying > 0
                    || !seen.insert(signature(&world, if boss { depth / 6 } else { 0 }))
                {
                    continue;
                }
                let mut score = judge(&world, level, far);
                if let Goal::Star(star, ..) = goal
                    && world.stars()[star]
                {
                    // Taken: now only the landing counts.
                    score = -1000.0;
                }
                steps.push((state.step, key));
                let next = State {
                    world,
                    step: steps.len() - 1,
                };
                if reached(&next.world, goal) {
                    met.push(next.clone());
                    if next.world.won {
                        return met;
                    }
                }
                fresh.push((score, next));
            }
        }
        if !met.is_empty() {
            extra -= 1;
        }
        if fresh.is_empty() || extra == 0 {
            break;
        }
        fresh.sort_by(|a, b| a.0.total_cmp(&b.0));
        // Keep variety: only so many per spot.
        let mut crowd: HashMap<(i32, i32, usize), usize> = HashMap::new();
        beam = fresh
            .into_iter()
            .filter(|(_, s)| {
                let w = &s.world;
                let (x, y) = feet_cell(w);
                let state = w.doors.iter().filter(|d| d.open > 12).count() * 16
                    + w.broken.len() * 64
                    + w.things.iter().filter(|t| t.spent).count();
                let n = crowd.entry((x / 2, y / 2, state)).or_default();
                *n += 1;
                *n <= 14
            })
            .take(width)
            .map(|(_, s)| s)
            .collect();
    }
    met.truncate(width);
    met
}

/// Lower is better.
fn judge(world: &World, level: &Level, far: &[f32]) -> f32 {
    if let Some(boss) = &world.boss {
        // Be above the boss with a crate in reach, and stay alive.
        let me = world.player.body.rect.center();
        let it = boss.body.rect.center();
        return boss.hp as f32 * 1000.0
            + ((me.0 - it.0).abs() - 30.0).max(0.0) * 0.3
            + (me.1 - it.1 + 90.0).max(0.0) * 0.4;
    }
    let (x, y) = feet_cell(world);
    let (cx, cy) = (x.clamp(0, level.w - 1), y.clamp(0, level.h - 1));
    let d = far[(cy * level.w + cx) as usize];
    if d == f32::MAX { 1e6 } else { d }
}
