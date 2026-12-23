// Alle Kategorien. Server und Oberfläche nutzen dieselbe Liste. Eine neue braucht
// hier einen Eintrag, in style.css eine Farbe und in src/sources/ eine Quelle.
export const TOPICS = {
  natur: {
    group: 'Natur und Wissen',
    name: 'Naturwissenschaften',
    icon: 'M9 3h6M10 3v6.5L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9.5V3M7.5 15h9',
  },
  weltraum: {
    group: 'Natur und Wissen',
    name: 'Weltraum',
    icon: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM7.3 13.8C3.9 15.9 1.9 17.9 2.5 18.9c.8 1.4 5.8-.3 11.2-3.5s9.1-7 8.3-8.3c-.6-1-3.3-.6-6.6.9',
  },
  tiere: {
    group: 'Natur und Wissen',
    name: 'Tiere und Pflanzen',
    icon: 'M5 19C4 10 10 4 20 4c0 10-6 16-15 15zM5 19l8-8',
  },
  urzeit: {
    group: 'Natur und Wissen',
    name: 'Dinosaurier und Urzeit',
    icon: 'M12 21V10M12 21c-1.5-5-4-7.5-8-8M12 21c1.5-5 4-7.5 8-8M12 10C10 7 8 6 5 6M12 10c2-3 4-4 7-4M12 10V3',
  },
  medizin: {
    group: 'Natur und Wissen',
    name: 'Medizin und Körper',
    icon: 'M9.5 3.5h5v6h6v5h-6v6h-5v-6h-6v-5h6z',
  },
  mathe: {
    group: 'Natur und Wissen',
    name: 'Mathematik und Logik',
    icon: 'M18 5H6l7 7-7 7h12',
  },
  wetter: {
    group: 'Natur und Wissen',
    name: 'Wetter und Klima',
    icon: 'M7 18a4.5 4.5 0 0 1-.5-9A6 6 0 0 1 18 10a4 4 0 0 1-.5 8z',
  },
  tech: {
    group: 'Technik und Welt',
    name: 'Technologie',
    icon: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1',
  },
  it: {
    group: 'Technik und Welt',
    name: 'IT',
    icon: 'M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 4.5l-3 15',
  },
  geo: {
    group: 'Technik und Welt',
    name: 'Geographie',
    icon: 'M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21zM12 7.5a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6z',
  },
  gesch: {
    group: 'Technik und Welt',
    name: 'Geschichte',
    icon: 'M4 9.5L12 4l8 5.5zM6 10v8M10 10v8M14 10v8M18 10v8M3.5 20.5h17',
  },
  arch: {
    group: 'Technik und Welt',
    name: 'Archäologie',
    icon: 'M8 3h8M9 3c0 4-4 5-4 10 0 4 3 8 7 8s7-4 7-8c0-5-4-6-4-10M5.5 11h13M5.5 15h13',
  },
  mythen: {
    group: 'Mensch und Gesellschaft',
    name: 'Mythen und Religionen',
    icon: 'M13 2L5 13.5h6L10 22l9-12h-6.5z',
  },
  sprache: {
    group: 'Mensch und Gesellschaft',
    name: 'Sprache und Wortherkunft',
    icon: 'M4 5h16v11h-9l-5 4v-4H4zM8 9h8M8 12h5',
  },
  psycho: {
    group: 'Mensch und Gesellschaft',
    name: 'Psychologie',
    icon: 'M15 21v-4h3v-4l2-1-2-3a7 7 0 1 0-11 5.5V21M10 9a2 2 0 1 1 2.5 2v1.5',
  },
  philo: {
    group: 'Mensch und Gesellschaft',
    name: 'Philosophie',
    icon: 'M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.1-1.5 2.3M12 18v.01M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19z',
  },
  personen: {
    group: 'Mensch und Gesellschaft',
    name: 'Berühmte Personen',
    icon: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-4 3.5-6 8-6s8 2 8 6',
  },
  wirtschaft: {
    group: 'Mensch und Gesellschaft',
    name: 'Wirtschaft und Gesellschaft',
    icon: 'M4 20h16M6 20v-6M11 20V9M16 20V4',
  },
  kunst: {
    group: 'Kultur',
    name: 'Kunst',
    icon: 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.6-1.5.3-2.8 2-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10zM8 10v.01M12 7v.01M16 10v.01M7.5 14v.01',
  },
  bau: {
    group: 'Kultur',
    name: 'Architektur',
    icon: 'M5 21V8l4-3v16M9 21V3l10 5v13M3 21h18M13 10v.01M13 14v.01M16 14v.01M16 10v.01',
  },
  musik: {
    group: 'Kultur',
    name: 'Musik',
    icon: 'M9 18V6l11-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM20 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  },
  film: {
    group: 'Kultur',
    name: 'Film und Serien',
    icon: 'M4 5h16v14H4zM8 5v14M16 5v14M4 9.7h4M4 14.3h4M16 9.7h4M16 14.3h4',
  },
  lit: {
    group: 'Kultur',
    name: 'Literatur',
    icon: 'M12 6.5C10 5 7 4.5 3 4.5v14c4 0 7 .5 9 2 2-1.5 5-2 9-2v-14c-4 0-7 .5-9 2zM12 6.5v14',
  },
  spiele: {
    group: 'Freizeit',
    name: 'Spiele und Videospiele',
    icon: 'M7 7h10a5 5 0 0 1 4.5 6.5l-1 3a2 2 0 0 1-3.5.5l-2-2H9l-2 2a2 2 0 0 1-3.5-.5l-1-3A5 5 0 0 1 7 7zM8 9.5v3M6.5 11h3M16 11v.01',
  },
  essen: {
    group: 'Freizeit',
    name: 'Essen und Trinken',
    icon: 'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7M17 14c-2.5 0-3-2-3-5s1-6 3-6z',
  },
  sport: {
    group: 'Freizeit',
    name: 'Sport',
    icon: 'M7 4h10v6a5 5 0 0 1-10 0zM7 5.5H3.5c0 3 1 5 3.7 5.5M17 5.5h3.5c0 3-1 5-3.7 5.5M12 15v4M8 20.5h8',
  },
  auto: {
    group: 'Freizeit',
    name: 'Autos und Motorräder',
    icon: 'M3 16v-4l2.5-1L8 6.5h8l2.5 4.5 2.5 1v4zM7.5 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM16.5 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  },
  raetsel: {
    group: 'Kurioses',
    name: 'Ungelöste Rätsel',
    icon: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.2 15.2L21 21M9 9a1.7 1.7 0 1 1 2.3 1.6c-.5.2-.8.5-.8 1.1M10.5 13.8v.01',
  },
  rekorde: {
    group: 'Kurioses',
    name: 'Rekorde',
    icon: 'M12 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM8.5 14L7 21.5l5-2.5 5 2.5L15.5 14',
  },
  erfindung: {
    group: 'Kurioses',
    name: 'Erfindungen',
    icon: 'M9 17.5h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.5.4.7 1 .7 1.6v2h5.6v-2c0-.6.2-1.2.7-1.6A6 6 0 0 0 12 3z',
  },
  irrtum: {
    group: 'Kurioses',
    name: 'Irrtümer und Legenden',
    icon: 'M12 3C8 3 6 5.5 6 9v12l2-1.7 2 1.7 2-1.7 2 1.7 2-1.7 2 1.7V9c0-3.5-2-6-6-6zM10 9v.01M14 9v.01',
  },
};

// Rätsel lassen sich zusätzlich nach Machart abschalten. `types` sind die Baupläne in wikidata.js.
export const PUZZLE_KINDS = {
  logik: { name: 'Logik', types: ['order', 'knights'] },
  zahlen: { name: 'Zahlen', types: ['sequence', 'hex', 'bits'] },
  woerter: { name: 'Wörter', types: ['letters'] },
  flaggen: { name: 'Flaggen', types: ['flag'] },
  laender: { name: 'Länder und Berge', types: ['country', 'capital', 'compare', 'population', 'area', 'height'] },
  zeit: { name: 'Was war zuerst?', types: ['launch', 'launches', 'software', 'events', 'films', 'games'] },
  wissen: { name: 'Kunst, Bücher, Elemente', types: ['painting', 'author', 'element'] },
};

// Abschaltbare Quellen. „clip“ spielt die App selbst ab, „youtube“ öffnet in YouTube, „news“ sind
// Wissenschaftsseiten, deren Bedingungen die Anzeige von Überschrift und Anriss erlauben.
// `skip` lässt Titel aus.
export const SOURCES = {
  terrax: { form: 'clip', name: 'Terra X' },
  planet: { form: 'clip', name: 'Planet Wissen' },
  heise: { form: 'news', name: 'heise online Wissen', skip: /^(ki-update|heise-angebot|heise\+|#?tgiqf|anzeige)/i },
  eso: { form: 'news', name: 'ESO, Europäische Südsternwarte', skip: /^(stellungnahme|die eso wünscht)/i },
  kurzgesagt: { form: 'youtube', name: 'Dinge Erklärt – Kurzgesagt', channel: 'UCwRH985XgMYXQ6NxXDo8npw', topic: 'natur' },
  lesch: { form: 'youtube', name: 'Terra X Lesch & Co', channel: 'UC5E9-r42JlymhLPnDv2wHuA', topic: 'natur', skip: /ganze doku/i },
  maithink: { form: 'youtube', name: 'MAITHINK X', channel: 'UCyHDQ5C6z1NDmJ4g6SerW8g', topic: 'medizin' },
  whatson: { form: 'youtube', name: 'Doktor Whatson', channel: 'UCesjlAoEgN_Sz_cKTvKEmmw', topic: 'natur' },
  physik: { form: 'youtube', name: '100SekundenPhysik', channel: 'UCEJDM_70A2EiRqZ41l6bZlg', topic: 'natur' },
  dorfuchs: { form: 'youtube', name: 'DorFuchs', channel: 'UC97dp7op_ZjSCNp3DRLGymQ', topic: 'mathe' },
  breakinglab: { form: 'youtube', name: 'Breaking Lab', channel: 'UCE2hJ9CYR57BYhk3TjGVG6w', topic: 'tech' },
  ct: { form: 'youtube', name: 'c’t 3003', channel: 'UC1t9VFj-O6YUDPQxaVg-NkQ', topic: 'it', skip: /c't 4004/i },
  raumfahrt: { form: 'youtube', name: 'Senkrechtstarter', channel: 'UCxKve2IFHOPx7NR4BQw16zw', topic: 'weltraum', skip: /space news/i },
  mrwissen: { form: 'youtube', name: 'MrWissen2go Geschichte', channel: 'UCsVWpmoRsNAWZb59b6Pt9Kg', topic: 'gesch' },
  geschichtsfenster: { form: 'youtube', name: 'Geschichtsfenster', channel: 'UCaPghPJUFIHrClDy03FpB0A', topic: 'gesch' },
  sommer: { form: 'youtube', name: 'Sommers Weltliteratur to go', channel: 'UCSa4RnmvfBbLgkEwqCUNGXQ', topic: 'lit' },
};
