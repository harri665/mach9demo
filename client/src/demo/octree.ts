import * as THREE from 'three'

// Honeslty BVH might be a better to use than octree in this case #todo



// octree split the grid in to manageable boxed chunks. 
const SPLIT_AT = 8 // max # of parts in a box 
const MAX_DEPTH = 8 // max levels of boxes.

export interface Boxed {
  box: THREE.Box3
}

export interface OctreeNode<T extends Boxed> {
  box: THREE.Box3
  items: T[]
  children: OctreeNode<T>[]
}

export function buildOctree<T extends Boxed>(items: T[], box: THREE.Box3, depth = 0): OctreeNode<T> {
  const node: OctreeNode<T> = { box, items, children: [] }
  if (items.length <= SPLIT_AT || depth >= MAX_DEPTH) return node

  const mid = box.getCenter(new THREE.Vector3())
  const smaller: THREE.Box3[] = []
  for (const x of [0, 1]) {
    for (const y of [0, 1]) {
      for (const z of [0, 1]) {
        smaller.push(
          new THREE.Box3(
            new THREE.Vector3(x ? mid.x : box.min.x, y ? mid.y : box.min.y, z ? mid.z : box.min.z),
            new THREE.Vector3(x ? box.max.x : mid.x, y ? box.max.y : mid.y, z ? box.max.z : mid.z),
          ),
        )
      }
    }
  }


  const sorted: T[][] = smaller.map(() => [])
  node.items = []
  for (const item of items) {
    const home = smaller.findIndex((s) => s.containsBox(item.box))
    if (home === -1) node.items.push(item)
    else sorted[home].push(item)
  }

  for (let i = 0; i < 8; i++) {
    if (sorted[i].length > 0) node.children.push(buildOctree(sorted[i], smaller[i], depth + 1))
  }
  return node
}

export function queryPlane<T extends Boxed>(
  node: OctreeNode<T>,
  plane: THREE.Plane,
  found: T[],
  count: { tests: number },
): void {
  count.tests++
  if (!plane.intersectsBox(node.box)) return

  for (const item of node.items) {
    count.tests++
    if (plane.intersectsBox(item.box)) found.push(item)
  }
  for (const child of node.children) queryPlane(child, plane, found, count)
}
