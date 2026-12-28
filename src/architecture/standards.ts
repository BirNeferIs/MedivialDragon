import * as THREE from 'three/webgpu'
import { TAU } from './geometry'

export type Banner = 'shirvan' | 'safavid' | 'atabeg'
export type Standard = [x: number, y: number, z: number, width: number]

function silk(banner: Banner) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 320
  const c = canvas.getContext('2d')!
  const gold = '#ffe298'
  const ground = { shirvan: '#a01736', safavid: '#067052', atabeg: '#08759d' }[banner]
  c.fillStyle = ground
  c.fillRect(0, 0, 512, 320)

  function path(d: string, fill = gold, stroke = '', width = 2) {
    const shape = new Path2D(d)
    if (fill) {
      c.fillStyle = fill
      c.fill(shape)
    }
    if (stroke) {
      c.strokeStyle = stroke
      c.lineWidth = width
      c.stroke(shape)
    }
  }
  for (const y of [8, 29, 288, 309]) {
    c.fillStyle = gold
    c.fillRect(0, y, 512, 3)
  }
  for (let x = 0; x <= 512; x += 22) {
    for (const y of [19, 299]) {
      c.save()
      c.translate(x, y)
      c.rotate(Math.PI / 4)
      c.strokeRect(-4, -4, 8, 8)
      c.restore()
    }
  }
  c.fillRect(8, 0, 4, 320)
  c.fillRect(20, 0, 2, 320)

  if (banner === 'shirvan') {
    // A running gazelle on a forked crimson standard.
    path(
      'M184 158 Q204 128 256 158 Q283 171 310 131 L323 93 L350 87 L379 108 L370 118 L345 115 Q334 137 333 160 Q329 199 279 187 L222 175 L208 200 L173 207 L129 246 L115 242 L159 194 Z',
    )
    path(
      'M211 159 L143 175 L91 202 L74 200 L128 163 L192 146 Z M286 181 L351 202 L408 188 L397 201 L344 217 L283 193 Z M290 166 L360 154 L386 167 L420 158 L410 173 L377 181 L353 171 L311 184 Z',
    )
    path('M193 155 Q156 117 132 132 Q149 140 153 154 Z M320 107 L291 88 L320 94 Z')
    path('M333 95 Q295 65 260 67 M343 91 Q321 60 286 47', '', gold, 7)
    path('M343 99 L353 98 L349 103 Z', ground)
  } else if (banner === 'safavid') {
    c.save()
    c.translate(274, 140)
    for (let i = 0; i < 22; i++) {
      c.rotate(TAU / 22)
      path('M-5 -52 L0 -97 L5 -52 Z')
    }
    c.fillStyle = gold
    c.beginPath()
    c.arc(0, 0, 50, 0, TAU)
    c.fill()
    c.restore()
    path(
      'M195 159 Q219 123 269 148 Q306 152 330 135 Q374 118 375 163 L350 194 L383 230 L348 232 L314 188 Q257 182 226 206 L193 197 Z',
      gold,
      ground,
      6,
    )
    path('M169 105 L183 115 L206 108 L222 130 L236 137 L229 191 L209 214 L181 197 L176 169 L147 157 L154 129 Z')
    path('M153 140 L175 137 L167 145 Z M173 155 Q187 161 194 150', ground, ground)
    path(
      'M210 187 L188 230 L157 239 L166 249 L205 246 L242 178 Z M315 164 L305 201 L278 229 L253 232 L243 245 L284 247 L344 196 Z M196 178 L146 188 L127 161 L119 176 L134 203 L209 198 Z',
    )
    path(
      'M352 146 C419 148 426 109 386 97 Q381 119 399 122 M130 204 L101 97 Q94 79 100 58 M104 173 L145 162',
      '',
      gold,
      9,
    )
  } else {
    // Mirrored eagle, below a bow drawn across the breast.
    for (const reflection of [-1, 1]) {
      c.save()
      c.translate(256, 0)
      c.scale(reflection, 1)
      path(
        'M0 146 L24 95 L65 86 L89 108 L64 102 L39 117 L28 154 L75 125 L128 74 L176 55 L145 104 L113 117 L169 102 L152 133 L105 144 L160 140 L138 167 L90 164 L133 182 L101 193 L61 174 L27 192 L58 250 L19 218 L0 261 Z',
      )
      path('M54 95 L65 94 L60 98 Z', ground)
      path('M0 168 Q44 175 69 221 M0 208 L66 219', '', ground, 7)
      path('M0 171 Q45 177 70 224 M0 208 L68 222', '', gold, 3)
      c.restore()
    }
    path('M246 163 L256 142 L266 163 L260 160 L260 222 L252 222 L252 160 Z', ground)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

const cloth = new Map<Banner, THREE.Mesh>()

// All standards in the same wind share one deforming mesh per heraldry.
export function wavingStandard(banner: Banner, [x, y, z, width]: Standard) {
  let template = cloth.get(banner)
  if (!template) {
    const geo = new THREE.PlaneGeometry(1, 0.625, 24, 8)
    const position = geo.getAttribute('position') as THREE.BufferAttribute
    position.setUsage(THREE.DynamicDrawUsage)
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.5, 0, 0), 0.8)
    const fabric = new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide,
      roughness: 0.73,
      map: typeof document === 'undefined' ? null : silk(banner),
      emissive: 0x1c1004,
    })
    template = new THREE.Mesh(geo, fabric)
    template.name = 'standard-' + banner
    cloth.set(banner, template)
    moveCloth(template, banner, 0)
  }
  const mesh = template.clone()
  mesh.position.set(x + width * 0.007, y + width * 0.92, z)
  mesh.rotation.y = -0.29
  mesh.scale.setScalar(width)
  return mesh
}

function moveCloth(mesh: THREE.Mesh, banner: Banner, time: number) {
  const { position, uv } = mesh.geometry.attributes
  const phase = time * 4.3 + (banner === 'shirvan' ? 2 : banner === 'atabeg' ? 4 : 0)
  for (let i = 0; i < position.count; i++) {
    const v = uv.getY(i)
    const notch = banner === 'shirvan' ? 0.21 * (1 - Math.abs(v * 2 - 1)) : 0
    const u = uv.getX(i) * (1 - notch)
    const wave = Math.sin(u * 9.35 - phase + v * 1.34)
    const ripple = Math.sin(u * 18.2 - phase * 1.48 - v * 2.23)
    position.setXYZ(
      i,
      u * (0.94 + 0.02 * wave),
      (v - 0.5) * 0.625 - 0.07 * u + 0.047 * u * ripple,
      u * (0.151 * wave + 0.063 * ripple) + 0.011 * Math.sin(v * 18.3),
    )
  }
  position.needsUpdate = true
  mesh.geometry.computeVertexNormals()
}

export function animateStandards(time: number) {
  for (const [banner, mesh] of cloth) moveCloth(mesh, banner, time)
}
