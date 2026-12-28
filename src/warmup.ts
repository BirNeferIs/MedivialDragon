import * as T from 'three/webgpu'
import type ClusteredLightsNode from 'three/addons/tsl/lighting/ClusteredLightsNode.js'
import type { Realm } from './realm'
import type { Combat } from './combat'
import type { Look } from './grade'
import type { Actor, ActorKind } from './life'

const scales = [0.69, 0.85, 1, 1.25, 1.5] as const
export const profileScale = (quality: number, density: number) =>
  Math.min(1.85, Math.max(1, density) * scales[quality])

function reserveLighting(renderer: T.WebGPURenderer, scene: T.Scene) {
  const node = renderer.lighting.getNode(scene)
  if (!('isClusteredLightsNode' in node)) return
  // Three grows clustered-light storage by replacing its buffer. That also
  // invalidates all lit materials. Reserve only the index grid for the largest
  // preset, then restore the active dimensions and compute dispatch size.
  const grid = node as ClusteredLightsNode
  const size = renderer.getSize(new T.Vector2())
  const peak = profileScale(scales.length - 1, globalThis.devicePixelRatio ?? 1)
  grid.setSize(Math.floor(size.x * peak), Math.floor(size.y * peak))
  renderer.getDrawingBufferSize(size)
  grid.setSize(size.x, size.y)
}

const paint = () => new Promise(resolve => requestAnimationFrame(resolve))

/** Prepare the single-sample HDR layout used by the water camera. A tiny
 * scratch target avoids reading from the actual reflection while writing it.
 * WebGL shares programs across sample counts. */
async function reflection(renderer: T.WebGPURenderer, scene: T.Scene, camera: T.Camera) {
  if (!('isWebGPUBackend' in renderer.backend)) return
  const target = new T.RenderTarget(2, 2, { type: T.HalfFloatType })
  const previous = renderer.getRenderTarget()
  const face = renderer.getActiveCubeFace()
  const mip = renderer.getActiveMipmapLevel()
  try {
    renderer.setRenderTarget(target)
    await renderer.compileAsync(scene, camera)
  } finally {
    renderer.setRenderTarget(previous, face, mip)
    target.dispose()
  }
}

/**
 * Run once after Effects.prewarm and before the first simulation tick.
 * Use the same scene, materials, camera, MSAA target and nested passes as play.
 * One triangle per mesh exercises driver-side first draws and shadow casters
 * without rasterizing every LOD, every field and every particle at once.
 */
export async function warmup(
  renderer: T.WebGPURenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  realm: Realm,
  look: Look,
  combat: Combat,
  progress: (pct: number) => void,
): Promise<void> {
  reserveLighting(renderer, scene)
  const visibility = new Map<T.Object3D, boolean>()
  const culled: T.Object3D[] = []
  const lods: T.LOD[] = []
  const changed: Actor[] = []
  const casters: T.InstancedMesh[] = []
  const instances = new Map<T.InstancedMesh | T.Sprite, number>()
  const ranges = new Map<T.BufferGeometry, number>()
  const repeats = new Set<T.Object3D>()
  const skipReflection: T.Object3D[] = []
  const structures = new Set<string>()
  const coated = new Map<T.Mesh, T.Material | T.Material[]>()
  let freeze: T.Group | undefined
  for (const [b, group] of realm.structures) {
    // Ramana and Mərdəkan can share a banner and building kind while using
    // different geometry. Only skip clones of the actual same model.
    const shell = group.getObjectByName(b.kind + '-shell')
    if (!(shell instanceof T.Mesh)) continue
    const key = shell.geometry.uuid + '/' + group.userData.banner
    if (structures.has(key)) {
      if (!freeze && b.kind === 'house') freeze = group
      else repeats.add(group)
    }
    structures.add(key)
  }
  const actors = new Map<ActorKind, number>()
  const models = new Set<T.BufferGeometry>()
  for (const a of realm.life.actors) {
    a.root.traverse(o => visibility.set(o, o.visible))
    if (a.dead || a.frozen || a.burning) continue
    // Camels and villagers have several mesh variants. Reserve a normal
    // instance of every model before borrowing clones for the two coatings.
    const first = a.root.getObjectByProperty('isMesh', true)
    if (first instanceof T.Mesh && !models.has(first.geometry)) {
      models.add(first.geometry)
      continue
    }
    const n = actors.get(a.kind) ?? 0
    actors.set(a.kind, n + 1)
    if (n < 2) changed.push(a)
    else repeats.add(a.root)
  }
  const show = (o: T.Object3D, visible: boolean) => {
    if (o.visible === visible) return
    if (!visibility.has(o)) visibility.set(o, o.visible)
    o.visible = visible
  }
  const refresh = () => realm.life.update(0, 0, camera.position, true, () => {})
  const ruins = [realm.ruinTemplate(false), realm.ruinTemplate(true)]
  try {
    scene.add(...ruins)
    // Zero elapsed time applies coatings without advancing AI or firing.
    const frozen = new Set<ActorKind>()
    for (const a of changed) {
      if (frozen.has(a.kind)) a.burning = true
      else {
        a.frozen = true
        frozen.add(a.kind)
      }
    }
    refresh()
    freeze?.traverse(o => {
      if (o instanceof T.Mesh) {
        coated.set(o, o.material)
        o.material = combat.frost
      }
    })
    scene.traverse(o => {
      show(o, !repeats.has(o))
      if (o instanceof T.LOD && o.autoUpdate) {
        lods.push(o)
        o.autoUpdate = false
      }
    })
    scene.traverseVisible(o => {
      if (!(o instanceof T.Mesh || o instanceof T.Sprite)) return
      if (
        o instanceof T.Sprite ||
        (!o.frustumCulled && o.renderOrder >= 0) ||
        (o instanceof T.InstancedMesh && o.count > 512)
      )
        skipReflection.push(o)
      if (o.frustumCulled) {
        culled.push(o)
        o.frustumCulled = false
      }
      if (o instanceof T.InstancedMesh && !o.castShadow && (o.receiveShadow || o.morphTexture)) {
        casters.push(o)
        o.castShadow = true
      }
      if (o instanceof T.InstancedMesh || o instanceof T.Sprite) {
        instances.set(o, o.count)
        o.count = 1
      }
      const geometry = o.geometry
      if (!ranges.has(geometry)) {
        ranges.set(geometry, geometry.drawRange.count)
        geometry.drawRange.count = 3
      }
    })
    progress(72)
    await look.world.compileAsync(renderer)
    progress(84)
    await paint()
    look.simple.render()
    progress(88)
    await paint()
    for (const o of skipReflection) show(o, false)
    await reflection(renderer, scene, camera)
  } finally {
    for (const [geometry, count] of ranges) geometry.drawRange.count = count
    for (const [o, count] of instances) o.count = count
    for (const o of casters) o.castShadow = false
    for (const o of culled) o.frustumCulled = true
    for (const o of lods) o.autoUpdate = true
    for (const [o, material] of coated) o.material = material
    for (const a of changed) a.burning = a.frozen = false
    refresh()
    for (const [o, visible] of visibility) o.visible = visible
    scene.remove(...ruins)
  }
  progress(93)
  await paint()
  // Both the expensive grade and the plain transform are now resident even
  // when the player starts on Low. Only the selected one runs during play.
  look.pipeline.render()
}

/** Drain submitted work exactly once behind the loading screen. Never block
 * the browser thread with gl.finish() or read pixels back from the scene. */
export async function finishWarmup(renderer: T.WebGPURenderer) {
  const backend = renderer.backend as { device?: { queue: { onSubmittedWorkDone(): Promise<void> } } }
  if (backend.device) return backend.device.queue.onSubmittedWorkDone()
  const gl = renderer.getContext() as WebGL2RenderingContext
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!fence) throw Error('WebGL could not create a loading fence')
  try {
    gl.flush()
    for (;;) {
      const result = gl.clientWaitSync(fence, 0, 0)
      if (result === gl.WAIT_FAILED) throw Error('WebGL failed while preparing the scene')
      if (result !== gl.TIMEOUT_EXPIRED) return
      await paint()
    }
  } finally {
    gl.deleteSync(fence)
  }
}
