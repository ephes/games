//! Progress and settings, kept in a JSON file or in the browser's storage.

use bevy::prelude::*;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Serialize, Deserialize, Clone, Copy, Default, Debug, PartialEq)]
#[serde(default)]
pub struct Best {
    pub done: bool,
    /// Best time in ticks.
    pub ticks: u32,
    pub glimmers: usize,
    /// One bit per star.
    pub stars: u32,
}

#[derive(Resource, Serialize, Deserialize, Clone, Debug)]
#[serde(default)]
pub struct Save {
    /// By level id, so reordering levels keeps progress.
    pub levels: BTreeMap<String, Best>,
    pub german: bool,
    /// 0 to 10.
    pub music: u8,
    pub sound: u8,
    pub deaths: u32,
    /// Deaths since the last time this was stored.
    #[serde(skip)]
    fresh_deaths: u32,
}

impl Default for Save {
    fn default() -> Self {
        Self {
            levels: BTreeMap::new(),
            german: speaks_german(),
            music: 6,
            sound: 8,
            deaths: 0,
            fresh_deaths: 0,
        }
    }
}

impl Save {
    pub fn load() -> Self {
        Self::stored().unwrap_or_default()
    }

    fn stored() -> Option<Self> {
        let text = read()?;
        match serde_json::from_str(&text) {
            Ok(save) => Some(save),
            Err(error) => {
                warn!("Saved progress could not be read, putting it aside: {error}");
                keep_aside();
                None
            }
        }
    }

    pub fn died(&mut self) {
        self.deaths += 1;
        self.fresh_deaths += 1;
    }

    /// Takes over what another window has stored in the meantime.
    fn merge(&mut self, stored: &Save) {
        for (id, best) in &stored.levels {
            if best.done {
                self.record(id, *best);
            }
        }
        self.deaths = stored.deaths + self.fresh_deaths;
    }

    /// Stores progress. Settings stay as they were stored last, maybe by
    /// another window.
    pub fn store(&mut self) {
        self.put(false);
    }

    pub fn store_settings(&mut self) {
        self.put(true);
    }

    fn put(&mut self, settings: bool) {
        let mut out = None;
        if let Some(stored) = Self::stored() {
            self.merge(&stored);
            if !settings {
                out = Some(Self {
                    german: stored.german,
                    music: stored.music,
                    sound: stored.sound,
                    ..self.clone()
                });
            }
        }
        self.fresh_deaths = 0;
        match serde_json::to_string_pretty(out.as_ref().unwrap_or(self)) {
            Ok(text) => write(&text),
            Err(error) => warn!("Progress could not be saved: {error}"),
        }
    }

    pub fn best(&self, id: &str) -> Best {
        self.levels.get(id).copied().unwrap_or_default()
    }

    /// Keeps the best of each value over all runs.
    pub fn record(&mut self, id: &str, run: Best) {
        let best = self.levels.entry(id.to_owned()).or_default();
        best.ticks = if best.done {
            best.ticks.min(run.ticks)
        } else {
            run.ticks
        };
        best.done = true;
        best.glimmers = best.glimmers.max(run.glimmers);
        best.stars |= run.stars;
    }

    pub fn text<'a>(&self, de: &'a str, en: &'a str) -> &'a str {
        if self.german { de } else { en }
    }
}

#[cfg(not(target_arch = "wasm32"))]
mod store {
    use bevy::log::warn;
    use std::{
        io::ErrorKind,
        path::{Path, PathBuf},
    };

    fn path() -> Option<PathBuf> {
        if let Some(path) = std::env::var_os("NEXNEX_SAVE") {
            return Some(path.into());
        }
        let var = |name: &str| std::env::var_os(name).map(PathBuf::from);
        let dir = if cfg!(target_os = "macos") {
            var("HOME")?.join("Library/Application Support")
        } else if cfg!(windows) {
            var("APPDATA")?
        } else {
            var("XDG_DATA_HOME").or_else(|| Some(var("HOME")?.join(".local/share")))?
        };
        Some(dir.join("nexnex").join("save.json"))
    }

    pub fn read() -> Option<String> {
        read_from(&path()?)
    }

    pub(super) fn read_from(path: &Path) -> Option<String> {
        match std::fs::read_to_string(path) {
            Ok(text) => Some(text),
            Err(error) if error.kind() == ErrorKind::NotFound => None,
            Err(error) => {
                warn!("{} could not be read: {error}", path.display());
                None
            }
        }
    }

    pub fn write(text: &str) {
        if let Some(path) = path() {
            write_to(&path, text);
        }
    }

    pub(super) fn write_to(path: &Path, text: &str) {
        // It may be damaged or only locked for now: never write over it.
        if path.is_file() && std::fs::read_to_string(path).is_err() {
            rename_broken(path);
        }
        // Write next to the old file first, so a crash never loses it.
        let fresh = path.with_extension("new");
        let result = path
            .parent()
            .map_or(Ok(()), std::fs::create_dir_all)
            .and_then(|()| std::fs::write(&fresh, text))
            .and_then(|()| std::fs::rename(&fresh, path));
        if let Err(error) = result {
            warn!("Progress could not be saved to {}: {error}", path.display());
        }
    }

    pub fn keep_aside() {
        if let Some(path) = path() {
            rename_broken(&path);
        }
    }

    /// A file that cannot be read is not lost when the next one is written,
    /// and neither are those put aside before.
    fn rename_broken(path: &Path) {
        let free = (1..)
            .map(|n| path.with_extension(format!("broken-{n}")))
            .find(|p| !p.exists());
        if let Some(Err(error)) = free.map(|p| std::fs::rename(path, p)) {
            warn!("{} could not be put aside: {error}", path.display());
        }
    }

    pub fn speaks_german() -> bool {
        let lang = ["LC_ALL", "LC_MESSAGES", "LANG"]
            .iter()
            .find_map(|v| std::env::var(v).ok().filter(|v| !v.is_empty()));
        // Programs started from the desktop often have no language set.
        lang.is_none_or(|l| l.starts_with("de"))
    }
}

#[cfg(target_arch = "wasm32")]
mod store {
    const KEY: &str = "nexnex-save";

    fn storage() -> Option<web_sys::Storage> {
        web_sys::window()?.local_storage().ok()?
    }

    pub fn read() -> Option<String> {
        storage()?.get_item(KEY).ok()?
    }

    pub fn write(text: &str) {
        if let Some(storage) = storage() {
            let _ = storage.set_item(KEY, text);
        }
    }

    /// Progress that cannot be read is not lost when it is written again.
    pub fn keep_aside() {
        let Some(storage) = storage() else { return };
        let taken = |key: &String| matches!(storage.get_item(key), Ok(Some(_)));
        let free = (1..)
            .map(|n| format!("{KEY}-broken-{n}"))
            .find(|k| !taken(k));
        if let (Some(key), Ok(Some(text))) = (free, storage.get_item(KEY))
            && storage.set_item(&key, &text).is_ok()
        {
            let _ = storage.remove_item(KEY);
        }
    }

    pub fn speaks_german() -> bool {
        web_sys::window()
            .and_then(|w| w.navigator().language())
            .is_none_or(|l| l.starts_with("de"))
    }
}

use store::{keep_aside, read, speaks_german, write};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_the_best_of_every_run() {
        let mut save = Save::default();
        let run = |ticks, glimmers, stars| Best {
            done: true,
            ticks,
            glimmers,
            stars,
        };
        save.record("a", run(500, 3, 0b001));
        save.record("a", run(700, 9, 0b100));
        assert_eq!(save.best("a"), run(500, 9, 0b101));
        assert_eq!(save.best("b"), Best::default());
    }

    #[test]
    fn keeps_what_another_window_stored() {
        let best = |stars| Best {
            done: true,
            ticks: 100,
            glimmers: 1,
            stars,
        };
        let mut other = Save::default();
        other.record("a", best(0b1));
        other.deaths = 5;
        let mut save = Save::default();
        save.record("a", best(0b10));
        save.record("b", best(0));
        save.died();
        save.merge(&other);
        assert_eq!(save.best("a").stars, 0b11);
        assert!(save.best("b").done);
        assert_eq!(save.deaths, 6);
    }

    #[test]
    fn reads_older_files() {
        let save: Save = serde_json::from_str(r#"{"levels":{"a":{"done":true}}}"#).unwrap();
        assert!(save.best("a").done);
        assert_eq!(save.sound, 8);
    }

    #[test]
    fn puts_unreadable_files_aside() {
        let dir = std::env::temp_dir().join(format!("nexnex-save-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("save.json");
        assert_eq!(store::read_from(&path), None);
        for (n, bytes) in [(1, b"\xff\xfe one"), (2, b"\xff\xfe two")] {
            std::fs::write(&path, bytes).unwrap();
            assert_eq!(store::read_from(&path), None);
            store::write_to(&path, "{}");
            assert_eq!(store::read_from(&path).as_deref(), Some("{}"));
            let kept = std::fs::read(dir.join(format!("save.broken-{n}"))).unwrap();
            assert_eq!(kept, bytes);
        }
        // A folder named by mistake stays where it is.
        assert_eq!(store::read_from(&dir), None);
        store::write_to(&dir, "{}");
        assert!(dir.is_dir() && path.is_file());
        std::fs::remove_dir_all(&dir).unwrap();
        let _ = std::fs::remove_file(dir.with_extension("new"));
    }
}
