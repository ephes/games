//! Menus and the display during play.
//!
//! Every frame the wanted page is described as plain data. Only when that
//! description changes are the UI nodes built again.

use super::{
    Options, Screen,
    audio::Beep,
    fx::Fx,
    painter::{BOLD, MEDIUM, Painter, Tex},
    play::{Happened, Levels, Pad, Session},
    save::Save,
    view::View,
};
use bevy::{prelude::*, text::FontSize};
use nexnex::{
    level::Kind,
    sim::{Event, TICKS},
};

#[derive(Clone, Copy, PartialEq, Debug)]
enum Entry {
    Play,
    Map,
    Level(usize),
    Resume,
    Retry,
    Again,
    Next,
    Title,
    Music,
    Sound,
    Language,
    #[cfg_attr(target_arch = "wasm32", allow(dead_code))]
    Quit,
}

#[derive(Resource, Default)]
pub struct Menu {
    cursor: usize,
    page: Option<Page>,
    /// Screen and pause state the cursor belongs to.
    place: Option<(Screen, bool)>,
}

#[derive(Clone, PartialEq, Debug)]
enum Line {
    Logo,
    Title(String),
    Text(String),
    Small(String),
    Gap,
    /// Label, whether chosen, whether available.
    Item(String, bool, bool),
    Level(LevelRow),
    /// Glimmers found and there, then the stars.
    Loot(usize, usize, Vec<bool>),
}

#[derive(Clone, PartialEq, Debug)]
struct LevelRow {
    name: String,
    chosen: bool,
    open: bool,
    done: bool,
    glimmers: (usize, usize),
    stars: Vec<bool>,
    time: String,
}

#[derive(Clone, PartialEq, Debug, Default)]
struct Page {
    lines: Vec<Line>,
    /// How much of the level behind is covered.
    shade: f32,
    wide: bool,
    footer: String,
    hud: Option<(usize, usize, Vec<bool>)>,
    card: Option<(String, String)>,
}

fn clock(ticks: u32, save: &Save) -> String {
    let s = ticks / TICKS;
    let point = save.text(",", ".");
    format!(
        "{}:{:02}{point}{}",
        s / 60,
        s % 60,
        ticks % TICKS * 10 / TICKS
    )
}

fn unlocked(levels: &Levels, save: &Save, index: usize) -> bool {
    index == 0 || save.best(&levels.0[index - 1].id).done || save.best(&levels.0[index].id).done
}

/// The first open level that is not finished yet.
fn current(levels: &Levels, save: &Save) -> usize {
    (0..levels.0.len())
        .find(|i| !save.best(&levels.0[*i].id).done)
        .unwrap_or(0)
}

/// Leaves the loading screen once all pictures are there.
pub fn start(
    mut commands: Commands,
    painter: Res<Painter>,
    levels: Res<Levels>,
    options: Res<Options>,
    mut next: ResMut<NextState<Screen>>,
) {
    if !painter.ready() {
        return;
    }
    if let Some(level) = options.level.or(options.replay.as_ref().map(|_| 1)) {
        let mut session = Session::new(&levels, (level - 1).min(levels.0.len() - 1));
        session.replay = options.replay.clone().map(|run| (run, 0));
        commands.insert_resource(session);
        next.set(Screen::Play);
    } else {
        commands.insert_resource(Session::demo(&levels));
        next.set(options.screen.unwrap_or(Screen::Title));
    }
}

/// Says so when a file is missing, instead of loading forever. The font for
/// this is part of the program.
pub fn trouble(
    mut commands: Commands,
    painter: Res<Painter>,
    save: Res<Save>,
    mut fonts: ResMut<Assets<Font>>,
    mut told: Local<bool>,
) {
    let Some(file) = &painter.missing else {
        return;
    };
    if std::mem::replace(&mut *told, true) {
        return;
    }
    let what = save.text(
        "NexNex kann nicht starten.\nDiese Datei fehlt oder ist kaputt:",
        "NexNex cannot start.\nThis file is missing or broken:",
    );
    let help = match (cfg!(target_arch = "wasm32"), save.german) {
        (true, true) => "Lade die Seite neu.",
        (true, false) => "Please load the page again.",
        (false, true) => "Der Ordner assets muss neben dem Programm liegen.",
        (false, false) => "The assets folder has to be next to the program.",
    };
    let font =
        Font::from_bytes(include_bytes!("../../assets/fonts/PixelifySans-Medium.ttf").into());
    commands.spawn((
        Node {
            width: Val::Percent(100.0),
            height: Val::Percent(100.0),
            align_items: AlignItems::Center,
            justify_content: JustifyContent::Center,
            ..default()
        },
        BackgroundColor(Color::srgb(0.02, 0.02, 0.07)),
        children![(
            Text::new(format!("{what}\n\n{file}\n\n{help}")),
            TextFont {
                font: fonts.add(font).into(),
                font_size: FontSize::VMin(4.0),
                ..default()
            },
            TextColor(TEXT),
            TextLayout::justify(Justify::Center),
        )],
    ));
}

/// Back to the last lamp. Whoever interferes with a recorded run takes over.
fn give_up(session: &mut Session, view: &mut View, happened: &mut Happened) {
    session.replay = None;
    if session.sim.restart() {
        happened.0.push(Event::Respawn);
        view.cut();
    }
}

fn entries(screen: Screen, paused: bool, levels: &Levels) -> Vec<Entry> {
    match screen {
        Screen::Title => {
            let mut list = vec![
                Entry::Play,
                Entry::Map,
                Entry::Music,
                Entry::Sound,
                Entry::Language,
            ];
            if cfg!(not(target_arch = "wasm32")) {
                list.push(Entry::Quit);
            }
            list
        }
        Screen::Map => (0..levels.0.len()).map(Entry::Level).collect(),
        Screen::Play if paused => vec![
            Entry::Resume,
            Entry::Retry,
            Entry::Again,
            Entry::Map,
            Entry::Music,
            Entry::Sound,
        ],
        Screen::Done => vec![Entry::Next, Entry::Again, Entry::Map],
        Screen::End => vec![Entry::Title],
        _ => Vec::new(),
    }
}

pub fn navigate(
    mut commands: Commands,
    mut pad: ResMut<Pad>,
    levels: Res<Levels>,
    screen: Res<State<Screen>>,
    mut next: ResMut<NextState<Screen>>,
    mut session: Option<ResMut<Session>>,
    mut menu: ResMut<Menu>,
    mut save: ResMut<Save>,
    mut fx: ResMut<Fx>,
    mut view: ResMut<View>,
    mut happened: ResMut<Happened>,
    mut beep: MessageWriter<Beep>,
    mut exit: MessageWriter<AppExit>,
) {
    let screen = *screen.get();
    if screen == Screen::Play
        && let Some(session) = &mut session
    {
        if pad.pause {
            session.paused = !session.paused;
            beep.write(Beep("pick"));
            return;
        }
        if pad.restart && !session.paused {
            give_up(session, &mut view, &mut happened);
            return;
        }
    }
    let paused = session.as_ref().is_some_and(|s| s.paused);
    let list = entries(screen, paused, &levels);
    if menu.place != Some((screen, paused)) {
        menu.place = Some((screen, paused));
        menu.cursor = if screen == Screen::Map {
            current(&levels, &save)
        } else {
            0
        };
        // The key that opened this page must not choose something on it.
        return;
    }
    if list.is_empty() {
        return;
    }
    let step = pad.down as i32 - pad.up as i32;
    if step != 0 {
        menu.cursor = (menu.cursor as i32 + step).rem_euclid(list.len() as i32) as usize;
        beep.write(Beep("move"));
    }
    menu.cursor = menu.cursor.min(list.len() - 1);
    let mut chosen = list[menu.cursor];
    let turn = pad.right as i32 - pad.left as i32;
    if turn != 0 {
        let value = match chosen {
            Entry::Music => Some(&mut save.music),
            Entry::Sound => Some(&mut save.sound),
            _ => None,
        };
        if let Some(value) = value {
            *value = (*value as i32 + turn).clamp(0, 10) as u8;
            beep.write(Beep("pick"));
            save.store_settings();
        } else if chosen == Entry::Language {
            save.german = !save.german;
            beep.write(Beep("pick"));
            save.store_settings();
        }
        return;
    }
    if pad.back && screen == Screen::Map {
        chosen = Entry::Title;
    } else if !pad.confirm {
        return;
    }
    let mut open = |commands: &mut Commands, index: usize| {
        commands.insert_resource(Session::new(&levels, index));
        fx.reset();
        view.cut();
        next.set(Screen::Play);
    };
    match chosen {
        Entry::Play => open(&mut commands, current(&levels, &save)),
        Entry::Level(i) => {
            if !unlocked(&levels, &save, i) {
                beep.write(Beep("fail"));
                return;
            }
            open(&mut commands, i);
        }
        Entry::Resume | Entry::Retry => {
            if let Some(session) = &mut session {
                session.paused = false;
                if chosen == Entry::Retry {
                    give_up(session, &mut view, &mut happened);
                }
            }
        }
        Entry::Again => {
            if let Some(session) = &session {
                open(&mut commands, session.index);
            }
        }
        Entry::Next => {
            let index = session.as_ref().map_or(0, |s| s.index + 1);
            if index < levels.0.len() {
                open(&mut commands, index);
            } else {
                next.set(Screen::End);
            }
        }
        Entry::Map | Entry::Title => {
            if session.as_ref().is_none_or(|s| !s.demo) {
                commands.insert_resource(Session::demo(&levels));
                fx.reset();
                view.cut();
            }
            next.set(if chosen == Entry::Map {
                Screen::Map
            } else {
                Screen::Title
            });
        }
        Entry::Music | Entry::Sound => {
            let value = if chosen == Entry::Music {
                &mut save.music
            } else {
                &mut save.sound
            };
            *value = if *value >= 10 { 0 } else { *value + 1 };
            save.store_settings();
        }
        Entry::Language => {
            save.german = !save.german;
            save.store_settings();
        }
        Entry::Quit => {
            exit.write(AppExit::Success);
        }
    }
    pad.mute();
    beep.write(Beep("pick"));
}

fn label(entry: Entry, save: &Save, last: bool) -> String {
    let bar = |v: u8| format!("‹ {v} ›");
    match entry {
        Entry::Play if save.levels.is_empty() => save.text("Spielen", "Play").into(),
        Entry::Play => save.text("Weiterspielen", "Continue").into(),
        Entry::Map => save.text("Levelauswahl", "Choose a level").into(),
        Entry::Resume => save.text("Weiter", "Resume").into(),
        Entry::Retry => save
            .text("Zurück zur letzten Lampe", "Back to the last lamp")
            .into(),
        Entry::Again => save.text("Level neu beginnen", "Restart the level").into(),
        Entry::Next if last => save.text("Und dann ...", "And then ...").into(),
        Entry::Next => save.text("Nächstes Level", "Next level").into(),
        Entry::Title => save.text("Zum Anfang", "Back to the title").into(),
        Entry::Music => format!("{} {}", save.text("Musik", "Music"), bar(save.music)),
        Entry::Sound => format!("{} {}", save.text("Töne", "Sounds"), bar(save.sound)),
        Entry::Language => save
            .text("Sprache ‹ Deutsch ›", "Language ‹ English ›")
            .into(),
        Entry::Quit => save.text("Beenden", "Quit").into(),
        Entry::Level(_) => String::new(),
    }
}

fn describe(
    screen: Screen,
    menu: &Menu,
    session: Option<&Session>,
    levels: &Levels,
    save: &Save,
) -> Page {
    let mut page = Page::default();
    let paused = session.is_some_and(|s| s.paused);
    let last = session.is_some_and(|s| s.index + 1 >= levels.0.len());
    let list = entries(screen, paused, levels);
    let items = || {
        list.iter()
            .enumerate()
            .map(|(i, e)| Line::Item(label(*e, save, last), i == menu.cursor, true))
            .collect::<Vec<_>>()
    };
    let keys = save.text(
        "Auswahl: Pfeiltasten   Bestätigen: Enter",
        "Choose: arrow keys   Confirm: Enter",
    );
    match screen {
        Screen::Loading => {}
        Screen::Title => {
            page.shade = 0.5;
            page.lines = vec![
                Line::Logo,
                Line::Text(
                    save.text(
                        "Tausch den Platz mit dem Licht",
                        "Trade places with the light",
                    )
                    .into(),
                ),
                Line::Gap,
            ];
            page.lines.extend(items());
            page.footer = keys.into();
        }
        Screen::Map => {
            page.shade = 0.72;
            page.wide = true;
            page.lines = vec![Line::Title(
                save.text("Levelauswahl", "Choose a level").into(),
            )];
            for (i, level) in levels.0.iter().enumerate() {
                let best = save.best(&level.id);
                let stars = level.count(|k| *k == Kind::Star);
                page.lines.push(Line::Level(LevelRow {
                    name: format!("{}  {}", i + 1, save.text(&level.name_de, &level.name_en)),
                    chosen: i == menu.cursor,
                    open: unlocked(levels, save, i),
                    done: best.done,
                    glimmers: (best.glimmers, level.count(|k| *k == Kind::Glimmer)),
                    stars: (0..stars).map(|s| best.stars >> s & 1 == 1).collect(),
                    time: if best.done {
                        clock(best.ticks, save)
                    } else {
                        String::new()
                    },
                }));
            }
            page.footer = format!("{keys}   {}", save.text("Zurück: Esc", "Back: Esc"));
        }
        Screen::Play => {
            let Some(s) = session else { return page };
            let (found, all) = s.sim.glimmers();
            if all > 0 {
                page.hud = Some((found, all, s.sim.stars()));
            }
            let level = s.sim.level;
            if s.ticks < 150 && s.sim.deaths == 0 && !paused {
                page.card = Some((
                    format!("Level {}", s.index + 1),
                    save.text(&level.name_de, &level.name_en).into(),
                ));
            }
            if paused {
                page.shade = 0.65;
                page.lines = vec![Line::Title(save.text("Pause", "Paused").into()), Line::Gap];
                page.lines.extend(items());
                page.footer = save
                    .text(
                        "Laufen: Pfeile oder A D   Springen: Leertaste   Tauschen: X   Letzte Lampe: R",
                        "Run: arrows or A D   Jump: Space   Trade places: X   Last lamp: R",
                    )
                    .into();
            }
        }
        Screen::Done => {
            let Some(s) = session else { return page };
            let level = s.sim.level;
            let (found, all) = s.sim.glimmers();
            page.shade = 0.6;
            page.lines = vec![
                Line::Title(save.text(&level.name_de, &level.name_en).into()),
                Line::Text(format!(
                    "{} {}",
                    save.text("Zeit", "Time"),
                    clock(s.ticks, save)
                )),
            ];
            if all > 0 {
                page.lines.insert(1, Line::Loot(found, all, s.sim.stars()));
            }
            let best = save.best(&level.id);
            if best.done && best.ticks < s.ticks {
                page.lines.push(Line::Small(format!(
                    "{} {}",
                    save.text("Bestzeit", "Best"),
                    clock(best.ticks, save)
                )));
            }
            page.lines.push(Line::Gap);
            page.lines.extend(items());
            page.footer = keys.into();
        }
        Screen::End => {
            page.shade = 0.7;
            let stars: usize = levels
                .0
                .iter()
                .map(|l| save.best(&l.id).stars.count_ones() as usize)
                .sum();
            let there: usize = levels.0.iter().map(|l| l.count(|k| *k == Kind::Star)).sum();
            let time: u32 = levels.0.iter().map(|l| save.best(&l.id).ticks).sum();
            page.lines = vec![
                Line::Title(save.text("Das große Licht brennt wieder", "The great light burns again").into()),
                Line::Gap,
                Line::Text(
                    save.text(
                        "Der Löscher ist fort, und aus tausend\nkleinen Lichtern ist wieder eines geworden.\nNex rollt sich darunter zusammen und schläft.",
                        "The Snuffer is gone, and a thousand\nlittle lights have become one again.\nNex curls up beneath it and falls asleep.",
                    )
                    .into(),
                ),
                Line::Gap,
                Line::Text(format!(
                    "{} {stars}/{there}     {} {}     {} {}",
                    save.text("Sterne", "Stars"),
                    save.text("Zeit", "Time"),
                    clock(time, save),
                    save.text("Versuche", "Attempts"),
                    save.deaths + 1,
                )),
                Line::Small(
                    save.text(
                        if stars < there { "Da leuchten noch Sterne ..." } else { "Alle Sterne gefunden. Danke fürs Spielen!" },
                        if stars < there { "Some stars are still out there ..." } else { "You found every star. Thank you for playing!" },
                    )
                    .into(),
                ),
                Line::Gap,
            ];
            page.lines.extend(items());
        }
    }
    page
}

#[derive(Component)]
pub struct UiRoot;

const TEXT: Color = Color::srgb(0.88, 0.91, 1.0);
const FAINT: Color = Color::srgb(0.55, 0.6, 0.78);
const LIT: Color = Color::srgb(0.47, 1.0, 0.91);
const GOLD: Color = Color::srgb(1.0, 0.86, 0.5);

struct Kit<'a> {
    bold: Handle<Font>,
    medium: Handle<Font>,
    painter: &'a Painter,
}

impl Kit<'_> {
    fn text(&self, text: &str, size: f32, bold: bool, color: Color) -> impl Bundle {
        (
            Text::new(text),
            TextFont {
                font: if bold { &self.bold } else { &self.medium }.clone().into(),
                font_size: FontSize::VMin(size),
                ..default()
            },
            TextColor(color),
            TextLayout::justify(Justify::Center),
            TextShadow {
                offset: Vec2::splat(2.0),
                color: Color::srgba(0.0, 0.0, 0.05, 0.8),
            },
        )
    }

    fn icon(&self, star: bool, on: bool, size: f32) -> impl Bundle {
        let tex = if star { Tex::Star } else { Tex::Glimmer };
        let s = self.painter.size(tex);
        let frame = if star { 0.0 } else { 2.0 };
        (
            ImageNode {
                image: self.painter.handle(tex),
                rect: Some(Rect::new(frame * s.x, 0.0, (frame + 1.0) * s.x, s.y)),
                color: if on {
                    Color::WHITE
                } else {
                    Color::srgba(0.25, 0.28, 0.5, 0.7)
                },
                ..default()
            },
            Node {
                width: Val::VMin(size),
                height: Val::VMin(size),
                ..default()
            },
        )
    }

    fn loot(
        &self,
        row: &mut ChildSpawnerCommands,
        found: usize,
        all: usize,
        stars: &[bool],
        size: f32,
    ) {
        row.spawn(self.icon(false, true, size * 1.25));
        row.spawn(self.text(&format!("{found}/{all}"), size, false, GOLD));
        for on in stars {
            row.spawn(self.icon(true, *on, size * 1.5));
        }
    }
}

pub fn refresh(
    mut commands: Commands,
    screen: Res<State<Screen>>,
    session: Option<Res<Session>>,
    levels: Res<Levels>,
    save: Res<Save>,
    painter: Res<Painter>,
    assets: Res<AssetServer>,
    mut menu: ResMut<Menu>,
    old: Query<Entity, With<UiRoot>>,
) {
    if !painter.ready() {
        return;
    }
    let page = describe(*screen.get(), &menu, session.as_deref(), &levels, &save);
    if menu.page.as_ref() == Some(&page) {
        return;
    }
    for entity in &old {
        commands.entity(entity).despawn();
    }
    let kit = Kit {
        bold: assets.load(BOLD),
        medium: assets.load(MEDIUM),
        painter: &painter,
    };
    let row = |gap: f32| Node {
        align_items: AlignItems::Center,
        justify_content: JustifyContent::Center,
        column_gap: Val::VMin(gap),
        ..default()
    };
    commands
        .spawn((
            UiRoot,
            Node {
                width: Val::Percent(100.0),
                height: Val::Percent(100.0),
                flex_direction: FlexDirection::Column,
                align_items: AlignItems::Center,
                justify_content: JustifyContent::Center,
                row_gap: Val::VMin(if page.wide { 0.7 } else { 1.1 }),
                ..default()
            },
            BackgroundColor(Color::srgba(0.02, 0.02, 0.07, page.shade)),
        ))
        .with_children(|root| {
            for line in &page.lines {
                match line {
                    Line::Logo => {
                        root.spawn(row(0.0)).with_children(|r| {
                            r.spawn(kit.text("Nex", 21.0, true, Color::WHITE));
                            r.spawn(kit.text("Nex", 21.0, true, LIT));
                        });
                    }
                    Line::Title(t) => {
                        root.spawn(kit.text(t, 7.5, true, Color::WHITE));
                    }
                    Line::Text(t) => {
                        root.spawn(kit.text(t, 4.0, false, TEXT));
                    }
                    Line::Small(t) => {
                        root.spawn(kit.text(t, 3.4, false, GOLD));
                    }
                    Line::Gap => {
                        root.spawn(Node {
                            height: Val::VMin(3.0),
                            ..default()
                        });
                    }
                    Line::Item(t, chosen, open) => {
                        let color = if *chosen {
                            LIT
                        } else if *open {
                            TEXT
                        } else {
                            FAINT
                        };
                        let t = if *chosen {
                            format!("» {t} «")
                        } else {
                            t.clone()
                        };
                        root.spawn(kit.text(&t, 4.6, false, color));
                    }
                    Line::Loot(found, all, stars) => {
                        root.spawn(row(1.4))
                            .with_children(|r| kit.loot(r, *found, *all, stars, 5.0));
                    }
                    Line::Level(l) => {
                        root.spawn((
                            Node {
                                width: Val::VMin(118.0),
                                height: Val::VMin(7.2),
                                align_items: AlignItems::Center,
                                padding: UiRect::horizontal(Val::VMin(2.0)),
                                ..default()
                            },
                            BackgroundColor(if l.chosen {
                                Color::srgba(0.2, 0.45, 0.5, 0.45)
                            } else {
                                Color::srgba(0.1, 0.12, 0.25, 0.45)
                            }),
                        ))
                        .with_children(|r| {
                            let color = if l.chosen {
                                LIT
                            } else if l.open {
                                TEXT
                            } else {
                                FAINT
                            };
                            let name = if l.open { l.name.as_str() } else { "..." };
                            r.spawn(Node {
                                width: Val::VMin(58.0),
                                ..default()
                            })
                            .with_child(kit.text(name, 4.0, false, color));
                            if l.open {
                                r.spawn(Node {
                                    width: Val::VMin(38.0),
                                    align_items: AlignItems::Center,
                                    column_gap: Val::VMin(1.0),
                                    ..default()
                                })
                                .with_children(|r| {
                                    kit.loot(r, l.glimmers.0, l.glimmers.1, &l.stars, 3.4)
                                });
                                r.spawn(kit.text(
                                    &l.time,
                                    3.4,
                                    false,
                                    if l.done { TEXT } else { FAINT },
                                ));
                            }
                        });
                    }
                }
            }
            if !page.footer.is_empty() {
                root.spawn(Node {
                    position_type: PositionType::Absolute,
                    bottom: Val::VMin(2.5),
                    ..default()
                })
                .with_child(kit.text(&page.footer, 2.9, false, FAINT));
            }
            if let Some((found, all, stars)) = &page.hud {
                root.spawn(Node {
                    position_type: PositionType::Absolute,
                    top: Val::VMin(2.0),
                    left: Val::VMin(2.5),
                    ..row(1.0)
                })
                .with_children(|r| kit.loot(r, *found, *all, stars, 3.8));
            }
            if let Some((small, big)) = &page.card {
                root.spawn(Node {
                    position_type: PositionType::Absolute,
                    bottom: Val::Percent(7.0),
                    flex_direction: FlexDirection::Column,
                    ..row(0.0)
                })
                .with_children(|r| {
                    r.spawn(kit.text(small, 3.6, false, LIT));
                    r.spawn(kit.text(big, 8.0, true, Color::WHITE));
                });
            }
        });
    menu.page = Some(page);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn times_follow_the_language() {
        let mut save = Save::default();
        save.german = true;
        assert_eq!(clock(60 * 65 + 30, &save), "1:05,5");
        save.german = false;
        assert_eq!(clock(60 * 65 + 30, &save), "1:05.5");
    }

    #[test]
    fn going_back_to_the_lamp_is_heard() {
        let levels = Levels::load();
        let mut session = Session::new(&levels, 0);
        let mut happened = Happened::default();
        give_up(&mut session, &mut View::default(), &mut happened);
        assert_eq!(happened.0, [Event::Respawn]);
    }
}
