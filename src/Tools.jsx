import { useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text, Billboard, useCursor } from '@react-three/drei'
import { tools } from './config'
import { useModel } from './useModel'

// Workshop tools on the bench. Each one is a Blender model; the animated parts are named nodes.
const FILES = {
  cad: 'cad_station', laser: 'laser_cutter', printer: 'printer', drill: 'drill_press',
  gearbox: 'gearbox', tap: 'tap', chain: 'chain', safety: 'safety_glasses',
}

const ANIMATE = {
  printer: (n, t) => { n.head.position.x = Math.sin(t * 2) * 0.1; n.head.position.z = Math.sin(t * 1.3) * 0.05 },
  laser: (n, t) => { n.laser_head.position.x = Math.sin(t * 1.7) * 0.17; n.laser_head.position.z = Math.cos(t * 1.1) * 0.08 },
  gearbox: (n, t, dt) => { n.gear_a.rotation.z += dt * 3; n.gear_b.rotation.z -= dt * 3 * (12 / 30) },
  chain: (n, t, dt) => { n.sprocket_a.rotation.y -= dt * 1.6; n.sprocket_b.rotation.y -= dt * 1.6 },
}

function Model({ id }) {
  const { root, nodes } = useModel(FILES[id])
  useFrame(({ clock }, dt) => ANIMATE[id]?.(nodes, clock.elapsedTime, dt))
  return (
    <>
      <primitive object={root} />
      {id === 'cad' && (
        <Text font="/fonts/mono.woff" position={[-0.34, 0.66, 0.03]} fontSize={0.03} anchorX="left" anchorY="top" color="#3dff9a" lineHeight={1.5}>
          {'$ onshape open gearbox_v3\n> mate: 12T → 50T  ok\n> export dxf → illustrator\n> laser_cut --hairline .001in\n> _'}
        </Text>
      )}
    </>
  )
}

export const BENCH_TOP = 0.935
export const BENCH_Z = -2.45

function Tool({ tool, active, onSelect }) {
  const [hover, setHover] = useState(false)
  useCursor(hover && !active)
  const lit = hover || active
  return (
    <group position={[tool.x, BENCH_TOP, tool.z]} scale={hover && !active ? 1.06 : 1}
      onPointerOver={(e) => { e.stopPropagation(); setHover(true) }} onPointerOut={() => setHover(false)}
      onClick={(e) => { e.stopPropagation(); onSelect(tool.id) }}>
      <Model id={tool.id} />
      {/* generous invisible hit box so tiny tools are easy to hit */}
      <mesh position={[0, 0.2, 0]}><boxGeometry args={[0.55, 0.45, 0.4]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} /></mesh>
      {lit && <mesh position={[0, 0.002, 0]} rotation-x={-Math.PI / 2}><ringGeometry args={[0.2, 0.215, 40]} /><meshBasicMaterial color="#d4ad55" toneMapped={false} /></mesh>}
      <Billboard visible={lit} position={[0, tool.id === 'cad' ? 0.85 : 0.72, 0]}>
        <Text font="/fonts/mono.woff" fontSize={0.05} color={lit ? '#d4ad55' : '#efe8d6'} outlineWidth={0.004} outlineColor="#000">
          {tool.name.toUpperCase()}
        </Text>
      </Billboard>
    </group>
  )
}

export default function Tools({ activeTool, onSelect }) {
  return (
    <group position={[0, 0, BENCH_Z]}>
      {tools.map((t) => <Tool key={t.id} tool={t} active={activeTool === t.id} onSelect={onSelect} />)}
    </group>
  )
}
