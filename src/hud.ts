import { Vector3 } from 'three/webgpu'
import { dictionaries } from './lang'
import { type Site, sites, clamp } from './land'
import { upgrades, destinations, milestones, type Upgrade } from './journey'
import { packPins, type Rect } from './atlas-layout'
import { icon, crest, ornament, type Icon } from './icons'
import { key, sym, act } from './menu'
import type { Game } from './game'
import type { Word } from './words'
import './hud.css'
import { raceHud, updateRaceHud } from './race/display'

const siteKeys = Object.keys(sites) as Site[]
const symbols: Partial<Record<Site, Icon>> = {
  village: 'village',
  sea: 'ship',
  lair: 'gem',
  yanardag: 'fire',
  balaxani: 'fire',
  suraxani: 'fire',
  boyukshor: 'waves',
  masazir: 'waves',
  shah: 'point',
  mud: 'vent',
  saffron: 'flower',
  silk: 'inn',
  maiden: 'tower',
  mardakanRound: 'tower',
  palace: 'dome',
  ateshgah: 'fire',
  bridge: 'bridge',
}
const keySites: Site[] = [
  'baki',
  'palace',
  'balaxani',
  'yanardag',
  'sea',
  'mardakan',
  'silk',
  'lair',
  'maiden',
  'shah',
]
const point = (s: Site) => {
  const [x, z, h] = sites[s]
  return new Vector3(x, h, z)
}
const at = (id: string) => document.getElementById(id)!
const put = (id: string, s: string) => {
  const el = at(id)
  if (el.textContent !== s) el.textContent = s
}
const held = (code: string, v: string, label: string) =>
  '<button data-held="' + code + '" aria-label="' + label + '">' + v + '</button>'
const shortcut = (code: string, label: string) =>
  '<button data-game="Key' + code + '">' + key(code) + ' ' + label + '</button>'
export class Hud {
  private latest: Word | null = null
  private until = 0
  private cached = ''
  private commands = ''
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
      else if (id === 'ovdan' || id === 'walk') g.visitOnFoot(id === 'ovdan')
      else if (id === 'mark') g.setMarker()
      else if (id === 'pause') g.pause()
      else if (id) {
        g.press(id)
        g.release(id)
      }
      if (g.active) g.canvas.focus({ preventScroll: true })
    })
    // Capture on the persistent overlay. A context button can disappear while
    // the player is still holding it (for example, on leaving a doorway).
    const heldPointers = new Map<number, string>()
    const stopHolding = (e: PointerEvent) => {
      const code = heldPointers.get(e.pointerId)
      if (!code) return
      heldPointers.delete(e.pointerId)
      if (![...heldPointers.values()].includes(code)) this.game.release(code)
    }
    ui.addEventListener('lostpointercapture', stopHolding)
    ui.addEventListener('pointercancel', stopHolding)
    ui.addEventListener('pointerup', stopHolding)
    ui.addEventListener('pointerdown', e => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-held]')
      if (!el) return
      e.preventDefault()
      const code = el.dataset.held!
      heldPointers.set(e.pointerId, code)
      ui.setPointerCapture(e.pointerId)
      this.game.press(code)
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
    this.commands = ''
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
      <div class="map-exit"><button type="button" data-game="KeyH" id="toggle-pins" aria-label="${w.labels}" title="${w.labels} (H)" aria-pressed="${g.atlas.labels}">${icon('layers')}${key('H')}</button>${square('KeyM', 'close', 'close')}</div>
      <div class="map-zoom">${square('Equal', 'zoomIn', 'plus')}${square('Digit0', 'whole', 'fullscreen')}${square('Minus', 'zoomOut', 'minus')}</div>
      <div id="pins">
      <aside class="journal"><header>${icon('book')}<h3>${w.quest}</h3><b>${g.journey.data.accomplished.length} / 7</b></header>${journal}</aside>
      <div class="scale"><span></span><i></i></div>
      <svg id="leaders" aria-hidden="true"></svg>
      ${siteKeys.map(s => `<button aria-label="${w[s]}" title="${w[s]}" id="pin-${s}" data-site="${s}" class="pin ${s === loc ? 'selected' : ''} ${s === g.journey.site ? 'objective' : ''}"><i>${icon(symbols[s] ?? 'castle')}</i><b>${w[s]}</b></button>`).join('')}
      <div id="me">${icon('compass')}</div><div id="mark">${icon('quest')}</div>
      <div id="moving">${g.realm.life.actors.map((a, i) => (a.kind === 'cart' || a.kind === 'camel' || a.kind === 'ship' ? '<i class="' + a.kind + '" data-index="' + i + '"></i>' : '')).join('')}</div>
      </div>
      <div class="map-actions">${loc ? `<strong>${w[loc]}</strong>${button('travel', w.travel)}<button data-game="mark" class="plain">${w.mark}</button>` : w.mapGuide}
      ${g.room ? `<button data-game="walk" class="plain">${icon(loc === 'silk' ? 'inn' : 'village')}${loc === 'silk' ? w.court : w.house}</button>` : ''}
      ${loc === 'village' && g.cistern ? `<button data-game="ovdan" class="plain">${icon('waves')}${w.ovdan}</button>` : ''}
      ${loc === 'sea' || loc === 'shah' ? `<button data-game="KeyT" class="plain">${icon('point')}${w.race} ${key('T')}</button>` : ''}</div>
      </section>`
    } else if (g.race.active) {
      ui.innerHTML = raceHud(g, w)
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
        <div class="velocity"><span id="tailwind" hidden>${icon('wind')}${w.khazri}</span><span class="bearing"><span id="heading">${icon('compass')}</span></span><b id="speed"></b> ${w.speed} <i></i> <span id="alt"></span> ${w.meters}</div>
        <div class="shortcuts">${shortcut('Q', w.swap)}${shortcut('V', w.mount)}${shortcut('E', w.land)}${shortcut('M', w.map)}${shortcut('P', w.photo)}</div>
        <div class="context" id="context"></div><div id="performance"></div>
        <div class="touchpad">${held('KeyW', '▲', w.moveForward)}${held('KeyA', '◀', w.moveLeft)}${held('KeyS', '▼', w.moveBack)}${held('KeyD', '▶', w.moveRight)}</div>
        <div class="touchact">${held('Space', '↑', w.climb)}${held('KeyC', '↓', w.descend)}${held('ShiftLeft', icon('wind'), w.boost)}${held('KeyZ', 'Z', w.shoot)}${square('KeyX', 'attack', 'quest')}${held('KeyR', icon('fire'), w.breath)}</div>
        <div class="touch-mode">${['Q', 'V', 'E', 'F', 'P', 'N'].map((c, i) => '<button data-game="Key' + c + '" aria-label="' + [w.swap, w.mount, w.land, w.dismount, w.photo, w.day][i] + '">' + c + '</button>').join('')}</div>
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
    if (!edge && this.game.mode === 'map' && !el.classList.contains('pin')) {
      el.style.visibility = Math.max(Math.abs(q.x), Math.abs(q.y)) > 1 ? 'hidden' : ''
    }
    const px = Math.round(clamp(x, edge ? 48 : 18, innerWidth - (edge ? 48 : 18)))
    const py = Math.round(clamp(y, edge ? 110 : 18, innerHeight - (edge ? 117 : 18)))
    el.style.left = px + 'px'
    el.style.top = py + 'px'
    return { x: px, y: py }
  }
  private arrangePins() {
    const g = this.game,
      a = g.atlas,
      w = innerWidth,
      h = innerHeight
    const layout = [w, h, a.x, a.z, a.zoom, document.fonts.status].join('/')
    if (this.layoutKey === layout) return
    this.layoutKey = layout
    const scale = at('atlas').querySelector<HTMLElement>('.scale')!
    const distance = a.zoom > 4 ? 100 : a.zoom >= 2 ? 200 : 500
    scale.querySelector('span')!.textContent = distance + ' ' + this.w.meters
    scale.querySelector('i')!.style.width = distance / a.metres(w, h) + 'px'
    const zoom = at('atlas').querySelectorAll<HTMLButtonElement>('.map-zoom button')
    zoom[0].disabled = a.max
    zoom[1].disabled = zoom[2].disabled = a.min
    const busy: Rect[] = []
    at('atlas')
      .querySelectorAll('.journal,.map-exit,.map-zoom,.map-title,.map-actions,.scale')
      .forEach(el => {
        const box = el.getBoundingClientRect()
        if (box.width)
          busy.push({
            x: box.left + box.width / 2,
            y: box.top + box.height / 2,
            w: box.width / 2 + 6,
            h: box.height / 2 + 3,
          })
      })
    const lines: string[] = []
    const target = g.selected ? point(g.selected) : g.waypoint
    const me = g.flight.pos.clone().project(g.cam)
    const x = (1 + me.x) * w * 0.5,
      y = (1 - me.y) * h * 0.5
    busy.push({ x, y, w: 15, h: 15 })
    if (target) {
      const b = target.clone().project(g.cam)
      lines.push(
        `<line x1="${x}" y1="${y}" x2="${(1 + b.x) * w * 0.5}" y2="${(1 - b.y) * h * 0.5}" stroke-dasharray="4 5"/>`,
      )
    }
    const short = h < 620 || w < 820
    const anchors = siteKeys
      .map(site => {
        const q = point(site).project(g.cam)
        const label = at('pin-' + site)
          .querySelector('b')!
          .getBoundingClientRect()
        return {
          site,
          ax: ((q.x + 1) * w) / 2,
          ay: ((1 - q.y) * h) / 2,
          labelWidth: label.width,
          labelHeight: label.height,
          rank: site === g.selected ? 4 : site === g.journey.site ? 3 : keySites.includes(site) ? 2 : 1,
        }
      })
      .filter(p => p.ax > 0 && p.ax < w && p.ay > 0 && p.ay < h)
    const pins = packPins(anchors, busy, w, h, short)
    for (const site of siteKeys) {
      const btn = at('pin-' + site),
        pin = pins.find(p => p.site === site)
      btn.style.visibility = pin ? '' : 'hidden'
      if (!pin) continue
      const { x, y, ax, ay, label } = pin
      btn.dataset.label = label
      btn.style.left = x + 'px'
      btn.style.top = y + 'px'
      if (Math.hypot(ax - x, ay - y) > 16)
        lines.push(`<line x1="${ax}" y1="${ay}" x2="${x}" y2="${y}"/><circle cx="${ax}" cy="${ay}" r="2.4"/>`)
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
      if (at('atlas').classList.contains('relief') === g.atlas.labels) {
        at('atlas').classList.toggle('relief', !g.atlas.labels)
        at('toggle-pins').setAttribute('aria-pressed', String(g.atlas.labels))
      }
      if (!g.atlas.labels) {
        at('pins').style.visibility = 'hidden'
        this.layoutKey = ''
        return
      }
      at('pins').style.opacity = String(clamp((g.mapT - 0.75) * 4))
      at('pins').style.visibility = g.mapT < 0.73 ? 'hidden' : 'visible'
      if (g.mapT === 1) this.arrangePins()
      else if (g.mapT > 0.72) for (const site of siteKeys) this.project(at('pin-' + site), point(site))
      this.project(at('me'), f.pos)
      at('me').style.transform = `translate(-50%,-50%) rotate(${-f.yaw}rad)`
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
    if (g.race.active) return updateRaceHud(g, w)
    if (f.ice !== this.lastIce) {
      this.lastIce = f.ice
      at('element').innerHTML = icon(f.ice ? 'ice' : 'fire')
      at('element').className = f.ice ? 'cold' : ''
      const breath = g.ui.querySelector<HTMLButtonElement>('[data-held=KeyR]')!
      breath.innerHTML = icon(f.ice ? 'ice' : 'fire')
      breath.classList.toggle('cold', f.ice)
    }
    put('beast', f.foot ? w.foot : f.ice ? 'Glacies' : 'Ignis')
    at('wound').style.opacity = String(g.combat.damage * 0.8)
    at('hp').style.transform = 'scaleX(' + f.hp / 100 + ')'
    at('energy').style.transform = 'scaleX(' + f.energy / 100 + ')'
    put('shards', String(g.journey.data.shards))
    put('speed', String(Math.round(Math.abs(f.speed) * 3.6)))
    at('tailwind').hidden = f.grounded || f.speed < 25 || Math.cos(f.yaw) >= -0.45
    at('heading').style.transform = `rotate(${-f.yaw}rad)`
    put('alt', String(Math.round(f.pos.y)))
    put(
      'performance',
      g.settings.stats ? `${g.fps} FPS  ·  ${g.calls} DC  ·  ${g.gpu ? 'WebGPU' : 'WebGL 2'}` : '',
    )
    const stair = f.foot && g.realm.collision.stairApproach(f.pos)
    const room = f.foot && g.realm.collision.roomApproach(f.pos)
    const inside = !!(room || stair) && !!g.realm.collision.interior(f.pos.x, f.pos.z, f.pos.y)
    const drink = !!stair && f.pos.z - stair.z < -3.32
    const cache = [
      s,
      g.nearLair,
      f.grounded,
      f.rider,
      f.foot,
      f.ice,
      !!stair,
      room && room.kind,
      inside,
      drink,
    ].join('/')
    if (cache !== this.cached) {
      this.cached = cache
      put('story', s < 0 ? w.complete : w.quest + '   ·   ' + (g.journey.data.accomplished.length + 1) + ' / 7')
      put('goal', s < 0 ? w.free : w[('q' + s) as Word])
      const touch = matchMedia('(pointer:coarse)').matches
      put(
        'guide',
        s < 0 ? '' : s === 0 && f.ice ? w.switchIgnis : s === 0 && touch ? w.touchTip : w[('tip' + s) as Word],
      )
      const panel = g.ui.querySelector<HTMLElement>('.hud')!
      panel.classList.toggle('walking', f.foot)
      panel.classList.toggle('underground', inside)
      if (room) {
        put('story', room.kind === 'house' ? w.village : w.silk)
        put('goal', room.kind === 'house' ? w.house : w.court)
        put('guide', w.cisternHelp)
      }
      if (stair) {
        put('story', w.cistern)
        put('goal', drink ? w.spring : w.steps)
        put('guide', w.cisternHelp)
      }
      const commands = inside
        ? touch
          ? ''
          : held('KeyW', key('W') + ' ' + w.moveForward, w.moveForward) +
            held('KeyS', key('S') + ' ' + w.moveBack, w.moveBack)
        : g.nearLair
          ? shortcut('B', w.lairHint)
          : f.grounded && f.rider
            ? shortcut('F', f.foot ? w.ride : w.dismount)
            : ''
      // Keep captured movement buttons alive when the spring comes into reach.
      const context = at('context')
      if (this.commands !== commands) {
        this.commands = commands
        context.innerHTML = commands
      }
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
    const ret = at('reticle')
    let aim
    if (g.combat.locked) aim = this.project(ret, g.combat.target)
    else {
      aim = { x: (1 + g.mouse.x) * 0.5 * innerWidth, y: (1 - g.mouse.y) * 0.5 * innerHeight }
      ret.style.left = aim.x + 'px'
      ret.style.top = aim.y + 'px'
    }
    ret.hidden = !!stair || !!room
    ret.classList.toggle('lock', g.combat.locked)
    at('destination').hidden = !!stair || !!room || !target || g.mapT > 0
    if (target && !stair && !room) {
      const tag = at('destination')
      const loc = this.project(tag, target, true)
      // Lift the distance label when the objective and target lock converge.
      const overlap = Math.abs(loc.x - aim.x) < 49 && Math.abs(loc.y - 39 - aim.y) < 48
      tag.style.top = (overlap ? Math.max(58, aim.y - 20) : loc.y) + 'px'
      at('destination').querySelector('span')!.textContent =
        Math.round(f.pos.distanceTo(target)) + ' ' + w.meters
    }
    put('notice', this.latest && this.until > performance.now() ? w[this.latest] : '')
  }
}
