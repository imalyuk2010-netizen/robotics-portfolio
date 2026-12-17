import { useMemo, useState } from 'react'
import * as THREE from 'three'
import { createPortal } from '@react-three/fiber'
import { Text, Grid, useCursor } from '@react-three/drei'
import Frame from './Frame'
import { LightStrip } from './Room'
import { useModel } from './useModel'
import { roomProjects, signs } from './config'

// Light variant of the studio palette: cream walls, racing-green floor and trim, brass accents.
// The furniture is modelled in Blender (blender/build_models.py); paper, screens and board text stay here.
const C = { wall: '#e6dfcc', floor: '#123528', ceiling: '#d9d1bc', green: '#0e3b2b', greenL: '#0f6b46', brass: '#d4ad55', cream: '#efe8d6', steel: '#9aa39c', ink: '#123528' }
const BOARD_TILT = 0.42
const LID_TILT = -0.25

function useBlueprint() {
  return useMemo(() => {
    const w = 1024, h = 680, c = document.createElement('canvas')
    c.width = w; c.height = h
    const g = c.getContext('2d')
    g.fillStyle = '#f4efe2'; g.fillRect(0, 0, w, h)
    g.strokeStyle = '#0e3b2b22'; g.lineWidth = 1
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke() }
    for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke() }
    g.strokeStyle = '#0e3b2b'; g.lineWidth = 4
    g.strokeRect(40, 40, w - 80, h - 80)
    // a simple bracket drawing with dimension lines
    g.lineWidth = 3
    g.beginPath(); g.moveTo(220, 470); g.lineTo(220, 220); g.lineTo(360, 220); g.lineTo(360, 400); g.lineTo(620, 400); g.lineTo(620, 470); g.closePath(); g.stroke()
    ;[[290, 300], [470, 435], [560, 435]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 18, 0, Math.PI * 2); g.stroke() })
    g.strokeStyle = '#d4ad55'; g.lineWidth = 2
    g.beginPath(); g.moveTo(220, 520); g.lineTo(620, 520); g.moveTo(220, 508); g.lineTo(220, 532); g.moveTo(620, 508); g.lineTo(620, 532); g.stroke()
    g.fillStyle = '#0e3b2b'; g.font = '600 26px "JetBrains Mono", monospace'
    g.fillText('4.00 in', 380, 558)
    g.strokeRect(w - 300, h - 140, 240, 80)
    g.font = '20px "JetBrains Mono", monospace'; g.fillText('ENGINEERING 2', w - 285, h - 106); g.fillText('SHEET 1 / 1', w - 285, h - 78)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }, [])
}

// Hover/click handlers for the clickable furniture (drafting table, whiteboard).
export function useClickable(onOpen) {
  const [hover, setHover] = useState(false)
  useCursor(hover)
  return [hover, {
    onPointerOver: (e) => { e.stopPropagation(); setHover(true) },
    onPointerOut: () => setHover(false),
    onClick: (e) => { e.stopPropagation(); setHover(false); onOpen() },
  }]
}

function DraftingTable({ onOpen }) {
  const paper = useBlueprint()
  const { root, nodes } = useModel('drafting_table')
  useMemo(() => { nodes.board.rotation.x = BOARD_TILT }, [nodes])
  const [hover, handlers] = useClickable(onOpen)
  return (
    <group position={[0, 0, -2.2]} {...handlers}>
      <primitive object={root} />
      <group position={[0, 1.0, 0]} rotation-x={BOARD_TILT}>
        <mesh position={[0, 0.0215, 0]} rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[1.5, 1.0]} /><meshStandardMaterial map={paper} roughness={0.9} emissive={C.brass} emissiveIntensity={hover ? 0.25 : 0} /></mesh>
        <Text font="/fonts/mono.woff" position={[0, 0.03, 0.47]} rotation-x={-Math.PI / 2} fontSize={0.045} color={C.green} anchorX="center" anchorY="middle" letterSpacing={0.12}>
          {hover ? 'CLICK TO SEE ALL MY SKETCHES' : 'SKETCHES'}
        </Text>
      </group>
      {/* the architect's lamp actually lights the drawing */}
      {createPortal(<pointLight color="#ffd9a0" intensity={0.8} distance={2.2} decay={1.8} />, nodes.lamp_bulb)}
    </group>
  )
}

function SideDesk() {
  const { root, nodes } = useModel('side_desk')
  useMemo(() => { nodes.lid.rotation.x = LID_TILT }, [nodes])
  return (
    <group position={[2.35, 0, -2.3]}>
      <primitive object={root} />
      {/* laptop screen, on the lid's hinge */}
      <group position={[-0.2, 0.8, -0.12]} rotation-x={LID_TILT}>
        <mesh position={[0, 0.17, 0.009]}><planeGeometry args={[0.46, 0.3]} /><meshBasicMaterial color="#e9f2ec" /></mesh>
        <Text font="/fonts/mono.woff" position={[-0.2, 0.3, 0.011]} fontSize={0.022} anchorX="left" anchorY="top" color={C.green} lineHeight={1.6}>
          {'ENGINEERING 2\n> new project\n> sketch · model · build\n> test · iterate · _'}
        </Text>
      </group>
    </group>
  )
}

function PartsShelf() {
  const { root } = useModel('parts_shelf')
  return (
    <group position={[-3.75, 0, 2.85]} rotation-y={Math.PI / 2}>
      <primitive object={root} />
    </group>
  )
}

function Whiteboard({ onOpen }) {
  const { root } = useModel('whiteboard')
  const [hover, handlers] = useClickable(onOpen)
  const b = signs['about-eng2']
  return (
    <group position={[-3.96, 1.85, 0.4]} rotation-y={Math.PI / 2} scale={hover ? 1.02 : 1} {...handlers}>
      <primitive object={root} />
      <Text font="/fonts/display.woff" position={[0, 0.42, 0.015]} fontSize={0.34} color={C.green} anchorX="center" anchorY="middle">{b.title.toUpperCase()}</Text>
      <Text font="/fonts/mono.woff" position={[0, 0.1, 0.015]} fontSize={0.09} color={C.brass} anchorX="center" letterSpacing={0.2}>{b.subtitle.toUpperCase()}</Text>
      <Text font="/fonts/mono.woff" position={[0, -0.28, 0.015]} fontSize={0.07} color="#3e5a4d" anchorX="center" maxWidth={2.5} textAlign="center" lineHeight={1.55}>
        {b.text}
      </Text>
      <Text font="/fonts/mono.woff" position={[0, -0.62, 0.015]} fontSize={0.05} color={hover ? C.brass : '#8a9a90'} anchorX="center" letterSpacing={0.14}>CLICK TO READ</Text>
    </group>
  )
}

export default function Eng2Room({ focus, onSelect, onInfo }) {
  return (
    <>
      <hemisphereLight args={['#fff6e8', '#1d3a2d', 0.55]} />
      <ambientLight intensity={0.12} />
      <directionalLight position={[3, 6, 4]} intensity={1.1} color="#fff6ea" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}>
        <orthographicCamera attach="shadow-camera" args={[-5.5, 5.5, 5.5, -5.5, 0.5, 20]} />
      </directionalLight>
      <LightStrip position={[-2, 3.3, -1.5]} intensity={14} />
      <LightStrip position={[2, 3.3, -1.5]} intensity={14} />
      <LightStrip position={[0, 3.3, 1.5]} intensity={14} />

      <mesh rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[8, 7]} /><meshStandardMaterial color={C.floor} roughness={0.55} metalness={0.05} /></mesh>
      <Grid position={[0, 0.002, 0]} args={[8, 7]} cellSize={0.5} cellThickness={0.6} sectionSize={2} sectionThickness={1} cellColor="#1d4a39" sectionColor={C.brass} fadeDistance={14} />
      <mesh position={[0, 1.7, -3]} receiveShadow><planeGeometry args={[8, 3.4]} /><meshStandardMaterial color={C.wall} roughness={0.95} /></mesh>
      <mesh position={[-4, 1.7, 0]} rotation-y={Math.PI / 2} receiveShadow><planeGeometry args={[7, 3.4]} /><meshStandardMaterial color={C.wall} roughness={0.95} /></mesh>
      <mesh position={[4, 1.7, 0]} rotation-y={-Math.PI / 2} receiveShadow><planeGeometry args={[7, 3.4]} /><meshStandardMaterial color={C.wall} roughness={0.95} /></mesh>
      <mesh position={[0, 3.4, 0]} rotation-x={Math.PI / 2}><planeGeometry args={[8, 7]} /><meshStandardMaterial color={C.ceiling} /></mesh>
      {/* green wainscot band + brass trim */}
      <mesh position={[0, 0.45, -2.99]} receiveShadow><planeGeometry args={[8, 0.9]} /><meshStandardMaterial color={C.green} roughness={0.9} /></mesh>
      <mesh position={[0, 0.9, -2.985]}><boxGeometry args={[8, 0.025, 0.01]} /><meshStandardMaterial color={C.brass} metalness={0.9} roughness={0.3} /></mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[3.99 * side, 0.45, 0]} rotation-y={-side * Math.PI / 2} receiveShadow><planeGeometry args={[7, 0.9]} /><meshStandardMaterial color={C.green} roughness={0.9} /></mesh>
          <mesh position={[3.985 * side, 0.9, 0]} rotation-y={-side * Math.PI / 2}><boxGeometry args={[7, 0.025, 0.01]} /><meshStandardMaterial color={C.brass} metalness={0.9} roughness={0.3} /></mesh>
        </group>
      ))}

      <DraftingTable onOpen={() => onInfo('sketches')} />
      <SideDesk />
      <PartsShelf />
      <Whiteboard onOpen={() => onInfo('about-eng2')} />

      {roomProjects('eng2').map((p, i) => (
        <Frame key={p.id} project={p} index={i} active={focus === p.id} dim={focus && focus !== p.id} onSelect={onSelect}
          frameColor={C.green} ink={C.ink} dateColor="#9a7a2e" />
      ))}
    </>
  )
}
