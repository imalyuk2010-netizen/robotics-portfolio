import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useModel } from './useModel'

// The Robotics 1 mini bot (modelled in Blender from our CAD and build photos), driving a looping
// route around the shop floor the way a tank-drive robot actually moves: straight legs with
// acceleration and braking, point turns in place, a stop at the bench and a reverse away from it.
// Forward is the model's +X; wheel_0/1 are the left side (−Z), wheel_2/3 the right side (+Z).

const WAYPOINTS = [
  { p: [-2.4, 1.6] },
  { p: [-2.4, -1.1] },
  { p: [0.6, -1.1] },
  { p: [0.6, -1.6], pause: 1.8 },              // nose up to the bench
  { p: [0.6, -1.05], reverse: true, pause: 0.4 }, // back away from it
  { p: [2.5, -1.05] },
  { p: [2.5, 0.6], pause: 0.6 },
  { p: [1.2, 1.9] },
]
const DRIVE = { v: 0.55, a: 0.7 }   // m/s, m/s²
const TURN = { v: 1.8, a: 3.5 }     // rad/s, rad/s²
const SETTLE = 0.2                  // s, brief stop after each point turn
const WHEEL_R = 0.06
const HALF_TRACK = 0.205

// Trapezoidal motion profile (accelerate, cruise, brake) for a signed distance or angle.
function profile(d, vmax, a) {
  const ad = Math.abs(d), s = Math.sign(d)
  let ta = vmax / a, da = 0.5 * a * ta * ta
  if (2 * da > ad) { ta = Math.sqrt(ad / a); da = ad / 2; vmax = a * ta }
  const tc = (ad - 2 * da) / vmax
  const T = 2 * ta + tc
  return {
    T,
    at(t) {
      t = Math.min(Math.max(t, 0), T)
      if (t < ta) return s * 0.5 * a * t * t
      if (t < ta + tc) return s * (da + vmax * (t - ta))
      const u = T - t
      return s * (ad - 0.5 * a * u * u)
    },
    acc(t) { return t < ta ? s * a : t < ta + tc ? 0 : -s * a },
  }
}

const headingTo = (x, z, to) => Math.atan2(-(to[1] - z), to[0] - x)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

function buildRoute() {
  const n = WAYPOINTS.length
  let [x, z] = WAYPOINTS[0].p
  let th = headingTo(...WAYPOINTS[n - 1].p, WAYPOINTS[0].p)
  let t = 0, L = 0, R = 0
  const segs = []
  const push = (seg) => { segs.push({ ...seg, t0: t, x, z, th, L0: L, R0: R }); t += seg.T }
  for (let k = 1; k <= n; k++) {
    const w = WAYPOINTS[k % n]
    const dist = Math.hypot(w.p[0] - x, w.p[1] - z)
    const want = headingTo(x, z, w.p) + (w.reverse ? Math.PI : 0)
    const dth = wrap(want - th)
    if (Math.abs(dth) > 1e-3) {
      const pr = profile(dth, TURN.v, TURN.a)
      push({ type: 'turn', T: pr.T, pr })
      th = wrap(th + dth); R += dth * HALF_TRACK; L -= dth * HALF_TRACK
      push({ type: 'pause', T: SETTLE })
    }
    const pr = profile(w.reverse ? -dist : dist, DRIVE.v, DRIVE.a)
    push({ type: 'drive', T: pr.T, pr })
    const d = pr.at(pr.T)
    L += d; R += d
    ;[x, z] = w.p
    if (w.pause) push({ type: 'pause', T: w.pause })
  }
  return { segs, T: t, L, R }
}

export default function Rover() {
  const g = useRef()
  const tilt = useRef(0)
  const { root, nodes } = useModel('minibot')
  const route = useMemo(buildRoute, [])
  const wheels = useMemo(() => ({
    left: [nodes.wheel_0, nodes.wheel_1],
    right: [nodes.wheel_2, nodes.wheel_3],
  }), [nodes])

  useFrame(({ clock }, dt) => {
    const loops = Math.floor(clock.elapsedTime / route.T)
    const t = clock.elapsedTime - loops * route.T
    const s = route.segs.find((q) => t < q.t0 + q.T) || route.segs[route.segs.length - 1]
    const u = t - s.t0
    let { x, z, th } = s
    let l = s.L0, r = s.R0, acc = 0
    if (s.type === 'drive') {
      const d = s.pr.at(u)
      x += Math.cos(th) * d; z -= Math.sin(th) * d
      l += d; r += d
      acc = s.pr.acc(u)
    } else if (s.type === 'turn') {
      const a = s.pr.at(u)
      th += a; r += a * HALF_TRACK; l -= a * HALF_TRACK
    }
    // a little nose-up squat when accelerating, nose-down dip when braking
    tilt.current += ((acc * 0.012) - tilt.current) * Math.min(1, dt * 8)
    g.current.position.set(x, 0, z)
    g.current.rotation.set(0, th, tilt.current)
    const left = -(loops * route.L + l) / WHEEL_R
    const right = -(loops * route.R + r) / WHEEL_R
    wheels.left.forEach((w) => { w.rotation.z = left })
    wheels.right.forEach((w) => { w.rotation.z = right })
  })

  return (
    <group ref={g}>
      <primitive object={root} />
    </group>
  )
}
