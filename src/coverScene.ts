import * as THREE from 'three'
import type { SceneName } from './types'

/** The cover's three little 3D scenes, drawn in the accent colour. Loaded only when a slide shows one. */

export interface CoverScene {
  resize(width: number, height: number): void
  /** Draw the scene as it is `time` seconds in. */
  draw(time: number): void
  recolor(accent: string, background: string): void
  dispose(): void
}

/** Small repeatable noise, so a scene looks the same each time it is opened. */
const rand = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** Null when the browser has no WebGL to give. */
export function createCoverScene(canvas: HTMLCanvasElement, name: SceneName): CoverScene | null {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' })
  } catch {
    return null
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(50, 4, 0.1, 100)
  const background = new THREE.Color()
  scene.background = background
  scene.fog = new THREE.Fog(background, 8, 26)

  let geometry: THREE.BufferGeometry
  let material: THREE.PointsMaterial | THREE.MeshBasicMaterial
  let move: (time: number) => void

  if (name === 'waves') {
    // A field of dots rolling in two crossing swells.
    const nx = 120
    const nz = 40
    const at = new Float32Array(nx * nz * 3)
    for (let i = 0; i < nx * nz; i++) {
      at[i * 3] = ((i % nx) / (nx - 1) - 0.5) * 30
      at[i * 3 + 2] = (Math.floor(i / nx) / (nz - 1) - 0.7) * 14
    }
    geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3))
    material = new THREE.PointsMaterial({ size: 0.07 })
    scene.add(new THREE.Points(geometry, material))
    camera.position.set(0, 2.6, 7)
    camera.lookAt(0, 0, 0)
    move = (time) => {
      const p = geometry.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) {
        p.setY(i, Math.sin(p.getX(i) * 0.6 + time * 1.1) * 0.45 + Math.cos(p.getZ(i) * 0.8 + time * 0.7) * 0.35)
      }
      p.needsUpdate = true
    }
  } else if (name === 'stars') {
    // A slowly turning cloud of stars.
    const count = 1600
    const at = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      at[i * 3] = (rand(i) - 0.5) * 32
      at[i * 3 + 1] = (rand(i + count) - 0.5) * 12
      at[i * 3 + 2] = (rand(i + 2 * count) - 0.5) * 20
    }
    geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3))
    material = new THREE.PointsMaterial({ size: 0.06 })
    const stars = new THREE.Points(geometry, material)
    scene.add(stars)
    camera.position.set(0, 0, 9)
    move = (time) => {
      stars.rotation.y = time * 0.03
      stars.rotation.x = Math.sin(time * 0.05) * 0.12
    }
  } else {
    // Wireframe hills coming toward the viewer. The heights repeat every `period`, so the loop is seamless.
    const period = 8
    geometry = new THREE.PlaneGeometry(36, 32, 72, 64).rotateX(-Math.PI / 2)
    const p = geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const z = (p.getZ(i) / period) * Math.PI * 2
      const valley = Math.min(1, Math.abs(x) / 6)
      p.setY(i, valley * (Math.sin(x * 0.55 + z) + Math.sin(x * 0.23 - z * 2) + 1.4) * 0.8)
    }
    material = new THREE.MeshBasicMaterial({ wireframe: true })
    const hills = new THREE.Mesh(geometry, material)
    scene.add(hills)
    camera.position.set(0, 3, 10)
    camera.lookAt(0, 0.6, 0)
    move = (time) => {
      hills.position.z = (time * 1.2) % period
    }
  }

  return {
    resize(width, height) {
      renderer.setSize(width, height, false)
      camera.aspect = width / Math.max(1, height)
      camera.updateProjectionMatrix()
    },
    draw(time) {
      move(time)
      renderer.render(scene, camera)
    },
    recolor(accent, bg) {
      material.color.set(accent)
      background.set(bg)
      ;(scene.fog as THREE.Fog).color.set(bg)
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      renderer.dispose()
      // Browsers cap live WebGL contexts; give this one back now rather than at garbage collection.
      renderer.forceContextLoss()
    },
  }
}
