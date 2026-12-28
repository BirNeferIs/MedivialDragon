import * as THREE from 'three/webgpu'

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
  smooth: [2048, 3584, 2048, 512, 8, 2],
} as const

export type Trim = keyof typeof trims
const size = 4096

function sheet() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d')!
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
    fill('#73604c', 0, 0, w, h)
    const stone = ['#cfb792', '#c4ab88', '#dbc8a8', '#caba9f', '#e1ceac', '#cfbe9e', '#dbc4a0', '#bda98e']
    const course = h / 64
    for (let y = 0; y < h; y += course) {
      let x = -Math.floor(random() * 96)
      while (x < w) {
        const width = 54 + Math.floor(random() * 83)
        const gy = y + random() * 1.2
        const split = random() * 7 + 1.4
        c.fillStyle = stone[Math.floor(random() * stone.length)]
        c.beginPath()
        c.moveTo(x + split, gy + 1)
        c.lineTo(x + width - 4, gy + 1)
        c.lineTo(x + width - 1, gy + random() * 4 + 2)
        c.lineTo(x + width - 2, y + course - random() * 4 - 2)
        c.lineTo(x + width - 5, y + course - 1)
        c.lineTo(x + 2, y + course - 1)
        c.lineTo(x + 1, gy + split)
        c.closePath()
        c.fill()
        fill('rgba(55,36,19,.23)', x, y + course - 4, width - 1, 3)
        fill('rgba(255,241,199,.46)', x + split, gy + 1, width - split - 5, 2.5)
        if (random() < 0.24) {
          let a = x + random() * width
          c.strokeStyle = 'rgba(62,40,20,.26)'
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
  })

  region('oak', (w, h) => {
    fill('#442e20', 0, 0, w, h)
    for (let x = 0; x < w; x += 64) {
      fill(['#8a5a36', '#8f6240', '#986941', '#764c2e'][Math.floor(random() * 4)], x + 1, 0, 61, h)
      fill('#ae7e58', x + 2, 0, 2, h)
      for (let i = 0; i < 100; i++) {
        const y = random() * h
        const X = x + random() * 64
        c.lineWidth = 1 + random() * 2
        c.strokeStyle = random() > 0.25 ? '#321c142b' : '#edc38333'
        c.beginPath()
        c.moveTo(X, y)
        c.bezierCurveTo(X - random() * 7, y - 70, X + random() * 7, y - 80, X, y - random() * 240)
        c.stroke()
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
  const nc = noise.getContext('2d')!
  const sample = nc.createImageData(256, 256)
  for (let i = 0; i < sample.data.length; i += 4) {
    const t = Math.floor(random() * 255)
    sample.data.set([t, t, t, 255], i)
  }
  nc.putImageData(sample, 0, 0)
  c.globalCompositeOperation = 'overlay'
  const grain = c.createPattern(noise, 'repeat')!
  for (const [scale, opacity] of [
    [1, 0.22],
    [3, 0.16],
    [10, 0.12],
    [46, 0.12],
    [164, 0.14],
  ]) {
    c.globalAlpha = opacity
    grain.setTransform(new DOMMatrix().scale(scale))
    c.fillStyle = grain
    c.fillRect(0, 0, size, size)
  }
  const atlas = new THREE.CanvasTexture(canvas)
  atlas.name = 'Absheron · 4K limestone, oak, girih and tile'
  atlas.colorSpace = THREE.SRGBColorSpace
  atlas.anisotropy = 4
  return atlas
}

let atlas: THREE.Texture | undefined
const materials = new Map<boolean, THREE.MeshStandardMaterial>()

export function masonryMaterial(near: boolean) {
  let mat = materials.get(near)
  if (!mat) {
    if (typeof document !== 'undefined') atlas ??= sheet()
    mat = new THREE.MeshStandardMaterial({
      name: near ? 'Carved limestone' : 'Limestone',
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 0.87,
      map: atlas ?? null,
      // The warm stone channel doubles as micro-relief only on close geometry.
      bumpMap: near && atlas ? atlas : null,
      bumpScale: 0.46,
    })
    materials.set(near, mat)
  }
  return mat
}
