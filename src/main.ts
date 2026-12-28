import './style.css'
import { act, title, controls, pause, loading, settings } from './menu'
import { dictionaries } from './lang'
import { getSettings, read, write } from './settings'
import { Sound } from './sound'
import type { Game } from './game'
import type { Lang } from './words'
import type { Mix } from './audio-api'
import { random } from './land'

const ui = document.querySelector<HTMLElement>('#ui')!
const config = getSettings()
let game: Game | undefined
const audio = new Sound()
audio.configure(config.mix, config.muted)
let w = dictionaries[config.lang]
let ice = read('ice', false)
let screen = 'title'
let parent = 'title'
let hasSave = read('journey', null) !== null
const rand = random(625)
const embers =
  '<div class="embers">' +
  Array.from(
    { length: 52 },
    () =>
      `<i style="left:${rand() * 100}%;animation-duration:${rand() * 9 + 6}s;animation-delay:-${rand() * 14}s"></i>`,
  ).join('') +
  '</div>'
function show(page: string) {
  screen = page
  document.documentElement.lang = config.lang
  document.body.className = (ice ? 'ice ' : '') + page
  const home = title(w, config, ice, hasSave)
  const panel =
    page === 'controls'
      ? controls(w)
      : page === 'settings'
        ? settings(w, config)
        : page === 'pause'
          ? pause(w)
          : page === 'reset'
            ? `<div class="modal pause"><h2>${w.reset}</h2>${act('confirm', w.newGame, undefined, 'primary')}${act('back', w.cancel, undefined, 'plain')}</div>`
            : page === 'error'
              ? `<div class="modal pause"><p>${w.fail}</p>${act('retry', w.retry, undefined, 'primary')}</div>`
              : ''
  const art = page === 'title' || page === 'loading' || parent === 'title'
  ui.innerHTML =
    (art ? `<div class="art">${embers}${page === 'loading' ? loading(w) : panel ? '' : home}</div>` : '') +
    (panel ? '<div class="shade">' + panel + '</div>' : '')
}
function sync() {
  w = dictionaries[config.lang]
  write('settings', config)
  audio.configure(config.mix, config.muted)
}
async function start() {
  if (game?.ready) {
    screen = 'playing'
    game.resume(ice)
    return
  }
  show('loading')
  try {
    const { Game } = await import('./game')
    game = new Game(document.querySelector<HTMLCanvasElement>('#world')!, ui, config, audio, () => {
      game!.stop()
      hasSave = true
      ice = game!.flight.ice
      parent = 'pause'
      show('pause')
    })
    await game.initialize(ice, (phase, pct) => {
      document.getElementById('phase')!.textContent = w[phase]
      document.querySelector('progress')!.value = pct
    })
    if (import.meta.env.DEV) Object.assign(window, { absheron: game })
    screen = 'playing'
    game.resume()
  } catch (e) {
    console.error(e)
    show('error')
  }
}
function action(id: string) {
  audio.start()
  audio.play(id === 'start' ? 'start' : 'click')
  if (id === 'home') {
    parent = 'title'
    show('title')
    return
  }
  if (id === 'back' && screen === 'pause') {
    screen = 'playing'
    game!.resume()
    return
  }
  if (id === 'switch') {
    ice = !ice
    write('ice', ice)
    show('title')
  }
  if (id === 'settings' || id === 'controls' || id === 'new') {
    parent = screen
    show(id === 'new' ? 'reset' : id)
  }
  if (id === 'audio') {
    config.muted = !config.muted
    sync()
    show(screen)
  }
  if (id === 'full') {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen().catch(() => {})
  }
  if (id === 'back') show(parent)
  if (id === 'confirm') {
    write('journey', null)
    write('camp', null)
    hasSave = false
    if (game?.ready) {
      screen = 'playing'
      game.restart(ice)
    } else void start()
  }
  if (id === 'start') void start()
  if (id === 'retry') location.reload()
}
ui.addEventListener('click', e => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-action]')
  if (el?.dataset.action) action(el.dataset.action)
  else if (
    (e.target as HTMLElement).className === 'shade' &&
    ['controls', 'settings', 'reset'].includes(screen)
  )
    action('back')
})
ui.addEventListener('input', e => {
  const el = e.target as HTMLInputElement
  const opt = el.dataset.option
  if (!opt) return
  if (opt === 'lang') config.lang = el.value as Lang
  else if (opt === 'quality') config.quality = +el.value
  else if (opt === 'stats') config.stats = el.checked
  else if (opt === 'binaural') config.mix.binaural = el.checked
  else {
    config.mix[opt as Exclude<keyof Mix, 'binaural'>] = Number(el.value) / 100
    el.nextElementSibling!.textContent = el.value
  }
  sync()
  if (opt === 'lang') show(screen)
})
window.addEventListener('keydown', e => {
  if (screen === 'pause' && e.code === 'Escape') {
    e.stopImmediatePropagation()
    action('back')
    return
  }
  if (e.repeat || e.target instanceof HTMLSelectElement) return
  if (screen === 'title' && ['ArrowLeft', 'ArrowRight'].includes(e.code)) action('switch')
  if (screen === 'title' && e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) action('start')
  if (['settings', 'controls', 'reset'].includes(screen) && e.code === 'Escape') action('back')
})
show('title')
