// Alle Kategorien. Server und Oberfläche nutzen dieselbe Liste. Eine neue braucht
// hier einen Eintrag, in style.css eine Farbe und in src/sources/topics.js Regeln.
export const TOPICS = {
  natur: {
    name: 'Naturwissenschaften',
    icon: 'M5 19C4 10 10 4 20 4c0 10-6 16-15 15zM5 19l8-8',
  },
  tech: {
    name: 'Technologie',
    icon: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1',
  },
  it: {
    name: 'IT',
    icon: 'M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 4.5l-3 15',
  },
  geo: {
    name: 'Geographie',
    icon: 'M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21zM12 7.5a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6z',
  },
  gesch: {
    name: 'Geschichte',
    icon: 'M4 9.5L12 4l8 5.5zM6 10v8M10 10v8M14 10v8M18 10v8M3.5 20.5h17',
  },
};
