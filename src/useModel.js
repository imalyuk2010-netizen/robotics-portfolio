import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'

// Every model is built by blender/build_models.py and compressed with gltfpack (meshopt).
export const MODEL_NAMES = [
  'robot_arm', 'minibot', 'bench', 'pegboard', 'cad_station', 'laser_cutter',
  'printer', 'drill_press', 'gearbox', 'tap', 'chain', 'safety_glasses',
  'drafting_table', 'side_desk', 'parts_shelf', 'whiteboard',
]
const url = (name) => `/models/${name}.glb`

// Loads a model and returns its own copy plus a lookup of named nodes (the animated parts).
export function useModel(name) {
  const { scene } = useGLTF(url(name), false, true)
  return useMemo(() => {
    const root = scene.clone(true)
    const nodes = {}
    root.traverse((o) => {
      if (o.name) nodes[o.name] = o
      if (o.isMesh) {
        const glass = o.material?.transparent
        o.castShadow = !glass
        o.receiveShadow = true
        if (glass) o.material.depthWrite = false
      }
    })
    return { root, nodes }
  }, [scene])
}

MODEL_NAMES.forEach((n) => useGLTF.preload(url(n), false, true))
