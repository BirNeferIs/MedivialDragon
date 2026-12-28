import './style.css'
import './menu.css'
import { act, title, controls, pause, loading, settings } from './menu'
import { dictionaries } from './lang'
import { getSettings, read, write } from './settings'
import { Sound } from './sound'
import type { Game } from './game'
import type { Lang } from './words'
import type { Mix } from './audio-api'
import { random } from './land'
import { Journey } from './journey'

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
  const previous = screen
  const restore =
    previous === page && document.activeElement instanceof HTMLElement ? document.activeElement.dataset : null
  screen = page
  document.documentElement.lang = config.lang
  document.body.className = (ice ? 'ice ' : '') + page
  const home =
    page === 'title'
      ? title(w, config, ice, hasSave, hasSave ? (game?.journey ?? new Journey()).data.accomplished.length : 0)
      : ''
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
  const dialog = ui.querySelector<HTMLElement>('.modal')
  if (dialog) {
    dialog.setAttribute('role', 'dialog')
    dialog.setAttribute('aria-modal', 'true')
    const heading = dialog.querySelector('h2,p')
    if (heading) {
      heading.id = 'dialog-title'
      dialog.setAttribute('aria-labelledby', heading.id)
    }
  }
  const target = restore?.option
    ? '[data-option="' + restore.option + '"]'
    : restore?.action
      ? '[data-action="' + restore.action + '"]'
      : previous === 'reset'
        ? '[data-action=new]'
        : previous === 'controls' || previous === 'settings'
          ? '[data-action="' + previous + '"]'
          : page === 'reset'
            ? '[data-action=back]'
            : dialog
              ? 'button'
              : ''
  if (target) ui.querySelector<HTMLElement>(target)?.focus({ preventScroll: true })
}
function sync() {
  w = dictionaries[config.lang]
  document.documentElement.classList.toggle('reduce-motion', config.reduced)
  write('settings', config)
  audio.configure(config.mix, config.muted)
}
async function start(race = false) {
  if (game?.ready) {
    screen = 'playing'
    game.resume(ice)
    if (race) game.startRace()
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
      document.querySelector('.loading-line output')!.textContent = Math.round(pct) + '%'
    })
    if (import.meta.env.DEV) Object.assign(window, { absheron: game })
    screen = 'playing'
    game.resume()
    if (race) game.startRace()
  } catch (e) {
    console.error(e)
    show('error')
  }
}
function action(id: string) {
  audio.start()
  audio.play(id === 'start' || id === 'race' ? 'start' : 'click')
  if (id === 'home') {
    game?.leaveRace()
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
    document.body.classList.toggle('ice', ice)
    for (const btn of ui.querySelectorAll<HTMLButtonElement>('[data-element]')) {
      const selected = btn.dataset.element === (ice ? 'ice' : 'fire')
      btn.dataset.action = selected ? 'current' : 'switch'
      btn.setAttribute('aria-pressed', String(selected))
    }
    document.getElementById('ability')!.textContent = ice ? w.iceDesc : w.fireDesc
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
  if (id === 'start' || id === 'race') void start(id === 'race')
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
  else if (opt === 'stats' || opt === 'reduced' || opt === 'motionBlur') config[opt] = el.checked
  else if (opt === 'binaural') config.mix.binaural = el.checked
  else {
    config.mix[opt as Exclude<keyof Mix, 'binaural'>] = Number(el.value) / 100
    el.nextElementSibling!.textContent = el.value
  }
  sync()
  if (opt === 'reduced' || opt === 'quality') {
    const blur = ui.querySelector<HTMLInputElement>('[data-option=motionBlur]')
    if (blur) blur.disabled = config.reduced || config.quality < 2
  }
  if (opt === 'lang') show(screen)
})
window.addEventListener('keydown', e => {
  if (screen !== 'playing' && e.code === 'Tab') {
    const dialog = ui.querySelector<HTMLElement>('.modal')
    if (!dialog) return
    const targets = Array.from(
      dialog.querySelectorAll<HTMLElement>('button:enabled,select:enabled,input:enabled'),
    )
    const i = targets.indexOf(document.activeElement as HTMLElement)
    if (i < 0 || (e.shiftKey ? i === 0 : i === targets.length - 1)) {
      e.preventDefault()
      targets[e.shiftKey ? targets.length - 1 : 0]?.focus()
    }
    return
  }
  if (
    screen === 'title' &&
    (e.code === 'ArrowDown' || e.code === 'ArrowUp') &&
    !(e.target instanceof HTMLSelectElement)
  ) {
    e.preventDefault()
    const items = Array.from(ui.querySelectorAll<HTMLButtonElement>('.actions button'))
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    items[
      index < 0
        ? e.code === 'ArrowUp'
          ? items.length - 1
          : 0
        : (index + items.length + (e.code === 'ArrowUp' ? -1 : 1)) % items.length
    ]?.focus()
    return
  }
  if (screen === 'pause' && e.code === 'Escape') {
    e.stopImmediatePropagation()
    action('back')
    return
  }
  if (e.repeat || (e.target instanceof HTMLSelectElement && e.code !== 'Escape')) return
  if (screen === 'title' && ['ArrowLeft', 'ArrowRight'].includes(e.code)) action('switch')
  if (screen === 'title' && e.code === 'KeyT') action('race')
  if (screen === 'title' && e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) action('start')
  if (['settings', 'controls', 'reset'].includes(screen) && e.code === 'Escape') action('back')
})
document.documentElement.classList.toggle('reduce-motion', config.reduced)
show('title')
