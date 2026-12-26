import { useMemo, useState } from 'react'
import * as THREE from 'three'
import { Text, Grid, useCursor } from '@react-three/drei'
import Frame from './Frame'
import { LightStrip } from './Room'
import { useClickable } from './Eng2Room'
import { useModel } from './useModel'
import { roomProjects, signs } from './config'
import { Stamp, Fish, PuzzleBox, Miami, RotaryCup, DreamHouse, OmniShelf } from './DesignModels'

// Workshop variant of the studio palette: birch plywood, warm plaster, racing green and brass.
const C = { wall: '#e9e1cf', floor: '#123528', ceiling: '#d9d1bc', green: '#0e3b2b', brass: '#d4ad55', birch: '#dcbf90', ink: '#123528', burn: '#6b3f1c' }
const TOP = 0.92, TABLE_Z = -2.35

// Plywood sheets with faint grain and a seam every sheet.
function usePly(sheets) {
  return useMemo(() => {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 512
    const g = c.getContext('2d')
    g.fillStyle = C.birch; g.fillRect(0, 0, 2048, 512)
    let s = 7
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 420; i++) {
      const x = rnd() * 2048, a = 0.03 + rnd() * 0.07, sway = 6 + rnd() * 18
      g.strokeStyle = rnd() > 0.5 ? `rgba(150,105,55,${a})` : `rgba(255,240,210,${a})`
      g.lineWidth = 1 + rnd() * 4
      g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + sway, 170, x - sway, 340, x + sway / 2, 512); g.stroke()
    }
    g.fillStyle = 'rgba(80,50,22,.55)'
    for (let i = 1; i < sheets; i++) g.fillRect((2048 / sheets) * i - 1.5, 0, 3, 512)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
    return t
  }, [sheets])
}

// What stands on the table, in the same order as the frames above it.
const MODELS = [
  ['dp-stamp', Stamp, -1.95, 'STAMP'], ['dp-fish', Fish, -1.32, 'FISH'], ['dp-puzzle', PuzzleBox, -0.68, 'PUZZLE BOX'], ['dp-miami', Miami, 0, 'LASER CUT WOOD'],
  ['dp-cup', RotaryCup, 0.65, 'CUP'], ['dp-house', DreamHouse, 1.33, 'DREAM HOUSE'], ['dp-omnishelf', OmniShelf, 1.98, 'OMNISHELF'],
]

function TableModel({ id, Model, x, label, onSelect, live }) {
  const [hover, setHover] = useState(false)
  useCursor(hover)
  return (
    <group position={[x, TOP, 0]}
      onPointerOver={(e) => { e.stopPropagation(); setHover(true) }}
      onPointerOut={() => setHover(false)}
      onClick={(e) => { e.stopPropagation(); setHover(false); onSelect(id) }}>
      <group scale={hover ? 1.06 : 1}><Model live={live} hover={hover} /></group>
      <mesh position={[0, -0.03, 0.3915]}><planeGeometry args={[0.5, 0.05]} /><meshStandardMaterial color={hover ? C.brass : C.green} roughness={0.6} /></mesh>
      <Text font="/fonts/mono.woff" position={[0, -0.03, 0.393]} fontSize={0.027} letterSpacing={0.12} color={hover ? C.green : '#efe8d6'} anchorX="center" anchorY="middle">{label}</Text>
    </group>
  )
}

function Table({ onSelect, live }) {
  const ply = usePly(3)
  return (
    <group position={[0, 0, TABLE_Z]}>
      <mesh castShadow receiveShadow position={[0, TOP - 0.03, 0]}><boxGeometry args={[4.75, 0.06, 0.78]} /><meshStandardMaterial map={ply} roughness={0.75} /></mesh>
      {[-2.2, 0, 2.2].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          {[-0.32, 0.32].map((z) => <mesh key={z} castShadow position={[0, 0.43, z]}><boxGeometry args={[0.05, 0.86, 0.05]} /><meshStandardMaterial color={C.green} roughness={0.5} metalness={0.3} /></mesh>)}
          <mesh position={[0, 0.2, 0]}><boxGeometry args={[0.05, 0.05, 0.64]} /><meshStandardMaterial color={C.green} roughness={0.5} metalness={0.3} /></mesh>
        </group>
      ))}
      {/* lower shelf with stacked sheets of plywood and MDF */}
      <mesh castShadow receiveShadow position={[0, 0.235, 0]}><boxGeometry args={[4.5, 0.025, 0.62]} /><meshStandardMaterial color="#c9a772" roughness={0.85} /></mesh>
      {[['#d9b67c', 0], ['#b98848', 1], ['#e3c997', 2], ['#a87840', 3], ['#d9b67c', 4]].map(([col, i]) => (
        <mesh key={i} castShadow position={[-1.1 + (i % 2) * 0.03, 0.262 + i * 0.026, 0.01 * (i % 3)]}><boxGeometry args={[1.1, 0.02, 0.5]} /><meshStandardMaterial color={col} roughness={0.9} /></mesh>
      ))}
      {[['#f0661a', 0.55], ['#2440d8', 0.85], ['#ece4d2', 1.15], ['#d8372a', 1.45]].map(([col, x]) => <Spool key={x} color={col} position={[x, 0.36, 0.05]} rotation={[0, Math.PI / 2, 0]} />)}
      {MODELS.map(([id, Model, x, label]) => <TableModel key={id} id={id} Model={Model} x={x} label={label} onSelect={onSelect} live={live} />)}
    </group>
  )
}

// Filament spool, axis along Z.
function Spool({ color, ...p }) {
  return (
    <group {...p}>
      <mesh castShadow rotation-x={Math.PI / 2}><cylinderGeometry args={[0.092, 0.092, 0.05, 40]} /><meshStandardMaterial color={color} roughness={0.55} /></mesh>
      {[-0.03, 0.03].map((z) => <mesh key={z} castShadow position={[0, 0, z]}><torusGeometry args={[0.075, 0.034, 2, 48]} /><meshStandardMaterial color="#1b1f1e" roughness={0.6} side={THREE.DoubleSide} /></mesh>)}
    </group>
  )
}

// The two machines nearly everything here was made on, along the right wall.
function Machines() {
  const laser = useModel('laser_cutter'), printer = useModel('printer')
  return (
    <group position={[3.55, 0, 0.1]} rotation-y={-Math.PI / 2}>
      <mesh castShadow receiveShadow position={[0, 0.41, 0]}><boxGeometry args={[2.6, 0.82, 0.7]} /><meshStandardMaterial color={C.green} roughness={0.7} /></mesh>
      <mesh castShadow receiveShadow position={[0, 0.84, 0]}><boxGeometry args={[2.68, 0.04, 0.76]} /><meshStandardMaterial color={C.birch} roughness={0.75} /></mesh>
      {[-0.87, 0, 0.87].map((x) => (
        <group key={x} position={[x, 0.41, 0.352]}>
          <mesh><planeGeometry args={[0.8, 0.72]} /><meshStandardMaterial color="#114a36" roughness={0.7} /></mesh>
          <mesh position={[0, 0.28, 0.012]}><boxGeometry args={[0.2, 0.014, 0.02]} /><meshStandardMaterial color={C.brass} metalness={0.9} roughness={0.3} /></mesh>
        </group>
      ))}
      <primitive object={laser.root} position={[-0.6, 0.86, 0]} />
      <primitive object={printer.root} position={[0.65, 0.86, 0]} />
      {/* spools on a rail above the machines */}
      <mesh position={[0, 1.95, -0.34]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.012, 0.012, 2.1, 16]} /><meshStandardMaterial color={C.brass} metalness={0.9} roughness={0.3} /></mesh>
      {['#f0661a', '#2440d8', '#ece4d2', '#d8372a', '#1f7a4c', '#f0b429'].map((c, i) => <Spool key={c} color={c} position={[-0.85 + i * 0.34, 1.87, -0.34]} />)}
    </group>
  )
}

// Laser-engraved plywood sign on the left wall.
function Sign({ onOpen }) {
  const ply = usePly(1)
  const [hover, handlers] = useClickable(onOpen)
  const b = signs['about-design']
  return (
    <group position={[-3.96, 1.85, 0.4]} rotation-y={Math.PI / 2} scale={hover ? 1.02 : 1} {...handlers}>
      <mesh castShadow receiveShadow><boxGeometry args={[3.1, 1.6, 0.04]} /><meshStandardMaterial map={ply} roughness={0.8} /></mesh>
      {[[0, 0.72, 2.94, 0.012], [0, -0.72, 2.94, 0.012], [-1.47, 0, 0.012, 1.45], [1.47, 0, 0.012, 1.45]].map(([x, y, w, h], i) => (
        <mesh key={i} position={[x, y, 0.0215]}><planeGeometry args={[w, h]} /><meshBasicMaterial color={C.burn} /></mesh>
      ))}
      <Text font="/fonts/display.woff" position={[0, 0.42, 0.024]} fontSize={0.215} color={C.burn} anchorX="center" anchorY="middle">{b.title.toUpperCase()}</Text>
      <Text font="/fonts/mono.woff" position={[0, 0.17, 0.024]} fontSize={0.09} color={C.green} anchorX="center" anchorY="middle" letterSpacing={0.2}>{b.subtitle.toUpperCase()}</Text>
      <Text font="/fonts/mono.woff" position={[0, -0.18, 0.024]} fontSize={0.072} color="#4d2d12" anchorX="center" anchorY="middle" maxWidth={2.6} textAlign="center" lineHeight={1.55}>{b.text}</Text>
      <Text font="/fonts/mono.woff" position={[0, -0.6, 0.024]} fontSize={0.05} color={hover ? C.green : C.burn} anchorX="center" anchorY="middle" letterSpacing={0.14}>CLICK TO READ</Text>
    </group>
  )
}

export default function DesignRoom({ focus, onSelect, onInfo, live }) {
  const ply = usePly(6)
  return (
    <>
      <hemisphereLight args={['#fff6e8', '#1d3a2d', 0.55]} />
      <ambientLight intensity={0.12} />
      <directionalLight position={[3, 6, 4]} intensity={1.1} color="#fff2df" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}>
        <orthographicCamera attach="shadow-camera" args={[-5.5, 5.5, 5.5, -5.5, 0.5, 20]} />
      </directionalLight>
      <LightStrip position={[-2, 3.3, -1.5]} intensity={12} />
      <LightStrip position={[2, 3.3, -1.5]} intensity={12} />
      <LightStrip position={[0, 3.3, 1.5]} intensity={14} />

      <mesh rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[8, 7]} /><meshStandardMaterial color={C.floor} roughness={0.55} metalness={0.05} /></mesh>
      <Grid position={[0, 0.002, 0]} args={[8, 7]} cellSize={0.5} cellThickness={0.6} sectionSize={2} sectionThickness={1} cellColor="#1d4a39" sectionColor={C.brass} fadeDistance={14} />
      <mesh position={[0, 1.7, -3]} receiveShadow><planeGeometry args={[8, 3.4]} /><meshStandardMaterial map={ply} roughness={0.9} /></mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[4 * side, 1.7, 0]} rotation-y={-side * Math.PI / 2} receiveShadow><planeGeometry args={[7, 3.4]} /><meshStandardMaterial color={C.wall} roughness={0.95} /></mesh>
          <mesh position={[3.99 * side, 0.09, 0]} rotation-y={-side * Math.PI / 2}><boxGeometry args={[7, 0.18, 0.02]} /><meshStandardMaterial color={C.green} roughness={0.8} /></mesh>
        </group>
      ))}
      <mesh position={[0, 0.09, -2.99]}><boxGeometry args={[8, 0.18, 0.02]} /><meshStandardMaterial color={C.green} roughness={0.8} /></mesh>
      <mesh position={[0, 3.4, 0]} rotation-x={Math.PI / 2}><planeGeometry args={[8, 7]} /><meshStandardMaterial color={C.ceiling} /></mesh>

      <Table onSelect={onSelect} live={live} />
      <Machines />
      <Sign onOpen={() => onInfo('about-design')} />

      {roomProjects('design').map((p, i) => (
        <Frame key={p.id} project={p} index={i} active={focus === p.id} dim={focus && focus !== p.id} onSelect={onSelect}
          frameColor={C.green} ink={C.ink} dateColor={C.burn} />
      ))}
    </>
  )
}
