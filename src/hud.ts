import { Vector3 } from 'three/webgpu'
import { dictionaries } from './lang'
import { type Site, sites, clamp } from './land'
import { upgrades, destinations, milestones, type Upgrade } from './journey'
import { icon, crest, ornament } from './icons'
import { key, sym, act } from './menu'
import type { Game } from './game'
import type { Word } from './words'
import './hud.css'

const siteKeys = Object.keys(sites) as Site[]
const point = (s: Site) => {
  const [x, z, h] = sites[s]
  return new Vector3(x, h, z)
}
const at = (id: string) => document.getElementById(id)!
const put = (id: string, s: string) => {
  const el = at(id)
  if (el.textContent !== s) el.textContent = s
}
const held = (code: string, v: string) => '<button data-held="' + code + '">' + v + '</button>'
const shortcut = (code: string, label: string) =>
  '<button data-game="Key' + code + '">' + key(code) + ' ' + label + '</button>'
export class Hud {
  private latest: Word | null = null
  private until = 0
  private cached = ''
  private layoutKey = ''
  private lastIce: boolean | null = null
  private get w() {
    return dictionaries[this.game.settings.lang]
  }
  constructor(public game: Game) {
    const ui = game.ui
    ui.addEventListener('click', e => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-game],[data-site],[data-buy]')
      if (!el) return
      const { site, game: id, buy } = el.dataset,
        g = this.game
      if (site) g.select(site as Site)
      if (buy) g.buy(buy as Upgrade)
      if (id === 'travel') g.travel()
      else if (id === 'mark') g.setMarker()
      else if (id === 'pause') g.pause()
      else if (id) {
        g.press(id)
        g.release(id)
      }
      if (g.active) g.canvas.focus({ preventScroll: true })
    })
    ui.addEventListener('pointerdown', e => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-held]')
      if (!el) return
      e.preventDefault()
      const code = el.dataset.held!
      this.game.press(code)
      el.setPointerCapture(e.pointerId)
      el.onlostpointercapture = () => this.game.release(code)
    })
  }
  clear() {
    this.latest = null
    this.until = 0
  }
  message(key: Word) {
    if (this.latest === key && this.until > performance.now()) return
    this.latest = key
    this.until = performance.now() + 2140
  }
  open() {
    const g = this.game,
      w = this.w,
      ui = g.ui
    document.body.className = 'playing ' + g.mode
    this.cached = ''
    this.layoutKey = ''
    this.lastIce = null
    const button = (id: string, label: string) =>
      act(id, label, undefined, 'primary').replace('data-action', 'data-game')
    const square = (id: string, word: Word, symbol: Parameters<typeof sym>[2]) =>
      sym(id, w[word], symbol).replace('data-action', 'data-game')
    if (g.mode === 'photo') {
      ui.innerHTML = matchMedia('(pointer:coarse)').matches
        ? '<div class="photo-touch">' +
          square('Enter', 'photo', 'camera') +
          square('KeyP', 'close', 'close') +
          '</div>'
        : ''
    } else if (g.mode === 'lair') {
      const inventory = g.journey.data
      ui.innerHTML = `<div class="shade"><div class="modal shop"><header>${icon('gem')}<h2>${w.lair}</h2>${square('KeyB', 'close', 'close')}</header>
      <p>${w.shards} · ${inventory.shards}</p>
      ${upgrades.map(k => `<div class="purchase">${icon(k === 'armor' ? 'castle' : k === 'crystal' ? 'ice' : 'fire')}<span>${w[k]} · ${inventory[k]}/2</span><button data-buy="${k}" ${inventory[k] >= 2 || inventory.shards < 3 + inventory[k] * 2 ? 'disabled' : ''}>${inventory[k] >= 2 ? w.max : w.upgrade + ' ' + (3 + inventory[k] * 2) + ' ' + icon('gem')}</button></div>`).join('')}
      ${button('KeyB', w.back)}</div></div>`
    } else if (g.mode === 'fallen') {
      ui.innerHTML = `<div class="shade"><div class="modal pause">${crest}<h2>${w.fallen}</h2>${ornament}${button('Enter', w.revive)}</div></div>`
    } else if (g.mode === 'map') {
      const loc = g.selected
      const journal = milestones
        .map((event, i) => {
          const done = g.journey.data.accomplished.includes(event)
          return `<button data-site="${destinations[i]}" class="${done ? 'done' : g.journey.step === i ? 'current' : ''}">
          <i>${done ? icon('check') : i + 1}</i><span>${w[('q' + i) as Word]}</span>
        </button>`
        })
        .join('')
      ui.innerHTML = `<section id="atlas">
      <div class="map-title"><h2>${w.map}</h2><span id="height"></span></div>
      <div class="map-exit">${square('KeyM', 'close', 'close')}</div>
      <div id="pins">
      <aside class="journal"><header>${icon('book')}<h3>${w.quest}</h3><b>${g.journey.data.accomplished.length} / 7</b></header>${journal}</aside>
      <div class="scale"><span>500 ${w.meters}</span><i></i></div>
      <svg id="leaders" aria-hidden="true"></svg>
      ${siteKeys.map(s => `<button aria-label="${w[s]}" title="${w[s]}" id="pin-${s}" data-site="${s}" class="pin ${s === loc ? 'selected' : ''} ${s === g.journey.site ? 'objective' : ''}"><i>${icon(s === 'sea' ? 'ship' : s === 'lair' ? 'gem' : s === 'yanardag' || s === 'balaxani' || s === 'suraxani' ? 'fire' : 'castle')}</i><b>${w[s]}</b></button>`).join('')}
      <div id="me">${icon('compass')}</div><div id="mark">${icon('quest')}</div>
      <div id="moving">${g.realm.life.actors.map((a, i) => (a.kind === 'cart' || a.kind === 'camel' || a.kind === 'ship' ? '<i class="' + a.kind + '" data-index="' + i + '"></i>' : '')).join('')}</div>
      </div>
      <div class="map-actions">${loc ? `<strong>${w[loc]}</strong>${button('travel', w.travel)}<button data-game="mark" class="plain">${w.mark}</button>` : w.mapGuide}</div>
      </section>`
    } else {
      ui.innerHTML = `<section class="hud">
        <div id="wound"></div>
        <div class="vitals"><span id="element"></span><div><div class="nameplate"><strong id="beast" lang="la"></strong><span>${icon('gem')}<span id="shards"></span></span></div>
          <div class="meter" title="${w.health}"><i id="hp"></i></div>
          <div class="meter stamina" title="${w.energy}"><i id="energy"></i></div></div>
        </div>
        <div class="quick">${square('KeyM', 'map', 'map')}${square('pause', 'pause', 'pause')}</div>
        <div class="objective-line"><div id="story"></div><strong id="goal"></strong><small id="guide"></small></div>
        <div id="reticle"></div><div id="destination">${icon('quest')}<span></span></div>
        <div id="notice" role="status"></div>
        <div class="velocity">${icon('compass')}<b id="speed"></b> ${w.speed} <i></i> <span id="alt"></span> ${w.meters}</div>
        <div class="shortcuts">${shortcut('Q', w.swap)}${shortcut('V', w.mount)}${shortcut('E', w.land)}${shortcut('M', w.map)}${shortcut('P', w.photo)}</div>
        <div class="context" id="context"></div><div id="performance"></div>
        <div class="touchpad">${held('KeyW', '▲')}${held('KeyA', '◀')}${held('KeyS', '▼')}${held('KeyD', '▶')}</div>
        <div class="touchact">${held('Space', '↑')}${held('KeyC', '↓')}${held('KeyR', icon('fire'))}${held('KeyZ', 'Z')}${square('KeyX', 'attack', 'quest')}</div>
        <div class="touch-mode">${['Q', 'V', 'E', 'F', 'P', 'N'].map(c => '<button data-game="Key' + c + '">' + c + '</button>').join('')}</div>
      </section>`
    }
    this.update()
  }
  private project(el: HTMLElement, p: Vector3, edge = false) {
    const q = p.clone().project(this.game.cam)
    const behind = q.z > 1
    if (behind && edge) {
      q.x = q.x > 0 ? -2 : 2
      q.y = 0
    }
    const x = (q.x * 0.5 + 0.5) * innerWidth,
      y = (0.5 - q.y * 0.5) * innerHeight
    el.style.left = Math.round(clamp(x, edge ? 70 : 18, innerWidth - (edge ? 70 : 18))) + 'px'
    el.style.top = Math.round(clamp(y, edge ? 110 : 18, innerHeight - (edge ? 117 : 18))) + 'px'
  }
  private arrangePins() {
    const layout = innerWidth + '/' + innerHeight
    if (this.layoutKey === layout) return
    this.layoutKey = layout
    const busy: { x: number; y: number; w: number; h: number }[] = []
    const lines = []
    const g = this.game
    const target = g.selected ? point(g.selected) : g.waypoint
    if (target) {
      const a = g.flight.pos.clone().project(g.cam),
        b = target.clone().project(g.cam)
      lines.push(
        `<line x1="${(1 + a.x) * innerWidth * 0.5}" y1="${(1 - a.y) * innerHeight * 0.5}" x2="${(1 + b.x) * innerWidth * 0.5}" y2="${(1 - b.y) * innerHeight * 0.5}" stroke-dasharray="4 5"/>`,
      )
    }
    const short = innerHeight < 620 || innerWidth < 820
    const gap = short ? 4 : 10
    const margin = short ? 33 : 65
    const bounds = siteKeys.map(s => ({
      site: s,
      btn: at('pin-' + s),
      box: at('pin-' + s).getBoundingClientRect(),
    }))
    // Small leader lines move colliding labels away from their actual ground point.
    for (const { site, btn, box } of bounds) {
      const q = point(site).project(this.game.cam)
      const ax = (q.x + 1) * innerWidth * 0.5,
        ay = (1 - q.y) * innerHeight * 0.5
      const w = box.width / 2,
        h = box.height / 2
      let x = ax,
        y = ay
      outer: for (let r = 0; r <= 440; r += 8)
        for (let j = 0; j < 24; j++) {
          const a = (j * Math.PI) / 12
          x = clamp(ax + r * Math.sin(a), w + 8, innerWidth - 8 - w)
          y = clamp(ay + r * Math.cos(a), h + margin, innerHeight - margin - h)
          if (!busy.some(o => Math.abs(o.x - x) < o.w + w + gap && Math.abs(o.y - y) < o.h + h + gap))
            break outer
        }
      busy.push({ x, y, w, h })
      btn.style.left = x + 'px'
      btn.style.top = y + 'px'
      if (Math.hypot(ax - x, ay - y) > 15)
        lines.push(`<line x1="${ax}" y1="${ay}" x2="${x}" y2="${y}"/><circle cx="${ax}" cy="${ay}" r="3"/>`)
    }
    at('leaders').innerHTML = lines.join('')
  }
  update() {
    const g = this.game,
      w = this.w,
      f = g.flight,
      s = g.journey.step
    if (g.mode === 'map') {
      put('height', Math.round(g.cam.position.y) + ' ' + w.meters)
      at('pins').style.opacity = String(clamp((g.mapT - 0.75) * 4))
      at('pins').style.visibility = g.mapT < 0.73 ? 'hidden' : 'visible'
      if (g.mapT === 1) this.arrangePins()
      else if (g.mapT > 0.72) for (const site of siteKeys) this.project(at('pin-' + site), point(site))
      this.project(at('me'), f.pos)
      at('me').style.rotate = -f.yaw + 'rad'
      at('mark').hidden = !g.waypoint
      if (g.waypoint) this.project(at('mark'), g.waypoint)
      at('moving')
        .querySelectorAll<HTMLElement>('i')
        .forEach(el => {
          const actor = g.realm.life.actors[Number(el.dataset.index)]
          el.hidden = actor.dead
          this.project(el, actor.root.position)
        })
      return
    }
    if (g.mode !== 'flight') return
    if (f.ice !== this.lastIce) {
      this.lastIce = f.ice
      at('element').innerHTML = icon(f.ice ? 'ice' : 'fire')
      at('element').className = f.ice ? 'cold' : ''
    }
    put('beast', f.foot ? w.foot : f.ice ? 'Glacies' : 'Ignis')
    at('wound').style.opacity = String(g.combat.damage * 0.8)
    at('hp').style.transform = 'scaleX(' + f.hp / 100 + ')'
    at('energy').style.transform = 'scaleX(' + f.energy / 100 + ')'
    put('shards', String(g.journey.data.shards))
    put('speed', String(Math.round(Math.abs(f.speed) * 3.6)))
    put('alt', String(Math.round(f.pos.y)))
    put(
      'performance',
      g.settings.stats ? `${g.fps} FPS  ·  ${g.calls} DC  ·  ${g.gpu ? 'WebGPU' : 'WebGL 2'}` : '',
    )
    const cache = [s, g.nearLair, f.grounded, f.rider, f.foot].join('/')
    if (cache !== this.cached) {
      this.cached = cache
      put('story', s < 0 ? w.complete : w.quest + '   ·   ' + (g.journey.data.accomplished.length + 1) + ' / 7')
      put('goal', s < 0 ? w.free : w[('q' + s) as Word])
      put('guide', s < 0 ? '' : w[('tip' + s) as Word])
      at('context').innerHTML = g.nearLair
        ? shortcut('B', w.lairHint)
        : f.grounded && f.rider
          ? shortcut('F', f.foot ? w.ride : w.dismount)
          : ''
    }
    let objective = g.journey.site ? point(g.journey.site) : null
    if (s === 1 || s === 4) {
      const kind = s === 1 ? 'glass' : 'ice'
      for (let i = g.combat.patches.length - 1; i >= 0; i--) {
        const p = g.combat.patches[i]
        if (p.kind === kind) {
          objective = p.point
          break
        }
      }
    }
    if (objective && s === 2) objective.y += 22
    if (objective && s === 5) objective.add(new Vector3(0, 10, 74))
    if (s === 3) {
      const ship = g.realm.life.actors
        .filter(a => a.kind === 'ship' && !a.dead)
        .sort((a, b) => a.root.position.distanceToSquared(f.pos) - b.root.position.distanceToSquared(f.pos))[0]
      if (ship) objective = ship.root.position
    }
    const target = g.waypoint || objective
    at('destination').hidden = !target || g.mapT > 0
    if (target) {
      this.project(at('destination'), target, true)
      at('destination').querySelector('span')!.textContent =
        Math.round(f.pos.distanceTo(target)) + ' ' + w.meters
    }
    const ret = at('reticle')
    if (g.combat.locked) this.project(ret, g.combat.target)
    else {
      ret.style.left = 50 * (g.mouse.x + 1) + '%'
      ret.style.top = (1 - g.mouse.y) * 50 + '%'
    }
    ret.classList.toggle('lock', g.combat.locked)
    put('notice', this.latest && this.until > performance.now() ? w[this.latest] : '')
  }
}
