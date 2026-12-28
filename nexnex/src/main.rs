// No console window next to the game on Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod game;

#[cfg(target_arch = "wasm32")]
fn main() {
    game::run(game::Options::default());
}

#[cfg(not(target_arch = "wasm32"))]
fn main() {
    match options() {
        Ok(options) => game::run(options),
        Err(error) => {
            eprintln!("{error}\n\n{USAGE}");
            std::process::exit(2);
        }
    }
}

#[cfg(not(target_arch = "wasm32"))]
const USAGE: &str = "\
nexnex [--level N] [--replay FILE] [--screen NAME] [--shots FOLDER EVERY] [--frames N]

  --level N             start in level N
  --replay FILE         play a recorded run, see levels/runs
  --screen NAME         start on title, map or end
  --shots FOLDER EVERY  write every EVERY-th frame to FOLDER
  --frames N            stop after N frames

Progress is kept in the file named by NEXNEX_SAVE, if set.";

#[cfg(not(target_arch = "wasm32"))]
fn options() -> Result<game::Options, String> {
    let mut options = game::Options::default();
    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        let mut value = || args.next().ok_or(format!("{arg} needs a value"));
        match arg.as_str() {
            "--level" => options.level = Some(number(&value()?)?),
            "--frames" => options.frames = Some(number(&value()?)? as u32),
            "--screen" => {
                options.screen = Some(match value()?.as_str() {
                    "title" => game::Screen::Title,
                    "map" => game::Screen::Map,
                    "end" => game::Screen::End,
                    other => return Err(format!("unknown screen {other}")),
                })
            }
            "--replay" => {
                let file = value()?;
                let text = std::fs::read_to_string(&file).map_err(|e| format!("{file}: {e}"))?;
                options.replay = Some(nexnex::replay::decode(&text)?);
            }
            "--shots" => {
                let folder = std::path::PathBuf::from(value()?);
                let every = number(&value()?)? as u32;
                std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
                options.shots = Some((folder, every));
            }
            _ => return Err(format!("unknown option {arg}")),
        }
    }
    Ok(options)
}

#[cfg(not(target_arch = "wasm32"))]
fn number(text: &str) -> Result<usize, String> {
    text.parse()
        .ok()
        .filter(|n| *n > 0)
        .ok_or(format!("{text} is not a positive number"))
}
