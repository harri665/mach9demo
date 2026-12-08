import { useEffect, useRef, useState } from 'react'
import { CHOICES, startScene } from '../demo/scene.ts'
import type { ModelChoice, SceneHandle } from '../demo/scene.ts'

// biggest grid you can pick. every truck is drawn part by part, so big grids get slow
const MAX_SIZE = 10

export default function Home() {
  const mount = useRef<HTMLDivElement>(null)
  const slider = useRef<HTMLInputElement>(null)
  const stats = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<SceneHandle | null>(null)

  const [model, setModel] = useState<ModelChoice>('train')
  const [size, setSize] = useState(5)
  const [rotate, setRotate] = useState(false)

  // Start the 3D scene when the page appears, and stop it when the page goes away.
  useEffect(() => {
    const scene = startScene(mount.current!, slider.current!, stats.current!)
    sceneRef.current = scene
    return () => {
      scene.stop()
      sceneRef.current = null
    }
  }, [])

  // rebuild the lot whenever an option changes
  useEffect(() => {
    sceneRef.current?.setOptions({ model, size, rotate })
  }, [model, size, rotate])

  return (
    <>
      <div ref={mount} className="fixed inset-0" />
      <input
        ref={slider}
        type="range"
        min="0"
        max="1"
        step="0.001"
        defaultValue="0.5"
        className="fixed bottom-6 left-1/2 w-96 -translate-x-1/2"
      />
      <div className="fixed top-4 right-4 flex flex-col gap-2 rounded bg-black/70 px-3 py-2 text-left text-xs text-white">
        <label className="flex items-center justify-between gap-3">
          model
          <select
            value={model}
            onChange={(e) => setModel(e.target.value as ModelChoice)}
            className="rounded bg-neutral-800 px-1 py-0.5"
          >
            {Object.entries(CHOICES).map(([choice, label]) => (
              <option key={choice} value={choice}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center justify-between gap-3">
          grid size
          <input
            type="number"
            min={1}
            max={MAX_SIZE}
            value={size}
            onChange={(e) => setSize(Math.min(MAX_SIZE, Math.max(1, Math.round(Number(e.target.value)) || 1)))}
            className="w-14 rounded bg-neutral-800 px-1 py-0.5"
          />
        </label>
        <label className="flex items-center justify-between gap-3">
          random rotation
          <input type="checkbox" checked={rotate} onChange={(e) => setRotate(e.target.checked)} />
        </label>
        <div ref={stats} className="whitespace-pre-line border-t border-white/20 pt-2 font-mono" />
      </div>
    </>
  )
}
