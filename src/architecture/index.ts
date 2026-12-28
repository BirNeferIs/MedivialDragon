import * as THREE from 'three/webgpu'
import { city, cityFires } from './city'
import { housePatterns } from './household'
import { standardPole } from './details'
import { bridge, palace, roundTower, squareTower } from './fortress'
import { Mason } from './geometry'
import { maiden } from './maiden'
import { animateStandards, wavingStandard, type Banner, type Standard } from './standards'
import { bastions, roundRoof } from './survey'
import { altarFires, temple } from './temple'
import { caravanserai, forge, house, market, mill, ovdan } from './village'

export type { Banner } from './standards'
export type StructureKind =
  | 'city'
  | 'maiden'
  | 'temple'
  | 'palace'
  | 'square'
  | 'round'
  | 'house'
  | 'caravanserai'
  | 'ovdan'
  | 'forge'
  | 'market'
  | 'bridge'
  | 'mill'

const build: Record<StructureKind, (main: Mason, teeth: Mason, gate: Mason, wheel: Mason) => void> = {
  city,
  maiden,
  temple,
  palace,
  square: (m, t) => squareTower(m, t),
  round: (m, t) => roundTower(m, t),
  house: m => house(m),
  caravanserai,
  ovdan,
  forge,
  market,
  bridge,
  mill: (m, _t, _g, w) => mill(m, w),
}
const switches: Record<StructureKind, [number, number]> = {
  city: [324, 1230],
  maiden: [183, 696],
  temple: [173, 587],
  palace: [475, 1540],
  square: [210, 690],
  round: [210, 690],
  house: [100, 310],
  caravanserai: [180, 640],
  ovdan: [92, 280],
  forge: [75, 267],
  market: [93, 280],
  bridge: [330, 1150],
  mill: [103, 312],
}
const standards: Partial<Record<StructureKind, Standard[]>> = {
  city: bastions.map(([x, z, , h]) => [x - 2.7, h, z - 1.52, h === 33 ? 10 : 7.48]),
  maiden: [[-5.19, 28, -3.99, 6.4]],
  palace: [
    [-82, 46, 60, 17],
    [82, 46, 60, 17],
    [-82, 53, -60, 15],
    [82, 53, -60, 15],
    [-82, 41, 0, 12],
    [82, 41, 0, 12],
    [-20, 43, 67, 11],
    [20, 43, 67, 11],
    [55, 58, 29.2, 20],
    [-55, 58, 29.2, 20],
  ],
  square: [[-6.21, 22, -6.94, 10]],
  caravanserai: [
    [-5.71, 14.89, 18.6, 8],
    [5.71, 14.89, 18.6, 8],
  ],
}

const polesAt = (kind: StructureKind, site: string): Standard[] | undefined =>
  kind === 'round' ? [[-4.7, roundRoof(site), -4.9, 10]] : standards[kind]

// Positions in local metres, followed by desired flame height.
type FlameSocket = readonly [number, number, number, number]
const braziers: Partial<Record<StructureKind, FlameSocket[]>> = {
  temple: altarFires,
  ovdan: [
    [-1.76, -0.446, -0.6, 0.69],
    [1.76, -0.446, -0.6, 0.69],
  ],
  city: cityFires,
  palace: [
    [-13, 15.13, 77.2, 5],
    [13, 15.13, 77.2, 5],
    [-14, 41.13, 18, 4],
    [14, 41.13, 18, 4],
  ],
  forge: [[-4.02, 1.88, -0.27, 1.24]],
  bridge: [-128, -64, 0, 64, 128].flatMap(x => [-6.31, 6.31].map(z => [x, 54.46, z, 2.24] as const)),
}

export function fireSockets(kind: StructureKind, site?: string): readonly FlameSocket[] {
  if (kind === 'round') return [[5, roundRoof(site) + 3.7, -3, 3.6]]
  return braziers[kind] ?? []
}

// Mesh buffers and atlas materials are shared across settlements, while every
// gate, parapet and moving part has its own transform and visibility state.
const templates = new Map<string, THREE.LOD>()
const wheels = new Set<WeakRef<THREE.Mesh>>()

function makeLod(kind: StructureKind, variant: string, style: number) {
  const lod = new THREE.LOD()
  lod.name = 'architecture-lod'
  const distances = [0, ...switches[kind]]
  for (const level of [0, 1, 2] as const) {
    const body = new Mason(level),
      teeth = new Mason(level),
      gate = new Mason(level),
      wheel = new Mason(level)
    if (kind === 'house') house(body, style)
    else if (variant === 'ramana') squareTower(body, teeth, true)
    else if (kind === 'round') roundTower(body, teeth, variant === 'nardaran', roundRoof(variant))
    else build[kind](body, teeth, gate, wheel)
    if (!body.far) for (const pole of polesAt(kind, variant) ?? []) standardPole(body, ...pole)

    const tier = new THREE.Group()
    tier.name = kind + '-lod-' + level
    tier.add(body.mesh(kind + '-shell'))
    if (teeth.count) tier.add(teeth.mesh('battlements'))
    if (gate.count) tier.add(gate.mesh('gate'))
    if (wheel.count) {
      const mesh = wheel.mesh('mill-wheel')
      mesh.position.set(6.83, 2.97, 0)
      mesh.rotation.order = 'YXZ'
      mesh.rotation.y = Math.PI / 2
      tier.add(mesh)
    }
    tier.visible = level === 0
    lod.addLevel(tier, distances[level], 0.08)
  }
  return lod
}

// A whole line of heraldry follows one shared wind-deformed mesh. Instance
// the transforms so that a walled city costs a single cloth draw per tier.
function flyBanners(tier: THREE.Object3D, banner: Banner, poles: Standard[]) {
  if (poles.length === 1) {
    tier.add(wavingStandard(banner, poles[0]))
    return
  }
  const flags = poles.map(pole => wavingStandard(banner, pole))
  const batch = new THREE.InstancedMesh(flags[0].geometry, flags[0].material, flags.length)
  batch.name = flags[0].name
  for (const [i, flag] of flags.entries()) {
    flag.updateMatrix()
    batch.setMatrixAt(i, flag.matrix)
  }
  tier.add(batch)
}

export function buildStructure(kind: StructureKind, banner: Banner, site?: string, household = 0): THREE.Group {
  const style = household % housePatterns
  const variant =
    kind === 'house'
      ? 'house-' + style
      : (kind === 'square' && site === 'ramana') ||
          (kind === 'round' && (site === 'nardaran' || site === 'mardakanRound'))
        ? site
        : kind
  let template = templates.get(variant)
  if (!template) {
    template = makeLod(kind, variant, style)
    templates.set(variant, template)
  }
  const group = new THREE.Group()
  group.name = kind
  group.userData.kind = kind
  group.userData.banner = banner
  const lod = template.clone()
  group.add(lod)
  for (const { object } of lod.levels.slice(0, 2)) {
    const wheel = object.getObjectByName('mill-wheel')
    if (wheel instanceof THREE.Mesh) wheels.add(new WeakRef(wheel))
    const poles = polesAt(kind, variant)
    if (poles?.length) flyBanners(object, banner, poles)
  }
  return group
}

export function setGateOpen(group: THREE.Group, open: boolean) {
  group.traverse(node => {
    if (node.name === 'gate') node.visible = !open
  })
}

export function setBattlementsBroken(group: THREE.Group, broken: boolean) {
  group.traverse(node => {
    if (node.name === 'battlements') node.visible = !broken
  })
}

export function animateStructures(time: number) {
  animateStandards(time)
  for (const ref of wheels) {
    const wheel = ref.deref()
    if (wheel) wheel.rotation.z = time * 0.53
    else wheels.delete(ref)
  }
}
