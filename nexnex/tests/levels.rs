//! Every level can be finished, with every star, and the files belong together.

use nexnex::{
    level::{Kind, Level, parse_project},
    replay,
    sim::World,
};
use std::fs;

fn levels() -> Vec<Level> {
    parse_project(&fs::read_to_string("assets/nexnex.ldtk").unwrap()).unwrap()
}

#[test]
fn recorded_runs_win_with_all_stars() {
    let levels = levels();
    assert_eq!(levels.len(), 9);
    for (i, level) in levels.iter().enumerate() {
        let run = fs::read_to_string(format!("levels/runs/{:02}.run", i + 1)).unwrap();
        let mut world = World::new(level);
        for input in replay::decode(&run).unwrap() {
            world.step(input);
        }
        assert!(world.won, "{} is not finished by its run", level.id);
        assert_eq!(world.deaths, 0, "{}: the run dies", level.id);
        assert!(
            world.stars().iter().all(|s| *s),
            "{}: a star is missing",
            level.id
        );
    }
}

#[test]
fn levels_are_complete() {
    let levels = levels();
    for level in &levels {
        let boss = level.count(|k| *k == Kind::Boss) > 0;
        assert_eq!(
            level.count(|k| *k == Kind::Star),
            if boss { 0 } else { 3 },
            "{}",
            level.id
        );
        assert!(!level.name_de.is_empty() && !level.name_en.is_empty());
        for spawn in &level.spawns {
            if let Kind::Door { link } = spawn.kind {
                let plate = Kind::Plate { link };
                assert!(
                    level.count(|k| *k == plate) > 0,
                    "{}: door {link} has no plate",
                    level.id
                );
            }
        }
    }
    let mut ids: Vec<_> = levels.iter().map(|l| &l.id).collect();
    ids.sort();
    ids.dedup();
    assert_eq!(
        ids.len(),
        levels.len(),
        "saves are filed under the level id"
    );
}
