import * as THREE from 'three'

// helpers to join the cut lines into closed loops and fill them in with tris (the red faces)


// take in line(S) with random ordered ports and returns ordered line(S) with loops of points
export function findLoops(lines: number[]): THREE.Vector3[][] {
  const points = new Map<string, THREE.Vector3>() // point name -> the point
  const linesAt = new Map<string, number[]>() // point name -> lines that touch it
  const ends: [string, string][] = [] // line -> names of its 2 ends

  // name a point by its exact numbers so lines that meet get the same name (crossing() makes them match exactly)
  function name(i: number): string {
    const key = lines[i] + ',' + lines[i + 1] + ',' + lines[i + 2]
    if (!points.has(key)) {
      points.set(key, new THREE.Vector3(lines[i], lines[i + 1], lines[i + 2]))
      linesAt.set(key, [])
    }
    return key
  }

  for (let i = 0; i < lines.length; i += 6) {
    const a = name(i)
    const b = name(i + 3)
    if (a === b) continue // line with no length, skip
    linesAt.get(a)!.push(ends.length)
    linesAt.get(b)!.push(ends.length)
    ends.push([a, b])
  }

  const used = ends.map(() => false)
  const loops: THREE.Vector3[][] = []

  // walk line to line until we get back to the start
  for (let first = 0; first < ends.length; first++) {
    if (used[first]) continue
    used[first] = true

    const start = ends[first][0]
    let here = ends[first][1]
    const loop = [points.get(start)!]

    while (here !== start) {
      loop.push(points.get(here)!)
      const next = linesAt.get(here)!.find((l) => !used[l])
      if (next === undefined) break // dead end, mesh has a gap
      used[next] = true
      here = ends[next][0] === here ? ends[next][1] : ends[next][0] // lines have no direction so take the other end
    }

    // only keep closed loops open ones have no inside to fill
    if (here === start && loop.length >= 3) loops.push(loop)
  }

  return loops
}

// fills the loops of one part with tris, leaving holes open
export function fillLoops(loops: THREE.Vector3[][], plane: THREE.Plane): number[] {
  // 2 directions that lie flat on the cutter
  const n = plane.normal
  const other = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
  const right = new THREE.Vector3().crossVectors(n, other).normalize()
  const up = new THREE.Vector3().crossVectors(n, right)

  // loops to 2D triangulateShape only works in 2D
  const flat = loops.map((loop) => loop.map((p) => new THREE.Vector2(p.dot(right), p.dot(up))))

  // for each loop which other loops is it inside. odd # = hole, even # = solid
  const around = flat.map((loop, i) => flat.map((_, j) => j).filter((j) => j !== i && isInside(loop[0], flat[j])))

  const out: number[] = []
  for (let i = 0; i < loops.length; i++) {
    if (around[i].length % 2 === 1) continue // hole dont fill

    // this loops holes are the ones 1 level inside it
    const holes: number[] = []
    for (let j = 0; j < loops.length; j++) {
      if (around[j].includes(i) && around[j].length === around[i].length + 1) holes.push(j)
    }

    // same order triangulateShape counts i outer loop then each hole
    const points = loops[i].concat(...holes.map((j) => loops[j]))
    const triangles = THREE.ShapeUtils.triangulateShape(flat[i], holes.map((j) => flat[j]))
    for (const corners of triangles) {
      for (const c of corners) out.push(points[c].x, points[c].y, points[c].z) // back to the 3D points
    }
  }
  return out
}

// is a 2D point inside a loop go right from the point and count edges crossed odd = inside
function isInside(p: THREE.Vector2, loop: THREE.Vector2[]): boolean {
  let inside = false
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i]
    const b = loop[(i + 1) % loop.length] // wraps so the last point joins the first
    if (a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) / (b.y - a.y)) * (b.x - a.x)) {
      inside = !inside
    }
  }
  return inside
}
