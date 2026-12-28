import * as THREE from 'three/webgpu'
import { normalMap, texture, vec3 } from 'three/tsl'
import { packFinish } from './patina'

// Pixel rect and nominal size in metres. Narrow decorative trims have their own
// density so the knotwork survives much closer inspection than a wall course.
export const trims = {
  ashlar: [0, 0, 3072, 3072, 40, 40],
  oak: [3072, 0, 1024, 1024, 4, 4],
  plaster: [3072, 1024, 1024, 1024, 10, 10],
  slate: [3072, 2048, 1024, 1024, 10, 10],
  mosaic: [0, 3072, 1024, 1024, 6, 6],
  stripe: [1024, 3072, 1024, 1024, 5, 5],
  relief: [2048, 3072, 2048, 256, 8, 1],
  girih: [2048, 3328, 2048, 256, 8, 1],
  smooth: [2048, 3584, 768, 512, 4, 2],
  pitch: [2816, 3584, 768, 512, 14, 9],
  gold: [3584, 3584, 256, 512, 1, 2],
  iron: [3840, 3584, 256, 512, 1, 2],
} as const

export type Trim = keyof typeof trims
const size = 4096

// Rasterise the same paths at quarter resolution. This keeps the mask at
// 4 MiB and avoids forcing a synchronous read of the full 4K colour canvas.
function surfaceMap() {
  const side = size / 4
  const ctx = paint(side)
  const { data } = ctx.getImageData(0, 0, side, side)
  for (const name of Object.keys(trims) as Trim[]) {
    const [x, y, w, h] = trims[name]
    packFinish(data, side, name, x / 4, y / 4, w / 4, h / 4)
  }
  const mask = new THREE.DataTexture(new Uint8Array(data.buffer), side, side)
  mask.name = 'Abşeron · səth relyefi, kələ-kötürlük və metal'
  mask.flipY = true
  mask.minFilter = THREE.LinearMipmapLinearFilter
  mask.magFilter = THREE.LinearFilter
  mask.generateMipmaps = true
  mask.anisotropy = 2
  mask.needsUpdate = true
  return mask
}

function paint(side: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side
  const mask = side < size
  const c = canvas.getContext('2d', { willReadFrequently: mask })!
  c.scale(side / size, side / size)
  // Deterministic. Mesh construction never consumes the gameplay RNG.
  let seed = 137
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function fill(color: string, x: number, y: number, w: number, h: number) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function region(name: Trim, paint: (width: number, height: number) => void) {
    const [x, y, w, h] = trims[name]
    c.save()
    c.translate(x, y)
    c.beginPath()
    c.rect(0, 0, w, h)
    c.clip()
    paint(w, h)
    c.restore()
  }

  region('ashlar', (w, h) => {
    fill('#78654f', 0, 0, w, h)
    const stone = ['#d3b68c', '#c4ab86', '#dfc69c', '#caba9f', '#e1ceac', '#cfbe9e', '#d9c199', '#bda98e']
    const course = h / 64
    for (let y = 0; y < h; y += course) {
      let x = -Math.floor(random() * 96)
      while (x < w) {
        const width = 54 + Math.floor(random() * 83)
        const gy = y + random() * 1.2
        const split = random() * 7 + 1.4
        const notch = random() < 0.24 ? 3 + random() * 7 : 0
        const lip = x + width * (0.3 + 0.4 * random())
        c.fillStyle = stone[Math.floor(random() * stone.length)]
        c.beginPath()
        c.moveTo(x + split, gy + 1)
        if (notch) {
          c.lineTo(lip - notch, gy + 1)
          c.lineTo(lip - 2, gy + notch * 0.76)
          c.lineTo(lip + 3, gy + notch * 0.53)
          c.lineTo(lip + notch, gy + 1)
        }
        c.lineTo(x + width - 4, gy + 1)
        c.lineTo(x + width - 1, gy + random() * 4 + 2)
        c.lineTo(x + width - 2, y + course - random() * 4 - 2)
        c.lineTo(x + width - 5, y + course - 1)
        c.lineTo(x + split, y + course - 1)
        c.lineTo(x + 1, y + course - split)
        c.lineTo(x + 1, gy + split)
        c.closePath()
        c.fill()
        fill('#37241338', x + 2, y + course - 4, width - 4, 3)
        fill('#fff1c76b', x + split, gy + 1, lip - x - split - notch, 2)
        fill('#fff1c765', lip + notch, gy + 1, x + width - lip - notch - 5, 1.6)
        // Small groups of eroded pores follow the limestone bedding.
        if (random() < 0.47) {
          const a = x + width * (0.15 + random() * 0.45)
          const b = y + 10 + random() * 26
          c.beginPath()
          for (let j = 0; j < 7; j++) {
            const u = a + width * random() * 0.32
            const v = b + 6 * random()
            c.moveTo(u, v)
            c.lineTo(u + random() * 6 + 1, v - 0.46)
            c.lineTo(u + 1, v + random() * 2.6 + 1)
          }
          c.fillStyle = '#4b351c63'
          c.fill()
        }
        if (random() < 0.24) {
          let a = x + random() * width
          c.strokeStyle = '#47321f65'
          c.beginPath()
          c.moveTo(a, y)
          for (let j = 1; j < 6; j++) {
            a += random() * 13 - 6.5
            c.lineTo(a, y + j * 6)
          }
          c.stroke()
        }
        x += width
      }
    }
    // Rain streaks cross the joints. The low courses retain salt and dirt.
    const stain = c.createLinearGradient(0, h - 137, 0, h)
    stain.addColorStop(0, '#58442e00')
    stain.addColorStop(0.72, '#58442e0c')
    stain.addColorStop(1, '#4c422c2e')
    c.fillStyle = stain
    c.fillRect(0, h - 137, w, 137)
    for (let i = 0; i < 750; i++) {
      const x = random() * w
      const y = Math.floor(random() * 64) * course
      c.fillStyle = random() < 0.8 ? '#674c391b' : '#fff6d224'
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + random() * 14 + 3, y)
      c.lineTo(x + 4, y + 20 + random() * 135)
      c.fill()
    }
  })

  region('oak', (w, h) => {
    fill('#442e20', 0, 0, w, h)
    for (let x = 0; x < w; x += 64) {
      fill(['#8a5a36', '#8f6240', '#986941', '#764c2e'][Math.floor(random() * 4)], x + 1, 0, 61, h)
      fill('#ae7e58', x + 2, 0, 2, h)
      fill('#3b201948', x + 57, 0, 4, h)
      for (let i = 0; i < 100; i++) {
        const y = random() * h
        const X = x + random() * 64
        c.lineWidth = 1 + random() * 2
        c.strokeStyle = random() > 0.25 ? '#321c1439' : '#edc38347'
        c.beginPath()
        c.moveTo(X, y)
        c.bezierCurveTo(X - random() * 7, y - 70, X + random() * 7, y - 80, X, y - random() * 240)
        c.stroke()
      }
      const a = x + 18 + random() * 27
      const b = 80 + random() * (h - 160)
      const angle = (random() - 0.5) * 0.16
      for (let i = 0; i < 4; i++) {
        c.beginPath()
        c.ellipse(a, b, 3 + i * 2.7, 7 + i * 5.4, angle, 0, Math.PI * 2)
        c.lineWidth = 1.6
        c.strokeStyle = i % 2 ? '#321c1445' : '#edc38342'
        c.stroke()
        if (!i) {
          c.fillStyle = '#321c1496'
          c.fill()
        }
      }
    }
  })
  region('slate', (w, h) => {
    fill('#594334', 0, 0, w, h)
    for (let y = 0; y < h; y += 32) {
      for (let x = y % 64 ? -16 : 0; x < w; x += 32) {
        fill(['#ab7152', '#916149', '#a76d4e', '#97634e'][Math.floor(random() * 4)], x, y, 31, 29)
        fill('#e4ac76', x + 2, y + 2, 2, 24)
      }
    }
  })
  region('mosaic', (w, h) => {
    fill('#14464c', 0, 0, w, h)
    for (let y = 0; y < h; y += 32) {
      for (let x = y % 64 ? -16 : 0; x < w; x += 32) {
        const rosette = (x + y / 2) % 256 === 0 || (x - y / 2) % 256 === 0
        fill(
          rosette ? '#bca367' : ['#398286', '#397679', '#4e8a88', '#509395'][Math.floor(random() * 4)],
          x,
          y,
          30.5,
          30.5,
        )
      }
    }
  })
  region('stripe', (w, h) => {
    fill('#faf8ee', 0, 0, w, h)
    for (let x = 0; x < w; x += 128) {
      fill('#a59679', x + 3, 0, 61, h)
      fill('#746547', x + 68, 0, 6, h)
      fill('#746547', x + 120, 0, 4, h)
    }
    for (let y = 0; y < h; y += 5) fill('#4c382121', 0, y, w, 2)
  })
  region('plaster', (w, h) => fill('#ecdaba', 0, 0, w, h))
  region('smooth', (w, h) => fill('#ebdfc7', 0, 0, w, h))

  region('pitch', (w, h) => {
    fill('#acaeb4', 0, 0, w, h)
    // Overlapping trowel marks. Exposed dark pitch catches the sky, while
    // sand and pale salt collect on the raised lips of the strokes.
    for (let i = 0; i < 490; i++) {
      const x = random() * w
      const y = random() * h
      const run = 24 + random() * 134
      c.beginPath()
      c.moveTo(x - run, y)
      c.quadraticCurveTo(x, y - random() * 24, x + run * 0.6, y + random() * 6 - 2)
      c.lineCap = 'round'
      c.lineWidth = 1 + random() * 12
      c.strokeStyle = random() < 0.56 ? '#302d2f1c' : '#f5e2c922'
      c.stroke()
    }
  })
  for (const metal of ['gold', 'iron'] as const) {
    region(metal, (w, h) => {
      fill(metal === 'gold' ? '#f3eada' : '#d9e0e4', 0, 0, w, h)
      for (let i = 0; i < 480; i++) {
        const x = random() * w
        const y = random() * h
        fill(random() > 0.52 ? '#785b472c' : '#fffff538', x - 32, y, random() * 90, 0.5 + random() * 1.5)
      }
    })
  }

  for (const glazed of [false, true]) {
    region(glazed ? 'girih' : 'relief', (w, h) => {
      fill(glazed ? '#185665' : '#937e60', 0, 0, w, h)
      const highlight = glazed ? '#e4bd61' : '#e5cda4'
      for (const y of [8, 27, 223, 242]) fill(highlight, 0, y, w, 6)
      for (let x = 0; x <= w; x += 256) {
        c.translate(x, h / 2)
        for (let r = 0; r < 8; r++) {
          c.rotate(Math.PI / 4)
          c.beginPath()
          c.moveTo(0, -35)
          c.lineTo(-23, -58)
          c.lineTo(0, -89)
          c.lineTo(23, -58)
          c.closePath()
          c.strokeStyle = highlight
          c.lineWidth = 7
          c.stroke()
        }
        c.strokeStyle = glazed ? '#6fb0ac' : '#c1aa89'
        c.lineWidth = 6
        c.strokeRect(-64, -64, 128, 128)
        c.rotate(Math.PI / 4)
        c.strokeRect(-64, -64, 128, 128)
        c.rotate(-Math.PI / 4)
        c.translate(-x, -h / 2)
      }
    })
  }

  // Wind pitting, patches of patina and porous grain in different frequency bands.
  const noise = document.createElement('canvas')
  noise.width = noise.height = 256
  const nc = noise.getContext('2d', { willReadFrequently: mask })!
  const sample = nc.createImageData(256, 256)
  for (let i = 0; i < sample.data.length; i += 4) {
    const t = Math.floor(random() * 255)
    sample.data[i] = sample.data[i + 1] = sample.data[i + 2] = t
    sample.data[i + 3] = 255
  }
  nc.putImageData(sample, 0, 0)
  c.globalCompositeOperation = 'overlay'
  const grain = c.createPattern(noise, 'repeat')!
  const bands = mask
    ? [[4, 0.145]]
    : [
        [1, 0.155],
        [4, 0.13],
        [10, 0.105],
        [46, 0.12],
        [164, 0.14],
      ]
  for (const [scale, opacity] of bands) {
    c.globalAlpha = opacity
    grain.setTransform(new DOMMatrix().scale(scale))
    c.fillStyle = grain
    c.fillRect(0, 0, size, size)
  }
  return c
}

function sheet() {
  const mask = surfaceMap()
  const atlas = new THREE.CanvasTexture(paint(size).canvas)
  atlas.name = 'Absheron · 4K limestone, oak, girih and tile'
  atlas.colorSpace = THREE.SRGBColorSpace
  atlas.anisotropy = 4
  return { atlas, mask }
}

let maps: ReturnType<typeof sheet> | undefined
const materials = new Map<boolean, THREE.MeshStandardNodeMaterial>()

export function masonryMaterial(near: boolean) {
  let mat = materials.get(near)
  if (!mat) {
    if (typeof document !== 'undefined') maps ??= sheet()
    mat = new THREE.MeshStandardNodeMaterial({
      name: near ? 'Carved limestone' : 'Limestone',
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 0.87,
      map: maps?.atlas ?? null,
      // The separate charcoal coating reuses this unmodified height source.
      bumpMap: near && maps ? maps.atlas : null,
      bumpScale: 0.46,
    })
    if (maps) {
      const surface = texture(maps.mask)
      mat.roughnessNode = surface.g
      mat.metalnessNode = surface.b
      // One packed lookup replaces the three height probes on close geometry.
      // Three derives the tangent frame from UVs, including rotated jambs.
      if (near) mat.normalNode = normalMap(vec3(surface.ra, 1))
    }
    materials.set(near, mat)
  }
  return mat
}
