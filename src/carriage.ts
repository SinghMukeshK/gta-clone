import * as THREE from 'three'
import { join, type Piece } from './mesh.ts'
import { paint } from './props.ts'
import { seated } from './person.ts'
import type { Look } from './body.ts'

/** The inside of the two expresses: the Vande Bharat with rows of blue seats, the Rajdhani with berths and curtains. Measures of a coach: x aside, y up from the rails, z along it, with the station ahead. */
export type Style = 'seats' | 'berths'
export const FLOOR = 1.05, CEIL = 3.5
const END = 11.62, WALL = 9.5, HALF = 1.5 // half a coach inside, where the room with the doors begins, half its width
type V3 = [number, number, number]
export type Chair = { x: number; z: number; /** the way one looks: 0 to the station */ turn: number; taken: boolean }
const AISLE = { seats: 0, berths: 0.67 }
const ROWS = Array.from({ length: 16 }, (_, i) => -8.55 + i * 1.14), BAY = 18.3 / 9, BAYS = Array.from({ length: 9 }, (_, i) => -9.15 + (i + 0.5) * BAY)
export const CHAIRS: Record<Style, Chair[]> = {
    seats: ROWS.flatMap((z, i) => [-1.19, -0.7, 0.7, 1.19].map((x, k) => ({ x, z, turn: i < 8 ? 0 : Math.PI, taken: (i * 5 + k * 3) % 7 < 3 }))),
    berths: BAYS.flatMap((z, i) => [[-1.1, -1], [-0.45, -1], [-1.1, 1], [-0.45, 1]].map(([x, s], k) => ({ x, z: z + s * 0.72, turn: s < 0 ? 0 : Math.PI, taken: (i * 3 + k * 5) % 7 < 3 }))),
}
/** How far one can go to the side here. */
export function room(style: Style, z: number): [number, number] { const a = Math.abs(z), c = AISLE[style]; return a < WALL + 0.15 ? [c - 0.2, c + 0.2] : a < 11.2 ? [-1.05, 1.05] : [-0.26, 0.26] }
/** The same for the eye behind the player, and for how high it may be. */
export function eyeRoom(style: Style, z: number): [number, number, number] { const a = Math.abs(z), c = AISLE[style]; return Math.abs(a - WALL) < 0.25 ? [c - 0.34, c + 0.34, 3] : a < WALL ? style === 'seats' ? [-1.3, 1.3, 3.35] : [0.05, 1.2, 3.35] : a < END - 0.25 ? [-1.25, 1.25, 3.35] : [-0.34, 0.34, 2.95] }

const LOOKS: Look[] = [
    { skin: 0xb98562, hair: 0x17110d, shirt: 0xdbe7f3, trousers: 0x2b3a5c, shoes: 0x1c1a18, moustache: true }, { skin: 0xa97250, hair: 0x15100e, girl: true, style: 'long', kurta: true, shirt: 0x1f8f74, trim: 0xe0b040, trousers: 0xf3efe6, shoes: 0xb5793a, dupatta: 0xf2c84b }, { skin: 0xc4926c, hair: 0x1d1512, shirt: 0xc9302c, trousers: 0x33476b, shoes: 0xf0eeea, glasses: 0x17181a },
    { skin: 0x8f5f3e, hair: 0xb9b4ac, shirt: 0xf3e6c4, trousers: 0xf7f5ee, shoes: 0x8a5a34, kurta: true }, { skin: 0xc08a64, hair: 0x15100e, girl: true, style: 'tail', shirt: 0x7b3fa8, trousers: 0x3c5a86, shoes: 0xf0eeea },
]
export type Made = { geo: THREE.BufferGeometry; kind: 'glow' | 'glass' | 'lamp' | 'people' }[]
/** Everything in one coach. windows: how many there are, how wide and how high. */
export function carriage(style: Style, windows: number, wide: number, tall: number): Made {
    const G: Piece[] = [], glass: Piece[] = [], lamps: Piece[] = [], unit = new THREE.BoxGeometry(1, 1, 1), box = (to: Piece[], color: number, x: number, y: number, z: number, w: number, h: number, d: number, turn?: V3) => to.push({ geo: unit, color, at: [x, y, z], scale: [w, h, d], turn })
    const blue = style === 'seats', wall = blue ? 0xf1f3f5 : 0xf0e6d2, trim = blue ? 0x1f4f9a : 0x8a5a34, step = (23.5 - 5.2) / windows, mid = AISLE[style], M = 2.52, H = CEIL - FLOOR, steel = 0xb4babf
    // floor, ceiling, and both sides with their windows
    box(G, blue ? 0x5b6b80 : 0x7c3a34, 0, FLOOR - 0.05, 0, 3.1, 0.1, END * 2); box(G, blue ? 0x2f4468 : 0x5c2622, mid, FLOOR + 0.005, 0, 0.62, 0.012, WALL * 2); box(G, 0xfafafa, 0, CEIL + 0.06, 0, 3.1, 0.12, END * 2); for (const s of [-1, 1]) box(lamps, 0xffffff, s * 0.5 + (blue ? 0 : 0.2), CEIL - 0.015, 0, 0.16, 0.03, WALL * 1.9); for (const z of [-10.5, 10.5]) box(lamps, 0xffffff, 0, CEIL - 0.015, z, 0.9, 0.03, 0.3)
    for (const s of [-1, 1]) {
        const x = s * (HALF + 0.03), lo = M - tall / 2, hi = M + tall / 2, holes = [...Array.from({ length: windows }, (_, i) => [-9.15 + (i + 0.5) * step, wide]), [-10.4, 0.5], [10.4, 0.5]].sort((a, b) => a[0] - b[0]); box(G, wall, x, (FLOOR + lo) / 2, 0, 0.06, lo - FLOOR, END * 2); box(G, wall, x, (hi + CEIL) / 2, 0, 0.06, CEIL - hi, END * 2); box(G, trim, x - s * 0.035, lo - 0.05, 0, 0.03, 0.06, WALL * 2); let from = -END
        for (const [z, w] of [...holes, [END, 0]]) { const to = z - w / 2; if (to > from) box(G, wall, x, M, (from + to) / 2, 0.06, tall, to - from); from = z + w / 2; if (w) box(glass, 0xffffff, x, M, z, 0.02, tall, w) }
        for (const z of [-10.4, 10.4]) { box(G, trim, x - s * 0.05, 1.55, z, 0.04, 0.95, 1); box(G, steel, x - s * 0.06, 2.05, z + 0.4, 0.05, 0.9, 0.05); box(G, 0xe9bd27, x - s * 0.06, 3.1, z, 0.04, 0.14, 1) }
    }
    // the ends, the walls before the doors, and the way to the next coach
    const gate = (z: number, c: number, w: number, color: number) => { for (const [a, b] of [[-HALF, c - w / 2], [c + w / 2, HALF]]) box(G, color, (a + b) / 2, (FLOOR + CEIL) / 2, z, b - a, H, 0.08); box(G, color, c, (3.12 + CEIL) / 2, z, w, CEIL - 3.12, 0.08); for (const s of [-1, 1]) box(G, steel, c + s * (w / 2), (FLOOR + 3.12) / 2, z, 0.05, 3.12 - FLOOR, 0.12) }
    for (const s of [-1, 1]) {
        gate(s * END, 0, 0.84, wall); gate(s * WALL, mid, 0.9, blue ? 0xdfe5ec : 0xe2d2b4); const o = blue ? 0.86 : -0.6; box(glass, 0xffffff, mid + (blue ? 0.66 : -0.66), 2.1, s * (WALL - 0.06), 0.42, 1.9, 0.02)
        for (const a of [-1, 1]) box(G, 0x2a2d31, a * 0.47, 2.1, s * (END + 0.22), 0.06, 2.2, 0.48); box(G, 0x2a2d31, 0, 3.16, s * (END + 0.22), 1, 0.08, 0.48); box(G, 0x4a4f55, 0, FLOOR - 0.04, s * (END + 0.22), 0.9, 0.08, 0.48)
        box(G, 0x3f7f4f, o * 1.25, 2.7, s * (WALL + 0.07), 0.5, 0.3, 0.03); box(G, 0xffffff, o * 1.25, 2.7, s * (WALL + 0.09), 0.3, 0.06, 0.02); box(G, 0xc8321f, -o * 1.35, 1.5, s * (WALL + 0.12), 0.16, 0.5, 0.16) // the way out, and a fire extinguisher
    }
    const cloth = blue ? 0x2b62b5 : 0x35558c
    if (blue) for (const [i, z] of ROWS.entries()) for (const s of [-1, 1]) {
        const f = i < 8 ? 1 : -1; for (const x of [0.7, 1.19]) { box(G, cloth, s * x, FLOOR + 0.42, z, 0.44, 0.13, 0.46); box(G, cloth, s * x, FLOOR + 0.82, z - f * 0.25, 0.44, 0.78, 0.11, [-f * 0.14, 0, 0]); box(G, 0xf4f4f0, s * x, FLOOR + 1.14, z - f * 0.245, 0.3, 0.2, 0.13, [-f * 0.14, 0, 0]); box(G, 0xd9dde2, s * x, FLOOR + 0.78, z - f * 0.335, 0.4, 0.55, 0.025, [-f * 0.14, 0, 0]) }
        for (const x of [0.455, 0.945, 1.43]) box(G, 0x2a2d31, s * x, FLOOR + 0.63, z, 0.045, 0.05, 0.42); box(G, 0x8d9296, s * 0.94, FLOOR + 0.18, z, 0.7, 0.36, 0.08)
    } else for (const [i, z] of BAYS.entries()) {
        for (const s of [-1, 1]) { const w = z + s * (BAY / 2 - 0.02); box(G, 0xd9c19a, -0.62, (FLOOR + CEIL) / 2, w, 1.76, H, 0.05); box(G, cloth, -0.66, FLOOR + 0.4, z + s * 0.72, 1.62, 0.14, 0.5); box(G, 0x8d6a45, -0.66, FLOOR + 0.17, z + s * 0.72, 1.6, 0.32, 0.44); box(G, cloth, -0.66, FLOOR + 0.84, z + s * 0.93, 1.6, 0.56, 0.09); box(G, cloth, -0.66, FLOOR + 1.52, z + s * 0.68, 1.62, 0.12, 0.58); box(G, 0xf4f4f0, -1.2, FLOOR + 1.62, z + s * 0.68, 0.4, 0.1, 0.44); box(G, [0xa33b32, 0x6a8f5a, 0xb0793a][(i + (s > 0 ? 1 : 0)) % 3], -0.4, FLOOR + 1.6, z + s * 0.68, 1, 0.06, 0.5); box(G, steel, 0.16, FLOOR + 1.7, z + s * 0.42, 0.04, 0.3, 0.04)
            for (let k = 0; k < 4; k++) box(G, k % 2 ? 0x2d6f8e : 0x3a86a8, 0.31 + (k % 2) * 0.03, FLOOR + 1.12, z + s * (0.97 - k * 0.07), 0.05, 1.9, 0.075) }
        box(G, steel, 0.3, CEIL - 0.25, z, 0.03, 0.03, BAY); box(G, 0xe9dcc0, -1.28, FLOOR + 0.72, z, 0.4, 0.035, 0.42); box(G, [0xd23c2e, 0xf2c312, 0x3f8f5a][i % 3], -1.3, FLOOR + 0.8, z + 0.08, 0.07, 0.13, 0.07); box(G, 0xffffff, -1.2, FLOOR + 0.77, z - 0.1, 0.09, 0.07, 0.09)
        box(G, cloth, 1.24, FLOOR + 0.4, z, 0.48, 0.14, BAY - 0.24); box(G, 0x8d6a45, 1.26, FLOOR + 0.17, z, 0.42, 0.32, BAY - 0.3); box(G, cloth, 1.24, FLOOR + 1.52, z, 0.48, 0.12, BAY - 0.2); box(G, 0xf4f4f0, 1.24, FLOOR + 1.62, z + 0.68, 0.36, 0.1, 0.36); box(G, steel, 0.99, FLOOR + 1.72, z, 0.03, 0.03, 1.3)
    }
    if (blue) { // racks with cases over the seats, tables where the two halves face each other
        for (const s of [-1, 1]) { box(glass, 0xffffff, s * 1.24, FLOOR + 2, 0, 0.46, 0.025, 18.4); box(G, steel, s * 1, FLOOR + 2.02, 0, 0.035, 0.05, 18.4); for (let i = 0; i < 13; i++) { if (i * 5 % 7 < 2) continue; const w = 0.5 + (i * 3 % 4) * 0.08, h = 0.22 + (i * 5 % 3) * 0.04; box(G, [0x7a1f2c, 0x24262a, 0x2f5f52, 0xc07a2c, 0x3d5f8c, 0x8d6a45][(i * 5 + (s > 0 ? 2 : 0)) % 6], s * 1.25, FLOOR + 2.03 + h / 2, -8.4 + i * 1.4, 0.36, h, w); box(G, 0x15171a, s * 1.06, FLOOR + 2.03 + h / 2, -8.4 + i * 1.4, 0.03, 0.04, 0.16) } box(G, 0xe6e9ec, s * 0.95, FLOOR + 0.73, 0, 0.9, 0.035, 0.44); box(G, steel, s * 0.95, FLOOR + 0.36, 0, 0.06, 0.72, 0.06) }
    }
    const folk: THREE.BufferGeometry[] = [], chairs = CHAIRS[style]; let n = 0; for (const c of chairs) if (c.taken) { const o = seated(LOOKS[n++ * 3 % LOOKS.length]).children[1] as THREE.Mesh; folk.push((o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(c.x, SIT, c.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.turn), new THREE.Vector3(0.94, 0.94, 0.94)))) }
    return [{ geo: join(G), kind: 'glow' }, { geo: merge(folk), kind: 'people' }, { geo: join(glass), kind: 'glass' }, { geo: join(lamps), kind: 'lamp' }]
}
/** How high the feet of the model are for somebody on one of these seats. */
export const SIT = FLOOR + 0.5 - 0.94 * 0.86
function merge(list: THREE.BufferGeometry[]) { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const all = new Float32Array(list.reduce((n, o) => n + o.getAttribute(k).array.length, 0)); let at = 0; for (const o of list) { all.set(o.getAttribute(k).array as Float32Array, at); at += o.getAttribute(k).array.length } g.setAttribute(k, new THREE.BufferAttribute(all, 3)) } return g }
/** The closed door to the driver, at the very end of the last coach. s: which end. */
export function cabDoor(s: number) { const unit = new THREE.BoxGeometry(1, 1, 1), z = s * (END - 0.06), b = (color: number, y: number, w: number, h: number, d: number, x = 0): Piece => ({ geo: unit, color, at: [x, y, z - s * d / 2], scale: [w, h, d] }); return join([b(0xc9ced4, 2.08, 0.84, 2.08, 0.04), b(0x1d2831, 2.6, 0.4, 0.5, 0.05), b(0xe9bd27, 2.16, 0.66, 0.14, 0.05), b(0x2a2d31, 1.95, 0.06, 0.16, 0.08, 0.3)]) }

/** The display over the way to the doors: where the train goes, and how fast it is. */
export function display() {
    let shown = ''; const map = paint(768, 96, (c) => { c.fillStyle = '#0d1014'; c.fillRect(0, 0, 768, 96) }), material = new THREE.MeshBasicMaterial({ map, color: map ? 0xffffff : 0x0d1014 })
    return { material, say(text: string) { if (!map || text === shown) return; shown = text; const c = (map.image as HTMLCanvasElement).getContext('2d')!; c.fillStyle = '#0d1014'; c.fillRect(0, 0, 768, 96); c.fillStyle = '#ffb02e'; c.font = '700 54px "Barlow Condensed", system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 384, 51, 740); map.needsUpdate = true } }
}
/** Where the two displays of a coach hang. */
export function screens(style: Style) { const y = 3.3, c = style === 'seats' ? 0 : -0.55; return [-1, 1].map((s) => new THREE.PlaneGeometry(1.36, 0.17).rotateY(s > 0 ? Math.PI : 0).translate(c, y, s * (WALL - 0.055))) }
