import { describe, expect, test } from 'vitest'
import * as THREE from 'three'
import { findCut } from './cut.ts'

// cutter sits at z = 1
const cutter = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1)

// numbers -> points, sorted so which end comes first doesnt matter
function toPoints(numbers: number[]): number[][] {
  const points: number[][] = []
  for (let i = 0; i < numbers.length; i += 3) points.push(numbers.slice(i, i + 3))
  return points.sort((a, b) => a[0] - b[0])
}

describe('findCut', () => {
  test('returns the line where the cutter crosses a triangle', () => {
    // 1 corner under the cutter, 2 over it
    const tri = new Float32Array([0, 0, 0, 0, 0, 2, 2, 0, 2])

    const lines = findCut(tri, cutter)

    expect(lines).toHaveLength(6) // 1 line
    const [start, end] = toPoints(lines)
    // should cross halfway up both edges
    expect(start[0]).toBeCloseTo(0)
    expect(start[1]).toBeCloseTo(0)
    expect(start[2]).toBeCloseTo(1)
    expect(end[0]).toBeCloseTo(1)
    expect(end[1]).toBeCloseTo(0)
    expect(end[2]).toBeCloseTo(1)
  })

  test('returns nothing when the triangle is all on one side', () => {
    const tri = new Float32Array([0, 0, 5, 1, 0, 6, 0, 1, 7])

    expect(findCut(tri, cutter)).toEqual([])
  })
})
