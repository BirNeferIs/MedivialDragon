import * as T from 'three/webgpu'
import { cameraPosition, fog, mix, positionWorld, smoothstep, vec3 } from 'three/tsl'
import { smooth } from './land'

const hazeHeight = 290

// A density proportional to 1/(1 + altitude/H)^2 has a particularly cheap
// line integral. The mean along a straight ray is the product of one factor
// per endpoint. Evaluate the eye term once, including for horizontal rays.
export function airColumn(out: T.Vector4, height: number, storm: number, steam: number) {
  const y = Math.max(0, height)
  const flight = 1 - smooth(2400, 4900, y)
  const marine = 1 / (1 + y / hazeHeight)
  const dust = storm * (1 - smooth(250, 1300, y))
  const vapour = steam * (1 - smooth(160, 550, y))
  return out.set(
    0.000014 * (1 - flight) + (0.000244 / (1 + y / 1800)) * flight,
    (0.00046 + 0.00142 * dust) * marine * flight,
    dust,
    vapour,
  )
}

export function aerialPerspective(
  column: T.Node<'vec4'>,
  horizon: T.Node<'vec3'>,
  aureole: T.Node<'vec3'>,
  sky = horizon,
) {
  const ray = positionWorld.sub(cameraPosition)
  const marine = positionWorld.y.max(0).div(hazeHeight).add(1).reciprocal()
  const distance = ray.length()
  // Boiling water surrounds the dragon locally. Once a sight line leaves
  // that plume only the cooler background atmosphere keeps accumulating.
  const steam = smoothstep(3, 80, distance).mul(column.w).mul(0.82)
  const depth = distance.mul(column.x.add(column.y.mul(marine))).add(steam)
  // Leave the rider and nearby combat clear. The extra long-range term
  // softens the edge of the sea even from well above the inversion.
  const opacity = depth.mul(depth.add(0.2)).negate().exp().oneMinus()
  const far = smoothstep(8500, 16500, ray.xz.length())
  const haze = mix(opacity, 1, far)
  const veil = mix(haze.mul(haze), 1, column.z.mul(0.63).max(column.w))
  const blue = horizon.mul(vec3(0.51, 0.73, 1.02))
  // The high western ridge subtends several degrees from sea level.
  // Follow the sky's elevation gradient above it, right down to the horizon.
  const backdrop = mix(horizon, sky, smoothstep(1100, 3100, distance))
  return fog(mix(blue, backdrop.add(aureole), veil), haze)
}
