import assert from 'node:assert/strict'
import test from 'node:test'
import { Node } from 'three/webgpu'
import { vec4 } from 'three/tsl'
import BloomNode from 'three/addons/tsl/display/BloomNode.js'
import { radiance } from '../src/effects/radiance'

function graph(root: Node) {
  const nodes = new Set<Node>()
  root.traverse(node => nodes.add(node))
  return nodes
}

test('One half-resolution bloom samples the world while the final composite preserves motion and heat', () => {
  const world = vec4(7, 3.73, 0.68, 1)
  const refracted = vec4(0.1, 0.2, 0.3, 1)
  const composite = graph(radiance(world, refracted))
  const filters = [...composite].filter(node => node instanceof BloomNode)
  assert.equal(filters.length, 1)
  const [glow] = filters
  assert.equal(glow.getResolutionScale(), 0.5)
  assert.equal(glow.inputNode, world)
  assert.ok(composite.has(refracted))
  const { threshold, smoothWidth } = glow
  const extraction: unknown = glow.highPassFn({ input: world, threshold, smoothWidth })
  assert.ok(extraction instanceof Node)
  const source = graph(extraction)
  assert.ok(source.has(world) && !source.has(refracted))
  assert.ok(source.has(threshold) && source.has(smoothWidth))
  assert.ok(threshold.value >= 1 && smoothWidth.value >= 0.5)
  assert.ok(threshold.value + smoothWidth.value < 2)
  glow.dispose()
})
