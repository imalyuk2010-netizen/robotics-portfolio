import { useFrame } from '@react-three/fiber'
import { useModel } from './useModel'

// 4-axis arm (modelled in Blender) that idles on the workbench.
export default function Robot(props) {
  const { root, nodes } = useModel('robot_arm')
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    nodes.base.rotation.y = Math.sin(t * 0.5) * 1.0
    nodes.shoulder.rotation.z = -0.5 + Math.sin(t * 0.8) * 0.35
    nodes.elbow.rotation.z = 1.1 + Math.sin(t * 1.1 + 1) * 0.4
    nodes.wrist.rotation.z = Math.sin(t * 1.6) * 0.4
    nodes.claw.position.x = 0.03 + (Math.sin(t * 2.4) * 0.5 + 0.5) * 0.03
  })
  return (
    <group {...props}>
      <primitive object={root} />
    </group>
  )
}
