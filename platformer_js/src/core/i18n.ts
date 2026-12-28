export type Lang = 'de' | 'en';

const TEXT = {
  tagline: {
    de: 'Wirf deine Flamme. Dann spring ihr nach.',
    en: 'Throw your flame. Then leap after it.'
  },
  play: { de: 'Spielen', en: 'Play' },
  resume: { de: 'Weiterspielen', en: 'Continue' },
  stages: { de: 'Stationen', en: 'Stages' },
  settings: { de: 'Einstellungen', en: 'Settings' },
  back: { de: 'Zurück', en: 'Back' },
  pause: { de: 'Pause', en: 'Paused' },
  goOn: { de: 'Weiter', en: 'Resume' },
  retry: { de: 'Station neu beginnen', en: 'Restart stage' },
  quit: { de: 'Zur Karte', en: 'Back to the map' },
  next: { de: 'Nächste Station', en: 'Next stage' },
  again: { de: 'Noch einmal', en: 'Play again' },
  music: { de: 'Musik', en: 'Music' },
  sound: { de: 'Geräusche', en: 'Sounds' },
  shake: { de: 'Wackeln', en: 'Screen shake' },
  flashes: { de: 'Blitze', en: 'Flashes' },
  assist: { de: 'Leichter spielen', en: 'Easier rules' },
  assistNote: {
    de: 'Fünf Stück Wachs und beliebig viele Würfe in der Luft.',
    en: 'Five pieces of wax and as many throws in the air as you like.'
  },
  language: { de: 'Sprache', en: 'Language' },
  erase: { de: 'Spielstand löschen', en: 'Erase progress' },
  eraseSure: { de: 'Wirklich löschen?', en: 'Really erase?' },
  on: { de: 'an', en: 'on' },
  off: { de: 'aus', en: 'off' },
  cleared: { de: 'Es brennt wieder Licht', en: 'The light is back' },
  time: { de: 'Zeit', en: 'Time' },
  best: { de: 'Bestzeit', en: 'Best time' },
  sparks: { de: 'Funken', en: 'Sparks' },
  fireflies: { de: 'Glühwürmchen', en: 'Fireflies' },
  outs: { de: 'Ausgegangen', en: 'Went out' },
  never: { de: 'nie', en: 'never' },
  turn: {
    de: 'Quer gehalten siehst du mehr.',
    en: 'Turn the phone sideways to see more.'
  },
  homescreen: {
    de: 'Vollbild gibt es über „Teilen“ und „Zum Home-Bildschirm“.',
    en: 'For full screen, choose Share, then Add to Home Screen.'
  },
  keys: {
    de: 'Laufen: Pfeile oder A und D. Springen: Leertaste. Flamme: X oder Umschalt.',
    en: 'Run: arrows or A and D. Jump: space. Flame: X or shift.'
  },
  failed: {
    de: 'Das Spiel konnte nicht starten.',
    en: 'The game could not start.'
  },

  'name.Dusk': { de: 'Dämmerwiese', en: 'Dusk Meadow' },
  'name.Woods': { de: 'Flüsterwald', en: 'Whisper Woods' },
  'name.Caves': { de: 'Tintenhöhlen', en: 'Ink Caves' },
  'name.Cliffs': { de: 'Sturmklippen', en: 'Storm Cliffs' },
  'name.Tower': { de: 'Leuchtturm', en: 'Lighthouse' },
  'name.Lantern': { de: 'Die Laterne', en: 'The Lantern' },

  'intro.Dusk': {
    de: 'Der große Leuchtturm ist aus. Nur Docht brennt noch.',
    en: 'The great lighthouse has gone dark. Only Wick still burns.'
  },
  'intro.Woods': {
    de: 'Unter Messinghüten tapst etwas durch den Wald.',
    en: 'Something patters through the woods under brass caps.'
  },
  'intro.Caves': {
    de: 'Hier unten hat die Dunkelheit Gewicht.',
    en: 'Down here the darkness has weight.'
  },
  'intro.Cliffs': {
    de: 'Der Sturm trägt alles fort, auch dein Licht.',
    en: 'The storm carries everything away, even your light.'
  },
  'intro.Tower': {
    de: 'Zweihundert Stufen, und keine ist mehr heil.',
    en: 'Two hundred steps, and none of them is whole.'
  },
  'intro.Lantern': {
    de: 'Ganz oben wartet der Löscher.',
    en: 'At the very top the Snuffer is waiting.'
  },
  end1: {
    de: 'Der Leuchtturm brennt. Schiffe finden wieder heim.',
    en: 'The lighthouse burns. Ships find their way home again.'
  },
  end2: {
    de: 'Und Docht? Ist ein bisschen kürzer geworden. Und sehr zufrieden.',
    en: 'And Wick? A little shorter now. And very pleased.'
  },
  endAll: {
    de: 'Alle Glühwürmchen gefunden. Die Küste funkelt.',
    en: 'Every firefly found. The whole coast glitters.'
  },

  'hint.move': { de: 'Lauf nach rechts.', en: 'Run to the right.' },
  'hint.jump': {
    de: 'Springen: kurz drücken für kleine, lang für große Sprünge.',
    en: 'Jump: tap for a small hop, hold for a high one.'
  },
  'hint.lamp': {
    de: 'Berühr eine Laterne: Sie brennt, und du startest hier neu.',
    en: 'Touch a lamp: it lights up and becomes your restart point.'
  },
  'hint.throw': {
    de: 'Zu weit zum Springen. Wirf deine Flamme, dann drück noch einmal.',
    en: 'Too far to jump. Throw your flame, then press again.'
  },
  'touch.move': {
    de: 'Links lenkst du. Der Pfeil rechts springt.',
    en: 'Steer on the left. The arrow on the right jumps.'
  },
  'touch.throw': {
    de: 'Zu weit zum Springen. Tipp auf die Flamme, dann gleich noch einmal.',
    en: 'Too far to jump. Tap the flame, then tap it again.'
  },
  'touch.up': {
    de: 'Wisch auf der Flamme nach oben: Dorthin fliegt sie.',
    en: 'Swipe up on the flame button to throw it that way.'
  },
  'touch.up2': {
    de: 'Schräg wischen geht auch.',
    en: 'You can swipe diagonally, too.'
  },
  'hint.stairs': {
    de: 'Im Sprung geworfen kommst du noch weiter.',
    en: 'Throw while jumping to get even further.'
  },
  'hint.up': {
    de: 'Halte nach oben und wirf.',
    en: 'Hold up and throw.'
  },
  'hint.up2': {
    de: 'Schräg geht auch: hoch und zur Seite.',
    en: 'Diagonals work too: up and sideways.'
  },
  'hint.snuffler': {
    de: 'Löschhütchen wollen dich ausmachen. Spring drauf oder durch sie hindurch.',
    en: 'Snufflers want to put you out. Jump on them or leap through.'
  },
  'hint.glimmer': {
    de: 'Glimmersteine tragen nur, solange Licht auf sie fällt.',
    en: 'Glimmer stones hold only while light falls on them.'
  },
  'hint.cap': {
    de: 'Vor der geworfenen Flamme verstecken sie sich. Der Hut federt!',
    en: 'They hide from a thrown flame. The cap is springy!'
  },
  'hint.shadow': {
    de: 'Tintensteine sind umgekehrt: Licht löst sie auf.',
    en: 'Ink stones are the other way round: light dissolves them.'
  },
  'hint.recall': {
    de: 'Runter und Flamme ruft dein Licht zurück, ohne zu springen.',
    en: 'Down and flame calls your light back without a leap.'
  },
  'hint.bridge': {
    de: 'Wirf dein Licht nach hinten oder ganz weit weg, dann trägt die Tinte.',
    en: 'Throw your light back or far away and the ink will hold.'
  },
  'hint.lily': {
    de: 'Feuerlilien geben dir in der Luft einen neuen Wurf.',
    en: 'Fire lilies give you another throw in mid-air.'
  },
  'hint.moth': {
    de: 'Motten fliegen zum Licht. Wirf es dorthin, wo du nicht bist.',
    en: 'Moths fly to the light. Throw it where you are not.'
  },
  'hint.wind': {
    de: 'Der Wind trägt deine Flamme weiter.',
    en: 'The wind carries your flame further.'
  },
  'hint.shade': {
    de: 'Schatten meiden dein Licht. Ohne Flamme sind sie schnell bei dir.',
    en: 'Shades avoid your light. Without a flame they are quick to reach you.'
  },
  'hint.brazier': {
    de: 'Zünde alle Feuerschalen an, dann öffnet sich das Gitter.',
    en: 'Light every brazier and the gate will open.'
  },
  'hint.boss': {
    de: 'Weich aus, wenn er fällt. Steckt er fest, spring mitten hindurch.',
    en: 'Dodge when it drops. When it is stuck, leap right through it.'
  }
} satisfies Record<string, Record<Lang, string>>;

export type TextKey = keyof typeof TEXT;

let lang: Lang = 'en';
export function setLang(l: Lang): void {
  lang = l;
  document.documentElement.lang = l;
}
export const getLang = (): Lang => lang;
export const systemLang = (): Lang =>
  navigator.language.toLowerCase().startsWith('de') ? 'de' : 'en';

export function tr(key: TextKey): string {
  return TEXT[key][lang];
}
/** Text for keys that come from level data; empty if there is none. */
export function trMaybe(key: string): string {
  return key in TEXT ? TEXT[key as TextKey][lang] : '';
}
