import { CloudBank } from './clouds'
import * as T from 'three/webgpu'
import {
  cameraPosition,
  dot,
  max,
  mix,
  normalize,
  positionWorld,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
} from 'three/tsl'
import { random, noise, smooth, clamp, type Heightfield } from './land'

function skyNoise() {
  const size = 512,
    data = new Uint8Array(size * size * 4),
    rng = random(2903)
  for (let i = 0; i < size * size; i++) {
    const a = i % size,
      b = Math.floor(i / size)
    const u = a / size,
      v = b / size
    let y = 0
    for (let j = 0; j < 6; j++) {
      const scale = 8 * 2 ** j
      const x = u * scale,
        z = v * scale
      const e = (1 - u) * noise(x, z) + u * noise(x - scale, z)
      const f = (1 - u) * noise(x, z - scale) + u * noise(x - scale, z - scale)
      y += (e * (1 - v) + f * v) * 0.57 ** j
    }
    data.set([clamp(0.5 + y * 0.32) * 255, rng() > 0.998 ? rng() * 255 : 0, 0, 255], 4 * i)
  }
  const t = new T.DataTexture(data, size, size)
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.needsUpdate = true
  return t
}

export function softMap(cloud = false) {
  const n = 128,
    data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const x = ((i % n) / n) * 2 - 1,
      z = (Math.floor(i / n) / n) * 2 - 1,
      r = Math.hypot(x, z)
    const f = cloud
      ? noise(x * 3, z * 4) * 0.25 + noise(x * 12, z * 12) * 0.08 + noise(x * 23, z * 21) * 0.04
      : 0
    const a = smooth(1, 0.04, r) * (1 + f * 2.6)
    data.set([255, 255, 255, clamp(a) * 255], 4 * i)
  }
  const t = new T.DataTexture(data, n, n)
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
export class Atmosphere {
  private bank = new CloudBank()
  private dome: T.Mesh
  private sunDir = uniform(new T.Vector3(0.31, 0.18, -0.89).normalize())
  private zenith = uniform(new T.Color())
  private horizon = uniform(new T.Color())
  private day = uniform(1)
  private clock = uniform(0)
  private fog = new T.FogExp2(0xffdbad, 0.00065)
  private key = new T.DirectionalLight()
  private fill = new T.HemisphereLight()
  private clouds: T.InstancedMesh<T.PlaneGeometry, T.MeshBasicMaterial>
  private puffs: T.Vector3[] = []
  private temp = new T.Object3D()
  private ambient = new T.Color(0xf6ba82)
  private drift: T.InstancedMesh<T.PlaneGeometry, T.MeshBasicMaterial>
  private dunes: T.Vector3[] = []
  constructor(
    scene: T.Scene,
    private readonly land: Heightfield,
  ) {
    const map = skyNoise()
    const mat = new T.MeshBasicNodeMaterial({ side: T.BackSide, fog: false, depthWrite: false })
    const dir = normalize(positionWorld.sub(cameraPosition))
    const angle = dir.y.max(0.0)
    const shine = max(dot(dir, this.sunDir), 0)
    const sky = mix(this.horizon, this.zenith, smoothstep(0, 0.49, angle).pow(0.44))
    const light = vec3(1, 0.53, 0.21)
      .mul(this.day)
      .add(vec3(0.024, 0.061, 0.12))
    const glow = light.mul(
      shine
        .pow(9)
        .mul(0.53)
        .add(shine.pow(210).mul(1.28))
        .add(smoothstep(0.9995, 0.99969, shine).mul(11)),
    )
    const tx = dir.xz
      .div(angle.add(0.047))
      .mul(0.076)
      .add(vec2(0, this.clock.mul(0.0014)))
    const cloud = texture(map, tx)
      .r.mul(0.8)
      .add(texture(map, tx.mul(3.1)).r.mul(0.2))
    const birdsEye = smoothstep(0.02, 0.13, angle)
    const cover = smoothstep(0.49, 0.68, cloud).mul(birdsEye).mul(0.81)
    const lining = mix(this.horizon.mul(0.16), this.horizon.mul(1.52), cloud).add(glow.mul(0.4))
    const stars = texture(map, dir.xz.div(angle.add(0.5)).mul(1.45))
      .g.mul(birdsEye)
      .mul(this.day.oneMinus())
      .mul(4)
    mat.colorNode = mix(sky.add(glow).add(stars), lining, cover)
    this.dome = new T.Mesh(new T.SphereGeometry(14600, 48, 24), mat)
    this.dome.frustumCulled = false
    this.dome.renderOrder = -10
    const cm = new T.MeshBasicMaterial({
      map: softMap(true),
      color: 0xffebd4,
      transparent: true,
      depthWrite: false,
      opacity: 0.59,
      fog: false,
    })
    this.clouds = new T.InstancedMesh(new T.PlaneGeometry(), cm, 425)
    this.clouds.frustumCulled = false
    const rng = random(1942)
    const dust = new T.MeshBasicMaterial({
      map: cm.map,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    })
    this.drift = new T.InstancedMesh(new T.PlaneGeometry(), dust, 260)
    this.drift.frustumCulled = false
    scene.add(this.drift)
    const wind = random(5602)
    for (let i = 0; i < 260; i++) this.dunes.push(new T.Vector3(580 * wind(), wind(), 580 * wind()))
    for (let i = 0; i < 85; i++) {
      const a = 6.283 * rng(),
        d = i < 9 ? rng() * 615 : 1100 + rng() * 4100
      for (let j = 0; j < 5; j++)
        this.puffs.push(
          new T.Vector3(
            Math.sin(a) * d + 500 * rng() - 250,
            1590 + 420 * rng(),
            Math.cos(a) * d + 500 * rng() - 250,
          ),
        )
    }
    scene.fog = this.fog
    this.key.castShadow = true
    this.key.shadow.mapSize.setScalar(2048)
    this.key.shadow.normalBias = 0.35
    this.key.shadow.bias = -0.00023
    Object.assign(this.key.shadow.camera, {
      left: -205,
      right: 205,
      top: 205,
      bottom: -205,
      near: 10,
      far: 1540,
    })
    this.key.shadow.camera.updateProjectionMatrix()
    scene.add(this.bank.mesh, this.clouds, this.dome, this.key, this.key.target, this.fill)
  }
  private sand(t: number, pos: T.Vector3, storm: number, light: number, quality: number) {
    this.drift.visible = storm > 0.01 && pos.y - this.land.floor(pos.x, pos.z) < 390
    if (!this.drift.visible) return
    this.drift.material.opacity = 0.36 * storm
    this.drift.material.color.setHex(0x3d414e).lerp(this.ambient, light)
    let n = 0
    for (let i = 0; i < (quality > 0 ? 260 : 136); i++) {
      const s = this.dunes[i]
      const x = ((s.x - pos.x + 3190) % 580) + pos.x - 290
      const z = ((s.z + t * (24 + 12 * s.y) - pos.z + 3190) % 580) + pos.z - 290
      const y = this.land.ground(x, z)
      if (y < 3 || y > 160 || y > this.land.floor(x, z + 18) + 15) continue
      const o = this.temp
      o.position.set(x, y + 0.52 + s.y * (2.5 + 1.6 * Math.sin(s.x + t)), z)
      o.rotation.set(0, 1.2 + 0.5 * Math.sin(s.x), -0.06 * Math.cos(t + s.z))
      o.scale.set(70 + 85 * s.y, 5 + 17 * s.y, 1)
      o.updateMatrix()
      this.drift.setMatrixAt(n++, o.matrix)
    }
    this.drift.count = n
    this.drift.instanceMatrix.needsUpdate = true
  }
  update(
    t: number,
    light: number,
    cam: T.Camera,
    pos: T.Vector3,
    storm: number,
    steam: number,
    quality: number,
    solarTime: number,
  ) {
    const y = cam.position.y
    const map = smooth(2030, 4850, y)
    this.bank.update(t, light, y, quality)
    this.sand(t, pos, storm, light, quality)
    const phase = ((solarTime - 46) * Math.PI * 2) / 330
    this.sunDir.value.set(-0.4 * Math.sin(phase), 0.061 + 0.196 * Math.abs(Math.cos(phase)), -0.89).normalize()
    this.clock.value = t
    this.day.value = light
    this.horizon.value.setHex(0x29354e).lerp(this.ambient, light)
    this.zenith.value.setHex(0x061128).lerp(new T.Color(0x1b5988), light)
    this.dome.position.copy(cam.position)
    this.fog.color.copy(this.horizon.value).lerp(new T.Color(0xc8d3d4), steam)
    this.fog.density =
      (0.00061 + storm * 0.00124 + steam * 0.024 + smooth(390, 5, Math.abs(y - 1800)) * 0.0025) *
      (1 - map * 0.946)
    this.key.position.copy(pos).addScaledVector(this.sunDir.value, 790)
    this.key.target.position.copy(pos)
    this.key.color.setHex(0x93bfff).lerp(new T.Color(0xffd092), light)
    this.key.intensity = 0.58 + light * 3.19
    this.fill.color.setHex(0x6f90c2).lerp(new T.Color(0xfff2dc), light)
    this.fill.groundColor.setHex(0x403f58).lerp(new T.Color(0xb3876b), light)
    this.fill.intensity = 0.71 + light * 1.01
    this.clouds.visible = map < 0.99
    if (!this.clouds.visible) return
    const { material: m } = this.clouds
    m.color.setHex(0x495271).lerp(new T.Color(0xffecd6), light)
    m.opacity = (1 - map) * (0.28 + smooth(1100, 100, Math.abs(y - 1800)) * 0.1)
    this.clouds.count = quality ? 425 : 220
    for (let i = 0; i < this.clouds.count; i++) {
      const q = this.temp
      q.position.copy(this.puffs[i])
      q.position.z += Math.sin(t * 0.016) * 290
      q.quaternion.copy(cam.quaternion)
      q.scale.set(1800, 455 + Math.abs(Math.sin(i)) * 445, 1)
      q.updateMatrix()
      this.clouds.setMatrixAt(i, q.matrix)
    }
    this.clouds.instanceMatrix.needsUpdate = true
  }
}
