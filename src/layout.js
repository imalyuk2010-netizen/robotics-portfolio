import * as THREE from 'three'
import { roomProjects } from './config'

// Every room hangs all of its frames on the back wall, in rows of up to five
// (oldest first, left→right, top row first). The frames shrink to fit the rows
// between the top of the bench/desk and the ceiling.
const BACK_Z = -2.93
const PER_ROW = 5
const TOP = 3.36 // highest frame edge (ceiling is at 3.4)
const BOTTOM = 1.42 // lowest label edge, kept above the bench tools
const FRAME_H = 1.02 // full frame height at scale 1 (0.9 picture + border)
const LABEL_H = 0.32 // plaque + date under the frame at scale 1
const GAP = 0.12

export function wallGrid(room) {
  const n = roomProjects(room).length
  const rows = Math.max(1, Math.ceil(n / PER_ROW))
  const rowH = (TOP - BOTTOM) / rows
  const scale = Math.min(0.75, (rowH - GAP) / (FRAME_H + LABEL_H))
  return { n, rows, rowH, scale }
}

export function placeProject(p) {
  const room = p.room || 'robotics'
  const list = roomProjects(room)
  const i = Math.max(0, list.findIndex((q) => q.id === p.id))
  const { n, rowH, scale } = wallGrid(room)
  const row = Math.floor(i / PER_ROW)
  const inRow = Math.min(PER_ROW, n - row * PER_ROW)
  const col = i % PER_ROW
  const pitch = 1.47 * scale + 0.18 // frame width (1.35 picture + border) plus a small gap
  const x = (col - (inRow - 1) / 2) * pitch
  const y = TOP - row * rowH - (FRAME_H / 2) * scale
  return { pos: new THREE.Vector3(x, y, BACK_Z), rotY: 0, normal: new THREE.Vector3(0, 0, 1), scale }
}

export const VIEWS = {
  overview: { cam: [0, 1.9, 6.3], look: [0, 1.7, -2] },
  gallery: { cam: [0, 2.35, 1.6], look: [0, 2.45, -3] },
  bench: { cam: [0, 1.7, 1.2], look: [0, 1.15, -2.4] },
  about: { cam: [2.2, 1.6, 2.6], look: [-4, 1.8, 0.2] },
}

// Clickable signs and the drafting table: where the camera goes when one is opened.
export const SPOTS = {
  'about-robotics': { pos: [-3.96, 1.9, 0.4], normal: [1, 0, 0], dist: 3.4 },
  'about-design': { pos: [-3.96, 1.85, 0.4], normal: [1, 0, 0], dist: 3.4 },
  'about-eng2': { pos: [-3.96, 1.85, 0.4], normal: [1, 0, 0], dist: 3.4 },
  sketches: { pos: [0, 1.1, -2.2], normal: [0, 0.75, 0.66], dist: 2.1 },
}
