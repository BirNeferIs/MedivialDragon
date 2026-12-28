import * as T from 'three/webgpu'
import { Look } from './grade'
import { ClusteredLighting } from 'three/addons/lighting/ClusteredLighting.js'
import { warmup } from './warmup'
import { Terrain } from './terrain'
import { Atmosphere } from './sky'
import { Heightfield, clamp, sites, smooth, type Site } from './land'
import { Collision, Flight, dayAt, mapCamera, windAt } from './flight'
import { Realm } from './realm'
import { Dragon } from './dragon'
import { Journey, type Upgrade } from './journey'
import { Combat } from './combat'
import { Effects } from './effects'
import { Hud } from './hud'
import type { Breath } from './effects-api'
import type { GameAudio } from './audio-api'
import type { Word } from './words'
import type { Settings } from './settings'
import { write } from './settings'
import { restorePosition, savePosition } from './checkpoint'

const drawFrame = () => new Promise(resolve => requestAnimationFrame(resolve))
const PI = Math.PI
const freeAngle = new T.Euler(0, 0, 0, 'YXZ')
export type Mode = 'flight' | 'map' | 'photo' | 'lair' | 'fallen'
export class Game {
  readonly scene = new T.Scene()
  readonly cam = new T.PerspectiveCamera(58, 1, 0.28, 20000)
  readonly renderer: T.WebGPURenderer
  private look!: Look
  readonly journey = new Journey()
  private sky!: Atmosphere
  private terrain!: Terrain
  private dragon!: Dragon
  realm!: Realm
  flight!: Flight
  combat!: Combat
  private fx!: Effects
  hud: Hud
  active = false
  ready = false
  mode: Mode = 'flight'
  private keys = new Set<string>()
  mouse = new T.Vector2(0, -0.095)
  private steering = new T.Vector2()
  private left = false
  private right = false
  private looking = false
  private pointerPos = new T.Vector2()
  private time = 0
  private sunset = 0
  private elapsed = 0
  private previous = 0
  private count = 0
  fps = 0
  calls = 0
  mapT = 0
  waypoint: T.Vector3 | null = null
  selected: Site | null = null
  private allyTimer = 0
  private shoulder = 0
  private beam: Breath | null = null
  private profile = -1
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly ui: HTMLElement,
    readonly settings: Settings,
    readonly audio: GameAudio,
    readonly pause: () => void,
  ) {
    this.renderer = new T.WebGPURenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      forceWebGL: new URLSearchParams(location.search).has('webgl'),
    })
    this.hud = new Hud(this)
  }
  get gpu() {
    return 'isWebGPUBackend' in this.renderer.backend
  }
  get paused() {
    return !this.active || this.mode === 'lair' || this.mode === 'fallen' || this.mode === 'photo'
  }
  get nearLair() {
    return this.realm.lair.distanceTo(this.flight.pos) < 155
  }
  private get q() {
    return this.settings.quality
  }
  async initialize(ice: boolean, status: (phase: Word, pct: number) => void) {
    const r = this.renderer
    status('loadLand', 8)
    await r.init()
    if (this.gpu) r.lighting = new ClusteredLighting(64, 64, 16, 24)
    r.toneMapping = T.ACESFilmicToneMapping
    r.toneMappingExposure = 1.12
    r.outputColorSpace = T.SRGBColorSpace
    r.shadowMap.enabled = this.q > 0
    r.shadowMap.type = T.PCFShadowMap
    this.resize()
    await drawFrame()
    const land = new Heightfield()
    this.terrain = new Terrain(land)
    this.sky = new Atmosphere(this.scene, land)
    this.scene.add(this.terrain.root)
    status('loadLand', 31)
    await drawFrame()
    this.realm = new Realm(new Collision(land))
    this.flight = new Flight(this.realm.collision)
    this.flight.ice = ice
    this.scene.add(this.realm.root)
    status('loadLife', 52)
    await drawFrame()
    this.dragon = new Dragon()
    this.fx = new Effects(land.ground, this.gpu)
    this.combat = new Combat(this.realm, this.flight, this.fx, this.audio, this.journey, k =>
      this.hud.message(k),
    )
    this.scene.add(this.dragon.root, this.dragon.footKnight, this.fx.root, this.combat.root)
    this.look = new Look(r, this.scene, this.cam)
    status('loadFx', 68)
    await drawFrame()
    this.simulate(0)
    this.fx.prewarm(this.scene)
    await warmup(r, this.scene, this.cam, this.realm)
    status('loadFx', 86)
    await drawFrame()
    this.render()
    // Pre-create mounted and second element material pipelines before first input.
    this.flight.rider = true
    this.flight.ice = !ice
    this.simulate(0)
    await r.compileAsync(this.scene, this.cam)
    this.render()
    this.flight.rider = false
    this.flight.ice = ice
    const camp = restorePosition(this.flight, this.realm)
    if (camp) {
      this.time = camp.time
      this.sunset = camp.sunset
      this.waypoint = camp.marker
    }
    this.simulate(0)
    status('loadFx', 100)
    await drawFrame()
    this.render()
    this.bind()
    this.ready = true
    requestAnimationFrame(this.frame)
  }
  private resize = () => {
    const w = innerWidth,
      h = innerHeight
    const ratio = [0.69, 0.85, 1, 1.25, 1.5][this.q]
    this.renderer.setPixelRatio(Math.min(1.85, Math.max(1, devicePixelRatio) * ratio))
    this.renderer.setSize(w, h, false)
    this.cam.aspect = w / h
    this.cam.updateProjectionMatrix()
  }
  resume(ice?: boolean) {
    if (ice !== undefined) this.flight.ice = ice
    this.active = true
    this.previous = performance.now()
    this.inputReset()
    this.hud.open()
    this.canvas.focus({ preventScroll: true })
  }
  stop() {
    this.active = false
    this.inputReset()
    const f = this.flight
    this.audio.update(0, f.pos, f.yaw, 0, 0, false, false, null, true)
    this.save()
  }
  private save = () => {
    if (!this.ready) return
    this.journey.save()
    savePosition(this.flight, this.time, this.sunset, this.waypoint)
  }
  restart(ice: boolean) {
    this.inputReset()
    this.journey.reset()
    this.combat.reset()
    this.realm.life.reset()
    for (const b of this.realm.collision.list) this.realm.breakStructure(b, false)
    this.fx.reset()
    this.flight.reset()
    this.flight.rider = false
    this.flight.ice = ice
    this.time = this.sunset = this.mapT = this.allyTimer = this.shoulder = 0
    this.mouse.set(0, -0.095)
    this.waypoint = this.selected = null
    this.mode = 'flight'
    this.hud.clear()
    this.simulate(0)
    this.resume()
  }
  private inputReset = () => {
    this.left = this.right = this.looking = false
    this.keys.clear()
    this.steering.set(0, 0)
  }
  private bind() {
    window.addEventListener('pagehide', this.save)
    window.addEventListener('resize', this.resize)
    window.addEventListener('blur', () => {
      this.inputReset()
      if (this.active && this.mode === 'flight' && !this.mapT) this.pause()
    })
    window.addEventListener('keydown', e => {
      if (!this.active || e.metaKey || e.altKey) return
      if (e.ctrlKey && !['ControlLeft', 'ControlRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) return
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code))
        e.preventDefault()
      if (!e.repeat) this.press(e.code)
    })
    window.addEventListener('keyup', e => this.release(e.code))
    const c = this.canvas
    c.addEventListener('contextmenu', e => e.preventDefault())
    c.addEventListener('pointerdown', e => {
      if (!this.active || this.mode === 'fallen' || this.mode === 'lair') return
      c.setPointerCapture(e.pointerId)
      this.moveAim(e)
      if (this.mode === 'map') {
        this.mark()
        return
      }
      if (this.mode === 'photo' || e.button === 1 || e.pointerType === 'touch') {
        this.looking = true
        this.pointerPos.set(e.clientX, e.clientY)
        return
      }
      if (e.button === 2) this.right = true
      if (e.button === 0) this.left = true
    })
    c.addEventListener('pointermove', e => {
      if (!this.active) return
      if (this.looking) {
        const x = e.clientX - this.pointerPos.x,
          y = e.clientY - this.pointerPos.y
        if (this.mode === 'photo') {
          freeAngle.y -= x * 0.004
          freeAngle.x = clamp(freeAngle.x - y * 0.004, -1.54, 1.54)
        } else if (this.mode === 'flight') {
          this.flight.yaw -= x * 0.004
          this.steering.y = clamp(-y * 0.12, -1, 1)
        }
        this.pointerPos.set(e.clientX, e.clientY)
      } else if (e.pointerType !== 'touch') this.moveAim(e)
    })
    const up = (e: PointerEvent) => {
      this.looking = false
      this.steering.set(0, 0)
      if (e.button === 2) this.right = false
      if (e.button === 0) this.left = false
    }
    c.addEventListener('pointerup', up)
    c.addEventListener('pointercancel', this.inputReset)
    c.addEventListener('wheel', e => {
      if (this.active && this.mode === 'photo') {
        this.cam.fov = clamp(this.cam.fov + Math.sign(e.deltaY) * 3, 19, 90)
        this.cam.updateProjectionMatrix()
      }
    })
  }
  private moveAim(e: PointerEvent) {
    this.mouse.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2)
  }
  release(code: string) {
    this.keys.delete(code)
  }
  press(code: string) {
    const f = this.flight
    this.keys.add(code)
    if (this.mode === 'fallen') {
      if (code === 'Enter') {
        f.reset()
        this.change('flight')
        this.combat.bolts.forEach(b => (b.ttl = 0))
      }
      return
    }
    if (this.mode === 'lair') {
      if (code === 'Escape' || code === 'KeyB') this.change('flight')
      return
    }
    if (this.mode === 'photo') {
      if (code === 'Enter') this.photo()
      if (code === 'KeyP' || code === 'Escape') this.change('flight')
      return
    }
    if (code === 'KeyM' || (this.mode === 'map' && code === 'Escape')) {
      this.change(this.mode === 'map' ? 'flight' : 'map')
      return
    }
    if (this.mode !== 'flight' || this.mapT > 0) return
    switch (code) {
      case 'Escape':
        this.pause()
        break
      case 'KeyP':
        freeAngle.setFromQuaternion(this.cam.quaternion, 'YXZ')
        this.change('photo')
        break
      case 'KeyQ':
        f.ice = !f.ice
        write('ice', f.ice)
        this.audio.play(f.ice ? 'ice' : 'fire')
        this.hud.message(f.ice ? 'ice' : 'fire')
        break
      case 'KeyV':
        if (f.foot) f.dismount()
        f.rider = !f.rider
        this.audio.play(f.rider ? 'reins' : 'roar')
        this.hud.message(f.rider ? 'ride' : 'be')
        break
      case 'KeyE':
        f.land()
        break
      case 'KeyF':
        if (!f.dismount()) this.hud.message('needLand')
        else this.hud.message(f.foot ? 'foot' : 'ride')
        break
      case 'KeyX':
        this.combat.strike()
        break
      case 'KeyN':
        this.sunset += 165
        break
      case 'KeyB':
        if (this.nearLair) this.change('lair')
        else this.hud.message('needLair')
        break
    }
  }
  private change(mode: Mode) {
    this.mode = mode
    this.inputReset()
    this.hud.open()
    this.audio.update(0, this.flight.pos, this.flight.yaw, 0, 0, false, false, null, this.paused)
  }
  buy(id: Upgrade) {
    if (this.mode === 'lair' && this.nearLair && this.journey.buy(id)) {
      this.audio.play('quest')
      this.hud.open()
    }
  }
  select(site: Site) {
    this.selected = site
    this.hud.open()
  }
  travel() {
    if (!this.selected || this.mode !== 'map') return
    this.combat.replenish(this.selected)
    this.flight.jumpTo(this.selected)
    this.waypoint = null
    if (this.selected === 'sea') {
      const ship = this.realm.life.actors.find(a => a.kind === 'ship' && !a.dead)
      if (ship) this.flight.pos.copy(ship.root.position).add(new T.Vector3(0, 34, 131))
    }
    this.mouse.set(0, this.selected === 'sea' ? -0.082 : -0.12)
    this.change('flight')
  }
  private mark() {
    if (this.mapT < 1) return
    const ray = new T.Raycaster()
    ray.setFromCamera(this.mouse, this.cam)
    const q = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), new T.Vector3())
    if (!q) return
    for (let i = 0; i < 3; i++) {
      const level = this.realm.collision.land.floor(q.x, q.z)
      ray.ray.at((level - ray.ray.origin.y) / ray.ray.direction.y, q)
    }
    if (Math.abs(q.x) > 2000 || Math.abs(q.z) > 2000) return
    this.waypoint = q
    this.selected = null
    this.hud.open()
  }
  setMarker() {
    if (!this.selected) return
    const [x, z, h] = sites[this.selected]
    this.waypoint = new T.Vector3(x, h, z)
    this.change('flight')
  }
  private photo() {
    this.render()
    this.canvas.toBlob(blob => {
      if (!blob) return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = 'Absheron-' + Date.now() + '.png'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    })
  }
  private freeMove(dt: number) {
    const held = (code: string) => Number(this.keys.has(code))
    const speed = held('ShiftLeft') ? 128 : 23
    this.cam.quaternion.setFromEuler(freeAngle)
    this.cam.translateX((held('KeyD') - held('KeyA')) * speed * dt)
    this.cam.translateZ((held('KeyS') - held('KeyW')) * speed * dt)
    this.cam.position.y += (held('Space') - held('KeyC')) * speed * dt
    const p = this.cam.position
    p.y = clamp(p.y, this.realm.collision.land.floor(p.x, p.z) + 0.45, 7500)
  }
  private camera(dt: number) {
    const f = this.flight
    const dir = f.forward()
    const position = f.pos.clone()
    const vertical = f.foot ? 2.16 : f.rider ? 3.36 : 8.2
    position.y += vertical + (f.grounded ? 1 : 0)
    const arm = f.foot ? 4.85 : f.rider ? 2.95 : 24.5 + Math.abs(f.speed) * 0.045
    position.addScaledVector(dir, -arm)
    const shoulderGoal =
      !f.rider && this.mode === 'flight' && (this.left || this.right || this.keys.has('KeyR')) && !this.reduced
        ? 4.3
        : 0
    this.shoulder = T.MathUtils.damp(this.shoulder, shoulderGoal, 5, dt)
    position.add(
      new T.Vector3(f.foot || f.rider ? 0.62 : this.shoulder, this.shoulder * 0.3, 0).applyAxisAngle(
        new T.Vector3(0, 1, 0),
        f.yaw,
      ),
    )
    const target = f.pos.clone()
    target.y += f.foot ? 1.4 : 1.55
    const chase = this.realm.collision.camera(target, position)
    this.mapT = clamp(this.mapT + (this.mode === 'map' ? dt / 2.3 : -dt / 1.6) * (this.reduced ? 20 : 1))
    const k = smooth(0, 1, this.mapT)
    this.cam.position.copy(this.mapT ? mapCamera(chase, this.mapT, this.realm.collision) : chase)
    const pitch = (f.foot ? -0.08 : f.rider ? -0.17 : -0.165) + f.pitch * 0.46 - this.shoulder * 0.0018
    const mapFov = T.MathUtils.radToDeg(2 * Math.atan(0.397 / Math.min(1, this.cam.aspect)))
    this.cam.fov = (f.rider ? 68 : 56 + Math.abs(f.speed) * 0.055) * (1 - k) + mapFov * k
    this.cam.near = 0.28 + 9 * k
    this.cam.updateProjectionMatrix()
    this.cam.rotation.set(
      pitch * (1 - k) - PI * 0.5 * k,
      (Math.atan2(Math.sin(f.yaw), Math.cos(f.yaw)) + this.shoulder * 0.005) * (1 - k),
      f.bank * 0.13 * (1 - k),
      'YXZ',
    )
    this.cam.updateMatrixWorld()
  }
  private simulate(dt: number) {
    const f = this.flight,
      c = this.combat,
      d = this.dragon
    const play = this.mode === 'flight' && this.mapT === 0
    const t = (this.time += dt)
    if (play) {
      const was = f.grounded
      f.tick(dt, this.keys, this.steering.x, this.steering.y)
      if (!was && f.grounded) {
        this.audio.play('land')
        this.hud.message('landed')
        this.fx.burst('dust', f.pos)
      }
      if (this.waypoint && f.pos.distanceTo(this.waypoint) < 70) {
        this.waypoint = null
        this.hud.message('arrived')
      }
      if (
        Math.abs(f.speed) > 47 &&
        f.pos.y - this.terrain.land.floor(f.pos.x, f.pos.z) < 10 &&
        this.terrain.land.ground(f.pos.x, f.pos.z) > 1 &&
        Math.random() < dt * 7
      ) {
        this.fx.burst(
          'dust',
          f.pos.clone().add(new T.Vector3(0, -(f.pos.y - this.terrain.land.floor(f.pos.x, f.pos.z)), 0)),
          0.58,
        )
      }
    }
    const foot = f.foot
    const fire = play && (this.right || this.keys.has('KeyR') || (this.left && !f.rider)) && !foot
    const shot = play && f.rider && (this.left || this.keys.has('KeyZ'))
    d.root.position.copy(f.pos)
    if (foot) {
      d.root.position.add(new T.Vector3(Math.cos(t * 0.42) * 36, 24, Math.sin(t * 0.42) * 36))
      d.root.position.y = Math.max(
        d.root.position.y,
        this.realm.collision.at(d.root.position.x, d.root.position.z) + 13,
      )
    }
    d.root.rotation.set(foot ? 0 : f.pitch, foot ? -t * 0.42 + PI : f.yaw, foot ? 0.25 : f.bank, 'YXZ')
    d.footKnight.visible = foot
    d.footKnight.position.copy(f.pos)
    d.footKnight.rotation.y = f.yaw
    const clearance = f.pos.y - this.realm.collision.land.floor(f.pos.x, f.pos.z)
    d.update(dt, {
      time: t,
      rider: f.rider,
      ice: f.ice,
      walking: foot,
      grounded: f.grounded && !foot,
      speed: f.speed,
      pitch: f.pitch,
      bank: f.bank,
      attack: c.attack,
      shot: c.shot,
      breathing: fire,
      clearance: foot ? 30 : clearance,
    })
    this.camera(dt)
    this.realm.life.update(dt, t, f.pos, c.hidden || !play, (origin, target) => c.shoot(origin, target))
    const from = d.mouth.getWorldPosition(new T.Vector3())
    const hit = c.aim(this.cam, this.mouse)
    this.beam = fire
      ? { from, to: c.target.clone(), ice: f.ice, power: !!this.journey.data[f.ice ? 'crystal' : 'plasma'] }
      : null
    if (fire && hit) c.breathe(f.ice)
    if (shot && !c.shot) c.shoot(f.pos.clone().add(new T.Vector3(0, foot ? 1.4 : 2.2, 0)), c.target, true)
    if (foot && play && (this.allyTimer -= dt) < 0) {
      const enemy = this.realm.life.actors.find(
        a => (a.kind === 'ballista' || a.kind === 'ship') && !a.dead && a.root.position.distanceTo(f.pos) < 120,
      )
      if (enemy) c.shoot(from, enemy.root.position, true)
      this.allyTimer = 3
    }
    c.update(dt)
    const storm = windAt(t)
    this.realm.update(t, this.cam.position, this.q)
    this.terrain.update(t, this.q, this.cam.position)
    const daylight = dayAt(t + this.sunset)
    this.look.update(daylight, f.ice, dt)
    this.sky.update(t, daylight, this.cam, f.pos, storm, c.steam, this.q, t + this.sunset)
    this.fx.update(dt, t, this.cam.position, this.beam, c.fires, this.q)
    this.audio.update(
      dt,
      f.pos,
      f.yaw,
      f.speed,
      storm,
      f.rider,
      !f.grounded,
      fire ? (f.ice ? 'ice' : 'fire') : null,
      false,
      f.pitch,
      d.wingPhase,
    )
    if (f.hp <= 0) this.change('fallen')
  }
  private render() {
    this.renderer.info.reset()
    if (this.q >= 2) this.look.pipeline.render()
    else this.renderer.render(this.scene, this.cam)
    this.calls = this.renderer.info.render.drawCalls
  }
  private frame = (now: number) => {
    requestAnimationFrame(this.frame)
    if (!this.active || document.hidden) return
    const elapsed = Math.max(0, (now - this.previous) / 1000)
    const dt = Math.min(elapsed, 0.06)
    this.previous = now
    if (this.q !== this.profile) {
      this.profile = this.q
      this.renderer.shadowMap.enabled = this.q > 0
      this.resize()
    }
    if (this.mode === 'photo') this.freeMove(dt)
    else if (!this.paused) this.simulate(dt)
    else return
    this.render()
    this.count++
    this.elapsed += elapsed
    if (this.elapsed >= 0.65) {
      this.fps = Math.round(this.count / this.elapsed)
      this.elapsed = this.count = 0
    }
    this.hud.update()
  }
}
