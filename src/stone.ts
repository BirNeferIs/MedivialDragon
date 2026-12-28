import * as T from 'three/webgpu'
import {
  cameraViewMatrix,
  mix,
  normalWorldGeometry,
  positionWorld,
  smoothstep,
  texture,
  uv,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl'
import { bedWidth, grainSlopes, grainWidth, limestoneMap } from './geography/microrelief'
import { seaLevel } from './geography/waves'

// Reconstruct the world gradient on all three projections. Use the same
// relative depths for metre-scale beds and their smaller weathered fragments.
function stoneLayer(p: T.Node<'vec3'>, w: T.Node<'vec3'>) {
  const map = limestoneMap()
  const x = texture(map, p.zy)
  const y = texture(map, p.xz)
  const z = texture(map, p.xy)
  const a = x.gb.mul(2).sub(1).mul(w.x)
  const b = y.gb.mul(2).sub(1).mul(w.y)
  const c = z.gb.mul(2).sub(1).mul(w.z)
  const gradient = vec3(b.x.add(c.x), a.y.add(c.y), a.x.add(b.y))
  const surface = x.ra.mul(w.x).add(y.ra.mul(w.y)).add(z.ra.mul(w.z))
  return { gradient, tint: surface.x, cavity: surface.y }
}

function bedrock() {
  const n = normalWorldGeometry
  const weights = n.mul(n).mul(0.76).add(0.08)
  // The periodic tile follows a slowly varying dip. The fine scale neither
  // lines up with the larger joints nor repeats on their spacing.
  const p = positionWorld
  const dip = p.yzx.mul(0.087).add(p.zxy.mul(0.109)).sin()
  const bed = stoneLayer(p.add(dip.mul(1.49)).div(bedWidth), weights)
  const detail = stoneLayer(p.sub(dip.mul(0.69)).div(2.87), weights)
  const cavity = mix(bed.cavity, detail.cavity, 0.37)
  return {
    tint: bed.tint.add(detail.tint.sub(0.8).mul(0.57)).max(0.06),
    gradient: bed.gradient.add(detail.gradient.mul(0.69)),
    roughness: cavity.mul(0.18).add(0.774).add(detail.tint.oneMinus().mul(0.091)),
    ao: cavity.mul(0.26).oneMinus(),
    pores: detail.tint.sub(0.8),
  }
}

function sediment(grain: T.DataTexture) {
  const slopes = grainSlopes(grain)
  // Bend between the comparatively sparse terrain vertices as well as
  // across them. A long, straight row of identical crests reads as a seam.
  const bend = positionWorld.xz.mul(0.37).sub(positionWorld.zx.mul(0.79)).sin()
  const coords = uv().add(bend.mul(0.0087))
  const base = texture(grain, coords)
  const macro = texture(slopes, coords).mul(2).sub(1)
  const across = vec2(0.96, 0.28)
  const along = vec2(-0.28, 0.96)
  const fineUV = vec2(coords.dot(across), coords.dot(along)).mul(5.73)
  const fine = texture(slopes, fineUV).mul(2).sub(1)
  const grit = base.g.sub(0.517)
  const dust = texture(grain, fineUV).g.sub(0.517)
  // Only the pale, low shore of the salt lakes carries the polygonal crust.
  const color = vertexColor()
  const brine = smoothstep(0.44, 0.73, color.b.div(color.r.max(0.1)))
    .mul(smoothstep(2.8, 8, positionWorld.y).oneMinus())
    .mul(smoothstep(0.3, 0.7, color.r))
  // The darker steppe and ochre slip faces retain fewer ripples.
  // Suppress the narrow slip faces before they alias during fast flight.
  const loose = smoothstep(0.34, 0.82, color.r)
  const gust = smoothstep(0.76, 0.897, base.a).mul(0.44).add(0.32)
  const footprint = coords.y.fwidth().mul(grainWidth)
  const near = smoothstep(0.015, 0.126, footprint).oneMinus()
  const wind = loose.mul(0.8).add(0.2).mul(gust)
  const wave = mix(macro.rg.mul(wind).mul(near), macro.ba, brine)
  const tiny = mix(fine.rg.mul(wind), fine.ba, brine).mul(smoothstep(0.012, 0.068, footprint).oneMinus())
  const slope = wave.add(across.mul(tiny.x).add(along.mul(tiny.y)).mul(0.39))
  const salt = base.b.sub(0.8165)
  const lip = salt.sub(grit.mul(0.32))
  const sand = mix(grit.mul(0.286).add(0.829), base.r, wind)
  return {
    gradient: vec3(slope.x, 0, slope.y),
    tint: mix(sand, salt.mul(1.44).add(0.829), brine).add(dust.mul(0.25)),
    roughness: mix(0.91, lip.mul(-0.78).add(0.665), brine).add(grit.mul(0.124)).add(dust.mul(0.095)),
    variation: grit.add(dust.mul(0.42)).add(base.a.sub(0.829).mul(1.92)),
    stone: smoothstep(0.044, 0.39, normalWorldGeometry.y.oneMinus())
      .mul(loose.mul(0.36).oneMinus())
      .mul(brine.oneMinus()),
  }
}

export function limestone(sand?: T.DataTexture) {
  const m = new T.MeshStandardNodeMaterial({ vertexColors: !!sand })
  const rock = bedrock()
  const beach = sand && sediment(sand)
  const tint = beach ? mix(beach.tint, rock.tint, beach.stone) : rock.tint
  const grain = beach ? mix(beach.variation, rock.pores, beach.stone) : rock.pores
  const dry = beach ? mix(beach.roughness, rock.roughness, beach.stone) : rock.roughness
  const slope = beach ? mix(beach.gradient, rock.gradient, beach.stone) : rock.gradient
  // Wetting darkens the surface, fills its depressions and narrows the
  // reflection lobe. Small height variations break up the drying front.
  const wet = smoothstep(0.23, 1.1, positionWorld.y.sub(seaLevel).add(grain.mul(0.59))).oneMinus()
  m.colorNode = vec3(tint.mul(wet.mul(0.31).oneMinus()))
  m.roughnessNode = mix(dry, grain.mul(0.16).add(0.285), wet).clamp(0.19, 1)
  m.aoNode = beach ? mix(1, rock.ao, beach.stone) : rock.ao

  // Project the gradient into the tangent plane before perturbing. A world
  // normal needs only the view matrix, even for non-uniformly scaled rocks.
  const n = normalWorldGeometry
  const gradient = slope.sub(n.mul(n.dot(slope))).mul(wet.mul(0.52).oneMinus())
  m.normalNode = n.sub(gradient).transformNormalByViewMatrix(cameraViewMatrix)
  return m
}
