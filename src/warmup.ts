import * as THREE from 'three/webgpu'
import type { Realm } from './realm'
import type { Actor, ActorKind } from './life'

/**
 * Prepare every shared model and shader layout once, including the hidden
 * close-up LODs. Run before the first simulation tick, after Effects.prewarm.
 * The renderer schedules pipeline compilation in batches and yields between
 * them, so loading UI can keep painting during compilation.
 */
export async function warmup(
  renderer: THREE.WebGPURenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  realm: Realm,
): Promise<void> {
  const visibility = new Map<THREE.Object3D, boolean>()
  const culled: THREE.Object3D[] = []
  const lods: THREE.LOD[] = []
  const changed: Actor[] = []
  const representatives = new Set<THREE.Object3D>()
  const repeats = new Set<THREE.Object3D>()
  const structures = new Set<string>()
  for (const [b, group] of realm.structures) {
    const key = b.kind + '/' + group.userData.banner
    if (structures.has(key)) repeats.add(group)
    else representatives.add(group)
    structures.add(key)
  }
  const actors = new Map<ActorKind, number>()
  for (const a of realm.life.actors) {
    visibility.set(a.root, a.root.visible)
    if (a.dead || a.frozen || a.burning) continue
    const n = actors.get(a.kind) ?? 0
    actors.set(a.kind, n + 1)
    if (n > 2) repeats.add(a.root)
    else representatives.add(a.root)
    if (n === 1 || n === 2) changed.push(a)
  }
  const show = (o: THREE.Object3D, visible: boolean) => {
    if (o.visible === visible) return
    if (!visibility.has(o)) visibility.set(o, o.visible)
    o.visible = visible
  }
  const refresh = () => realm.life.update(0, 0, camera.position, true, () => {})
  try {
    // dt = 0 applies materials without AI, movement or projectiles. The ice
    // coating meshes stay in Life's cache, hidden until the first frost hit.
    const frozen = new Set<ActorKind>()
    for (const a of changed) {
      if (frozen.has(a.kind)) a.burning = true
      else {
        a.frozen = true
        frozen.add(a.kind)
      }
    }
    refresh()
    for (const group of repeats) show(group, false)
    for (const group of representatives) show(group, true)
    // Dragon attachments, the dismounted knight and terrain detail can all
    // start hidden. Their first use should not be a first shader build.
    for (const root of scene.children) {
      if (root !== realm.root && root instanceof THREE.Group) root.traverse(o => show(o, true))
    }
    scene.traverse(o => {
      if (o instanceof THREE.LOD) {
        if (o.autoUpdate) {
          lods.push(o)
          o.autoUpdate = false
        }
        for (const { object } of o.levels) show(object, true)
      }
    })
    // Include the off-camera representative casters in the shadow pass too.
    scene.traverseVisible(o => {
      if (o.frustumCulled && (o instanceof THREE.Mesh || o instanceof THREE.Sprite)) {
        culled.push(o)
        o.frustumCulled = false
      }
    })
    // Three may update the projection coordinate system on first use.
    await renderer.compileAsync(scene, camera.clone())
  } finally {
    for (const o of culled) o.frustumCulled = true
    for (const o of lods) o.autoUpdate = true
    for (const a of changed) a.burning = a.frozen = false
    refresh()
    for (const [o, visible] of visibility) o.visible = visible
  }
}
