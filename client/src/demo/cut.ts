import * as THREE from 'three'

// helpers to turn each mesh into a list of tris and find every trie the plane cross and returns where the cutter intersects 


// turns meshes into a list of triangles in world space
export function collectParts(root: THREE.Object3D): Float32Array[] {

  const parts: Float32Array[] = []
  const p = new THREE.Vector3()

  root.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return
    const corners = part.geometry.attributes.position
    const index = part.geometry.index
    const count = index ? index.count : corners.count
    const tris = new Float32Array(count * 3)

    for (let i = 0; i < count; i++) {
      // draco has a index buffer 
      const v = index ? index.getX(i) : i
      p.fromBufferAttribute(corners, v).applyMatrix4(part.matrixWorld)
      tris[i * 3] = p.x
      tris[i * 3 + 1] = p.y
      tris[i * 3 + 2] = p.z
    }
    parts.push(tris)
  })

  return parts
}

// for each tri how far is each corner from the cutter 
export function findCut(tris: Float32Array, plane: THREE.Plane): number[] {
  const n = plane.normal
  const out: number[] = []

  for (let t = 0; t < tris.length; t += 9) {
    // signed distance from the plane for corners A, B, C
    const da = n.x * tris[t] + n.y * tris[t + 1] + n.z * tris[t + 2] + plane.constant
    const db = n.x * tris[t + 3] + n.y * tris[t + 4] + n.z * tris[t + 5] + plane.constant
    const dc = n.x * tris[t + 6] + n.y * tris[t + 7] + n.z * tris[t + 8] + plane.constant

    const sa = da >= 0
    const sb = db >= 0
    const sc = dc >= 0
    if (sa === sb && sb === sc) continue // all on one side, no cut

    if (sa !== sb) crossing(tris, t, t + 3, da, db, out)
    if (sb !== sc) crossing(tris, t + 3, t + 6, db, dc, out)
    if (sc !== sa) crossing(tris, t + 6, t, dc, da, out)
  }

  return out
}

// where along the edge is the cutter intersecting 
function crossing(tris: Float32Array, i: number, j: number, di: number, dj: number, out: number[]): void {
  if (di < 0) return crossing(tris, j, i, dj, di, out)

  const k = di / (di - dj)
  out.push(
    tris[i] + (tris[j] - tris[i]) * k,
    tris[i + 1] + (tris[j + 1] - tris[i + 1]) * k,
    tris[i + 2] + (tris[j + 2] - tris[i + 2]) * k,
  )
}
