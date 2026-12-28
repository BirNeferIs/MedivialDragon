import { icon, crest, ornament } from '../icons'
import { key } from '../menu'
import { clamp } from '../land'
import { altitudeLimit, chronometer, gates, routeLength } from './course'
import type { Game } from '../game'
import type { Words } from '../words'
import './display.css'

const at = (id: string) => document.getElementById(id)!
const set = (id: string, v: string) => {
  const element = at(id)
  if (element.textContent !== v) element.textContent = v
}

export function raceHud(g: Game, w: Words) {
  const r = g.race
  if (r.finished) {
    return `<div class="shade"><div role="dialog" aria-modal="true" aria-labelledby="result" class="modal pause race-finish">
     ${crest}<h2 id="result">${w.race}</h2>${ornament}
     <div class="result-time">${chronometer(r.time)}</div>
     <p>${w.racePlace} <strong>${r.place} / 4</strong> · ${r.record ? w.raceRecord : w.bestTime + ' ' + chronometer(r.best)}</p>
     <button class="primary" data-game="Enter">${w.raceAgain} ${key('Enter')}</button>
     <button class="plain" data-game="KeyT">${w.raceExit} ${key('T')}</button>
   </div></div>`
  }
  const button = (code: string, name: string, symbol: 'close' | 'pause' | 'camera') =>
    `<button aria-label="${name}" title="${name}" data-game="${code}">${icon(symbol)}</button>`
  const held = (code: string, v: string, label: string) =>
    `<button data-held="${code}" aria-label="${label}">${v}</button>`
  return `<section class="hud race-hud">
   <div class="race-top">
     <div class="race-name">${icon('point')}<span>${w.race}</span></div>
     <div class="race-rank"><strong id="r-place"></strong><span>/ 4</span></div>
     <div class="race-readouts"><div><span>${w.raceFlag}</span><b id="r-gates"></b></div>
       <div id="r-time"></div>
       ${r.best ? '<small>' + w.bestTime + ' · ' + chronometer(r.best) + '</small>' : ''}
     </div>
   </div>
   <div class="quick">${button('KeyP', w.photo, 'camera')}${button('pause', w.pause, 'pause')}${button('KeyT', w.raceExit + ' (T)', 'close')}</div>
   <div id="r-count" role="status"></div>
   <div id="r-help">${w.raceHelp}<br><span>W · A · D &nbsp; ${key('Shift')} ${w.boost}</span></div>
   <div id="r-marker"><span id="r-turn">${icon('compass')}</span><b id="r-dist"></b></div>
   <div id="r-low">${w.raceLow} · C ↓</div>
   <div class="race-meter">
      <b id="speed"></b><span>${w.speed}</span><i></i><b id="alt"></b><span>${w.meters}</span>
      <div class="meter stamina"><i id="energy"></i></div>
   </div>
   <div class="race-bottom">
     <span class="race-dist">0</span>
     <div id="r-track"><b></b>${gates.map(a => '<i style="left:' + (a.metres / routeLength) * 100 + '%"></i>').join('')}
       <em></em><em></em><em></em><em>${icon('compass')}</em>
     </div>
     <span class="race-dist">${Math.round(routeLength)} ${w.meters}</span>
   </div>
   <div id="performance"></div>
   <div class="touchpad">${held('KeyW', '▲', w.moveForward)}${held('KeyA', '◀', w.moveLeft)}${held('KeyS', '▼', w.moveBack)}${held('KeyD', '▶', w.moveRight)}</div>
   <div class="touchact">${held('Space', '↑', w.climb)}${held('KeyC', '↓', w.descend)}${held('ShiftLeft', icon('wind'), w.boost)}</div>
 </section>`
}

export function updateRaceHud(g: Game, w: Words) {
  const r = g.race,
    f = g.flight
  if (r.finished) return
  set('r-place', String(r.place))
  set('r-gates', r.passed + ' / ' + gates.length)
  set('r-time', chronometer(r.time))
  set('speed', String(Math.round(Math.abs(f.speed) * 3.6)))
  set('alt', String(Math.round(f.pos.y)))
  at('energy').style.transform = 'scaleX(' + f.energy / 100 + ')'
  set('performance', g.settings.stats ? g.fps + ' FPS · ' + (g.gpu ? 'WebGPU' : 'WebGL 2') : '')
  const countdown = r.time < 0 ? String(Math.ceil(-r.time)) : r.time < 0.72 ? w.raceStart : ''
  set('r-count', countdown)
  at('r-help').hidden = r.time >= 0
  at('r-marker').hidden = r.time < 0.73 || g.mapT > 0
  at('r-low').hidden = f.pos.y < altitudeLimit - 2
  const track = at('r-track')
  const dots = track.querySelectorAll('em')
  for (let i = 0; i < 4; i++)
    dots[i].style.left = ((i === 3 ? r.distance : r.rivals[i].distance) / routeLength) * 100 + '%'
  track.firstElementChild!.setAttribute('style', 'transform:scaleX(' + r.distance / routeLength + ')')
  at('r-gates').classList.toggle('passed', r.flash > 0.1)
  const goal = r.gate.pos
  const dx = goal.x - f.pos.x,
    dz = goal.z - f.pos.z
  const error = f.yaw - Math.atan2(-dx, -dz)
  const angle = Math.atan2(Math.sin(error), Math.cos(error))
  const projected = goal.clone().project(g.cam)
  const behind = projected.z > 1 || Math.cos(angle) < 0
  const x = behind ? (angle < 0 ? 0 : innerWidth) : innerWidth * (0.5 + 0.5 * projected.x)
  const y = behind ? innerHeight * 0.45 : innerHeight * (0.5 - 0.5 * projected.y) - 68
  const marker = at('r-marker')
  marker.style.left = clamp(x, 50, innerWidth - 50) + 'px'
  marker.style.top = clamp(y, innerHeight * 0.24, innerHeight * 0.66) + 'px'
  at('r-turn').style.transform = 'rotate(' + angle + 'rad)'
  set('r-dist', Math.round(Math.hypot(dx, dz)) + ' ' + w.meters)
}
