import { useMemo } from 'react'
import * as THREE from 'three'
import { Text, Grid, MeshReflectorMaterial } from '@react-three/drei'
import Frame from './Frame'
import Robot from './Robot'
import Rover from './Rover'
import Tools from './Tools'
import { useModel } from './useModel'
import { roomProjects, owner } from './config'
import { useClickable } from './Eng2Room'

const wallMat = <meshStandardMaterial color="#0e3b2b" roughness={0.95} />

export function LightStrip({ position, length = 3, intensity = 22 }) {
  return (
    <group position={position}>
      <mesh><boxGeometry args={[length, 0.04, 0.12]} /><meshBasicMaterial color={[1.8, 1.75, 1.6]} toneMapped={false} /></mesh>
      <pointLight intensity={intensity} distance={10} color="#ffe9cf" castShadow={false} />
    </group>
  )
}

function Bench() {
  const { root } = useModel('bench')
  return (
    <group position={[0, 0, -2.45]}>
      <primitive object={root} />
      <Robot position={[0.15, 0.935, -0.1]} scale={0.72} />
    </group>
  )
}

function Pegboard() {
  const { root } = useModel('pegboard')
  return (
    <group position={[-3.97, 1.25, 2.7]} rotation-y={Math.PI / 2} scale={[0.66, 1, 1]}>
      <primitive object={root} />
    </group>
  )
}

// warm work lamp over the bench so the arm and tools cast real shadows
function BenchLamp() {
  const target = useMemo(() => new THREE.Object3D(), [])
  return (
    <>
      <primitive object={target} position={[0, 0.9, -2.45]} />
      <spotLight position={[0.3, 3.25, -1.3]} target={target} angle={0.7} penumbra={0.85} intensity={22} distance={7} decay={1.6}
        color="#fff0d8" castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0003} />
    </>
  )
}

export default function Room({ focus, onSelect, tool, onTool, onInfo }) {
  const [signHover, signHandlers] = useClickable(() => onInfo('about-robotics'))
  return (
    <>
      <hemisphereLight args={['#fff3e0', '#22342b', 0.6]} />
      <ambientLight intensity={0.12} />
      <directionalLight position={[3, 6, 4]} intensity={1.25} color="#fff6ea" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}>
        <orthographicCamera attach="shadow-camera" args={[-5.5, 5.5, 5.5, -5.5, 0.5, 20]} />
      </directionalLight>
      <BenchLamp />
      <LightStrip position={[-2, 3.3, -1.5]} />
      <LightStrip position={[2, 3.3, -1.5]} />
      <LightStrip position={[0, 3.3, 1.5]} />

      {/* shell: sealed concrete floor with a soft sheen */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[8, 7]} />
        <MeshReflectorMaterial blur={[500, 160]} resolution={512} mixBlur={1} mixStrength={0.9} roughness={0.85}
          depthScale={1.1} minDepthThreshold={0.4} maxDepthThreshold={1.4} color="#76725f" metalness={0.15} mirror={0.25} />
      </mesh>
      <Grid position={[0, 0.003, 0]} args={[8, 7]} cellSize={0.5} cellThickness={0.6} sectionSize={2} sectionThickness={1} cellColor="#6b6755" sectionColor="#0f6b46" fadeDistance={14} />
      <mesh position={[0, 1.7, -3]} receiveShadow>{<planeGeometry args={[8, 3.4]} />}{wallMat}</mesh>
      <mesh position={[-4, 1.7, 0]} rotation-y={Math.PI / 2} receiveShadow><planeGeometry args={[7, 3.4]} />{wallMat}</mesh>
      <mesh position={[4, 1.7, 0]} rotation-y={-Math.PI / 2} receiveShadow><planeGeometry args={[7, 3.4]} />{wallMat}</mesh>
      <mesh position={[0, 3.4, 0]} rotation-x={Math.PI / 2}><planeGeometry args={[8, 7]} /><meshStandardMaterial color="#082a1d" /></mesh>
      {/* baseboard glow */}
      <mesh position={[0, 0.04, -2.99]}><boxGeometry args={[8, 0.03, 0.02]} /><meshBasicMaterial color="#d4ad55" toneMapped={false} /></mesh>

      <Bench />
      <Tools activeTool={tool} onSelect={onTool} />
      <Pegboard />
      <Rover />

      {/* name sign on left wall */}
      <group position={[-3.96, 2.2, 0.4]} rotation-y={Math.PI / 2} scale={signHover ? 1.03 : 1} {...signHandlers}>
        {/* invisible hit area so the whole sign is clickable, not just the letters */}
        <mesh position={[0, -0.45, 0.01]}><planeGeometry args={[2.9, 1.6]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} /></mesh>
        <Text font="/fonts/display.woff" fontSize={0.42} color="#d4ad55" anchorX="center" anchorY="middle" letterSpacing={0.02} fontWeight={700}>{owner.name.toUpperCase()}</Text>
        <Text font="/fonts/mono.woff" position={[0, -0.38, 0]} fontSize={0.12} color="#efe8d6" anchorX="center" letterSpacing={0.18}>{owner.title.toUpperCase()}</Text>
        <Text font="/fonts/mono.woff" position={[0, -0.78, 0]} fontSize={0.075} color="#b9c9bd" anchorX="center" maxWidth={2.6} textAlign="center" lineHeight={1.5}>{owner.about}</Text>
        <Text font="/fonts/mono.woff" position={[0, -1.16, 0]} fontSize={0.05} color={signHover ? '#d4ad55' : '#7f9a8a'} anchorX="center" letterSpacing={0.14}>CLICK TO READ</Text>
      </group>

      {roomProjects('robotics').map((p, i) => (
        <Frame key={p.id} project={p} index={i} active={focus === p.id} dim={(focus && focus !== p.id) || !!tool} onSelect={onSelect} />
      ))}
    </>
  )
}
