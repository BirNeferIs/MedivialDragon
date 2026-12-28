import { crest, icon, ornament, type Icon } from './icons'
import { languages, type Words, type Lang } from './words'
import { levels, type Settings } from './settings'

export const act = (id: string, label: string, ic?: Icon, cls = '') =>
  `<button data-action="${id}" class="${cls}">${ic ? icon(ic) : ''}<span>${label}</span></button>`
export const sym = (id: string, label: string, ic: Icon, cls = '') =>
  `<button title="${label}" aria-label="${label}" data-action="${id}" class="sym ${cls}">${icon(ic)}</button>`
export const key = (v: string) => '<kbd>' + v + '</kbd>'
export const lang = (s: Settings, w: Words, small = true) =>
  `<label class="lang ${small ? 'mini' : ''}">${icon('lang')}<b>${small ? s.lang.toUpperCase() : languages[s.lang]}</b>${icon('down')}<select data-option="lang" aria-label="${w.language}">${Object.keys(
    languages,
  )
    .map(k => `<option value="${k}" ${k === s.lang ? 'selected' : ''}>${languages[k as Lang]}</option>`)
    .join('')}</select></label>`
export const topbar = (s: Settings, w: Words) =>
  `<nav class="toolbar">${lang(s, w)}<i></i>${sym('audio', w.sound, s.muted ? 'muted' : 'sound')}${sym('full', w.fullscreen, 'fullscreen')}</nav>`
export const back = (w: Words) => act('back', w.back, 'prev', 'plain back')
export const title = (w: Words, s: Settings, ice: boolean, resume: boolean) => `
  <div class="left title-menu">
    ${crest}
    <h1 lang="la" aria-label="Ignis & Glacies"><span>Ignis</span><small><i></i>&amp;<i></i></small><span>Glacies</span></h1>
    <div class="subtitle">${w.realm}</div>
    <div class="actions">
      ${act('start', resume ? w.resume : w.start, undefined, 'primary')}
      ${resume ? act('new', w.newGame, undefined, 'plain') : ''}
      ${act('controls', w.controls, 'book', 'plain')}
      ${act('settings', w.settings, 'settings', 'plain')}
    </div>
  </div>
  <div class="selector">
    ${sym('switch', ice ? 'Ignis' : 'Glacies', 'prev', 'arrow')}
    <button data-action="switch" class="choice">
      <strong lang="la">${ice ? 'Glacies' : 'Ignis'}</strong>
      <span>${icon(ice ? 'ice' : 'fire')}${ice ? w.ice : w.fire}</span>
    </button>
    ${sym('switch', ice ? 'Ignis' : 'Glacies', 'next', 'arrow')}
  </div>
  ${topbar(s, w)}
`
export function controls(w: Words) {
  const row = (keys: string, hint: string) =>
    `<li><span>${hint}</span><div>${keys.split('|').map(key).join('')}</div></li>`
  return `<div class="modal controls"><header>${icon('book')}<h2>${w.controls}</h2>${sym('back', w.close, 'close')}</header>
    <div class="columns">
      <section><h3>${w.flight}</h3><ul>
      ${row('W|S', w.move)}${row('A|D', w.turn)}${row('Space|C', w.upDown)}${row('Shift', w.boost)}${row('E', w.land)}${row('V', w.mount)}${row('F', w.dismount)}${row('Q', w.swap)}
      </ul></section>
      <section><h3>${w.combat}</h3><ul>
      ${row(w.right + '|R', w.breath)}${row(w.left + '|Z', w.shoot)}${row('X', w.attack)}${row('M', w.map)}${row('N', w.day)}${row('P', w.photo)}${row('B', w.lairShop)}${row('Esc', w.pause)}
      </ul></section>
    </div>
    <p>${w.photoGuide}</p>
    ${back(w)}</div>`
}
export function settings(w: Words, s: Settings) {
  return `<div class="modal settings"><header>${icon('settings')}<h2>${w.settings}</h2>${sym('back', w.close, 'close')}</header>
    <div class="pref"><span>${w.language}</span>${lang(s, w, false)}</div>
    <label class="pref"><span>${w.graphics}</span><select data-option="quality">${levels.map((l, i) => `<option value="${i}" ${s.quality === i ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="pref">${w.fps}<input type="checkbox" data-option="stats" ${s.stats ? 'checked' : ''}></label>
    <h3>${w.mixer}</h3>
    ${(['master', 'dragon', 'breath', 'wind', 'music'] as const).map(k => `<label class="pref"><span>${w[k]}</span><input type="range" data-option="${k}" min="0" max="100" value="${Math.round(s.mix[k] * 100)}"><output>${Math.round(s.mix[k] * 100)}</output></label>`).join('')}
    <label class="pref">${w.binaural}<input type="checkbox" data-option="binaural" ${s.mix.binaural ? 'checked' : ''}></label>
    ${back(w)}</div>`
}
export const loading = (w: Words) =>
  `<div class="left load">${crest}<h2>${w.loading}</h2>${ornament}<p id="phase">${w.loadLand}</p><progress max="100" value="2"></progress></div>`
export const pause = (w: Words) =>
  `<div class="modal pause">${crest}<h2>${w.pause}</h2>${ornament}${act('back', w.resume, undefined, 'primary')}${act('controls', w.controls, 'book', 'plain')}${act('settings', w.settings, 'settings', 'plain')}${act('home', w.menu, 'menu', 'plain')}</div>`
