import { describe, expect, test } from 'vitest'
import * as THREE from 'three'
import { buildOctree, queryPlane } from './octree.ts'

interface Item {
  id: number
  box: THREE.Box3
}

// seeded random so a fail can be rerun the same way
function seededRandom(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// small boxes all over a 100x100x100 space
function randomBoxes(count: number, random: () => number): Item[] {
  return Array.from({ length: count }, (_, id) => {
    const min = new THREE.Vector3(random() * 100, random() * 100, random() * 100)
    const size = new THREE.Vector3(0.5 + random() * 5, 0.5 + random() * 5, 0.5 + random() * 5)
    return { id, box: new THREE.Box3(min, min.clone().add(size)) }
  })
}

// half face z like the real cutter, half are random
function randomPlane(random: () => number, i: number): THREE.Plane {
  const point = new THREE.Vector3(random() * 100, random() * 100, random() * 100)
  const normal =
    i % 2 === 0
      ? new THREE.Vector3(0, 0, -1)
      : new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize()
  return new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point)
}

describe('queryPlane', () => {
  test('finds exactly the boxes a brute force check finds', () => {
    const random = seededRandom(42)
    const items = randomBoxes(500, random)
    const around = new THREE.Box3()
    for (const item of items) around.union(item.box)
    const tree = buildOctree(items, around)

    for (let i = 0; i < 50; i++) {
      const plane = randomPlane(random, i)

      const found: Item[] = []
      queryPlane(tree, plane, found, { tests: 0 })
      const expected = items.filter((item) => plane.intersectsBox(item.box))

      // sort the ids, tree gives them back in a different order. also catches doubles
      expect(found.map((item) => item.id).sort((a, b) => a - b)).toEqual(expected.map((item) => item.id))
    }
  })
})
