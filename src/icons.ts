const strokes = {
  village: 'M2 21V11l6-5 6 5V21ZM6 21v-5h4v5M14 14h7v7h-7M12 6l4-3 6 5v6',
  wind: 'M2 9h12a3 3 0 1 0-3-3M2 13h17a2.5 2.5 0 1 0-2.5-2.5M3 17h8a2.5 2.5 0 1 1-2.5 2.5',
  layers: 'M2 8 12 3 22 8 12 13ZM2 12l10 5 10-5M2 16l10 5 10-5',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  waves: 'M2 10q2-3 5 0t5 0 5 0 5 0M2 15q2-3 5 0t5 0 5 0 5 0M2 20q2-3 5 0t5 0 5 0 5 0M8 5h8',
  flower:
    'M12 22v-9M5 3c-1 4-1 9 7 11 8-2 8-7 7-11l-4 3-3-5-3 5ZM9 6l3 8 3-8M12 21q-6 0-9-6 6 0 9 6 3-6 9-6-3 6-9 6',
  tower: 'M6 21 7 9Q5 8 5 5C5 2 19 2 19 5q0 3-2 4l1 12ZM5 5q7 4 14 0M7 9q5 2 10 0M12 13v2m-6 2 12 1',
  bridge: 'M2 19V8h20v11M2 19a5 7 0 0 1 10 0 5 7 0 0 1 10 0M2 5h20',
  vent: 'M2 20q6-5 7-10h6q1 5 7 10ZM7 14l3 1 2-3 3 3 2-1M11 7C5 4 14 4 10 1M15 6c-2-2 4-3 1-5',
  inn: 'M3 20v-9L2 9l2-5h16l2 5-1 2v9ZM3 11q2 2 5-1 4 3 8 0 3 3 5 1M9 20v-2a3 3 0 0 1 6 0v2',
  dome: 'M2 20h20M4 20v-9h16v9M5 11q-1-5 7-8 8 3 7 8m-7-8V1M10 20v-4q2-5 4 0v4',
  point: 'M2 21q9-5 8-16l10 6-9 3M4 7h3M16 16l5 4M7 21h14',
  sound: 'M11 4 5 9H2v6h3l6 5z M15 8a5 5 0 0 1 0 8 M18 5a9 9 0 0 1 0 14',
  muted: 'M11 4 5 9H2v6h3l6 5z M16 9l6 6m0-6-6 6',
  fullscreen: 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  lang: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2c-6 6-6 14 0 20 6-6 6-14 0-20Z',
  down: 'm6 9 6 6 6-6',
  prev: 'm15 5-7 7 7 7',
  next: 'm9 5 7 7-7 7',
  close: 'm5 5 14 14M5 19 19 5',
  play: 'M5 4v16l15-8Z',
  settings:
    'M10 2h4l.8 2.7 2.2.9 2.4-1.1 2.3 3.4-2 2.1v3.5l2 2.3-2.5 3.6-2.7-1.1-1.9.9-.8 2.8h-3.6l-.8-2.8-1.9-.9-2.7 1.1-2.5-3.6 2-2.3V10l-2-2.1 2.3-3.4L7 5.6l2.2-.9Z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  controls: 'M2 5h20v14H2Z M5 9h.5m3 0H9m3 0h.5m3 0h.5m2.5 0h.5M5 12h.5m3 0H9m3 0h.5m3 0h.5m2.5 0h.5M8 15h8',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M6 9l3 .5m6 0 3-.5M6 12l3 .5m6 0 3-.5',
  fire: 'M12 22C1 19 3 12 6 8c0 2 .5 3 2 4-1-6 6-6 4-11 4 2 5 6 4 9l3-3c5 10-1 14-7 15Zm0 0c-6-3 2-7 0-10 4 3 5 7 0 10Z',
  ice: 'M12 1v22M2.5 6.5l19 11m0-11-19 11M9 3l3 3 3-3M9 21l3-3 3 3M3 10l4-1-1-4m15 9-4 1 1 4M6 19l1-4-4-1M18 5l-1 4 4 1',
  castle: 'M2 21V5h3v3h3V5h2v7h4V5h2v3h3V5h3v16h-8v-4a2 2 0 1 0-4 0v4z',
  map: 'm2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17m6-14v17',
  quest: 'M12 1 21 12 12 23 3 12ZM12 7l4 5-4 5-4-5Z',
  compass: 'm12 2 8 19-8-4-8 4Z',
  pause: 'M8 5v14m8-14v14',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  ship: 'M2 16h20l-4 5H6ZM11 2v12H3Zm3 3v9h6Z',
  gem: 'M7 3h10l5 7-10 12L2 10ZM2 10h20M7 3l5 19 5-19',
  check: 'm4 12 5 5L20 6',
  menu: 'M3 6h18M3 12h18M3 18h18',
}
export type Icon = keyof typeof strokes
export const icon = (id: Icon) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  strokes[id] +
  '"/></svg>'

export const crest = `<svg viewBox="0 0 240 84" class="crest" aria-hidden="true">
<defs><linearGradient id="gilt" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#ffd99a"/><stop offset="1" stop-color="#b47535"/></linearGradient>
<g id="half-wing">
<path d="M118 70Q107 64 94 45L47 26 9 12Q24 27 43 31L80 41Q58 37 36 35L17 29Q35 43 61 45L87 48 71 49 39 47Q58 55 71 55L92 54 63 60 78 61 99 59Z"/>
<path d="M97 41 77 20 91 25 85 15 101 30 107 30 103 24 117 31 112 43 121 49 116 57 104 45 91 38Z"/>
<path d="M111 63Q91 44 97 32L99 38 105 38Q97 48 115 60Z"/>
<path d="M82 25 54 12 65 21 24 5 45 21 79 32Z"/></g></defs>
<g fill="url(#gilt)"><use href="#half-wing"/><use href="#half-wing" transform="translate(240 0) scale(-1 1)"/>
<path d="m120 4 4 14-4 9-4-9ZM120 61l5 7-5 15-5-15Z"/></g>
<path stroke="#f6cd85" stroke-width="1.25" fill="#4c210e" d="m120 30 6 11-6 11-6-11Z"/><path fill="#ffcf74" d="m120 34 3 7-3 7-3-7Z"/></svg>`
export const ornament = '<span class="rule"><i></i><b>◆</b><i></i></span>'
