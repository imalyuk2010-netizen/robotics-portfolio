import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

// Small models of my freshman-year projects, drawn from the photos and CAD. Units are metres; each sits at y = 0.
const BLUE = '#2440d8', BONE = '#ece4d2', ORANGE = '#f0661a', BIRCH = '#f0dbb2', MDF = '#c99a55', BURNT = '#5b3a20'

const shape = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))
const Mat = ({ color, rough = 0.55, ...p }) => <meshStandardMaterial color={color} roughness={rough} {...p} />

function Box({ size, color, rough, ...p }) {
  return <mesh castShadow receiveShadow {...p}><boxGeometry args={size} /><Mat color={color} rough={rough} /></mesh>
}

function Plate({ s, depth, color, rough, ...p }) {
  const args = useMemo(() => [s, { depth, bevelEnabled: false, curveSegments: 16 }], [s, depth])
  return <mesh castShadow receiveShadow {...p}><extrudeGeometry args={args} /><Mat color={color} rough={rough} /></mesh>
}

// ── stamp: the handle on its base, with the plate sliding out and back
export function Stamp({ live }) {
  const plate = useRef()
  const lathe = useMemo(() => [[0, 0.225], [0.022, 0.222], [0.038, 0.208], [0.043, 0.188], [0.04, 0.165], [0.029, 0.075], [0.031, 0.062], [0.045, 0.052], [0, 0.052]].map(([x, y]) => new THREE.Vector2(x, y)), [])
  useFrame(({ clock }) => { if (live) plate.current.position.x = 0.05 * Math.max(0, Math.sin(clock.elapsedTime * 0.7)) })
  return (
    <group rotation-y={0.45} scale={1.25}>
      <mesh castShadow><latheGeometry args={[lathe, 40]} /><Mat color={BLUE} side={THREE.DoubleSide} /></mesh>
      <Box size={[0.16, 0.028, 0.16]} position={[0, 0.038, 0]} color={BLUE} />
      <Box size={[0.16, 0.024, 0.02]} position={[0, 0.012, 0.07]} color={BLUE} />
      <Box size={[0.16, 0.024, 0.02]} position={[0, 0.012, -0.07]} color={BLUE} />
      <group ref={plate}><Box size={[0.28, 0.018, 0.112]} position={[0, 0.013, 0]} color="#3350ea" /></group>
    </group>
  )
}

// ── fish: every segment hangs from the one above it, so the sway travels down the joints
const HEAD = (() => {
  const s = shape([[0, 0.13], [-0.075, 0.03], [-0.026, 0.045], [-0.012, 0.012], [0.012, 0.012], [0.026, 0.045], [0.075, 0.03]])
  const eye = new THREE.Path(); eye.absarc(0.014, 0.085, 0.009, 0, Math.PI * 2); s.holes.push(eye)
  return s
})()
const TAIL = (() => {
  const s = shape([[-0.01, 0], [0.01, 0], [0.055, -0.085], [0, -0.062], [-0.055, -0.085]])
  const hole = new THREE.Path(); hole.absarc(0, -0.036, 0.009, 0, Math.PI * 2); s.holes.push(hole)
  return s
})()
const RIB = (() => {
  const s = new THREE.Shape()
  s.moveTo(0.018, 0.008); s.quadraticCurveTo(0.055, 0.012, 0.085, -0.012); s.quadraticCurveTo(0.088, -0.022, 0.076, -0.021)
  s.quadraticCurveTo(0.05, -0.008, 0.018, -0.008); s.closePath()
  return s
})()
const T = 0.012
function Segment({ n, refs }) {
  if (n === 5) return (
    <group ref={(el) => { refs.current[5] = el }} position={[0, -0.036, 0]}>
      <Box size={[0.012, 0.018, T * 0.7]} position={[0, 0.004, T / 2]} color={BONE} />
      <Plate s={TAIL} depth={T} color={BONE} />
    </group>
  )
  return (
    <group ref={(el) => { refs.current[n] = el }} position={[0, n ? -0.036 : 0, 0]}>
      <Box size={[0.012, 0.018, T * 0.7]} position={[0, 0.006, T / 2]} color={BONE} />
      <Box size={[0.044, 0.026, T]} position={[0, -0.014, T / 2]} color={BONE} />
      <Plate s={RIB} depth={T} color={BONE} position={[0, -0.012, 0]} />
      <Plate s={RIB} depth={T} color={BONE} position={[0, -0.012, T]} rotation-y={Math.PI} />
      <Segment n={n + 1} refs={refs} />
    </group>
  )
}
export function Fish({ live }) {
  const refs = useRef([])
  useFrame(({ clock }) => { if (live) refs.current.forEach((g, i) => { if (g) g.rotation.z = 0.075 * Math.sin(clock.elapsedTime * 1.6 - i * 0.55) }) })
  return (
    <group>
      {/* black pegboard stand, like the one it hangs from in the photo */}
      <Box size={[0.26, 0.44, 0.012]} position={[0, 0.23, -0.03]} color="#191b1c" />
      <Box size={[0.26, 0.016, 0.14]} position={[0, 0.008, 0]} color="#191b1c" />
      {[-0.1, -0.05, 0.05, 0.1].map((x) => [0.08, 0.16, 0.24, 0.32, 0.4].map((y) => (
        <mesh key={x + ':' + y} position={[x, y, -0.0235]}><planeGeometry args={[0.007, 0.024]} /><meshBasicMaterial color="#050606" /></mesh>
      )))}
      <mesh position={[0, 0.404, 0]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.004, 0.004, 0.06, 12]} /><Mat color="#0c0d0d" /></mesh>
      <group position={[0, 0.295, -0.006]}>
        <Plate s={HEAD} depth={T} color={BONE} />
        <group position={[0, 0.002, 0]}><Segment n={0} refs={refs} /></group>
      </group>
    </group>
  )
}

// ── puzzle box: six finger-jointed sides that drift apart and close up again
const S = 0.1, TH = 0.012 // half the side length, wood thickness
function panel(even) {
  // `even` decides whether tabs or gaps come first on each of the four edges, so neighbours interlock
  const n = 5, step = (2 * S) / n, pts = []
  const corner = [[-S, -S], [S, -S], [S, S], [-S, S]], dir = [[1, 0], [0, 1], [-1, 0], [0, -1]], inward = [[0, 1], [-1, 0], [0, -1], [1, 0]]
  for (let e = 0; e < 4; e++) for (let k = 0; k < n; k++) {
    const d = (k % 2 === 0) === even[e] ? 0 : TH
    for (const q of [k, k + 1]) pts.push([
      THREE.MathUtils.clamp(corner[e][0] + dir[e][0] * step * q + inward[e][0] * d, -S, S),
      THREE.MathUtils.clamp(corner[e][1] + dir[e][1] * step * q + inward[e][1] * d, -S, S),
    ])
  }
  return shape(pts)
}
const PANELS = [panel([true, true, true, true]), panel([true, false, true, false]), panel([false, false, false, false])]

function engraving(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 256
  const g = c.getContext('2d'); g.strokeStyle = BURNT; g.fillStyle = BURNT; g.lineWidth = 5; g.lineJoin = 'round'
  if (kind === 'cone') {
    // waffle cone with a lattice clipped to it, and two scoops
    const cone = () => { g.beginPath(); g.moveTo(94, 128); g.lineTo(162, 128); g.lineTo(128, 226); g.closePath() }
    g.save(); cone(); g.clip(); g.lineWidth = 2.5
    for (let i = -8; i < 9; i++) { g.beginPath(); g.moveTo(128 + i * 17, 120); g.lineTo(128 + i * 17 + 70, 230); g.moveTo(128 + i * 17, 120); g.lineTo(128 + i * 17 - 70, 230); g.stroke() }
    g.restore(); g.lineWidth = 5; cone(); g.stroke()
    g.beginPath(); g.moveTo(90, 126); g.arc(128, 102, 40, Math.PI * 0.86, Math.PI * 0.14); g.lineTo(166, 126); g.quadraticCurveTo(156, 140, 146, 128); g.quadraticCurveTo(138, 150, 126, 128); g.quadraticCurveTo(112, 142, 90, 126); g.stroke()
    g.beginPath(); g.arc(128, 58, 26, Math.PI * 0.86, Math.PI * 0.14); g.stroke()
    for (let i = 0; i < 16; i++) { g.save(); g.translate(28 + (i * 71) % 200, i % 2 ? 26 + (i * 13) % 30 : 206 + (i * 17) % 28); g.rotate(i); g.fillRect(-6, -2, 12, 4); g.restore() }
  } else {
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 60)
    for (let x = 0; x < 256; x += 32) { const d = 60 + ((x * 7) % 90); g.bezierCurveTo(x, d + 30, x + 18, d + 30, x + 18, 64); g.bezierCurveTo(x + 18, 44, x + 32, 44, x + 32, 60) }
    g.lineTo(256, 0); g.closePath(); g.globalAlpha = 0.75; g.fill()
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}
export function PuzzleBox({ live, hover }) {
  const refs = useRef([]), open = useRef(0.03)
  const [cone, drip] = useMemo(() => [engraving('cone'), engraving('drip')], [])
  const faces = useMemo(() => [
    [[0, 0, 1], [0, 0, 0], 0, cone], [[0, 0, -1], [0, Math.PI, 0], 0, drip],
    [[1, 0, 0], [0, Math.PI / 2, 0], 1, drip], [[-1, 0, 0], [0, -Math.PI / 2, 0], 1, cone],
    [[0, 1, 0], [-Math.PI / 2, 0, 0], 2, null], [[0, -1, 0], [Math.PI / 2, 0, 0], 2, null],
  ], [cone, drip])
  useFrame(({ clock }, dt) => {
    if (!live) return
    open.current = THREE.MathUtils.damp(open.current, hover ? 0 : 0.022 + 0.014 * Math.sin(clock.elapsedTime * 0.8), 5, dt)
    refs.current.forEach((g, i) => { const n = faces[i][0], d = S - TH + open.current; if (g) g.position.set(n[0] * d, n[1] * d, n[2] * d) })
  })
  return (
    <group position={[0, S + 0.06, 0]} rotation-y={0.55}>
      <mesh receiveShadow position={[0, -S - 0.05, 0]}><cylinderGeometry args={[0.19, 0.19, 0.02, 48]} /><Mat color="#0e3b2b" /></mesh>
      {faces.map(([n, rot, k, map], i) => (
        <group key={i} ref={(el) => { refs.current[i] = el }} rotation={rot} position={n.map((v) => v * (S + 0.01))}>
          <Plate s={PANELS[k]} depth={TH} color={BIRCH} rough={0.8} />
          {map && <mesh position={[0, 0, TH + 0.0006]}><planeGeometry args={[S * 1.72, S * 1.72]} /><meshStandardMaterial map={map} transparent roughness={0.9} /></mesh>}
        </group>
      ))}
    </group>
  )
}

// ── Miami: the real stack-up, one sheet of wood per layer
const W = 0.29, H = 0.38
const frameShape = (() => {
  const s = shape([[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]])
  s.holes.push(new THREE.Path([[-W / 2 + 0.014, 0.014], [-W / 2 + 0.014, H - 0.014], [W / 2 - 0.014, H - 0.014], [W / 2 - 0.014, 0.014]].map(([x, y]) => new THREE.Vector2(x, y))))
  return s
})()
const X0 = -W / 2 + 0.01, X1 = W / 2 - 0.01
const SKYLINE = shape([[X0, 0.01], [X1, 0.01], [X1, 0.155], [0.118, 0.155], [0.118, 0.232], [0.088, 0.232], [0.088, 0.186], [0.074, 0.186], [0.074, 0.176], [0.06, 0.176], [0.06, 0.166], [0.045, 0.166], [0.045, 0.236], [0.034, 0.236], [0.031, 0.262], [0.028, 0.236], [0.014, 0.236], [0.014, 0.168], [0.004, 0.168], [0.004, 0.246], [-0.004, 0.246], [-0.007, 0.282], [-0.01, 0.246], [-0.022, 0.246], [-0.022, 0.172], [-0.034, 0.172], [-0.034, 0.21], [-0.07, 0.21], [-0.07, 0.172], [-0.082, 0.172], [-0.079, 0.272], [-0.112, 0.272], [-0.109, 0.155], [X0, 0.155]])
const BRIDGE = (() => {
  const pts = [[X0, 0.01], [X1, 0.01], [X1, 0.098], [0.12, 0.098]]
  for (let i = 0; i < 5; i++) { const x = 0.112 - i * 0.043; pts.push([x, 0.118], [x, 0.13], [x - 0.006, 0.13], [x - 0.006, 0.118]) }
  pts.push([-0.075, 0.098], [X0, 0.098])
  const s = shape(pts)
  for (let i = 0; i < 4; i++) { const h = new THREE.Path(), x = 0.088 - i * 0.043; h.moveTo(x - 0.016, 0.098); h.lineTo(x + 0.016, 0.098); h.quadraticCurveTo(x, 0.118, x - 0.016, 0.098); s.holes.push(h) }
  return s
})()
const SEA = (() => {
  const s = new THREE.Shape(); s.moveTo(X0, 0.01); s.lineTo(X1, 0.01); s.lineTo(X1, 0.044)
  const n = 6, w = (X1 - X0) / n
  for (let i = 0; i < n; i++) s.quadraticCurveTo(X1 - (i + 0.5) * w, 0.033, X1 - (i + 1) * w, 0.044)
  s.closePath(); return s
})()
const YACHT = shape([[-0.07, 0.04], [0.02, 0.04], [0.052, 0.066], [0.018, 0.068], [0.004, 0.084], [-0.022, 0.086], [-0.03, 0.098], [-0.036, 0.114], [-0.04, 0.098], [-0.058, 0.094], [-0.062, 0.07], [-0.076, 0.066]])
const SPEEDBOAT = shape([[0.066, 0.04], [0.108, 0.04], [0.118, 0.054], [0.098, 0.056], [0.09, 0.064], [0.076, 0.064], [0.07, 0.054], [0.06, 0.054]])
const PLANE = shape([[-0.034, 0.004], [-0.04, 0.02], [-0.03, 0.02], [-0.02, 0.012], [0.02, 0.014], [0.034, 0.006], [0.036, 0], [0.024, -0.007], [0.004, -0.007], [-0.01, -0.024], [-0.018, -0.024], [-0.012, -0.007], [-0.03, -0.005]])
const BIRD = (() => { const s = new THREE.Shape(); s.moveTo(-0.018, 0); s.quadraticCurveTo(-0.008, 0.014, 0, 0.002); s.quadraticCurveTo(0.008, 0.014, 0.018, 0); s.quadraticCurveTo(0.008, 0.008, 0, -0.006); s.quadraticCurveTo(-0.008, 0.008, -0.018, 0); return s })()
export function Miami() {
  const L = 0.009
  return (
    <group rotation-x={-0.12} position={[0, 0.012, -0.03]}>
      <Box size={[W, H, L]} position={[0, H / 2, -L / 2]} color="#dcb06a" rough={0.85} />
      <Plate s={SKYLINE} depth={L} color="#bd8942" rough={0.85} position={[0, 0, L]} />
      <Plate s={BRIDGE} depth={L} color="#d3a25a" rough={0.85} position={[0, 0, L * 2.6]} />
      <Plate s={SEA} depth={L} color="#e0b56f" rough={0.85} position={[0, 0, L * 4.2]} />
      <Plate s={YACHT} depth={L} color="#c08c46" rough={0.85} position={[0, 0, L * 4]} />
      <Plate s={SPEEDBOAT} depth={L} color="#c08c46" rough={0.85} position={[0, 0, L * 4]} />
      <Plate s={PLANE} depth={L} color={MDF} rough={0.85} position={[-0.07, 0.32, 0]} rotation-z={0.25} />
      <Plate s={BIRD} depth={L} color={MDF} rough={0.85} position={[0.03, 0.325, 0]} />
      <Plate s={BIRD} depth={L} color={MDF} rough={0.85} position={[0.085, 0.318, 0]} rotation-z={-0.2} />
      <Plate s={frameShape} depth={L * 5.6} color="#6b3f22" rough={0.8} />
    </group>
  )
}

// ── cup: turning between the two cones of the rotary attachment (generic car outline, not the logo)
function etch() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512
  const g = c.getContext('2d'); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 7; g.lineJoin = 'round'
  for (const ox of [120, 632]) {
    g.save(); g.translate(ox, 270)
    g.beginPath(); g.moveTo(0, 40); g.lineTo(4, 8); g.quadraticCurveTo(50, -8, 84, -12); g.quadraticCurveTo(130, -62, 176, -62); g.quadraticCurveTo(226, -58, 264, -10); g.lineTo(272, 40); g.closePath(); g.stroke()
    g.beginPath(); g.moveTo(104, -12); g.quadraticCurveTo(138, -46, 172, -46); g.lineTo(176, -12); g.closePath(); g.stroke()
    for (const x of [58, 214]) { g.beginPath(); g.arc(x, 40, 28, 0, 7); g.stroke(); g.beginPath(); g.arc(x, 40, 10, 0, 7); g.fill() }
    g.restore()
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t
}
export function RotaryCup({ live }) {
  const spin = useRef(), map = useMemo(etch, [])
  useFrame((_, dt) => { if (live) spin.current.rotation.x += dt * 0.7 })
  const cone = (x, dir) => (
    <group position={[x, 0, 0]} rotation-z={dir * Math.PI / 2}>
      <mesh castShadow><cylinderGeometry args={[0.03, 0.082, 0.07, 40]} /><meshStandardMaterial color="#c4c9cb" metalness={0.85} roughness={0.28} /></mesh>
      {[0, 1, 2].map((i) => (
        <group key={i} rotation-y={(i * Math.PI * 2) / 3}><mesh position={[0, 0, 0.0565]} rotation-x={-0.637}><boxGeometry args={[0.022, 0.07, 0.004]} /><Mat color="#ff5a1f" /></mesh></group>
      ))}
    </group>
  )
  return (
    <group>
      <Box size={[0.42, 0.028, 0.15]} position={[0, 0.014, 0]} color="#22282a" />
      <Box size={[0.03, 0.13, 0.05]} position={[-0.195, 0.09, 0]} color="#22282a" />
      <Box size={[0.03, 0.13, 0.05]} position={[0.195, 0.09, 0]} color="#22282a" />
      <group ref={spin} position={[0, 0.13, 0]}>
        {cone(-0.145, 1)}{cone(0.145, -1)}
        <group rotation-z={Math.PI / 2}>
          <mesh><cylinderGeometry args={[0.052, 0.046, 0.23, 48, 1, true]} /><meshPhysicalMaterial color="#dff0f2" transparent opacity={0.28} roughness={0.05} side={THREE.DoubleSide} depthWrite={false} /></mesh>
          <mesh><cylinderGeometry args={[0.0526, 0.0466, 0.23, 48, 1, true]} /><meshBasicMaterial map={map} color="#ffffff" transparent side={THREE.DoubleSide} depthWrite={false} /></mesh>
          {[0.115, -0.115].map((y) => <mesh key={y} position={[0, y, 0]} rotation-x={Math.PI / 2}><torusGeometry args={[y > 0 ? 0.052 : 0.046, 0.002, 10, 48]} /><meshStandardMaterial color="#eaf6f7" transparent opacity={0.8} roughness={0.1} /></mesh>)}
        </group>
      </group>
    </group>
  )
}

// ── dream house: massing model of the final CAD on its site
const ROOF = shape([[-0.17, 0], [0.165, 0], [0.15, 0.012], [0.05, 0.085], [-0.05, 0.085]])
const COURT = [[0, 0, 0.09, 0.004], [0, 0.03, 0.05, 0.003], [0, -0.03, 0.05, 0.003]]
export function DreamHouse() {
  const white = '#ece7da', wood = '#3b2219'
  const glass = <meshPhysicalMaterial color="#5f9fb0" transparent opacity={0.65} roughness={0.08} metalness={0.2} />
  const tree = (x, z, k) => (
    <group key={k} position={[x, 0.012, z]}>
      <mesh castShadow position={[0, 0.02, 0]}><cylinderGeometry args={[0.004, 0.005, 0.04, 8]} /><Mat color="#3a261b" /></mesh>
      <mesh castShadow position={[0, 0.052, 0]}><icosahedronGeometry args={[0.019, 1]} /><Mat color="#3c8a3a" rough={0.9} /></mesh>
    </group>
  )
  return (
    <group rotation-y={-0.32}>
      <Box size={[0.52, 0.012, 0.36]} position={[0, 0.006, 0]} color="#d9d0bb" rough={0.9} />
      <group position={[0.03, 0.012, 0.02]}>
        {/* ground floor: glass wall behind white piers */}
        <mesh position={[0, 0.029, 0]}><boxGeometry args={[0.3, 0.058, 0.1]} />{glass}</mesh>
        {[-0.155, -0.105, -0.05, 0.05, 0.105, 0.155].map((x, i) => <Box key={x} size={[0.02, 0.058, 0.112]} position={[x, 0.029, 0]} color={i % 2 ? wood : white} />)}
        <Box size={[0.34, 0.012, 0.13]} position={[0, 0.064, 0]} color={white} />
        <Plate s={ROOF} depth={0.11} color={wood} rough={0.8} position={[0, 0.07, -0.055]} />
        <mesh position={[-0.085, 0.098, 0.056]}><planeGeometry args={[0.045, 0.024]} />{glass}</mesh>
        <mesh position={[0, 0.098, 0.057]}><planeGeometry args={[0.07, 0.034]} />{glass}</mesh>
        {/* top floor box with its terrace glazing */}
        <Box size={[0.13, 0.007, 0.13]} position={[0.02, 0.128, 0.006]} color={white} />
        <Box size={[0.13, 0.007, 0.13]} position={[0.02, 0.176, 0.006]} color={white} />
        <mesh position={[0.02, 0.152, 0.004]}><boxGeometry args={[0.116, 0.042, 0.118]} />{glass}</mesh>
        <Box size={[0.007, 0.046, 0.128]} position={[-0.0415, 0.152, 0.006]} color={white} />
        <Box size={[0.007, 0.046, 0.128]} position={[0.0815, 0.152, 0.006]} color={white} />
      </group>
      {/* pool deck and tennis court */}
      <Box size={[0.1, 0.004, 0.07]} position={[-0.19, 0.014, -0.02]} color="#6b4432" />
      <mesh position={[-0.18, 0.0168, -0.02]} rotation-x={-Math.PI / 2}><planeGeometry args={[0.06, 0.04]} /><Mat color="#4fb3cf" rough={0.1} /></mesh>
      <Box size={[0.13, 0.003, 0.08]} position={[0.17, 0.0135, -0.125]} color="#3f7fae" />
      {COURT.map(([x, z, w, d], i) => <mesh key={i} position={[0.17 + x, 0.0156, -0.125 + z * 0.8]} rotation-x={-Math.PI / 2}><planeGeometry args={[w, d]} /><meshBasicMaterial color="#f4f4f0" /></mesh>)}
      <Box size={[0.003, 0.012, 0.078]} position={[0.17, 0.02, -0.125]} color="#f4f4f0" />
      {[[-0.23, -0.14], [-0.19, -0.155], [-0.145, -0.145], [-0.1, -0.155], [-0.21, -0.1], [-0.05, -0.145], [0, -0.155], [0.05, -0.145], [-0.235, 0.07], [-0.2, 0.12]].map(([x, z], i) => tree(x, z, i))}
    </group>
  )
}

// ── OmniShelf: final orange print, with the moose behind the phone and a paper roll on the arm
const MOOSE = (() => {
  const s = new THREE.Shape()
  s.moveTo(-0.068, 0); s.lineTo(0.068, 0); s.quadraticCurveTo(0.038, 0.03, 0.03, 0.075); s.lineTo(0.022, 0.1); s.lineTo(0.022, 0.15)
  s.lineTo(-0.022, 0.15); s.lineTo(-0.022, 0.1); s.lineTo(-0.03, 0.075); s.quadraticCurveTo(-0.038, 0.03, -0.068, 0)
  return s
})()
const ANTLER = [[0.01, 0.136], [0.05, 0.144], [0.078, 0.163], [0.094, 0.193], [0.093, 0.205], [0.083, 0.207], [0.071, 0.195], [0.061, 0.171], [0.052, 0.182], [0.044, 0.162], [0.036, 0.175], [0.029, 0.157], [0.022, 0.168], [0.01, 0.15]]
const ANTLERS = [shape(ANTLER), shape(ANTLER.map(([x, y]) => [-x, y]).reverse())]
export function OmniShelf() {
  const Dot = ({ p, r = 0.006 }) => <mesh position={p}><circleGeometry args={[r, 20]} /><meshStandardMaterial color="#8f3504" /></mesh>
  return (
    <group rotation-y={-0.35} scale={1.05}>
      <Box size={[0.15, 0.24, 0.012]} position={[0, 0.12, -0.06]} color={ORANGE} />
      <Plate s={MOOSE} depth={0.01} color={ORANGE} position={[0, 0.235, -0.066]} />
      {ANTLERS.map((s, i) => <Plate key={i} s={s} depth={0.01} color={ORANGE} position={[0, 0.235, -0.066]} />)}
      <mesh castShadow position={[0, 0.327, -0.054]} scale={[1, 0.44, 0.2]}><sphereGeometry args={[0.049, 32, 20]} /><Mat color="#ff7a2c" /></mesh>
      <Dot p={[-0.024, 0.327, -0.0445]} /><Dot p={[0.024, 0.327, -0.0445]} />
      <Dot p={[-0.01, 0.364, -0.0555]} r={0.0045} /><Dot p={[0.01, 0.364, -0.0555]} r={0.0045} />
      {/* phone tray */}
      <Box size={[0.15, 0.012, 0.13]} position={[0, 0.17, 0.008]} color={ORANGE} />
      <Box size={[0.15, 0.075, 0.01]} position={[0, 0.2, 0.07]} color={ORANGE} />
      <Box size={[0.01, 0.075, 0.13]} position={[-0.07, 0.2, 0.008]} color={ORANGE} />
      <Box size={[0.01, 0.075, 0.13]} position={[0.07, 0.2, 0.008]} color={ORANGE} />
      <Box size={[0.066, 0.13, 0.008]} position={[0.012, 0.243, -0.03]} rotation={[-0.16, 0, 0]} color="#111518" rough={0.2} />
      {/* arm, rod and roll */}
      <Box size={[0.01, 0.05, 0.11]} position={[-0.07, 0.07, 0]} color={ORANGE} />
      <mesh castShadow position={[0, 0.07, 0.035]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.012, 0.012, 0.16, 24]} /><Mat color={ORANGE} /></mesh>
      <mesh castShadow position={[0.008, 0.07, 0.035]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.048, 0.048, 0.105, 40]} /><Mat color="#f6f3ea" rough={0.95} /></mesh>
    </group>
  )
}
