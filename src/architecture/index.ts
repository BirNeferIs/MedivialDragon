import * as THREE from 'three/webgpu'
import { standardPole } from './details'
import { bridge, palace, roundTower, squareTower } from './fortress'
import { Mason } from './geometry'
import { animateStandards, wavingStandard, type Banner, type Standard } from './standards'
import { caravanserai, forge, house, market, mill, ovdan } from './village'

export type { Banner } from './standards'
export type StructureKind =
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
  palace,
  square: squareTower,
  round: roundTower,
  house,
  caravanserai,
  ovdan,
  forge,
  market,
  bridge,
  mill: (m, _t, _g, w) => mill(m, w),
}
const switches: Record<StructureKind, [number, number]> = {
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
  palace: [
    [-82, 46, 60, 17],
    [82, 46, 60, 17],
    [-82, 53, -60, 15],
    [82, 53, -60, 15],
    [-20, 43, 67, 11],
    [20, 43, 67, 11],
    [55, 58, 29.2, 20],
    [-55, 58, 29.2, 20],
  ],
  square: [[-6.21, 22, -6.94, 10]],
  round: [[-4.7, 25, -4.9, 10]],
  caravanserai: [
    [-5.71, 14.89, 18.6, 8],
    [5.71, 14.89, 18.6, 8],
  ],
}

// Positions in local metres, followed by desired flame height.
type FlameSocket = readonly [number, number, number, number]
const braziers: Partial<Record<StructureKind, FlameSocket[]>> = {
  palace: [
    [-13, 15.13, 77.2, 5],
    [13, 15.13, 77.2, 5],
    [-14, 41.13, 18, 4],
    [14, 41.13, 18, 4],
  ],
  round: [[5, 28.7, -3, 3.6]],
  forge: [[-4.02, 1.88, -0.27, 1.24]],
  bridge: [-128, -64, 0, 64, 128].flatMap(x => [-6.31, 6.31].map(z => [x, 54.46, z, 2.24] as const)),
}

export function fireSockets(kind: StructureKind): readonly FlameSocket[] {
  return braziers[kind] ?? []
}

// Mesh buffers and atlas materials are shared across settlements, while every
// gate, parapet and moving part has its own transform and visibility state.
const templates = new Map<StructureKind, THREE.LOD>()
const wheels = new Set<WeakRef<THREE.Mesh>>()

function makeLod(kind: StructureKind) {
  const lod = new THREE.LOD()
  lod.name = 'architecture-lod'
  const distances = [0, ...switches[kind]]
  for (const level of [0, 1, 2] as const) {
    const body = new Mason(level),
      teeth = new Mason(level),
      gate = new Mason(level),
      wheel = new Mason(level)
    build[kind](body, teeth, gate, wheel)
    if (!body.far) for (const pole of standards[kind] ?? []) standardPole(body, ...pole)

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

export function buildStructure(kind: StructureKind, banner: Banner): THREE.Group {
  let template = templates.get(kind)
  if (!template) {
    template = makeLod(kind)
    templates.set(kind, template)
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
    for (const pole of standards[kind] ?? []) object.add(wavingStandard(banner, pole))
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
