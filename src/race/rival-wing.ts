import { Color, MathUtils } from 'three/webgpu'
import type { Rig } from '../dragon/rig'
import { section, vec, type Influence, type Knot } from '../dragon/sculpt'
import type { Racer } from './course'
import type { Hide } from './rival-model'

const { smoothstep } = MathUtils

// Each finger, including its knuckle, is a shared boundary of two sails.
// Paint and bind both sides from the same guide to keep the web closed.
interface Guide {
  path: Knot[]
  skin: (t: number) => Influence
}

function panel(shell: Hide, s: number, a: Guide, b: Guide, bow: number, web: Color, rim: Color) {
  const p = vec(),
    q = vec(),
    steps = 10,
    width = 6
  shell.membrane = true
  for (let j = 0; j <= steps; j++) {
    const f = j / steps
    for (let k = 0; k <= width; k++) {
      const u = k / width
      const span = Math.sin(Math.PI * u)
      const t = f - bow * span ** 0.68 * f ** 4
      const x = section(a.path, t),
        y = section(b.path, t)
      p.set(x[0], x[1], x[2]).lerp(q.set(y[0], y[1], y[2]), u)
      p.y += 0.27 * span * Math.sin(t * Math.PI)
      shell.tint.copy(web).lerp(rim, 0.75 * smoothstep(f, 0.8, 1))
      const shade = (0.52 + 0.81 * span) * (0.66 + 0.76 * f) * (j === 8 ? 0.49 : 1)
      const n = shell.vertex(p, a.skin(t), shade, u, f, b.skin(t), u)
      if (k && j) {
        const prev = n - width - 1
        if (s > 0) shell.quad(prev - 1, prev, n, n - 1)
        else shell.quad(prev, prev - 1, n - 1, n)
      }
    }
  }
  shell.membrane = false
}

export function wing(
  rig: Rig,
  shell: Hide,
  s: number,
  colors: { hide: number; web: number; horn: number },
  i: number,
) {
  const label = s < 0 ? 'L ' : 'R '
  const shoulder = rig.bone(label + 'Shoulder', [0.74 * s, 0.34, -1.37], rig.body)
  const elbow = rig.bone(label + 'Elbow', [3.17 * s, 0.68, -0.46], shoulder)
  const wrist = rig.bone(label + 'Wrist', [5.85 * s, 1.25, -3.33], elbow)
  const base: Knot = [5.85 * s, 1.25, -3.33, 0.22]
  const joint: Knot = [3.17 * s, 0.68, -0.46, 0.27]
  const hip: Knot = [0.34 * s, 0.08, 2.46, 0.1]
  shell.tint.setHex(colors.hide)
  shell.sweep(
    [[0.55 * s, 0.27, -1.43, 0.54], [1.68 * s, 0.56, -1.21, 0.48], joint],
    t => [0, shoulder.slot, Math.min(1, t * 3)],
    { sides: 10 },
  )
  const arm: Knot = [4.34 * s, 1.05, -1.54, 0.31]
  shell.sweep([joint, arm, base], elbow.slot, { sides: 9 })
  shell.tint.setHex(colors.horn)
  shell.sweep([base, [5.83 * s, 1.53, -3.86, 0.142], [5.69 * s, 2.01, -4.18, 0.004]], wrist.slot, {
    sides: 7,
    shade: f => 0.28 + f,
  })

  const lengths = [1.05, 0.94, 1.08]
  const outlines = [
    [9.93, 1.57, -4.19, 13.72, 0.11, -1.25 + 0.56 * i],
    [9.1, 1.21, -1.69, 11.56, -0.23, 2.66],
    [7.86, 0.92, -0.19, 8.65, -0.36, 5.29],
    [5.68, 0.84, 0.39, 5.12, -0.22, 5.74],
    [4.21, 0.75, 0.25, 2.53, -0.12, 4.33],
  ]
  const digits = outlines.map(([x, y, z], k) => rig.bone(label + 'Digit ' + k, [x * s, y, z], wrist))
  shell.tint.setHex(colors.hide)
  const guides: Guide[] = outlines.map(([x, y, z, px, py, pz], k) => {
    const radius = k === 0 ? 0.225 : 0.126
    const path: Knot[] = [
      [base[0], base[1], base[2], radius],
      [x * s, y, z, radius * 0.72],
      [s * px * lengths[i], py, pz * (1.11 - i * 0.09), 0.013],
    ]
    const skin = (f: number): Influence => [wrist.slot, digits[k].slot, smoothstep(f, 0.22, 0.71)]
    shell.sweep(path, skin, { sides: 6, steps: 5, shade: f => 0.73 + f })
    return { path, skin }
  })
  const web = new Color(colors.web),
    rim = new Color(colors.horn)
  const inner: Guide = {
    path: [base, arm, joint, [1.72 * s, 0.44, 1.12, 0.1], hip],
    skin: t => [elbow.slot, 0, smoothstep(t, 0.5, 0.92)],
  }
  guides.push(inner)
  for (let k = 0; k < digits.length; k++) {
    panel(shell, s, guides[k], guides[k + 1], (k === 0 ? 0.24 : 0.16) + 0.02 * i, web, rim)
  }
  panel(
    shell,
    s,
    { path: inner.path.slice(2), skin: t => inner.skin(0.5 + t * 0.5) },
    { path: [joint, [0.78 * s, 0.33, -1.26, 0.1], hip], skin: t => [shoulder.slot, 0, smoothstep(t, 0, 0.6)] },
    0,
    web,
    rim,
  )

  return (time: number, r: Racer, phase: number) => {
    const rush = smoothstep(r.speed, 26, 68)
    const stride = 1 - rush * (0.45 + 0.38 * Math.sin(0.91 * time + i))
    const stroke = (lag: number) => stride * (Math.sin(phase - lag) - 0.13 * Math.sin(2 * (phase - lag)))
    const rise = 0.08 + 0.53 * stroke(0)
    const lift = (1 - smoothstep(r.pos.y, 7, 14)) * Math.max(0, -0.03 - rise - s * r.bank)
    shoulder.rotation.set(
      0.1 * stroke(0.24),
      s * (0.13 * stroke(0) - 0.12 * rush),
      s * (rise + lift) - 0.17 * r.bank,
    )
    elbow.rotation.set(-0.12 * stroke(0.34), -s * 0.12 * stroke(1.07), s * 0.09 * stroke(0.81))
    wrist.rotation.set(
      0.12 * stroke(1.2),
      s * (0.1 * stroke(0.81) - 0.09 * rush),
      s * (-0.1 + 0.39 * stroke(1.24)),
    )
    for (let j = 0; j < digits.length; j++) {
      const wave = stroke(1.5 + 0.19 * j)
      digits[j].rotation.set(
        0.107 * wave,
        -s * 0.035 * wave,
        s * (0.14 * wave + 0.024 * Math.sin(5 * time + j)),
      )
    }
  }
}
