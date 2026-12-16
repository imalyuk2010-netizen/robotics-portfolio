import { EffectComposer, Bloom, Vignette, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Environment, Lightformer } from '@react-three/drei'

// Soft studio reflections for metal and paint, built from in-scene light panels (no HDR download).
export function StudioEnvironment() {
  return (
    <Environment resolution={256} frames={1} environmentIntensity={0.55}>
      <color attach="background" args={['#1d2b24']} />
      {[[-2, -1.5], [2, -1.5], [0, 1.5]].map(([x, z]) => (
        <Lightformer key={`${x}${z}`} form="rect" intensity={2.2} color="#fff4e4" position={[x, 3.3, z]} rotation-x={Math.PI / 2} scale={[3, 0.4, 1]} />
      ))}
      <Lightformer form="rect" intensity={0.5} color="#cfe3d6" position={[0, 1.7, 6]} scale={[10, 4, 1]} />
      <Lightformer form="rect" intensity={0.25} color="#2f6b52" position={[0, 1.7, -3]} rotation-y={Math.PI} scale={[8, 3.4, 1]} />
    </Environment>
  )
}

// Light post-processing: only the real light fixtures get a soft halo; neutral tone mapping keeps
// project photos close to their real colours.
export default function Effects() {
  return (
    <EffectComposer multisampling={4}>
      <Bloom mipmapBlur intensity={0.35} luminanceThreshold={1.5} luminanceSmoothing={0.1} radius={0.6} />
      <Vignette offset={0.32} darkness={0.45} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
    </EffectComposer>
  )
}
