import { Contacts } from './geography/contact'
import { Spring } from './geography/spring'
import { eyeHeight } from './architecture/interior'
import * as T from 'three/webgpu'
import { Look } from './grade'
import { ClusteredLighting } from 'three/addons/lighting/ClusteredLighting.js'
import { warmup, finishWarmup, profileScale } from './warmup'
import { Terrain } from './terrain'
import { Outcrops } from './geography/outcrops'
import { Wakes } from './geography/wake'
import { Atmosphere } from './sky'
import { Heightfield, clamp, sites, smooth, type Site } from './land'
import { Collision, Flight, dayAt, mapCamera, windAt } from './flight'
import { RaceSession } from './race/session'
import { Rivals } from './race/rivals'
import { RaceMarkers } from './race/markers'
import { Chase } from './chase'
import { Atlas, atlasSlope } from './atlas'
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
  private contacts!: Contacts
  private readonly spring = new Spring()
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
  readonly atlas = new Atlas()
  readonly race = new RaceSession()
  private markers!: RaceMarkers
  private rivals!: Rivals
  private wakes!: Wakes
  waypoint: T.Vector3 | null = null
  selected: Site | null = null
  private allyTimer = 0
  private drinking = false
  private readonly chase = new Chase()
  private beam: Breath | null = null
  private profile = -1
  private readonly reducedQuery = matchMedia('(prefers-reduced-motion: reduce)')
  private get reduced() {
    return this.reducedQuery.matches || this.settings.reduced
  }
  private arrivalFocus: T.Vector3 | null = null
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
    // Keep a single lighting pipeline family. The Low profile disables
    // shadow updates and strength without invalidating all lit materials.
    r.shadowMap.enabled = true
    r.shadowMap.type = T.PCFShadowMap
    this.profile = this.q
    this.resize()
    await drawFrame()
    const land = new Heightfield()
    this.terrain = new Terrain(land)
    this.sky = new Atmosphere(this.scene, land)
    this.scene.add(this.terrain.root, this.spring.root)
    status('loadLand', 31)
    await drawFrame()
    this.realm = new Realm(new Collision(land, new Outcrops(this.terrain.rocks, land)))
    this.terrain.bindOpenings(this.realm.collision.list)
    this.flight = new Flight(this.realm.collision)
    this.flight.ice = ice
    this.scene.add(this.realm.root)
    status('loadLife', 52)
    await drawFrame()
    this.dragon = new Dragon((x, z, y) => this.realm.collision.at(x, z, y))
    this.contacts = new Contacts(
      land,
      this.realm.collision.list,
      this.realm.life.actors,
      this.terrain.rocks,
      this.dragon,
    )
    this.scene.add(this.contacts.root)
    this.fx = new Effects(land.ground, this.gpu, this.terrain.sea.mirror)
    this.combat = new Combat(this.realm, this.flight, this.fx, this.audio, this.journey, k =>
      this.hud.message(k),
    )
    this.markers = new RaceMarkers()
    this.wakes = new Wakes(land)
    this.scene.add(this.wakes.root)
    this.rivals = new Rivals(this.dragon)
    this.scene.add(this.rivals.root)
    this.scene.add(this.dragon.root, this.dragon.footKnight, this.fx.root, this.combat.root, this.markers.root)
    this.look = new Look(r, this.scene, this.cam)
    status('loadFx', 68)
    await drawFrame()
    this.simulate(0)
    this.fx.prewarm(this.scene)
    await warmup(r, this.scene, this.cam, this.realm, this.look, this.combat, pct => status('loadFx', pct))
    const camp = restorePosition(this.flight, this.realm)
    if (camp) {
      this.time = camp.time
      this.sunset = camp.sunset
      this.waypoint = camp.marker
    }
    this.simulate(0)
    status('loadFx', 97)
    await drawFrame()
    this.render()
    await finishWarmup(r)
    status('loadFx', 100)
    await drawFrame()
    this.bind()
    this.ready = true
    requestAnimationFrame(this.frame)
  }
  private resize = () => {
    const w = innerWidth,
      h = innerHeight
    this.renderer.setDrawingBufferSize(w, h, profileScale(this.q, devicePixelRatio))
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
    this.look.motion.update(0, 0, false)
    this.active = false
    this.inputReset()
    const f = this.flight
    this.audio.update(0, f.pos, f.yaw, 0, 0, false, false, null, true)
    this.save()
  }
  private save = () => {
    if (!this.ready) return
    this.journey.save()
    savePosition(this.race.home ?? this.flight, this.time, this.sunset, this.waypoint)
  }
  restart(ice: boolean) {
    this.inputReset()
    this.race.leave(this.flight)
    this.journey.reset()
    this.combat.reset()
    this.realm.life.reset()
    for (const b of this.realm.collision.list) this.realm.breakStructure(b, false)
    this.fx.reset()
    this.flight.reset()
    this.flight.rider = false
    this.flight.ice = ice
    this.time = this.sunset = this.mapT = this.allyTimer = 0
    this.mouse.set(0, -0.095)
    this.waypoint = this.selected = null
    this.arrivalFocus = null
    this.mode = 'flight'
    this.hud.clear()
    this.simulate(0)
    this.resume()
  }
  private inputReset = () => {
    this.atlas.cancel()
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
      if (
        this.mode === 'map' &&
        (e.code === 'Tab' || (e.code === 'Space' && e.target instanceof HTMLButtonElement))
      )
        return
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code))
        e.preventDefault()
      if (!e.repeat || (this.mode === 'map' && e.code.startsWith('Arrow'))) this.press(e.code)
    })
    window.addEventListener('keyup', e => this.release(e.code))
    const c = this.canvas
    c.addEventListener('contextmenu', e => e.preventDefault())
    c.addEventListener('pointerdown', e => {
      if (!this.active || this.mode === 'fallen' || this.mode === 'lair') return
      c.setPointerCapture(e.pointerId)
      this.moveAim(e)
      if (this.mode === 'map') {
        if (this.mapT === 1) this.atlas.begin(e.pointerId, e.clientX, e.clientY)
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
      if (this.mode === 'map') {
        this.atlas.drag(e.pointerId, e.clientX, e.clientY, innerWidth, innerHeight)
        return
      }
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
      if (this.mode === 'map' && this.atlas.release(e.pointerId)) {
        this.moveAim(e)
        this.mark()
      }
      this.looking = false
      this.steering.set(0, 0)
      if (e.button === 2) this.right = false
      if (e.button === 0) this.left = false
    }
    c.addEventListener('pointerup', up)
    c.addEventListener('pointercancel', this.inputReset)
    c.addEventListener('wheel', e => {
      if (this.active && this.mode === 'map' && this.mapT === 1 && !e.ctrlKey) {
        e.preventDefault()
        this.atlas.zoomBy(-e.deltaY, innerWidth, innerHeight, e.clientX, e.clientY)
        return
      }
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
    if (code === 'KeyT' && (this.mode === 'map' || !this.mapT)) {
      if (this.race.active) this.leaveRace()
      else this.startRace()
      return
    }
    if (this.race.active && code === 'Enter' && this.race.finished) {
      this.startRace()
      return
    }
    if (this.race.active && ['KeyE', 'KeyF', 'KeyB', 'KeyX', 'KeyQ'].includes(code)) return
    if (code === 'KeyM' || (this.mode === 'map' && code === 'Escape')) {
      if (this.race.active) this.leaveRace()
      if (this.mode !== 'map' && !this.mapT) {
        this.atlas.reset()
        this.atlas.labels = true
      }
      this.change(this.mode === 'map' ? 'flight' : 'map')
      return
    }
    if (this.mode === 'map') {
      this.atlas.press(code, innerWidth, innerHeight)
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
        if (f.foot && !f.dismount()) {
          this.hud.message('outside')
          break
        }
        f.rider = !f.rider
        this.audio.play(f.rider ? 'reins' : 'roar')
        this.hud.message(f.rider ? 'ride' : 'be')
        break
      case 'KeyE':
        f.land()
        break
      case 'KeyF':
        if (!f.dismount()) this.hud.message(f.foot ? 'outside' : 'needLand')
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
  startRace() {
    if (!this.race.active) this.save()
    this.race.launch(this.flight)
    this.combat.attack = this.combat.shot = 0
    for (const bolt of this.combat.bolts) bolt.ttl = 0
    this.mouse.set(0, -0.095)
    this.arrivalFocus = null
    this.hud.clear()
    this.change('flight')
    this.audio.play('click')
  }
  leaveRace() {
    if (!this.race.active) return
    this.race.leave(this.flight)
    this.markers.root.visible = false
    this.rivals.root.visible = false
    this.hud.clear()
    this.change('flight')
    this.save()
  }
  private change(mode: Mode) {
    this.mode = mode
    if (mode !== 'flight') {
      this.look.heat.update(this.time, 0, null, false)
      this.look.motion.update(0, 0, false)
    }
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
  get cistern() {
    const [x, z] = sites.village
    return this.realm.collision.cisterns.find(b => b.x === x + 44 && b.z === z - 34 && !b.broken)
  }
  get room() {
    if (this.selected === 'silk')
      return this.realm.collision.rooms.find(b => b.kind === 'caravanserai' && !b.broken)
    if (this.selected !== 'village') return
    const [x, z] = sites.village
    const rooms = this.realm.collision.rooms
    return (
      rooms.find(b => b.x === x - 22 && b.z === z + 39 && !b.broken) ??
      rooms.find(b => b.kind === 'house' && Math.abs(b.x - x) < 50 && Math.abs(b.z - z) < 40 && !b.broken)
    )
  }
  visitOnFoot(ovdan = false) {
    const b = ovdan && this.selected === 'village' ? this.cistern : this.room
    if (!b || this.mode !== 'map' || !this.flight.visitOnFoot(b)) return
    this.mouse.set(0, 0)
    this.arrivalFocus = this.waypoint = null
    this.change('flight')
    this.hud.clear()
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
    const [x, z, h] = sites[this.selected]
    this.arrivalFocus =
      this.selected === 'village'
        ? new T.Vector3(x - 22, h + 4.2, z + 44)
        : this.selected === 'silk'
          ? new T.Vector3(x - 14, h + 7, z + 22)
          : null
    this.change('flight')
  }
  private mark() {
    if (this.mapT < 1) return
    const ray = new T.Raycaster()
    ray.setFromCamera(this.mouse, this.cam)
    const q = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), new T.Vector3())
    if (!q) return
    for (let i = 0; i < 3; i++) {
      const level = Math.max(this.realm.collision.surface(q.x, q.z), 0)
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
    const speed =
      this.flight.foot &&
      (this.realm.collision.stairApproach(this.flight.pos) ||
        this.realm.collision.roomApproach(this.flight.pos))
        ? 3
        : held('ShiftLeft')
          ? 128
          : 23
    this.cam.quaternion.setFromEuler(freeAngle)
    this.cam.translateX((held('KeyD') - held('KeyA')) * speed * dt)
    this.cam.translateZ((held('KeyS') - held('KeyW')) * speed * dt)
    this.cam.position.y += (held('Space') - held('KeyC')) * speed * dt
    const p = this.cam.position
    const inside = this.realm.collision.interior(p.x, p.z, p.y)
    const lower = inside
      ? this.realm.collision.at(p.x, p.z, p.y)
      : Math.max(this.realm.collision.surface(p.x, p.z), 0)
    p.y = clamp(p.y, lower + 0.45, 7500)
    const clock = this.time + this.sunset
    this.sky.update(
      this.time,
      dayAt(clock),
      this.cam,
      this.flight.pos,
      windAt(this.time),
      this.combat.steam,
      this.q,
      clock,
    )
    this.contacts.update(this.cam.position, this.q)
    this.spring.update(this.time, this.cam.position, this.realm.collision.cisterns, dayAt(clock))
    this.wakes.update(
      0,
      this.time,
      this.flight,
      this.realm.life.actors,
      this.race,
      this.q,
      this.cam.position,
      dayAt(clock),
    )
  }
  private camera(dt: number) {
    const f = this.flight
    const cam = this.cam
    const aiming =
      this.mode === 'flight' &&
      !this.race.active &&
      !this.mapT &&
      (this.left || this.right || this.keys.has('KeyR') || (f.rider && this.keys.has('KeyZ')))
    this.chase.update(cam, f, dt, this.mouse, this.combat.target.distanceTo(cam.position), aiming, this.reduced)
    const stair = f.foot && this.realm.collision.stairApproach(f.pos)
    const room = f.foot && this.realm.collision.roomApproach(f.pos)
    if (room) {
      cam.position.copy(f.pos)
      cam.position.y += 1.65
      cam.fov = 78
      cam.rotation.set(room.kind === 'house' ? -0.054 : 0.034, f.yaw, 0, 'YXZ')
    }
    if (stair) {
      const dz = f.pos.z - stair.z
      cam.position.copy(f.pos)
      cam.position.y = stair.y + eyeHeight(dz)
      cam.fov = 74
      const pitch = -0.18 - 0.21 * Math.cos(f.yaw) * smooth(-3, 1, dz)
      cam.rotation.set(pitch, f.yaw, 0, 'YXZ')
    }
    this.mapT = clamp(this.mapT + (this.mode === 'map' ? dt / 2.3 : -dt / 1.6) * (this.reduced ? 20 : 1))
    const k = smooth(0, 1, this.mapT)
    if (k) {
      cam.position.copy(mapCamera(cam.position, this.mapT, this.realm.collision))
      const focus = smooth(0.64, 1, this.mapT)
      cam.position.x += this.atlas.x * focus
      cam.position.z += this.atlas.z * focus
      const zoom = 1 + (this.atlas.zoom - 1) * focus
      const mapFov = T.MathUtils.radToDeg(2 * Math.atan(atlasSlope / (Math.min(1, cam.aspect) * zoom)))
      cam.fov = T.MathUtils.lerp(cam.fov, mapFov, k)
      const yaw = Math.atan2(Math.sin(f.yaw), Math.cos(f.yaw))
      const offset = cam.rotation.y - f.yaw
      cam.rotation.set(
        cam.rotation.x * (1 - k) - PI * 0.5 * k,
        (yaw + Math.atan2(Math.sin(offset), Math.cos(offset))) * (1 - k),
        cam.rotation.z * (1 - k),
        'YXZ',
      )
    }
    cam.near = (stair || room ? 0.058 : 0.28) + 9 * k
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    if (this.arrivalFocus && !this.mapT && this.mode === 'flight') {
      const aim = this.arrivalFocus.project(cam)
      this.mouse.set(aim.x, aim.y)
      this.arrivalFocus = null
    }
  }
  private simulate(dt: number) {
    const f = this.flight,
      c = this.combat,
      d = this.dragon
    const play = this.mode === 'flight' && this.mapT === 0
    const adventure = play && !this.race.active
    const t = (this.time += dt)
    const storm = windAt(t)
    if (play) {
      const was = f.grounded
      if (adventure || this.race.racing) f.tick(dt, this.keys, this.steering.x, this.steering.y, storm)
      if (this.race.active) {
        const action = this.race.advance(dt, f)
        if (action === 'gate' || action === 'count') this.audio.play('click')
        else if (action === 'go') this.audio.play('launch')
        else if (action === 'finish') {
          this.audio.play('quest')
          this.inputReset()
          this.hud.open()
        }
      }
      if (!was && f.grounded) {
        this.audio.play('land')
        this.hud.message('landed')
        if (f.collision.surface(f.pos.x, f.pos.z) > 0) this.fx.burst('dust', f.pos)
        else if (f.collision.iceAt(f.pos.x, f.pos.z)) this.fx.burst('frost', f.pos, 0.55)
      }
      if (adventure && this.waypoint && f.pos.distanceTo(this.waypoint) < 70) {
        this.waypoint = null
        this.hud.message('arrived')
      }
    }
    const foot = f.foot
    const stair = foot && this.realm.collision.stairApproach(f.pos)
    const drink = !!stair && f.pos.z - stair.z < -3.32
    if (drink && adventure) {
      if (!this.drinking) this.audio.play('quest')
      f.hp = f.energy = 100
    }
    this.drinking = drink
    const fire = adventure && (this.right || this.keys.has('KeyR') || (this.left && !f.rider)) && !foot
    const shot = adventure && f.rider && (this.left || this.keys.has('KeyZ'))
    d.root.position.copy(f.pos)
    if (foot) {
      d.root.position.add(new T.Vector3(Math.cos(t * 0.42) * 36, 24, Math.sin(t * 0.42) * 36))
      d.root.position.y = Math.max(
        d.root.position.y,
        this.realm.collision.at(d.root.position.x, d.root.position.z) + 13,
      )
    }
    d.root.rotation.set(foot ? 0 : f.pitch, foot ? -t * 0.42 + PI : f.yaw, foot ? 0.25 : f.bank, 'YXZ')
    d.footKnight.visible = foot && !stair && !this.realm.collision.roomApproach(f.pos)
    d.footKnight.position.copy(f.pos)
    d.footKnight.rotation.y = f.yaw
    const clearance = f.pos.y - this.realm.collision.at(f.pos.x, f.pos.z, f.pos.y)
    d.update(dt, {
      time: t,
      aim: adventure ? this.mouse : undefined,
      wind: storm,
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
    if (adventure && foot && d.footContact) {
      const boot = f.pos.clone()
      boot.x += d.footContact * 0.219 * Math.cos(f.yaw)
      boot.z -= d.footContact * 0.219 * Math.sin(f.yaw)
      const stone =
        stair ||
        this.realm.collision.roomApproach(f.pos) ||
        f.pos.y > f.collision.land.floor(f.pos.x, f.pos.z) + 0.08
      this.audio.play(stone ? 'step' : 'sandStep', boot)
    }
    this.camera(dt)
    this.markers.update(t, this.race)
    this.rivals.update(dt, t, this.race, this.q)
    this.realm.life.update(dt, t, f.pos, c.hidden || !adventure, (origin, target) => c.shoot(origin, target))
    const from = d.mouth.getWorldPosition(new T.Vector3())
    const hit = !this.race.active && c.aim(this.cam, this.mouse)
    this.beam = fire
      ? {
          from,
          to: c.target.clone(),
          hit,
          ice: f.ice,
          power: !!this.journey.data[f.ice ? 'crystal' : 'plasma'],
        }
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
    this.realm.update(t, this.cam.position, this.q)
    this.contacts.update(this.cam.position, this.q)
    this.terrain.update(t, this.q, this.cam.position)
    const daylight = dayAt(t + this.sunset)
    this.spring.update(t, this.cam.position, this.realm.collision.cisterns, daylight)
    this.wakes.update(dt, t, f, this.realm.life.actors, this.race, this.q, this.cam.position, daylight)
    this.look.update(daylight, f.ice, dt, t + this.sunset)
    this.look.heat.update(t, dt, this.beam, play && this.q >= 2 && !this.reduced)
    this.look.motion.update(
      f.speed,
      f.bank,
      play && !foot && this.q >= 2 && !this.reduced && this.settings.motionBlur,
      f.pos,
    )
    this.sky.update(t, daylight, this.cam, f.pos, storm, c.steam, this.q, t + this.sunset)
    this.fx.wash(dt, f, d.wingPhase, storm, daylight, this.q, play)
    this.fx.update(dt, t, this.cam.position, this.beam, c.fires, this.q)
    this.audio.environment?.(
      this.terrain.land.ground,
      c.fires,
      this.beam,
      this.mapT,
      f.bank,
      clearance,
      foot ? d.root.position : undefined,
      this.realm.collision.iceAt,
    )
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
    this.terrain.sea.reflect(this.renderer, this.scene, this.cam, this.q)
    if (this.q >= 2) this.look.pipeline.render()
    else this.look.simple.render()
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
