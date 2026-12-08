import { describe, expect, test } from 'vitest'
import * as THREE from 'three'
import { fillLoops } from './fill.ts'

// cutter sits at z = 1, all the loops are on it
const cutter = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1)

// square loop starting at x, y
function square(x: number, y: number, size: number): THREE.Vector3[] {
  return [
    new THREE.Vector3(x, y, 1),
    new THREE.Vector3(x + size, y, 1),
    new THREE.Vector3(x + size, y + size, 1),
    new THREE.Vector3(x, y + size, 1),
  ]
}

// add up the area of the tris. dont care which tris three.js picks just the total
function area(tris: number[]): number {
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  let total = 0
  for (let i = 0; i < tris.length; i += 9) {
    a.fromArray(tris, i)
    b.fromArray(tris, i + 3)
    c.fromArray(tris, i + 6)
    total += new THREE.Triangle(a, b, c).getArea()
  }
  return total
}

describe('fillLoops', () => {
  test('fills a square', () => {
    const tris = fillLoops([square(0, 0, 10)], cutter)

    expect(area(tris)).toBeCloseTo(100)
  })

  test('leaves a hole unfilled', () => {
    const outer = square(0, 0, 10)
    const hole = square(3, 3, 4)

    const tris = fillLoops([outer, hole], cutter)

    expect(area(tris)).toBeCloseTo(100 - 16)
  })
})
