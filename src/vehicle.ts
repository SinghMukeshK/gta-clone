import * as THREE from 'three'
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js'
import { RAPIER, GROUP, STEP, Track, clamp, damp } from './physics.ts'
import { join, painted, type Piece } from './mesh.ts'
import { paint } from './props.ts'
import { coupe, cycle, hyper, jet, scooter, stallion, wedge } from './dream.ts'
import { motorboat, pedalo } from './hulls.ts'

export type Kind = 'taxi' | 'auto' | 'car' | 'bus' | 'jeep' | 'suv' | 'sport' | 'cop' | 'ambulance' | 'truck' | 'bike' | 'heli' | 'plane' | 'coupe' | 'wedge' | 'stallion' | 'hyper' | 'scooter' | 'cycle' | 'jet' | 'pedalo' | 'motorboat'
/** Those in the garage: each can be brought to the kerb near the player. */
export type Order = Exclude<Kind, 'car' | 'jeep' | 'plane' | Dream | 'scooter' | 'cycle' | 'jet' | 'pedalo' | 'motorboat'>
/** The four in the garage of the Garden House that do 250 km/h. */
export type Dream = 'coupe' | 'wedge' | 'stallion' | 'hyper'
export const DREAMS: Dream[] = ['coupe', 'wedge', 'stallion', 'hyper']
/** Those with one wheel behind the other. */
const slim = (k: Kind) => k === 'bike' || k === 'scooter' || k === 'cycle'
const big = (k: Kind) => k === 'bus' || k === 'truck' || k === 'jet'
type V3 = [number, number, number]
/** Front is +z, so the right side, where people sit to drive here, is -x. */
type Spec = {
    name: string; top: number; pull: number; mass: number; half: V3 /* the lower box */; low: number; cabin: { half: V3; at: V3 }
    wheels: { x: number; z: number; steer?: boolean }[]; shown: { x: number; z: number; steer?: boolean }[]; radius: number; rest: number; hub: number
    seat: V3; size: number /* of the people in it */; door: number; far: number; eye: number; lock: number; /** pulls hard almost up to its top speed, and really gets there */ racer?: boolean
}
const FAST = 250 / 3.6
const four = (x: number, front: number, back: number) => [{ x, z: back }, { x: -x, z: back }, { x, z: front, steer: true }, { x: -x, z: front, steer: true }]
export const SPEC: Record<Kind, Spec> = {
    // The physics gives the auto two front wheels close together: with three it falls over in every corner.
    auto: { name: 'auto', top: 16, pull: 8, mass: 360, half: [0.62, 0.28, 1.28], low: 0.05, cabin: { half: [0.6, 0.55, 0.95], at: [0, 0.8, -0.25] }, wheels: [...four(0.55, 9, -0.85).slice(0, 2), ...four(0.24, 1, 9).slice(2)], shown: [{ x: 0.55, z: -0.85 }, { x: -0.55, z: -0.85 }, { x: 0, z: 1, steer: true }], radius: 0.23, rest: 0.24, hub: -0.12, seat: [0, -0.62, 0.15], size: 1, door: 1.25, far: 6.2, eye: 1.25, lock: 0.6 },
    taxi: { name: 'taxi', top: 25, pull: 7, mass: 950, half: [0.77, 0.3, 1.95], low: 0.08, cabin: { half: [0.68, 0.28, 0.98], at: [0, 0.64, -0.2] }, wheels: four(0.66, 1.2, -1.2), shown: four(0.68, 1.2, -1.2), radius: 0.3, rest: 0.22, hub: -0.1, seat: [-0.34, -0.62, -0.05], size: 0.8, door: -1.35, far: 6.6, eye: 1.2, lock: 0.58 },
    car: { name: 'car', top: 27, pull: 7.5, mass: 1000, half: [0.8, 0.3, 1.85], low: 0.1, cabin: { half: [0.7, 0.3, 1.1], at: [0, 0.68, -0.35] }, wheels: four(0.69, 1.15, -1.15), shown: four(0.71, 1.15, -1.15), radius: 0.3, rest: 0.22, hub: -0.1, seat: [-0.34, -0.55, -0.05], size: 0.8, door: -1.4, far: 6.6, eye: 1.2, lock: 0.58 },
    jeep: { name: 'police jeep', top: 25, pull: 8, mass: 1250, half: [0.84, 0.36, 1.95], low: 0.14, cabin: { half: [0.76, 0.4, 1.25], at: [0, 0.86, -0.45] }, wheels: four(0.72, 1.2, -1.2), shown: four(0.76, 1.2, -1.2), radius: 0.36, rest: 0.24, hub: -0.1, seat: [-0.36, -0.42, -0.05], size: 0.84, door: -1.45, far: 7, eye: 1.3, lock: 0.58 },
    suv: { name: 'off-roader', top: 31, pull: 9, mass: 1700, half: [0.94, 0.42, 2.12], low: 0.2, cabin: { half: [0.84, 0.3, 1.2], at: [0, 0.9, -0.75] }, wheels: four(0.78, 1.29, -1.29), shown: four(0.8, 1.29, -1.29), radius: 0.4, rest: 0.24, hub: -0.1, seat: [-0.38, -0.44, -0.1], size: 0.84, door: -1.55, far: 7.4, eye: 1.4, lock: 0.58 },
    sport: { name: 'sports car', top: 50, pull: 13, mass: 1150, half: [0.92, 0.27, 2.1], low: 0.04, cabin: { half: [0.7, 0.22, 0.95], at: [0, 0.5, -0.4] }, wheels: four(0.78, 1.28, -1.28), shown: four(0.8, 1.28, -1.28), radius: 0.34, rest: 0.2, hub: -0.06, seat: [-0.36, -0.7, -0.25], size: 0.78, door: -1.5, far: 6.6, eye: 1.05, lock: 0.56 },
    cop: { name: 'police car', top: 33.4, pull: 9, mass: 1200, half: [0.8, 0.3, 2], low: 0.1, cabin: { half: [0.7, 0.3, 1], at: [0, 0.66, -0.25] }, wheels: four(0.69, 1.25, -1.25), shown: four(0.71, 1.25, -1.25), radius: 0.31, rest: 0.22, hub: -0.1, seat: [-0.34, -0.6, -0.05], size: 0.8, door: -1.4, far: 6.8, eye: 1.2, lock: 0.58 },
    ambulance: { name: 'ambulance', top: 30.6, pull: 7.5, mass: 2200, half: [0.95, 0.4, 2.45], low: 0.2, cabin: { half: [0.9, 0.55, 1.7], at: [0, 1.1, -0.7] }, wheels: four(0.78, 1.55, -1.5), shown: four(0.8, 1.55, -1.5), radius: 0.36, rest: 0.24, hub: -0.1, seat: [-0.42, -0.38, 0.6], size: 0.9, door: -1.6, far: 8.4, eye: 1.8, lock: 0.6 },
    truck: { name: 'truck', top: 20, pull: 4.5, mass: 6000, half: [1.15, 0.5, 3.6], low: 0.35, cabin: { half: [1.12, 0.85, 3.5], at: [0, 1.5, -0.05] }, wheels: four(0.95, 2.45, -2.1), shown: four(0.98, 2.45, -2.1), radius: 0.5, rest: 0.3, hub: -0.25, seat: [-0.55, -0.17, 2.45], size: 1, door: -1.8, far: 11.5, eye: 2.5, lock: 0.62 },
    // Like the auto, the bike stands on four wheels in the physics, a little apart, and only leans for the eye.
    bike: { name: 'bike', top: 33.4, pull: 9.5, mass: 230, half: [0.26, 0.3, 0.95], low: 0.12, cabin: { half: [0.2, 0.2, 0.3], at: [0, 0.6, -0.15] }, wheels: four(0.42, 0.7, -0.7), shown: [{ x: 0, z: -0.7 }, { x: 0, z: 0.7, steer: true }], radius: 0.31, rest: 0.22, hub: -0.05, seat: [0, -0.34, -0.22], size: 0.9, door: -0.95, far: 5, eye: 1.15, lock: 0.5 },
    heli: { name: 'helicopter', top: 27, pull: 0, mass: 1200, half: [0.85, 0.75, 1.7], low: 0.25, cabin: { half: [0.2, 0.25, 1.9], at: [0, 0.6, -3.3] }, wheels: four(0.95, 1.1, -1.1), shown: [], radius: 0.2, rest: 0.25, hub: -0.5, seat: [-0.26, -0.8, 0.5], size: 0.84, door: -1.7, far: 11, eye: 1.8, lock: 0.3 },
    plane: { name: 'plane', top: 44, pull: 0, mass: 900, half: [0.55, 0.55, 3.2], low: 0.2, cabin: { half: [4.6, 0.1, 0.7], at: [0, 1.15, 0.5] }, wheels: four(0.95, 1.1, -2.2), shown: [{ x: 1, z: 1.1 }, { x: -1, z: 1.1 }, { x: 0, z: -2.9 }], radius: 0.27, rest: 0.25, hub: -0.4, seat: [-0.02, -0.55, 0.15], size: 0.9, door: -1.5, far: 13, eye: 2, lock: 0.3 },
    coupe: { name: 'red German coupé', top: FAST, pull: 13, mass: 1500, half: [0.95, 0.28, 2.28], low: 0.06, cabin: { half: [0.72, 0.24, 1.05], at: [0, 0.58, -0.35] }, wheels: four(0.8, 1.38, -1.38), shown: four(0.84, 1.38, -1.38), radius: 0.34, rest: 0.2, hub: -0.06, seat: [-0.36, -0.62, -0.25], size: 0.79, door: -1.55, far: 6.9, eye: 1.1, lock: 0.56, racer: true },
    wedge: { name: 'green Italian wedge', top: FAST, pull: 14.5, mass: 1400, half: [0.98, 0.27, 2.2], low: 0.04, cabin: { half: [0.66, 0.18, 0.9], at: [0, 0.45, -0.35] }, wheels: four(0.82, 1.3, -1.32), shown: four(0.87, 1.3, -1.32), radius: 0.35, rest: 0.2, hub: -0.06, seat: [-0.36, -0.77, -0.25], size: 0.76, door: -1.6, far: 6.7, eye: 1, lock: 0.56, racer: true },
    stallion: { name: 'red Italian racer', top: FAST, pull: 14.5, mass: 1380, half: [0.97, 0.27, 2.18], low: 0.04, cabin: { half: [0.66, 0.2, 0.9], at: [0, 0.48, -0.35] }, wheels: four(0.81, 1.3, -1.3), shown: four(0.855, 1.3, -1.3), radius: 0.345, rest: 0.2, hub: -0.06, seat: [-0.36, -0.73, -0.25], size: 0.77, door: -1.55, far: 6.7, eye: 1.02, lock: 0.56, racer: true },
    hyper: { name: 'light blue hypercar', top: FAST, pull: 16, mass: 1800, half: [0.99, 0.28, 2.2], low: 0.05, cabin: { half: [0.68, 0.2, 0.95], at: [0, 0.5, -0.4] }, wheels: four(0.82, 1.32, -1.32), shown: four(0.87, 1.32, -1.32), radius: 0.355, rest: 0.2, hub: -0.06, seat: [-0.36, -0.71, -0.25], size: 0.77, door: -1.6, far: 6.8, eye: 1.05, lock: 0.56, racer: true },
    scooter: { name: 'scooter', top: 22.5, pull: 6.5, mass: 180, half: [0.26, 0.26, 0.82], low: 0.14, cabin: { half: [0.18, 0.2, 0.3], at: [0, 0.55, -0.2] }, wheels: four(0.4, 0.62, -0.62), shown: [{ x: 0, z: -0.62 }, { x: 0, z: 0.62, steer: true }], radius: 0.22, rest: 0.2, hub: -0.05, seat: [0, -0.37, -0.3], size: 0.88, door: -0.95, far: 4.7, eye: 1.15, lock: 0.52 },
    cycle: { name: 'little cycle', top: 6.5, pull: 3.4, mass: 110, half: [0.2, 0.18, 0.55], low: 0.12, cabin: { half: [0.1, 0.12, 0.2], at: [0, 0.38, -0.1] }, wheels: four(0.34, 0.42, -0.42), shown: [{ x: 0, z: -0.4 }, { x: 0, z: 0.4, steer: true }], radius: 0.19, rest: 0.16, hub: 0.02, seat: [0, -0.42, -0.2], size: 0.82, door: -0.8, far: 4, eye: 1.05, lock: 0.55 },
    jet: { name: 'airliner', top: 88, pull: 0, mass: 12000, half: [1.9, 1.85, 15.4], low: 0, cabin: { half: [15, 0.2, 2.2], at: [0, -0.4, -1.8] }, wheels: four(2.6, 10.2, -1.4), shown: [{ x: 2.6, z: -1.4 }, { x: -2.6, z: -1.4 }, { x: 0, z: 10.2 }], radius: 0.52, rest: 0.3, hub: -2.35, seat: [-0.5, -0.45, 12.8], size: 0.9, door: -3.3, far: 42, eye: 4.5, lock: 0.3 },
    // The boats have no wheels; the four here only keep the physics content.
    pedalo: { name: 'swan pedal boat', top: 3.6, pull: 1.3, mass: 260, half: [0.84, 0.24, 1.4], low: 0.08, cabin: { half: [0.72, 0.1, 0.9], at: [0, 1.72, -0.2] }, wheels: four(0.5, 0.9, -0.9), shown: [], radius: 0.25, rest: 0.1, hub: 0, seat: [-0.35, -0.47, -0.42], size: 0.92, door: -1.3, far: 6, eye: 1.3, lock: 0.5 },
    motorboat: { name: 'motor boat', top: 20, pull: 5.5, mass: 850, half: [1, 0.35, 2.5], low: 0.2, cabin: { half: [0.75, 0.2, 0.15], at: [0, 0.8, 0.45] }, wheels: four(0.6, 1.4, -1.4), shown: [], radius: 0.25, rest: 0.1, hub: 0, seat: [-0.42, -0.38, -0.33], size: 0.92, door: -1.5, far: 8, eye: 1.6, lock: 0.5 },
    bus: { name: 'bus', top: 16, pull: 3.6, mass: 7000, half: [1.2, 0.7, 4.6], low: 0.25, cabin: { half: [1.18, 0.75, 4.55], at: [0, 1.65, 0] }, wheels: four(1.02, 2.9, -2.6), shown: four(1.05, 2.9, -2.6), radius: 0.46, rest: 0.3, hub: -0.35, seat: [-0.7, -0.05, 3.7], size: 1, door: -1.8, far: 12, eye: 2.6, lock: 0.62 },
}
const DYE: Partial<Record<Kind, number>> = { coupe: 0xc8141c, wedge: 0x0d4a2a, stallion: 0xe0100c, hyper: 0x6fc3ee, scooter: 0x58b9a6, cycle: 0xff8a1f, pedalo: 0xffc21a, motorboat: 0xff6a13 }
const GREEN = 0x5f6a50 // of the off-roader
const COLOURS = [0xe9e6df, 0x9a2b24, 0x2f4f77, 0x8d9296, 0x3f5b46, 0xc2b28f, 0x24262a]

// Shared by all vehicles, so that evening switches every lamp at once.
const lamp = new THREE.MeshStandardMaterial({ color: 0xfff6dd, emissive: 0xfff0c8, emissiveIntensity: 0.15 })
const glass = new THREE.MeshStandardMaterial({ color: 0x2b3b44, transparent: true, opacity: 0.55, roughness: 0.12, metalness: 0.2 })
const shine = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.15 })
const beam = new THREE.MeshBasicMaterial({ color: 0xffe9b8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, map: beamPicture(), fog: false })
export function vehicleLights(night: number) { lamp.emissiveIntensity = 0.15 + night * 2.6; beam.opacity = night * 0.5; beam.visible = night > 0.02 }
function beamPicture() {
    if (typeof document === 'undefined') return null
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d')!, im = g.createImageData(64, 128)
    for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) { const f = 1 - y / 127, w = 0.35 + f * 0.65, s = Math.max(0, 1 - Math.abs(x - 31.5) / 32 / w), v = s * s * Math.min(1, (1 - f) * 1.4) * Math.min(1, f * 12) * 255; im.data.set([v, v, v, 255], (y * 64 + x) * 4) }
    g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}

export type Model = { /** pedals, which turn with the wheels */ crank?: { at: V3; pieces: Piece[] }; body: Piece[]; dull?: Piece[]; panes: Piece[]; lamps: V3[]; lampSize: number; tails: V3[]; bar?: V3; rotors?: { at: V3; axis: 'x' | 'y' | 'z'; fast: number; blades: Piece[] }[] }
export const box = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, rx = 0, rz = 0): Piece => ({ geo: new THREE.BoxGeometry(w, h, d), color, at: [x, y, z], turn: [rx, 0, rz] })
/** A side view (z, y) pulled out to a width; the edges a little rounded. */
const slab = (side: [number, number][], wide: number, color: number): Piece => {
    const s = new THREE.Shape(side.map(([z, y]) => new THREE.Vector2(z, y))), g = new THREE.ExtrudeGeometry(s, { depth: wide - 0.08, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 })
    return { geo: g, color, at: [wide / 2 - 0.04, 0, 0], turn: [0, -Math.PI / 2, 0], scale: [1, 1, 1] }
}
export const both = (f: (s: number) => Piece[]) => [...f(1), ...f(-1)]

function auto(): Model {
    const black = 0x17181a, yellow = 0xf2b705, hood = 0xe9ad08, seat = 0x5a2018
    return {
        body: [box(1.2, 0.1, 2.2, black, 0, -0.22, -0.1), box(1.24, 0.5, 0.75, black, 0, 0.05, -0.95), box(1.26, 0.08, 0.78, yellow, 0, 0.32, -0.95), box(0.95, 0.55, 0.1, black, 0, 0.08, 0.95, -0.18), box(0.62, 0.45, 0.35, black, 0, 0.02, 1.08), box(0.97, 0.07, 0.12, yellow, 0, 0.36, 0.9, -0.18),
            box(0.46, 0.13, 0.02, 0xf4d03f, 0, 0.02, -1.335), ...both((s) => [box(0.05, 0.3, 0.85, black, s * 0.6, -0.05, -0.2), box(0.045, 1, 0.045, black, s * 0.58, 0.83, 0.7, -0.22), box(0.045, 1, 0.045, black, s * 0.58, 0.83, -0.35)])],
        dull: [box(1.26, 0.07, 1.75, hood, 0, 1.32, -0.3), box(1.2, 0.06, 0.3, hood, 0, 1.27, 0.68, 0.3), box(1.24, 0.95, 0.06, hood, 0, 0.83, -1.15), box(0.7, 0.32, 0.02, 0x2a3338, 0, 0.98, -1.19), box(1.05, 0.14, 0.45, seat, 0, 0.18, -0.55), box(1.05, 0.45, 0.1, seat, 0, 0.45, -0.8, -0.12), box(0.5, 0.12, 0.35, seat, 0, 0.12, 0.2), ...both((s) => [box(0.04, 0.55, 0.8, hood, s * 0.58, 1.02, -0.76)])],
        panes: [box(1.08, 0.72, 0.02, 0xffffff, 0, 0.85, 0.72, -0.22)], lamps: [[0, 0.12, 1.28]], lampSize: 0.11, tails: [[0.5, 0.1, -1.34], [-0.5, 0.1, -1.34]], bar: [0, 0.42, 0.62],
    }
}
/** The old round-eyed saloon every taxi in the city used to be, or a plain newer car. */
function saloon(taxi: boolean, colour: number, shape?: { len: number; roof: [number, number][]; top: number }): Model {
    const body = taxi ? 0x151618 : colour, top = shape?.top ?? (taxi ? 0xf0b90b : colour), chrome = 0xc9ccd0, seat = taxi ? 0x6b3a24 : 0x3a3d42, len = shape?.len ?? (taxi ? 1.98 : 1.88)
    const roof: [number, number][] = shape ? shape.roof : taxi ? [[0.72, 0.36], [0.36, 0.86], [-0.92, 0.88], [-1.2, 0.36]] : [[0.98, 0.38], [0.42, 0.94], [-1.12, 0.96], [-1.7, 0.42]]
    const zs = (y: number, a: [number, number], b: [number, number]) => a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])
    const pillar = (a: [number, number], b: [number, number], s: number) => { const dz = b[0] - a[0], dy = b[1] - a[1]; return box(0.07, Math.hypot(dz, dy), 0.07, top, s * 0.66, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2, Math.atan2(dz, dy)) }
    const mid = (roof[1][0] + roof[2][0]) / 2, frontLean = Math.atan2(roof[1][0] - roof[0][0], roof[1][1] - roof[0][1]), backLean = Math.atan2(roof[2][0] - roof[3][0], roof[2][1] - roof[3][1])
    const pane = (a: [number, number], b: [number, number], lean: number) => box(1.26, Math.hypot(b[0] - a[0], b[1] - a[1]) - 0.06, 0.02, 0xffffff, 0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2, lean)
    const low = roof[0][1] + 0.03, high = roof[1][1] - 0.04, side = new THREE.Shape([[zs(low, roof[0], roof[1]) - 0.05, low], [zs(high, roof[0], roof[1]) - 0.05, high], [zs(high, roof[3], roof[2]) + 0.05, high], [zs(low, roof[3], roof[2]) + 0.05, low]].map(([z, y]) => new THREE.Vector2(z, y)))
    return {
        body: [
            slab(taxi ? [[-len, -0.12], [-len, 0.26], [-1.25, 0.36], [0.72, 0.36], [len - 0.06, 0.3], [len, 0.22], [len, -0.12]] : [[-len, -0.1], [-len + 0.04, 0.38], [0.95, 0.4], [len - 0.1, 0.24], [len, 0.05], [len, -0.1]], 1.52, body),
            box(1.36, 0.07, roof[1][0] - roof[2][0] + 0.08, top, 0, roof[1][1] + 0.02, mid), box(1.5, 0.1, 0.1, taxi ? chrome : 0x2a2c30, 0, -0.08, len + 0.03), box(1.5, 0.1, 0.1, taxi ? chrome : 0x2a2c30, 0, -0.08, -len - 0.03),
            box(0.72, 0.2, 0.04, taxi ? chrome : 0x1d1f22, 0, 0.12, len + 0.005), ...[-0.06, 0, 0.06].map((y) => box(0.68, 0.018, 0.05, 0x222428, 0, 0.12 + y, len + 0.01)), box(0.44, 0.12, 0.02, taxi ? 0xf4d03f : 0xf2f2ee, 0, 0.06, -len - 0.03),
            ...both((s) => [pillar(roof[0], roof[1], s), pillar(roof[3], roof[2], s), box(0.06, roof[1][1] - 0.36, 0.09, top, s * 0.67, (roof[1][1] + 0.36) / 2, mid), box(0.015, 0.03, 0.14, chrome, s * 0.775, 0.22, 0.05), box(0.015, 0.03, 0.14, chrome, s * 0.775, 0.22, -0.85), box(0.1, 0.09, 0.05, taxi ? chrome : body, s * 0.82, 0.42, 0.72)]),
            ...(taxi ? [box(0.34, 0.13, 0.12, 0xfaf3dc, 0, roof[1][1] + 0.13, 0.1), box(1.56, 0.045, 2.6, 0xf0b90b, 0, 0.12, -0.3), ...both((s) => [box(0.03, 0.03, 1.1, chrome, s * 0.55, roof[1][1] + 0.12, -0.45)]), ...[-0.9, -0.45, 0].map((z) => box(1.12, 0.025, 0.025, chrome, 0, roof[1][1] + 0.12, z)), box(0.1, 0.12, 0.08, 0xc02a1c, 0.8, 0.42, 0.95)] : []),
        ],
        dull: [box(1.3, 0.14, 0.5, seat, 0, 0.12, 0.05), box(1.3, 0.5, 0.12, seat, 0, 0.36, -0.24, -0.12), box(1.3, 0.14, 0.5, seat, 0, 0.12, -0.75), box(1.3, 0.5, 0.12, seat, 0, 0.36, -1.02, -0.12), box(1.34, 0.12, 0.2, 0x1d1e20, 0, 0.36, 0.6)],
        panes: [pane(roof[0], roof[1], frontLean), pane(roof[3], roof[2], backLean), ...both((s) => [{ geo: new THREE.ShapeGeometry(side), color: 0xffffff, at: [s * 0.69, 0, 0] as V3, turn: [0, -Math.PI / 2, 0] as V3 }])],
        lamps: [[0.56, 0.14, len + 0.02], [-0.56, 0.14, len + 0.02]], lampSize: taxi ? 0.115 : 0.1, tails: [[0.62, 0.14, -len - 0.02], [-0.62, 0.14, -len - 0.02]], bar: [-0.34, 0.42, 0.48],
    }
}
function bus(red = 0xb3231d): Model {
    const cream = 0xf0e4c8, dark = 0x23262a, win = 0x33444d
    return {
        body: [slab([[-4.62, -0.45], [-4.62, 2.35], [-4.5, 2.45], [4.5, 2.45], [4.62, 2.3], [4.68, 1], [4.68, -0.45]], 2.42, red), box(2.45, 0.09, 9.26, cream, 0, 0.72, 0), box(2.45, 0.12, 9.2, cream, 0, 1.98, 0), box(2.5, 0.16, 0.1, dark, 0, -0.32, 4.7), box(2.5, 0.16, 0.1, dark, 0, -0.32, -4.66), box(1.5, 0.3, 0.05, 0x14161a, 0, 2.12, 4.68), box(0.5, 0.13, 0.03, 0xf4d03f, 0, -0.1, 4.72),
            ...Array.from({ length: 6 }, (_, i) => both((s) => [box(0.02, 0.98, 0.1, red, s * 1.235, 1.35, -3.1 + i * 1.2)])).flat(), box(0.03, 2, 0.95, dark, 1.225, 0.75, 3.9), box(0.03, 2, 0.95, dark, 1.225, 0.75, -3.95)],
        dull: [box(2.2, 1.1, 0.03, win, 0, 1.4, 4.69), box(1.9, 0.8, 0.03, win, 0, 1.45, -4.665), ...both((s) => [box(0.02, 0.92, 7, win, s * 1.222, 1.35, -0.1)])], panes: [box(1.4, 0.28, 0.02, 0xffffff, 0, 2.12, 4.71)],
        lamps: [[0.9, 0.02, 4.72], [-0.9, 0.02, 4.72]], lampSize: 0.15, tails: [[1.05, 0.1, -4.68], [-1.05, 0.1, -4.68]],
    }
}

function jeep(): Model {
    const white = 0xf1f0ea, navy = 0x1d2b4d, dark = 0x1c1e21, win = 0x2b3a44, len = 1.95
    return {
        body: [slab([[-len, -0.2], [-len, 0.5], [0.75, 0.5], [len - 0.08, 0.44], [len, 0.34], [len, -0.2]], 1.64, white), box(1.5, 0.08, 2.55, white, 0, 1.28, -0.5), box(1.66, 0.16, 3.7, navy, 0, 0.2, -0.05), box(1.6, 0.14, 0.12, dark, 0, -0.1, len + 0.04), box(1.6, 0.14, 0.12, dark, 0, -0.1, -len - 0.04), box(0.8, 0.24, 0.04, dark, 0, 0.22, len + 0.01), box(0.44, 0.12, 0.03, 0xf2f2ee, 0, 0.04, -len - 0.05), box(1.1, 0.05, 0.26, dark, 0, 1.34, -0.1),
            ...both((s) => [box(0.08, 0.82, 0.08, white, s * 0.72, 0.88, 0.66, -0.2), box(0.08, 0.78, 0.09, white, s * 0.74, 0.88, -0.45), box(0.08, 0.78, 0.1, white, s * 0.74, 0.88, -1.7)])],
        dull: [box(1.44, 0.68, 0.03, win, 0, 0.88, -1.72), box(1.3, 0.14, 0.5, 0x3a3d42, 0, 0.24, 0.02), box(1.3, 0.5, 0.12, 0x3a3d42, 0, 0.5, -0.27, -0.12), ...both((s) => [box(0.03, 0.62, 1.05, win, s * 0.73, 0.9, -1.08)])],
        panes: [box(1.38, 0.72, 0.02, 0xffffff, 0, 0.88, 0.68, -0.2)], lamps: [[0.6, 0.22, len + 0.02], [-0.6, 0.22, len + 0.02]], lampSize: 0.12, tails: [[0.7, 0.2, -len - 0.02], [-0.7, 0.2, -len - 0.02]], bar: [-0.36, 0.55, 0.45],
    }
}
/** A short, upright off-roader: two doors, white roof, the spare wheel on its back. */
function suv(green = GREEN): Model {
    const white = 0xeeeee8, black = 0x15171a, clad = 0x26292c, silver = 0xc3c6c8, win = 0x1f2a31, axle = -0.235, belt = 0.645
    // The side has real wheel arches, seen from the front one to the back one.
    const arch = (z: number, r: number, low: number, n = 14): [number, number][] => { const a = Math.asin((low - axle) / r); return Array.from({ length: n + 1 }, (_, i) => { const t = a + (Math.PI - 2 * a) * i / n; return [z + Math.cos(t) * r, axle + Math.sin(t) * r] }) }
    const flare = (z: number, s: number): Piece => { const o = new THREE.Shape([...arch(z, 0.56, -0.07), ...arch(z, 0.46, -0.07).reverse()].map(([a, b]) => new THREE.Vector2(a, b))); return { geo: new THREE.ExtrudeGeometry(o, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }), color: green, at: [s > 0 ? 0.965 : -0.915, 0, 0], turn: [0, -Math.PI / 2, 0] } }
    const glassSide = new THREE.Shape(([[0.6, belt + 0.02], [0.2, 1.1], [-0.64, 1.1], [-0.64, belt + 0.02]] as const).map(([z, y]) => new THREE.Vector2(z, y))), lean = Math.atan2(0.24 - 0.72, 1.12 - belt), slope = Math.hypot(0.48, 1.12 - belt)
    return {
        body: [
            slab([[-1.95, 0], [-1.95, belt - 0.04], [0.74, belt - 0.04], [1.72, 0.54], [1.93, 0.47], [1.98, 0.36], [1.98, 0], ...arch(1.29, 0.5, 0), ...arch(-1.29, 0.5, 0)], 1.86, green),
            box(0.9, 0.62, 3.85, black, 0, 0, 0), // dark behind the wheels, with room for them to turn
            box(1.3, 0.05, 1, green, 0, 0.62, 1.2, 0.07), // the raised middle of the bonnet
            slab([[-1.93, 1.14], [-1.9, 1.19], [-0.2, 1.21], [0.14, 1.17], [0.24, 1.13]], 1.7, white), box(1.1, 0.03, 1.15, black, 0, 1.255, -0.55), box(0.05, 0.08, 0.24, black, 0, 1.28, -1.75, 0.2),
            // front: slots, lamp frames, bumper with its silver plate
            box(1.02, 0.045, 0.03, silver, 0, 0.37, 2.02), box(1.02, 0.05, 0.03, black, 0, 0.25, 2.02), box(0.9, 0.1, 0.03, black, 0, 0.08, 2.03), box(1.84, 0.3, 0.2, clad, 0, -0.19, 1.95), box(1.2, 0.2, 0.06, silver, 0, -0.06, 2.06), box(0.9, 0.06, 0.03, black, 0, -0.1, 2.09), box(0.5, 0.12, 0.02, 0xf2f2ee, 0, 0, 2.1),
            // back: bumper, number, door with the spare wheel
            box(1.84, 0.24, 0.2, clad, 0, -0.15, -1.96), box(1.5, 0.13, 0.08, silver, 0, -0.03, -2.05), box(0.46, 0.12, 0.02, 0xf2f2ee, -0.45, -0.03, -2.1), box(0.3, 0.3, 0.12, black, 0, 0.5, -2.03),
            rod(0.385, 0.385, 0.23, 0x131313, [0, 0.53, -2.16], [Math.PI / 2, 0, 0]), rod(0.27, 0.27, 0.24, 0x3a3d40, [0, 0.53, -2.165], [Math.PI / 2, 0, 0]), ...spokes(0.385).map(([y, z, t]): Piece => ({ geo: new THREE.BoxGeometry(0.085, 0.25, 0.03), color: silver, at: [z, 0.53 + y, -2.29], turn: [0, 0, -t] })),
            ...both((s) => [flare(1.29, s), flare(-1.29, s), box(0.06, 0.3, 1.66, clad, s * 0.91, -0.18, 0), box(0.02, 0.05, 1.6, black, s * 0.945, -0.04, 0), box(0.44, 0.27, 0.04, black, s * 0.7, 0.3, 2.01), box(0.34, 0.16, 0.05, silver, s * 0.74, -0.06, 2.05), box(0.2, 0.07, 0.03, black, s * 0.74, -0.06, 2.08),
                box(0.015, 0.34, 0.17, black, s * 0.935, 0.36, 0.77), box(0.012, 0.6, 0.014, black, s * 0.935, 0.32, 0.62), box(0.012, 0.6, 0.014, black, s * 0.935, 0.32, -0.7), box(0.03, 0.035, 0.2, black, s * 0.945, 0.47, -0.5), box(0.2, 0.17, 0.1, black, s * 0.99, 0.76, 0.56), box(0.16, 0.46, 0.03, black, s * 0.84, 0.3, -1.99),
                box(0.07, slope, 0.07, black, s * 0.82, (belt + 1.12) / 2, 0.48, lean), box(0.05, 0.5, 0.1, black, s * 0.84, 0.88, -0.7), box(0.06, 0.5, 0.12, black, s * 0.82, 0.88, -1.88), box(0.02, 0.44, 0.4, green, s * 0.865, 0.88, -1.23)]),
        ],
        dull: [box(1.6, 0.46, 0.03, win, 0, 0.89, -1.93), ...both((s) => [box(0.02, 0.48, 1.12, win, s * 0.845, 0.88, -1.3)]), ...both((s) => [box(0.5, 0.5, 0.12, 0x3a3028, s * 0.38, 0.66, -0.34, -0.12)]), box(1.5, 0.1, 0.24, 0x1d1e20, 0, 0.66, 0.56)],
        panes: [box(1.58, slope - 0.04, 0.02, 0xffffff, 0, (belt + 1.12) / 2, 0.48, lean), ...both((s) => [{ geo: new THREE.ShapeGeometry(glassSide), color: 0xffffff, at: [s * 0.845, 0, 0] as V3, turn: [0, -Math.PI / 2, 0] as V3 }])],
        lamps: [[0.68, 0.3, 2.04], [-0.68, 0.3, 2.04]], lampSize: 0.105, tails: [[0.84, 0.44, -2.01], [0.84, 0.2, -2.01], [-0.84, 0.44, -2.01], [-0.84, 0.2, -2.01]], bar: [-0.38, 0.7, 0.34],
    }
}
/** Five of them, for a wheel of this size: how high, how far aside, and the turn. */
const spokes = (r: number) => [0, 1, 2, 3, 4].map((i) => { const t = i * Math.PI * 0.4; return [Math.cos(t) * r * 0.36, Math.sin(t) * r * 0.36, t] as const })
/** A tyre with five silver spokes on both sides. */
const alloy = (r: number, wide: number) => join([{ geo: new THREE.CylinderGeometry(r, r, wide, 28), color: 0x131313, turn: [0, 0, Math.PI / 2] }, { geo: new THREE.CylinderGeometry(r * 0.7, r * 0.7, wide + 0.01, 24), color: 0x3a3d40, turn: [0, 0, Math.PI / 2] },
    ...both((s) => [{ geo: new THREE.TorusGeometry(r * 0.68, 0.016, 6, 28), color: 0xc3c6c8, at: [s * wide / 2, 0, 0] as V3, turn: [0, Math.PI / 2, 0] as V3 }, ...spokes(r).map(([y, z, t]): Piece => ({ geo: new THREE.BoxGeometry(0.03, r * 0.66, r * 0.22), color: 0xc3c6c8, at: [s * (wide / 2 + 0.008), y, z], turn: [t, 0, 0] }))])])
/** A thin wheel with wire spokes, for a cycle. */
const spoked = (r: number) => join([{ geo: new THREE.TorusGeometry(r - 0.018, 0.018, 8, 26), color: 0x17181a, turn: [0, Math.PI / 2, 0] }, { geo: new THREE.TorusGeometry(r - 0.04, 0.008, 6, 26), color: 0xe9ecee, turn: [0, Math.PI / 2, 0] }, { geo: new THREE.CylinderGeometry(0.018, 0.018, 0.08, 10), color: 0xc3c6c8, turn: [0, 0, Math.PI / 2] }, ...Array.from({ length: 6 }, (_, i): Piece => ({ geo: new THREE.BoxGeometry(0.005, (r - 0.04) * 2, 0.005), color: 0xd5d8da, turn: [i * Math.PI / 6, 0, 0] }))])
export const ball = (r: number, at: V3, scale: V3, color: number): Piece => ({ geo: new THREE.SphereGeometry(r, 20, 14), color, at, scale })
export const rod = (r0: number, r1: number, len: number, color: number, at: V3, turn: V3): Piece => ({ geo: new THREE.CylinderGeometry(r0, r1, len, 14), color, at, turn })
/** In the city's own black and yellow. */
function heli(yellow = 0xf0b90b): Model {
    const black = 0x17181a, grey = 0x7d8387
    return {
        // the glass nose has a frame and a floor, so the pilot sits in a cabin with or without the glass
        body: [ball(1, [0, 0.2, -0.72], [0.88, 0.85, 0.95], yellow), { geo: new THREE.SphereGeometry(1, 24, 8, 0, Math.PI * 2, Math.PI * 0.6, Math.PI * 0.4), color: yellow, at: [0, 0.18, 0.75], scale: [0.86, 0.82, 1.07] },
            { geo: new THREE.TorusGeometry(1, 0.035, 6, 44), color: black, at: [0, 0.18, 0.75], scale: [1.06, 0.81, 0.85], turn: [0, Math.PI / 2, 0] }, { geo: new THREE.TorusGeometry(1, 0.035, 6, 44), color: black, at: [0, 0.18, 0.75], scale: [0.85, 1.06, 0.81], turn: [Math.PI / 2, 0, 0] }, { geo: new THREE.TorusGeometry(1, 0.04, 6, 36), color: black, at: [0, 0.18, 0.75], scale: [0.85, 0.81, 1] }, box(1.5, 0.2, 2.6, black, 0, -0.42, 0.1), rod(0.13, 0.3, 3.9, black, [0, 0.62, -3.2], [-Math.PI / 2, 0, 0]), box(0.06, 1.15, 0.55, yellow, 0, 1, -5, -0.35), box(1.5, 0.05, 0.4, yellow, 0, 0.62, -4.5), box(0.62, 0.42, 1.2, black, 0, 1.12, -0.5), rod(0.06, 0.08, 0.6, grey, [0, 1.55, -0.3], [0, 0, 0]),
            ...both((s) => [rod(0.045, 0.045, 3.4, grey, [s * 0.95, -0.98, 0], [Math.PI / 2, 0, 0]), box(0.05, 0.62, 0.05, grey, s * 0.84, -0.72, 0.8, 0, s * 0.35), box(0.05, 0.62, 0.05, grey, s * 0.84, -0.72, -0.8, 0, s * 0.35)])],
        dull: [box(1.3, 0.14, 0.5, 0x5a2018, 0, -0.24, 0.42), box(1.3, 0.6, 0.12, 0x5a2018, 0, 0.1, 0.12, -0.1), box(1, 0.35, 0.15, 0x1d1e20, 0, -0.15, 1.35)],
        panes: [ball(1, [0, 0.18, 0.75], [0.84, 0.8, 1.05], 0xffffff)], lamps: [[0, -0.45, 1.5]], lampSize: 0.13, tails: [[0, 1.5, -5.25]],
        rotors: [{ at: [0, 1.85, -0.3], axis: 'y', fast: 1, blades: [box(0.28, 0.035, 8.4, 0x24262a, 0, 0, 0), box(8.4, 0.035, 0.28, 0x24262a, 0, 0, 0), rod(0.16, 0.16, 0.14, grey, [0, 0, 0], [0, 0, 0])] }, { at: [0.16, 0.95, -5], axis: 'x', fast: 2.3, blades: [box(0.03, 1.3, 0.12, 0x24262a, 0, 0, 0), box(0.03, 0.12, 1.3, 0x24262a, 0, 0, 0)] }],
    }
}
function plane(): Model {
    const white = 0xf3efe4, orange = 0xe0702a, green = 0x2f7d4f, dark = 0x23262a
    return {
        body: [slab([[-3.6, 0.35], [-3.6, 0.62], [-1.2, 0.72], [1.4, 0.6], [2.7, 0.42], [2.9, 0.15], [2.75, -0.2], [1.2, -0.4], [-0.8, -0.35]], 1.05, white), box(1.08, 0.12, 4.6, orange, 0, 0.3, 0.2), slab([[-0.35, 1.26], [-0.2, 1.36], [0.9, 1.4], [1.15, 1.3], [1, 1.24]], 9.2, white), ...both((s) => [box(1.1, 0.1, 1.36, s > 0 ? orange : green, s * 4.1, 1.33, 0.42), box(0.05, 1.7, 0.07, dark, s * 1.05, 0.55, 0.5, 0, -s * 0.65), box(0.06, 0.62, 0.07, white, s * 0.48, 0.95, 1.1, -0.45), box(0.06, 0.62, 0.07, white, s * 0.48, 0.95, -0.55, 0.3), box(0.07, 0.62, 0.09, dark, s * 0.72, -0.4, 1.1, 0, s * 0.85)]), box(3.1, 0.07, 0.75, white, 0, 0.6, -3.35), box(0.07, 1.15, 0.8, orange, 0, 1.1, -3.4, -0.3), box(0.06, 0.4, 0.06, dark, 0, 0.1, -2.95)],
        dull: [box(0.9, 0.14, 0.5, 0x3a3d42, 0, 0.0, 0.1), box(0.9, 0.55, 0.12, 0x3a3d42, 0, 0.32, -0.2, -0.12)],
        panes: [box(0.95, 0.6, 0.02, 0xffffff, 0, 0.95, 1.12, -0.45), ...both((s) => [box(0.02, 0.55, 1.45, 0xffffff, s * 0.5, 0.97, 0.25)])], lamps: [[0, -0.05, 2.87]], lampSize: 0.1, tails: [[0, 1.6, -3.85]],
        rotors: [{ at: [0, 0.2, 3.02], axis: 'z', fast: 1.7, blades: [box(0.16, 1.9, 0.05, dark, 0, 0, 0), rod(0.05, 0.16, 0.3, orange, [0, 0, 0.1], [Math.PI / 2, 0, 0])] }],
    }
}
/** A plane of the old days: two wings one above the other, struts and wires between them, and an open cockpit. */
function oldPlane(red: number): Model {
    const cream = 0xf3e7c8, dark = 0x23262a, wood = 0x8a5a30, steel = 0xaab0b4
    return {
        body: [slab([[-3.7, 0.3], [-3.7, 0.55], [-1.3, 0.66], [-0.75, 0.68], [-0.7, 0.3], [0.45, 0.3], [0.5, 0.7], [1.3, 0.66], [2.3, 0.56], [2.3, -0.36], [1.2, -0.42], [-0.9, -0.34]], 0.94, red), box(0.95, 0.1, 5.4, cream, 0, 0.12, -0.6), rod(0.56, 0.5, 0.75, red, [0, 0.12, 2.45], [Math.PI / 2, 0, 0]), rod(0.58, 0.58, 0.14, 0xc9a24a, [0, 0.12, 2.8], [Math.PI / 2, 0, 0]),
            slab([[0.35, 1.5], [0.5, 1.6], [1.6, 1.6], [1.95, 1.52], [1.7, 1.48]], 9.2, cream), slab([[-0.2, -0.34], [0, -0.24], [1, -0.24], [1.3, -0.32], [1.1, -0.36]], 8.2, cream), ...both((s) => [box(1.3, 0.12, 1.62, red, s * 3.95, 1.545, 1.14), box(1.2, 0.12, 1.5, red, s * 3.5, -0.29, 0.55), ...[1.5, 3.3].flatMap((x) => [box(0.07, 1.8, 0.12, wood, s * x, 0.63, 1.35, 0.17), box(0.07, 1.8, 0.12, wood, s * x, 0.63, 0.35, 0.17)]), rod(0.012, 0.012, 2.5, steel, [s * 2.4, 0.63, 0.9], [0, 0, s * 0.79]), rod(0.012, 0.012, 2.5, steel, [s * 2.4, 0.63, 0.9], [0, 0, -s * 0.79]), box(0.05, 0.95, 0.08, wood, s * 0.45, 1.08, 1.45, 0.1, -s * 0.15), box(0.05, 0.95, 0.08, wood, s * 0.45, 1.08, 0.7, 0.1, -s * 0.15), box(0.07, 0.55, 0.09, dark, s * 0.74, -0.42, 1.1, 0, s * 0.9)]), rod(0.035, 0.035, 2, dark, [0, -0.62, 1.1], [0, 0, Math.PI / 2]),
            box(3, 0.07, 0.85, cream, 0, 0.5, -3.3), box(3, 0.075, 0.22, red, 0, 0.5, -3.7), rod(0.55, 0.55, 0.07, red, [0, 1, -3.55], [0, 0, Math.PI / 2]), box(0.065, 0.62, 0.7, cream, 0, 0.72, -3.4), box(0.06, 0.4, 0.06, dark, 0, 0.05, -3.05)],
        dull: [box(0.7, 0.12, 0.5, 0x5a3018, 0, 0.0, 0.1), box(0.7, 0.66, 0.12, 0x5a3018, 0, 0.36, -0.36, -0.12), ...Array.from({ length: 7 }, (_, i): Piece => { const a = i / 7 * Math.PI * 2; return rod(0.1, 0.1, 0.34, dark, [Math.cos(a) * 0.36, 0.12 + Math.sin(a) * 0.36, 2.86], [0, 0, a - Math.PI / 2]) }), ...both((s) => [{ geo: new THREE.CircleGeometry(0.5, 24).rotateX(-Math.PI / 2), color: cream, at: [s * 3.95, 1.612, 1.1] }, { geo: new THREE.CircleGeometry(0.28, 24).rotateX(-Math.PI / 2), color: 0x1f5fb8, at: [s * 3.95, 1.616, 1.1] }])],
        panes: [box(0.66, 0.3, 0.02, 0xffffff, 0, 0.86, 0.55, -0.45)], lamps: [[0, -0.26, 2.82]], lampSize: 0.08, tails: [[0, 1.55, -3.6]],
        rotors: [{ at: [0, 0.12, 3.08], axis: 'z', fast: 1.5, blades: [box(0.2, 2.2, 0.06, wood, 0, 0, 0), box(0.2, 0.24, 0.07, 0xd9b04a, 0, 1, 0), box(0.2, 0.24, 0.07, 0xd9b04a, 0, -1, 0), rod(0.05, 0.17, 0.3, 0xc9a24a, [0, 0, 0.1], [Math.PI / 2, 0, 0])] }],
    }
}
type Side = [number, number][]
/** The edge of a wheel arch, from front to back. axle: how high the wheel stands. */
const arc = (z: number, axle: number, r: number, low: number, n = 14): Side => { const a = Math.asin((low - axle) / r); return Array.from({ length: n + 1 }, (_, i) => { const t = a + (Math.PI - 2 * a) * i / n; return [z + Math.cos(t) * r, axle + Math.sin(t) * r] as [number, number] }) }
/** A bar between two points of the side view. */
const post = (a: [number, number], b: [number, number], x: number, thick: number, color: number): Piece => { const dz = b[0] - a[0], dy = b[1] - a[1]; return box(thick, Math.hypot(dz, dy), thick, color, x, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2, Math.atan2(dz, dy)) }
const sheet = (a: [number, number], b: [number, number], wide: number): Piece => { const dz = b[0] - a[0], dy = b[1] - a[1]; return box(wide, Math.hypot(dz, dy) - 0.03, 0.02, 0xffffff, 0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2, Math.atan2(dz, dy)) }
/** Glass, or anything flat, on a side. */
const flat = (pts: Side, x: number, color = 0xffffff): Piece => ({ geo: new THREE.ShapeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)))), color, at: [x, 0, 0], turn: [0, -Math.PI / 2, 0] })

function sport(blue = 0x1f5fe0): Model {
    const black = 0x15171a, axle = -0.16, seat = 0x26282c, roof: Side = [[0.78, 0.37], [-0.05, 0.79], [-0.72, 0.78], [-1.62, 0.44]]
    return {
        body: [
            slab([[-2.06, -0.08], [-2.1, 0.3], [-1.98, 0.42], [-1.2, 0.43], [-0.6, 0.36], [0.78, 0.36], [1.35, 0.32], [1.85, 0.16], [2.08, 0], [2.08, -0.08], ...arc(1.28, axle, 0.43, -0.08), ...arc(-1.28, axle, 0.43, -0.08)], 1.78, blue), box(0.95, 0.4, 3.7, black, 0, -0.06, 0),
            slab([[0.02, 0.77], [-0.06, 0.8], [-0.7, 0.79], [-0.78, 0.76]], 1.3, blue), box(0.9, 0.035, 0.75, blue, 0, 0.385, 1.15, 0.12), box(0.7, 0.04, 0.4, black, 0, 0.58, -1.32, -0.37),
            box(1.3, 0.13, 0.05, black, 0, -0.08, 2.1), box(1.84, 0.05, 0.2, black, 0, -0.21, 2.04), box(1.5, 0.16, 0.06, black, 0, -0.1, -2.1), box(0.46, 0.11, 0.02, 0xf2f2ee, 0, 0.1, -2.15), box(1.66, 0.035, 0.26, blue, 0, 0.62, -1.96, 0.1),
            ...both((s) => [box(0.1, 0.12, 1.66, black, s * 0.87, -0.2, 0), box(0.05, 0.16, 0.06, blue, s * 0.6, 0.53, -1.96), box(0.4, 0.13, 0.24, black, s * 0.64, 0.17, 1.86, 0.62), box(0.26, 0.15, 0.05, black, s * 0.68, -0.08, 2.1), box(0.1, 0.1, 0.05, 0x8d9296, s * 0.4, -0.14, -2.14),
                post(roof[0], roof[1], s * 0.65, 0.06, blue), post(roof[3], roof[2], s * 0.65, 0.09, blue), box(0.05, 0.38, 0.07, black, s * 0.66, 0.58, -0.62), box(0.18, 0.1, 0.1, blue, s * 0.94, 0.45, 0.5), box(0.012, 0.42, 0.014, black, s * 0.895, 0.14, 0.62), box(0.012, 0.42, 0.014, black, s * 0.895, 0.14, -0.6), box(0.02, 0.14, 0.34, black, s * 0.895, 0.24, -0.76), box(0.02, 0.03, 0.16, black, s * 0.9, 0.28, -0.42)]),
        ],
        dull: [...both((s) => [box(0.48, 0.44, 0.12, seat, s * 0.36, 0.42, -0.5, -0.2)]), box(1.3, 0.1, 0.22, black, 0, 0.37, 0.5)],
        panes: [sheet(roof[0], roof[1], 1.24), sheet(roof[3], roof[2], 1.2), ...both((s) => [flat([[0.68, 0.4], [-0.07, 0.76], [-0.7, 0.75], [-1.45, 0.46]], s * 0.67)])],
        lamps: [[0.64, 0.19, 1.97], [-0.64, 0.19, 1.97]], lampSize: 0.075, tails: [[0.72, 0.28, -2.15], [0.56, 0.28, -2.15], [-0.72, 0.28, -2.15], [-0.56, 0.28, -2.15]], bar: [-0.36, 0.4, 0.3],
    }
}
function cop(): Model {
    const white = 0xf1f0ea, m = saloon(false, 0x17181a, { len: 2.05, top: white, roof: [[0.86, 0.38], [0.36, 0.9], [-0.86, 0.91], [-1.32, 0.42]] })
    m.body.push(box(0.5, 0.07, 0.24, 0x1c1e21, 0, 0.99, -0.2), ...both((s) => [box(0.02, 0.42, 1.55, white, s * 0.762, 0.13, -0.28), box(0.014, 0.42, 0.014, 0x8d9296, s * 0.773, 0.13, -0.3)]), box(1.1, 0.07, 0.07, 0x2a2c30, 0, 0.2, 2.16), ...both((s) => [box(0.06, 0.32, 0.06, 0x2a2c30, s * 0.36, 0.08, 2.16)])); return m
}
function ambulance(): Model {
    const white = 0xf3f2ec, red = 0xc9261c, black = 0x1c1e21, axle = -0.24, win = 0x25333b, front: Side = [[1.5, 0.64], [0.78, 1.58]]
    return {
        body: [
            slab([[-2.45, -0.05], [-2.45, 0.56], [1.5, 0.6], [2.2, 0.46], [2.4, 0.3], [2.4, -0.05], ...arc(1.55, axle, 0.47, -0.05), ...arc(-1.5, axle, 0.47, -0.05)], 1.86, white), slab([[-2.45, 0.5], [-2.4, 1.56], [-2.3, 1.64], [-0.06, 1.64], [-0.06, 0.5]], 1.8, white), slab([[-0.12, 1.57], [-0.12, 1.64], [0.6, 1.64], [0.76, 1.57]], 1.76, white),
            box(0.95, 0.5, 4.2, black, 0, 0, 0), box(1.88, 0.2, 0.14, black, 0, -0.08, 2.42), box(1.88, 0.2, 0.14, black, 0, -0.08, -2.47), box(0.9, 0.18, 0.04, black, 0, 0.26, 2.44), box(0.44, 0.12, 0.02, 0xf2f2ee, 0, -0.07, 2.5), box(0.44, 0.12, 0.02, 0xf2f2ee, 0, 0.12, -2.5), box(0.018, 1.45, 0.02, black, 0, 0.85, -2.475), box(1.84, 0.13, 0.03, red, 0, 0.36, -2.48), box(0.9, 0.06, 0.24, black, 0, 1.7, 0.35),
            ...both((s) => [box(0.02, 0.15, 4.4, red, s * 0.93, 0.36, -0.1), box(0.02, 0.05, 2.3, red, s * 0.905, 1.5, -1.25), box(0.07, 0.2, 2, black, s * 0.9, -0.14, 0.02), post(front[0], front[1], s * 0.84, 0.09, white), box(0.05, 1, 0.1, white, s * 0.87, 1.1, 0.02), box(0.16, 0.26, 0.09, black, s * 1, 0.9, 1.05), box(0.012, 0.56, 0.016, black, s * 0.935, 0.28, 1), box(0.012, 1.4, 0.016, black, s * 0.935, 0.86, -0.08), box(0.03, 0.04, 0.18, black, s * 0.94, 0.5, 0.12)]),
        ],
        dull: [...both((s) => [box(0.72, 0.5, 0.03, win, s * 0.42, 1.18, -2.455), box(0.5, 0.56, 0.12, 0x3a3d42, s * 0.42, 0.86, 0.34, -0.1)]), box(1.6, 0.12, 0.3, black, 0, 0.64, 1.2)],
        panes: [sheet(front[0], front[1], 1.6), ...both((s) => [flat([[1.38, 0.66], [0.72, 1.55], [0.06, 1.55], [0.06, 0.66]], s * 0.87)])], lamps: [[0.7, 0.26, 2.43], [-0.7, 0.26, 2.43]], lampSize: 0.12, tails: [[0.84, 0.62, -2.47], [0.84, 0.5, -2.47], [-0.84, 0.62, -2.47], [-0.84, 0.5, -2.47]], bar: [-0.42, 0.74, 1],
    }
}
function truck(): Model {
    const blue = 0x1f63c4, load = 0x2f7be0, rib = 0x2668c4, black = 0x1b1d20, axle = -0.45, front: Side = [[3.58, 0.98], [3.44, 1.98]]
    return {
        body: [
            slab([[1.85, -0.3], [1.85, 0.92], [3.52, 0.92], [3.58, 0.8], [3.58, -0.3], ...arc(2.45, axle, 0.64, -0.3)], 2.2, blue), slab([[1.85, 0.85], [1.85, 2.1], [2, 2.1], [2, 0.85]], 2.14, blue), slab([[1.85, 1.98], [1.85, 2.1], [3.3, 2.1], [3.46, 1.98]], 2.14, blue), slab([[1.9, 2.12], [1.9, 2.3], [2.5, 2.16], [2.7, 2.12]], 1.7, blue),
            box(0.9, 0.3, 7, black, 0, -0.18, 0), box(2.26, 2.3, 5.1, load, 0, 1.25, -0.95), box(2.32, 0.1, 5.16, rib, 0, 2.4, -0.95), box(2.32, 0.12, 5.16, rib, 0, 0.12, -0.95), ...Array.from({ length: 9 }, (_, i) => both((s) => [box(0.04, 2.2, 0.1, rib, s * 1.14, 1.25, -3.3 + i * 0.59)])).flat(), box(0.02, 2.1, 0.03, black, 0, 1.25, -3.51), ...both((s) => [box(0.04, 2, 0.05, 0xa9adb1, s * 0.3, 1.25, -3.52)]),
            box(2.24, 0.34, 0.16, black, 0, -0.28, 3.6), box(1.5, 0.42, 0.04, black, 0, 0.42, 3.63), ...[0.3, 0.42, 0.54].map((y) => box(1.4, 0.03, 0.05, 0x8d9296, 0, y, 3.64)), box(0.5, 0.13, 0.02, 0xf4d03f, 0, -0.26, 3.69), box(2.2, 0.12, 0.1, black, 0, -0.45, -3.5), box(0.5, 0.13, 0.02, 0xf4d03f, 0, -0.45, -3.56),
            ...both((s) => [post(front[0], front[1], s * 1.03, 0.1, blue), box(0.06, 1.05, 0.1, blue, s * 1.05, 1.45, 2.05), box(0.14, 0.5, 0.12, black, s * 1.22, 1.35, 3.4), box(0.012, 1.1, 0.016, black, s * 1.105, 0.4, 2.02), box(0.03, 0.05, 0.2, black, s * 1.11, 0.66, 2.2), box(0.5, 0.05, 1.3, black, s * 0.9, 0.06, -2.1), box(0.06, 0.34, 1.9, 0x8d9296, s * 0.95, -0.28, 0.35), box(0.46, 0.4, 0.03, black, s * 0.9, -0.5, -2.85)]),
        ],
        dull: [box(1.9, 0.6, 0.14, 0x3a3d42, 0, 1.15, 2.15, -0.08), box(2, 0.12, 0.3, black, 0, 0.98, 3.3)], panes: [sheet(front[0], front[1], 1.98), ...both((s) => [flat([[3.48, 1], [3.36, 1.95], [2.1, 1.95], [2.1, 1]], s * 1.06)])],
        lamps: [[0.9, 0.12, 3.63], [-0.9, 0.12, 3.63]], lampSize: 0.13, tails: [[1, -0.28, -3.54], [0.84, -0.28, -3.54], [-1, -0.28, -3.54], [-0.84, -0.28, -3.54]], bar: [-0.55, 1.1, 3.05],
    }
}
function bike(red = 0xd01f1a): Model {
    const black = 0x17181a, grey = 0x6d7276, silver = 0xb9bdc0
    return {
        body: [
            slab([[-0.22, -0.2], [-0.3, 0.05], [0.02, 0.3], [0.45, 0.42], [0.74, 0.42], [0.92, 0.24], [0.72, 0.16], [0.5, 0], [0.42, -0.2]], 0.34, red), box(0.35, 0.13, 0.36, black, 0, 0.06, 0.12, -0.5), ball(1, [0, 0.45, 0.14], [0.17, 0.15, 0.32], red), slab([[-0.2, 0.34], [-0.55, 0.4], [-0.94, 0.56], [-0.98, 0.62], [-0.56, 0.5], [-0.2, 0.44]], 0.22, red), box(0.3, 0.24, 0.34, grey, 0, -0.08, -0.14), box(0.18, 0.1, 0.5, black, 0, 0.24, -0.3),
            box(0.07, 0.24, 0.03, black, 0, 0.42, -0.93, 0.35), box(0.2, 0.11, 0.015, 0xf4d03f, 0, 0.34, -0.98, 0.35), rod(0.055, 0.07, 0.62, silver, [-0.2, 0.06, -0.62], [-1.25, 0, 0]), ...both((s) => [box(0.035, 0.07, 0.66, grey, s * 0.11, -0.13, -0.42, 0.06), box(0.14, 0.03, 0.05, black, s * 0.2, -0.16, -0.3), box(0.2, 0.02, 0.02, black, s * 0.22, 0.52, 0.62), box(0.13, 0.07, 0.04, black, s * 0.33, 0.55, 0.6), box(0.012, 0.09, 0.4, 0xf1f0ea, s * 0.175, 0.24, 0.36, -0.35)]),
        ],
        dull: [box(0.24, 0.06, 0.42, black, 0, 0.43, -0.3, 0.06), box(0.17, 0.06, 0.22, black, 0, 0.53, -0.64, 0.3)], panes: [box(0.26, 0.3, 0.015, 0xffffff, 0, 0.56, 0.62, -0.95)],
        lamps: [[0.085, 0.29, 0.94], [-0.085, 0.29, 0.94]], lampSize: 0.06, tails: [[0, 0.56, -1]], bar: [0, 0.46, 0.5],
    }
}
/** Words on the doors. */
const signs = new Map<string, THREE.MeshStandardMaterial>()
function sign(root: THREE.Group, text: string, ink: string, ground: string, size: [number, number], at: V3, yaw: number) {
    let m = signs.get(text + ground); if (!m) signs.set(text + ground, m = new THREE.MeshStandardMaterial({ roughness: 0.6, transparent: !ground, map: paint(256, 64, (c) => { if (ground) { c.fillStyle = ground; c.fillRect(0, 0, 256, 64) } c.fillStyle = ink; c.font = '800 48px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 128, 35, 244) }) }))
    const o = new THREE.Mesh(new THREE.PlaneGeometry(...size), m); o.position.set(...at); o.rotation.y = yaw; root.add(o)
}
/** The blue star with six arms that ambulances carry. */
const star = (r: number, x: number, y: number, z: number): Piece[] => [0, 1, 2].map((i) => ({ geo: new THREE.BoxGeometry(r * 0.52, r * 2, 0.012), color: 0x1f5fc4, at: [x, y, z], turn: [i * Math.PI / 3, Math.PI / 2, 0] }))
/** Red and blue on the roof. */
const flashers = (root: THREE.Group, y: number, z: number, wide = 0.46) => [[1, 0xff2412], [-1, 0x2a5cff]].map(([s, c]) => { const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.1 }), o = new THREE.Mesh(new THREE.BoxGeometry(wide, 0.13, 0.2), m); o.position.set(s * (wide / 2 + 0.05), y, z); root.add(o); return m })
/** What stands on roof and doors of those with a siren. */
function dress(kind: Kind, root: THREE.Group) {
    if (kind === 'jeep') return badge(root)
    if (kind === 'cop') { for (const s of [1, -1]) sign(root, 'POLICE', '#1d3f9c', '#f1f0ea', [0.86, 0.21], [s * 0.785, 0.1, -0.28], s * Math.PI / 2); return flashers(root, 1.05, -0.2, 0.4) }
    if (kind === 'jet') for (const s of [1, -1]) sign(root, 'AAMCHI AIR', '#1c3f7c', '', [5.2, 0.8], [s * 1.72, 1.02, 7], s * Math.PI / 2)
    if (kind === 'ambulance') { for (const s of [1, -1]) sign(root, 'AMBULANCE', '#c9261c', '#f3f2ec', [1.3, 0.3], [s * 0.912, 1.2, -0.85], s * Math.PI / 2); sign(root, 'AMBULANCE', '#c9261c', '#f3f2ec', [0.9, 0.16], [0, 1.53, -2.475], Math.PI); return flashers(root, 1.77, 0.35) }
    return null
}
let word: THREE.MeshStandardMaterial | null = null
/** The name on the doors, and the lights on the roof. */
function badge(root: THREE.Group) {
    word ??= new THREE.MeshStandardMaterial({ roughness: 0.6, map: paint(256, 64, (c) => { c.fillStyle = '#1d2b4d'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#fff'; c.font = '800 48px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('POLICE', 128, 35, 240) }) })
    for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.22), word); m.position.set(s * 0.845, 0.2, -0.15); m.rotation.y = s * Math.PI / 2; root.add(m) }
    return [[0.28, 0xff2412], [-0.28, 0x2a5cff]].map(([x, c]) => { const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.1 }), o = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.2), m); o.position.set(x, 1.43, -0.1); root.add(o); return m })
}

function build(kind: Kind, colour?: number) {
    const m = kind === 'auto' ? auto() : kind === 'bus' ? bus(colour) : kind === 'jeep' ? jeep() : kind === 'suv' ? suv(colour) : kind === 'sport' ? sport(colour) : kind === 'cop' ? cop() : kind === 'ambulance' ? ambulance() : kind === 'truck' ? truck() : kind === 'bike' ? bike(colour) : kind === 'heli' ? heli(colour) : kind === 'plane' ? colour === undefined ? plane() : oldPlane(colour) : kind === 'coupe' ? coupe(colour) : kind === 'wedge' ? wedge(colour) : kind === 'stallion' ? stallion(colour) : kind === 'hyper' ? hyper(colour) : kind === 'scooter' ? scooter(colour) : kind === 'cycle' ? cycle(colour) : kind === 'jet' ? jet() : kind === 'pedalo' ? pedalo(colour) : kind === 'motorboat' ? motorboat(colour) : saloon(kind === 'taxi', colour ?? COLOURS[Math.floor(Math.random() * COLOURS.length)]), spec = SPEC[kind], root = new THREE.Group()
    if (kind === 'ambulance') m.body.push(...both((s) => star(0.27, s * 0.91, 1.12, -1.95)))
    const add = (p: Piece[], mat: THREE.Material, cast = true) => { const o = new THREE.Mesh(join(p), mat); o.castShadow = cast; o.receiveShadow = cast; root.add(o); return o }
    const soft = [add(m.body, shine)]; if (m.dull) soft.push(add(m.dull, painted)); const panes = add(m.panes, glass, false)
    const lights = add(m.lamps.map((at) => ({ geo: new THREE.CylinderGeometry(m.lampSize, m.lampSize * 0.85, 0.06, 16), color: 0xffffff, at, turn: [Math.PI / 2, 0, 0] })), lamp, false)
    const tail = new THREE.MeshStandardMaterial({ color: 0x7a1010, emissive: 0xff2010, emissiveIntensity: 0.15 }); add(m.tails.map((at) => ({ geo: new THREE.BoxGeometry(0.13, 0.1, 0.03), color: 0xffffff, at })), tail, false)
    const light = new THREE.Mesh(new THREE.PlaneGeometry(4.2 * spec.half[0] / 0.7, 11), beam); light.rotation.set(-Math.PI / 2, 0, Math.PI); if (!m.rotors) root.add(light); light.position.set(0, -0.34 - (big(kind) ? 0.35 : 0), spec.half[2] + 5.4)
    const rotors = (m.rotors || []).map((r) => { const o = new THREE.Mesh(join(r.blades), painted); o.position.set(...r.at); o.castShadow = true; root.add(o); return { o, axis: r.axis, fast: r.fast } })
    let bar: THREE.Object3D | null = null
    if (m.bar) {
        bar = new THREE.Group(); bar.position.set(...m.bar); root.add(bar)
        const handle = kind === 'auto' || kind === 'pedalo' || slim(kind), ring = kind === 'pedalo' ? join([{ geo: new THREE.CylinderGeometry(0.016, 0.016, 0.34, 8), color: 0xc3c6c8, turn: [0, 0, Math.PI / 2] }, ...both((s) => [ball(0.035, [s * 0.18, 0, 0], [1, 1, 1], 0x17181a)])]) : kind === 'scooter' ? join([{ geo: new THREE.CylinderGeometry(0.015, 0.015, 0.58, 8), color: 0x17181a, turn: [0, 0, Math.PI / 2] }, ...both((s) => [box(0.11, 0.04, 0.04, 0x17181a, s * 0.26, 0, 0)])]) : kind === 'cycle' ? join([{ geo: new THREE.CylinderGeometry(0.011, 0.011, 0.44, 8), color: 0xc3c6c8, turn: [0, 0, Math.PI / 2] }, rod(0.013, 0.013, 0.2, 0xc3c6c8, [0, -0.09, 0.02], [-0.2, 0, 0]), ball(0.028, [0.1, 0.03, 0], [1, 0.8, 1], 0xd4a72f), ...both((s) => [box(0.09, 0.03, 0.03, 0x19a0a8, s * 0.2, 0, 0), ...[0xe0457b, 0xf2c312, 0x2b9a4b].map((c, i) => box(0.008, 0.13, 0.008, c, s * (0.25 + i * 0.008), -0.06, (i - 1) * 0.014, 0, s * (0.2 + i * 0.12)))])]) : kind === 'bike' ? join([{ geo: new THREE.CylinderGeometry(0.016, 0.016, 0.6, 8), color: 0x17181a, turn: [0, 0, Math.PI / 2] }, ...both((s) => [box(0.1, 0.04, 0.04, 0x17181a, s * 0.27, 0, 0), rod(0.024, 0.024, 0.66, 0xb9bdc0, [s * 0.1, -0.3, 0.1], [-0.31, 0, 0])]), box(0.15, 0.03, 0.34, colour ?? 0xd01f1a, 0, -0.29, 0.22)]) : kind === 'auto' ? join([{ geo: new THREE.CylinderGeometry(0.018, 0.018, 0.62, 8), color: 0x55585c, turn: [0, 0, Math.PI / 2] }, { geo: new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8), color: 0x55585c, at: [0, -0.28, 0.08], turn: [-0.25, 0, 0] }]) : join([{ geo: new THREE.TorusGeometry(0.18, 0.016, 8, 22), color: 0x111111 }, box(0.34, 0.02, 0.02, 0x111111, 0, 0, 0)])
        const w = new THREE.Mesh(ring, painted); if (!handle) w.rotation.x = -0.45; bar.add(w)
    }
    const r = spec.radius, wide = big(kind) ? 0.3 : kind === 'bike' ? 0.15 : kind === 'auto' ? 0.12 : 0.17, tyre = kind === 'jet' ? join(both((s) => [{ geo: new THREE.CylinderGeometry(r, r, 0.36, 20), color: 0x131313, at: [s * 0.26, 0, 0] as V3, turn: [0, 0, Math.PI / 2] as V3 }, { geo: new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.38, 12), color: 0xa9adb1, at: [s * 0.26, 0, 0] as V3, turn: [0, 0, Math.PI / 2] as V3 }])) : kind === 'cycle' ? spoked(r) : kind === 'scooter' ? alloy(r, 0.1) : SPEC[kind].racer ? alloy(r, 0.27) : kind === 'suv' || kind === 'sport' ? alloy(r, 0.25) : kind === 'bike' ? alloy(r, 0.14) : join([{ geo: new THREE.CylinderGeometry(r, r, wide, 20), color: 0x131313, turn: [0, 0, Math.PI / 2] }, { geo: new THREE.CylinderGeometry(r * 0.55, r * 0.55, wide + 0.02, 12), color: 0xa9adb1, turn: [0, 0, Math.PI / 2] }, box(wide + 0.03, r * 0.9, 0.05, 0x55585c, 0, 0, 0)])
    const wheels = spec.shown.map(() => { const turn = new THREE.Group(), spin = new THREE.Mesh(tyre, painted); spin.castShadow = true; turn.add(spin); root.add(turn); return { turn, spin } })
    soft.push(lights); if (m.rotors) soft.push(panes); const crank = m.crank ? new THREE.Mesh(join(m.crank.pieces), painted) : null; if (crank) { crank.position.set(...m.crank!.at); root.add(crank) }
    return { crank, soft, panes, root, light, bar, tail, wheels, rotors, flash: dress(kind, root) }
}

/** One that only stands there, to take its picture. */
export function showcase(kind: Kind, colour?: number) {
    const s = SPEC[kind], p = build(kind, colour ?? (kind === 'car' ? 0xe9e6df : undefined)); p.wheels.forEach((w, i) => { const at = s.shown[i]; w.turn.position.set(at.x, s.hub - s.rest + 0.1, at.z) }); p.root.remove(...p.root.children.filter((o) => (o as THREE.Mesh).material === beam)); return p.root
}

export class Vehicle {
    kind: Kind; spec: Spec; body: RAPIER.RigidBody; sim: RAPIER.DynamicRayCastVehicleController; track: Track; parts: ReturnType<typeof build>
    speed = 0 // forwards, m/s
    crash = 0 // how hard the last step stopped it, m/s
    paintColour: number
    /** How much faster than others of its kind: those from the showroom. */
    tuned = 1
    /** Its own place, for those that always go back there instead of turning up in some street. */
    base: { at: THREE.Vector3; yaw: number } | null = null
    gas = 0 // for the sound of the engine
    driver: THREE.Object3D | null = null // the figure at the wheel, when somebody of the city drives
    role: 'police' | 'rival' | null = null; siren = false
    tough = false; boost = 1; lost = false // tough, boost: cheat codes. lost: its driver was pulled out
    harm = 0; fire = 0; sliding = false // harm: 0 new, 1 a wreck. fire: seconds it still burns
    /** The last knock, for sparks and noise; the game takes it away. */
    hit: { at: THREE.Vector3; way: THREE.Vector3; hard: number; glass: boolean } | null = null
    /** What stopped it, in all directions: the way it went, and how fast. */
    readonly air: boolean; private holed = false; protected before = new THREE.Vector3()
    private whole: THREE.BufferGeometry[] | null = null; private rest = 0
    private tilt = 0 // how far the bike leans into the bend
    protected steer = 0; private spin = 0; private lift: number[] = []

    constructor(scene: THREE.Object3D, world: RAPIER.World, kind: Kind, at: THREE.Vector3, yaw = 0, colour?: number) {
        this.kind = kind; this.air = kind === 'heli' || kind === 'plane' || kind === 'jet'; const s = this.spec = SPEC[kind]; this.paintColour = kind === 'taxi' ? 0xf0b90b : kind === 'auto' ? 0xf2b705 : kind === 'bus' ? colour ?? 0xb3231d : kind === 'suv' ? colour ?? GREEN : kind === 'sport' ? colour ?? 0x1f5fe0 : kind === 'cop' ? 0x17181a : kind === 'ambulance' ? 0xf3f2ec : kind === 'truck' ? 0x2f7be0 : kind === 'bike' ? colour ?? 0xd01f1a : kind === 'heli' ? colour ?? 0xf0b90b : colour ?? DYE[kind] ?? 0xe9e6df; this.parts = build(kind, colour); scene.add(this.parts.root); this.lift = s.wheels.map(() => s.rest)
        const [x, y, z] = s.half, m = s.mass, i = (a: number, b: number) => m / 3 * (a * a + b * b) * 1.15
        this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y + 0.75, at.z).setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)).setCcdEnabled(true).setCanSleep(false).setAngularDamping(0.6)
            .setAdditionalMassProperties(m, { x: 0, y: s.hub - 0.2, z: -0.05 }, kind === 'auto' ? { x: 230, y: 240, z: 110 } : slim(kind) ? { x: m * 0.33, y: m * 0.35, z: m * 0.22 } : { x: i(y + 0.3, z), y: i(x, z), z: i(x, y + 0.35) }, { x: 0, y: 0, z: 0, w: 1 }))
        const part = (h: V3, px: number, py: number, pz: number) => world.createCollider(RAPIER.ColliderDesc.roundCuboid(h[0] - 0.05, h[1] - 0.05, h[2] - 0.05, 0.05).setTranslation(px, py, pz).setDensity(0).setFriction(0.25).setRestitution(0.15).setCollisionGroups(GROUP.vehicle), this.body)
        part(s.half, 0, s.low, -0.05 * +(kind === 'auto')); part(s.cabin.half, ...s.cabin.at)
        this.sim = world.createVehicleController(this.body); this.sim.indexUpAxis = 1; this.sim.setIndexForwardAxis = 2
        s.wheels.forEach((w, k) => {
            this.sim.addWheel({ x: w.x, y: s.hub, z: w.z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, s.rest, s.radius)
            this.sim.setWheelSuspensionStiffness(k, 38); this.sim.setWheelSuspensionCompression(k, 3.2); this.sim.setWheelSuspensionRelaxation(k, 4.5); this.sim.setWheelMaxSuspensionForce(k, m * 60)
            this.sim.setWheelMaxSuspensionTravel(k, 0.2); this.sim.setWheelFrictionSlip(k, 2.4); this.sim.setWheelSideFrictionStiffness(k, 0.9)
        })
        this.track = new Track(this.body)
    }

    /** How far its wheels have turned. */
    get turns() { return this.spin }
    up() { return new THREE.Vector3(0, 1, 0).applyQuaternion(this.body.rotation() as THREE.Quaternion).y }
    yaw() { const f = this.point(0, 0, 1).sub(this.body.translation() as THREE.Vector3); return Math.atan2(f.x, f.z) }
    /** From inside the vehicle to the world. */
    point(x: number, y: number, z: number) { return new THREE.Vector3(x, y, z).applyQuaternion(this.body.rotation() as THREE.Quaternion).add(this.body.translation() as THREE.Vector3) }
    /** How far a point is from the sides, on the ground. */
    gap(at: { x: number; y: number; z: number }) { const p = new THREE.Vector3(at.x, at.y, at.z).sub(this.body.translation() as THREE.Vector3).applyQuaternion(new THREE.Quaternion().copy(this.body.rotation() as THREE.Quaternion).invert()); return Math.hypot(Math.max(0, Math.abs(p.x) - this.spec.half[0]), Math.max(0, Math.abs(p.z) - this.spec.half[2])) }
    private rim() { const [x, , z] = this.spec.half; return [[x, z], [-x, z], [x, -z], [-x, -z], [0, z], [0, -z], [x, 0], [-x, 0]].map(([a, b]) => this.point(a, 0, b)) }
    touches(o: Vehicle) { return this.rim().some((p) => o.gap(p) < 0.45) || o.rim().some((p) => this.gap(p) < 0.45) }
    velocity() { return new THREE.Vector3().copy(this.body.linvel() as THREE.Vector3) }
    /** The largest angle of the front wheels at this speed. */
    lock() { return this.spec.lock / (1 + Math.pow(Math.abs(this.speed) / 7, 1.6)) }

    /** gas and turn: -1 to 1. hold: the brake, 0 to 1. */
    drive(gas: number, turn: number, drift: boolean, hold = 0) {
        const s = this.spec, v = this.speed, unit = s.mass / 360; this.gas = gas
        this.steer = damp(this.steer, turn * this.lock(), 9, STEP)
        const against = gas !== 0 && v * gas < -0.6, limit = gas < 0 ? 5 : s.top * this.boost
        this.sliding = (drift || against) && Math.abs(v) > 6; const push = against || hold > 0.05 ? 0 : (1 - this.harm * 0.35) * gas * s.pull * this.boost * s.mass / 2 * (s.racer && gas > 0 ? v >= limit ? 0 : 1 - (v / limit / 1.05) ** 2 : clamp(1 - Math.abs(v) / limit, 0, 1))
        const brake = unit * (hold > 0.05 ? 12 * hold : against ? 24 : drift && gas <= 0 ? 15 : gas === 0 ? 4.5 : 0), firm = against || drift && gas <= 0
        s.wheels.forEach((w, i) => {
            this.sim.setWheelEngineForce(i, !w.steer && !drift ? push : 0)
            this.sim.setWheelBrake(i, drift && !w.steer ? (gas > 0 ? 5 : 15) * unit : brake)
            this.sim.setWheelSteering(i, w.steer ? this.steer : 0)
            this.sim.setWheelFrictionSlip(i, drift && !w.steer ? (Math.abs(turn) > 0.1 || gas > 0 ? 0.9 : 2.6) : firm ? 4 : 2.4)
        })
        this.before.copy(this.body.linvel() as THREE.Vector3)
        this.sim.updateVehicle(STEP, undefined, GROUP.wheel)
        this.parts.tail.emissiveIntensity = against || drift || hold > 0.05 && Math.abs(v) > 0.3 ? 2.2 : 0.15
    }

    /** Remembers the speed before the step, to see afterwards how hard something stopped it. */
    protected startStep() { this.before.copy(this.body.linvel() as THREE.Vector3) }

    after() {
        this.track.save()
        const now = this.velocity(), fwd = this.point(0, 0, 1).sub(this.body.translation() as THREE.Vector3)
        const up = this.air ? now.y - this.before.y : 0; this.crash = Math.hypot(now.x - this.before.x, up, now.z - this.before.z); this.rest -= STEP
        if (this.crash > 3 && this.rest <= 0) this.strike(new THREE.Vector3(this.before.x - now.x, -up, this.before.z - now.z).normalize(), this.crash)
        this.speed = now.dot(fwd); this.spin += this.speed / this.spec.radius * STEP
        if (slim(this.kind)) this.tilt = damp(this.tilt, clamp(-Math.atan(this.speed * this.body.angvel().y / 14), -0.75, 0.75), 8, STEP)
        const len = (i: number) => this.sim.wheelSuspensionLength(i) ?? this.spec.rest
        this.lift = this.kind === 'auto' ? [len(0), len(1), (len(2) + len(3)) / 2] : slim(this.kind) ? [(len(0) + len(1)) / 2, (len(2) + len(3)) / 2] : [len(0), len(1), len(2), len(3)]
    }

    park(at: THREE.Vector3, yaw: number) { this.mend(); this.shift(at, yaw) }
    /** Puts it somewhere else as it is, dents and all. */
    shift(at: THREE.Vector3, yaw: number) {
        const none = { x: 0, y: 0, z: 0 }; this.body.setTranslation({ x: at.x, y: at.y + this.rideHeight() + 0.1, z: at.z }, true); this.body.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), true); this.body.setLinvel(none, true); this.body.setAngvel(none, true); this.track.save(); this.track.save(); this.crash = 0; this.before.set(0, 0, 0); this.steer = 0
    }
    rideHeight() { const s = this.spec; return s.radius + s.rest - s.hub - 0.1 }

    /** Where the engine is, from the middle. */
    nose() { return this.spec.half[2] * (this.kind === 'auto' ? -0.75 : this.kind === 'heli' ? -0.2 : this.kind === 'jet' ? 0.1 : 0.72) }

    /** Something hard on that side: a dent, and harm. way: from the middle of the vehicle to what it hit. */
    strike(way: THREE.Vector3, hard: number) {
        if (this.tough) return
        this.rest = 0.15; const inv = new THREE.Quaternion().copy(this.body.rotation() as THREE.Quaternion).invert(), d = way.clone().applyQuaternion(inv), [hx, hy, hz] = this.spec.half; if (!this.air) d.y = 0; d.normalize(); const steep = Math.abs(d.y) > 0.75 // onto its belly, or its roof
        const k = steep ? Math.min(hx, hz) * 0.4 : Math.min(hx / Math.max(1e-3, Math.abs(d.x)), hz / Math.max(1e-3, Math.abs(d.z))), at = d.clone().multiplyScalar(k); if (Math.abs(d.z) > 0.7) at.x = clamp(at.x + (Math.random() - 0.5) * hx, -hx, hx); else at.z = clamp(at.z + (Math.random() - 0.5) * hz * 0.8, -hz, hz); at.y = steep ? Math.sign(d.y) * hy : hy * 0.3; if (steep) { at.x = (Math.random() - 0.5) * hx; at.z = (Math.random() - 0.5) * hz * 1.4 }
        const was = this.harm; this.harm = Math.min(1, this.harm + (hard - 1.5) / (big(this.kind) ? 60 : 38)); if (this.harm >= 0.8 && was < 0.8) { this.fire = 14; this.scorch() }
        this.dent(at, d.clone().negate(), Math.min(0.55, hard * 0.036), Math.min(1.7, 0.75 + hard * 0.045) * (big(this.kind) ? 1.4 : 1))
        const glassy = this.parts.panes.visible && !this.holed && hard > 7; if (glassy) { if (this.air) this.shatter(); else this.parts.panes.visible = false } this.hit = { at: this.point(at.x, at.y, at.z), way: way.clone().negate(), hard, glass: glassy }
    }
    private own() {
        if (this.whole) return; this.whole = this.parts.soft.map((o) => o.geometry); const fine = new TessellateModifier(this.kind === 'jet' ? 1.6 : big(this.kind) ? 0.5 : 0.22, 6)
        for (const o of this.parts.soft) { const g = fine.modify(o.geometry); g.userData.from = (g.getAttribute('position').array as Float32Array).slice(); o.geometry = g }
    }
    /** The glass breaks in places; the rest stays in its frame. */
    private shatter() {
        this.own(); this.holed = true; const p = this.parts.panes.geometry.getAttribute('position') as THREE.BufferAttribute, from = this.parts.panes.geometry.userData.from as Float32Array
        for (let i = 0; i < p.count; i += 3) {
            const x = (from[i * 3] + from[i * 3 + 3] + from[i * 3 + 6]) / 3, y = (from[i * 3 + 1] + from[i * 3 + 4] + from[i * 3 + 7]) / 3, z = (from[i * 3 + 2] + from[i * 3 + 5] + from[i * 3 + 8]) / 3
            if (Math.sin(x * 5.1 + y * 3.3 + 1) + Math.sin(z * 4.7 - y * 6.1) + (Math.random() - 0.5) * 0.7 < 0.1) continue
            for (let j = 1; j < 3; j++) { p.setXYZ(i + j, p.getX(i), p.getY(i), p.getZ(i)); for (let c = 0; c < 3; c++) from[(i + j) * 3 + c] = from[i * 3 + c] }
        }
        p.needsUpdate = true
    }
    /** Pushes the sheet metal in around a point. */
    private dent(at: THREE.Vector3, way: THREE.Vector3, deep: number, wide: number) {
        this.own(); for (const o of this.parts.soft) {
            const g = o.geometry, p = g.getAttribute('position') as THREE.BufferAttribute, n = g.getAttribute('normal') as THREE.BufferAttribute, a = p.array as Float32Array, from = g.userData.from as Float32Array, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3()
            for (let i = 0; i < p.count; i += 3) {
                let moved = false
                for (let j = i * 3; j < i * 3 + 9; j += 3) {
                    const x = from[j], y = from[j + 1], z = from[j + 2], d = Math.hypot(x - at.x, (y - at.y) * 0.7, z - at.z) / wide; if (d >= 1) continue
                    const w = (1 - d * d) ** 1.5, crease = Math.sin(x * 7.5 + y * 3 + 0.6) * Math.sin(z * 8 - y * 4), f = deep * w * (1 + crease * 0.3), all = (k: number, by: number) => { a[k] = clamp(a[k] + by, from[k] - 0.5, from[k] + 0.5) } // the same corner always moves the same way, so nothing tears
                    all(j, way.x * f + crease * deep * w * 0.08); all(j + 1, way.y * f + (crease * 0.16 + (y > at.y ? 0.1 : 0)) * deep * w); all(j + 2, way.z * f); moved = true
                }
                if (moved) { A.fromArray(a, i * 3); B.fromArray(a, i * 3 + 3); C.fromArray(a, i * 3 + 6); B.sub(A); C.sub(A); B.cross(C).normalize(); if (B.lengthSq() > 0.5) for (let k = 0; k < 3; k++) n.setXYZ(i + k, B.x, B.y, B.z) }
            }
            p.needsUpdate = n.needsUpdate = true; g.computeBoundingSphere()
        }
    }
    /** Black from the flames, most of all near the engine. */
    private scorch(all = false) { this.own(); for (const o of this.parts.soft) { const p = o.geometry.getAttribute('position'), c = o.geometry.getAttribute('color'); if (!c) continue; for (let i = 0; i < p.count; i++) { const k = all ? 0.16 : clamp(Math.abs(p.getZ(i) - this.nose()) / this.spec.half[2] / 0.9, 0.22, 1); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k) } c.needsUpdate = true } }
    /** Blown up: what is left is black, and jumps. */
    boom() { this.fire = 0; this.harm = 1; this.scorch(true); this.parts.panes.visible = false; const m = this.spec.mass; this.body.applyImpulse({ x: 0, y: m * 6.5, z: 0 }, true); this.body.applyTorqueImpulse({ x: m * (Math.random() - 0.5) * 2, y: 0, z: m * (Math.random() - 0.5) * 2 }, true) }
    /** As good as new. */
    mend() { this.harm = this.fire = 0; this.holed = false; this.hit = null; this.parts.panes.visible = true; if (this.whole) { this.parts.soft.forEach((o, i) => { o.geometry.dispose(); o.geometry = this.whole![i] }); this.whole = null } }

    /** Takes the vehicle out of the game, until back(). */
    stow() { this.body.setEnabled(false); this.parts.root.visible = false }
    back() { this.body.setEnabled(true); this.parts.root.visible = true }

    /** Takes it out of the world for good. */
    scrap(world: RAPIER.World) { this.mend(); this.parts.root.removeFromParent(); world.removeVehicleController(this.sim); world.removeRigidBody(this.body) }

    setUpright() {
        const p = this.body.translation(), y = this.yaw()
        this.body.setTranslation({ x: p.x, y: p.y + 0.9, z: p.z }, true); this.body.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), y), true)
        this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    }

    draw(a: number) {
        this.track.read(a, this.parts.root.position, this.parts.root.quaternion)
        if (this.tilt) { const r = this.parts.root, foot = new THREE.Vector3(0, -this.rideHeight(), 0), a = foot.clone().applyQuaternion(r.quaternion); r.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), this.tilt)); r.position.add(a).sub(foot.applyQuaternion(r.quaternion)) } // about the place where the tyres stand
        this.parts.wheels.forEach((w, i) => { const at = this.spec.shown[i]; w.turn.position.set(at.x, this.spec.hub - this.lift[i], at.z); w.turn.rotation.y = at.steer ? this.steer : 0; w.spin.rotation.x = this.spin })
        if (this.parts.crank) this.parts.crank.rotation.x = this.spin * 0.45
        if (this.parts.flash) { const on = Math.floor(performance.now() / 130) % 4; this.parts.flash.forEach((m, i) => { m.emissiveIntensity = this.siren && on >> 1 === i ? 4 : 0.1 }) }
        if (this.parts.bar) { if (this.kind === 'auto' || slim(this.kind)) this.parts.bar.rotation.y = this.steer * 1.4; else this.parts.bar.children[0].rotation.z = -this.steer * 3 }
    }
}
