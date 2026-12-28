import type { Node } from 'three/webgpu'
import { luminance, mix, safeHalfFloat, smoothstep, vec4 } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'

const peak = (rgb: Node<'vec3'>) => rgb.r.max(rgb.g).max(rgb.b)
const knee = 1.6

/** Extract light in the existing half-resolution pass, before refraction or motion. */
function beaconGlow(world: Node<'vec4'>) {
  const glow = bloom(world, 0.25, 0.15, 1.08)
  glow.smoothWidth.value = 0.8
  glow.highPassFn = ({ input, threshold, smoothWidth }) => {
    const rgb = safeHalfFloat(input).rgb
    const brightest = peak(rgb)
    // Red embers and blue ice can have very little photometric luminance.
    // A soft knee also keeps subpixel lanterns from snapping on and off.
    const energy = mix(luminance(rgb), brightest, 0.36)
    const mask = smoothstep(threshold, threshold.add(smoothWidth), energy)
    // Limit the spill of very hot sparks across distant mip levels.
    const attenuation = brightest.sub(knee).max(0).mul(0.21).add(1)
    return vec4(rgb.mul(mask.div(attenuation)), 1)
  }
  return glow
}

/** Preserve the channel ratios of HDR cores and leave diffuse detail untouched. */
export function radiance(world: Node<'vec4'>, refracted: Node<'vec4'>) {
  const lit = refracted.rgb.add(beaconGlow(world).rgb).max(0)
  const brightest = peak(lit)
  // Unit slope at the knee, asymptotic peak below 4 before the palette LUT.
  const excess = brightest.sub(knee).max(0)
  const shoulder = excess.div(excess.mul(0.43).add(1)).add(knee)
  return lit.mul(shoulder.div(brightest.max(knee)))
}
