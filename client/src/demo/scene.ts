import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { buildOctree, queryPlane } from './octree.ts'
import { collectParts, findCut } from './cut.ts'
import { findLoops, fillLoops } from './fill.ts'

// models you can pick from the drop down
export const MODELS = {
  train: '/models/Train.glb',
  truck: '/models/Tent3.glb',
} as const
export type ModelName = keyof typeof MODELS

// what the drop down shows. both = trains and trucks parked in turns like a checkerboard
export type ModelChoice = ModelName | 'both'
export const CHOICES: Record<ModelChoice, string> = {
  train: 'train',
  truck: 'truck',
  both: 'train + truck',
}

function modelsFor(choice: ModelChoice): ModelName[] {
  return choice === 'both' ? ['train', 'truck'] : [choice]
}

export interface SceneOptions {
  model: ModelChoice
  size: number // trucks per row and per column
  rotate: boolean // random spin for every truck
}

export interface SceneHandle {
  setOptions(options: SceneOptions): void
  stop(): void
}

interface PartObject {
  tris: Float32Array
  place: THREE.Matrix4 // where this truck sits: moved + turned
  back: THREE.Matrix4 // opposite of place, takes the cutter back to the stored truck
  model: ModelName
  part: number
  box: THREE.Box3
}

// one model, loaded and measured once
interface LoadedModel {
  root: THREE.Object3D
  one: THREE.Box3
  parts: Float32Array[]
  partBoxes: THREE.Box3[]
}

export function startScene(mount: HTMLElement, slider: HTMLInputElement, stats: HTMLElement): SceneHandle {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  // clipping planes on materials are ignored unless this is on
  renderer.localClippingEnabled = true
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(mount.clientWidth, mount.clientHeight)
  mount.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x14171c)
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture

  const camera = new THREE.PerspectiveCamera(45, mount.clientWidth / mount.clientHeight, 0.1, 1000)
  const controls = new OrbitControls(camera, renderer.domElement)

  //new cutter
  const cut = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)

  // the box around the whole lot of trucks. it grows as each truck is parked
  const box = new THREE.Box3()
  let options: SceneOptions = { model: 'train', size: 5, rotate: false }

  // all objects and which arry item they belong to
  const objects: PartObject[] = []
  let tree = buildOctree<PartObject>([], box)

  // every parked truck goes in here so a rebuild can clear them all at once
  const lot = new THREE.Group()
  scene.add(lot)

  // yellow outline for the cut
  const outline = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0xffc400, depthTest: false }),
  )
  scene.add(outline)

  // the filled faces (RED )
  const faces = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({ color: 0xd9482b, side: THREE.DoubleSide }),
  )
  scene.add(faces)

  // move cutter when slider modes 0-1
  function moveCut() {
    const startTime = performance.now()
    cut.constant =THREE.MathUtils.lerp(box.min.z, box.max.z, Number(slider.value))

    // find which objects are touched by the cutting plane
    const touched: PartObject[] = []
    const count = { tests: 0 }
    queryPlane(tree, cut, touched, count)

    // cut every touched part and collect all the lines
    const allLines: number[] = []
    const allFill: number[] = [] // al the filled faces
    const local = new THREE.Plane()

    // cache: cuts made this move, by name. starts empty every move so it never grows
    const cache = new Map<string, { lines: number[]; fill: number[] }>()
    let made = 0
    let reused = 0
    let cutTime = 0 // ms spent making new cuts

    for (const { tris, place, back, model, part } of touched) {
      // i only store 1 copy of the scene so cut it and then shift it back to its grid posiiton.
      local.copy(cut).applyMatrix4(back)

      // same part + same cutter spot = same cut, so trains in the same row reuse it
      const name = model + ' ' + part + ' at ' + [local.normal.x, local.normal.y, local.normal.z, local.constant].map((v) => v.toFixed(5)).join(',')
      let result = cache.get(name)
      if (result) {
        reused++
      } else {
        const cutStart = performance.now()
        const lines = findCut(tris, local)
        // find all the loops and fill them
        result = { lines, fill: fillLoops(findLoops(lines), local) }
        cache.set(name, result)
        made++
        cutTime += performance.now() - cutStart
      }

      addPlaced(allLines, result.lines, place)
      addPlaced(allFill, result.fill, place)
    }

    // hover over the slider to read these
    // slider.title = `${touched.length} of ${objects.length} objects touched ${count.tests} box checks ${made} cuts made ${reused} reused`

    // swap the new lines in for the old ones
    show(outline, allLines)
    show(faces, allFill)

    // stats box: update time and what the cache saved (saved time is a guess: avg cut time x reused)
    const total = made + reused
    const percent = total ? Math.round((reused / total) * 100) : 0
    const savedTime = made ? (cutTime / made) * reused : 0
    stats.textContent =
      `update ${(performance.now() - startTime).toFixed(1)} ms\n` +
      `cache reused ${reused} of ${total} cuts (${percent}%)\n` +
      `cache saved ~${savedTime.toFixed(1)} ms`
  }

  // replace what an object draws with a new list of points
  function show(object: THREE.Mesh | THREE.LineSegments, numbers: number[]): void {
    object.geometry.dispose()
    object.geometry = new THREE.BufferGeometry()
    object.geometry.setAttribute('position', new THREE.Float32BufferAttribute(numbers, 3))
  }

  // copy a list of points onto the end of another moved over by `place`
  function addPlaced(target: number[], numbers: number[], place: THREE.Matrix4): void {
    const e = place.elements
    for (let i = 0; i < numbers.length; i += 3) {
      const x = numbers[i]
      const y = numbers[i + 1]
      const z = numbers[i + 2]
      target.push(
        e[0] * x + e[4] * y + e[8] * z + e[12],
        e[1] * x + e[5] * y + e[9] * z + e[13],
        e[2] * x + e[6] * y + e[10] * z + e[14],
      )
    }
  }
  slider.addEventListener('input', moveCut)

  // sets GLTF to use draco (compressed scene)
  const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('/draco/'))
  const loaded = new Map<ModelName, LoadedModel>()
  const loading = new Set<ModelName>()

  function load(name: ModelName) {
    if (loading.has(name)) return
    loading.add(name)
    loader.load(MODELS[name], (gltf) => {
      loading.delete(name)
      if (!running) return
      // the box around one truck, and how big that box is
      const one = new THREE.Box3().setFromObject(gltf.scene)

      //pass the cutter to each mesh
      gltf.scene.traverse((part) => {
        if (!(part instanceof THREE.Mesh)) return
        const materials: THREE.Material[] = Array.isArray(part.material) ? part.material : [part.material]
        for (const material of materials) {
          material.clippingPlanes = [cut]
          material.side = THREE.DoubleSide // see inside the mesh
        }
      })

      // the smallest box around each part of one truck, worked out from its points
      const partBoxes: THREE.Box3[] = []
      gltf.scene.traverse((part) => {
        if (part instanceof THREE.Mesh) partBoxes.push(new THREE.Box3().setFromObject(part, true))
      })
      // the triangles of each part of one truck, in the same order as partBoxes.
      // kept once, no matter how many trucks there are
      const parts = collectParts(gltf.scene)

      //if dealing with not entierly mesh scenes/objects
      // gltf.scene.traverse((part) => {
      //   if (part instanceof THREE.Mesh) partBoxes.push(new THREE.Box3().setFromObject(part, true))
      // })

      loaded.set(name, { root: gltf.scene, one, parts, partBoxes })
      // only build if this is still the model that was picked
      if (modelsFor(options.model).includes(name)) build(true)
    })
  }

  // park the trucks for the current options. reframe moves the camera to fit the lot
  function build(reframe: boolean) {
    const names = modelsFor(options.model)
    const missing = names.filter((name) => !loaded.has(name))
    if (missing.length) return missing.forEach(load)

    // every spot is big enough for the biggest model
    const room = new THREE.Vector3()
    for (const name of names) room.max(loaded.get(name)!.one.getSize(new THREE.Vector3()))

    lot.clear()
    objects.length = 0
    box.makeEmpty()

    // spinning trucks need room to turn, so space them by their diagonal
    const turnRoom = Math.hypot(room.x, room.z) * 1.1
    const stepX = options.rotate ? turnRoom : room.x * 1.2
    const stepZ = options.rotate ? turnRoom : room.z * 1.6

    // create a grid of trucks
    for (let row = 0; row < options.size; row++) {
      for (let column = 0; column < options.size; column++) {
        // with both models they take turns like a checkerboard
        const model = names[(row + column) % names.length]
        const { root, one, parts, partBoxes } = loaded.get(model)!
        const middle = one.getCenter(new THREE.Vector3())

        const spot = new THREE.Vector3(column * stepX, 0, row * stepZ)
        const turn = options.rotate ? Math.random() * Math.PI * 2 : 0
        // spin around the truck's own middle, then move its middle onto the spot
        const place = new THREE.Matrix4()
          .makeTranslation(spot.x, spot.y, spot.z)
          .multiply(new THREE.Matrix4().makeRotationY(turn))
          .multiply(new THREE.Matrix4().makeTranslation(-middle.x, 0, -middle.z))
        const back = place.clone().invert()

        const truck = new THREE.Group()
        truck.add(root.clone())
        truck.matrixAutoUpdate = false
        truck.matrix.copy(place)
        lot.add(truck)
        // every part of this truck becomes an object with its box moved to the truck
        partBoxes.forEach((partBox, i) => {
          objects.push({ tris: parts[i], place, back, model, part: i, box: partBox.clone().applyMatrix4(place) })
        })
        box.union(one.clone().applyMatrix4(place))
      }
    }

    //build octree init

    tree = buildOctree(objects, box)

    // init the cutter
    moveCut()

    if (!reframe) return
    // camera setting: middle of the grid :)
    const center = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3()).length()
    controls.target.copy(center)
    camera.position.copy(center).add(new THREE.Vector3(1, 0.5, 0.75).multiplyScalar(size * 0.8))
  }

  // drop down / checkbox / size changed. only move the camera if the model or size changed
  function setOptions(next: SceneOptions) {
    const reframe = next.model !== options.model || next.size !== options.size || objects.length === 0
    options = { ...next }
    build(reframe)
  }


  // instancing doesnt work as well in this case i went with clone() instead.
/*
  loader.load('/models/Train.glb', (gltf) => {
    const one = new THREE.Box3().setFromObject(gltf.scene)
    const room = one.getSize(new THREE.Vector3())
    gltf.scene.updateMatrixWorld(true)

    const spots: THREE.Vector3[] = []
    for (let row = 0; row < options.size; row++) {
      for (let column = 0; column < options.size; column++) {
        const spot = new THREE.Vector3(column * room.x * 1.2, 0, row * room.z * 1.6)
        spots.push(spot)
        box.union(one.clone().translate(spot))
      }
    }

    const place = new THREE.Matrix4()
    gltf.scene.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return
      const many =new THREE.InstancedMesh(part.geometry, part.material, spots.length)
      spots.forEach((spot, i) => {
        // where the part sits inside the truck, then the truck moved to its spot
        place.makeTranslation(spot.x, spot.y, spot.z).multiply(part.matrixWorld)
        many.setMatrixAt(i, place)
      })
      scene.add(many)
    })

    // aim at the middle of the lot, from far enough back to see all of it
    const center = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3()).length()
    controls.target.copy(center)
    camera.position.copy(center).add(new THREE.Vector3(1, 0.5, 0.75).multiplyScalar(size * 0.8))
  })
*/
  // Game Loop
  let running = true
  function frame() {
    if (!running) return
    requestAnimationFrame(frame)
    controls.update()
    renderer.render(scene, camera)
  }
  frame()
  //resizing
  function onResize() {
    camera.aspect = mount.clientWidth / mount.clientHeight
    camera.updateProjectionMatrix()
    renderer.setSize(mount.clientWidth, mount.clientHeight)
  }
  window.addEventListener('resize', onResize)
  //end
  return {
    setOptions,
    stop() {
      running = false
      window.removeEventListener('resize', onResize)
      slider.removeEventListener('input', moveCut)
      controls.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
