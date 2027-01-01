import * as THREE from 'three'
import type { Piece } from './mesh.ts'

/** What the rooms of the villa are furnished with. x, y, z of a spot are in units of the villa; what stands there is measured in metres, from the floor up. */
type V3 = [number, number, number]
export type Lists = { /** lit with the rooms */ inside: Piece[]; /** out in the open */ outside: Piece[]; lamps: Piece[]; glass: Piece[]; /** in the way of people, but not of the camera */ soft(x: number, y: number, z: number, w: number, h: number, d: number, turn: number): void }
const unit = new THREE.BoxGeometry(1, 1, 1), stub = new THREE.CylinderGeometry(1, 1, 1, 14), ball = new THREE.IcosahedronGeometry(1, 1), blob = new THREE.IcosahedronGeometry(1, 0), blade = new THREE.ConeGeometry(1, 1, 4).translate(0, 0.5, 0), cup = new THREE.CylinderGeometry(1, 0.72, 1, 12)
const WOOD = 0x8a5a34, DARK = 0x4a2f1e, CREAM = 0xf3ead8, WHITE = 0xf7f7f4, STEEL = 0xb9c0c6, GOLD = 0xc9992e, BLACK = 0x1c1d22, CLAY = 0xb5603a, GREEN = [0x3f8a45, 0x57a04b, 0x2f7040, 0x6aa84f]

export function furnish(L: Lists, K: number) {
    let n = 0; const next = () => GREEN[n++ % GREEN.length]
    const spot = (X: number, Y: number, Z: number, turn = 0, into: Piece[] = L.inside) => {
        const c = Math.cos(turn), s = Math.sin(turn), at = (x: number, y: number, z: number): V3 => [X + (x * c + z * s) / K, Y + y / K, Z + (z * c - x * s) / K]
        const put = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, scale: V3, tilt: V3 = [0, 0, 0], to = into) => to.push({ geo, color, at: at(x, y, z), scale: scale.map((v) => v / K) as V3, turn: [tilt[0], tilt[1] + turn, tilt[2]] })
        return {
            put, /** y: where the underside is */ b: (color: number, x: number, y: number, z: number, w: number, h: number, d: number, to = into) => put(unit, color, x, y + h / 2, z, [w, h, d], [0, 0, 0], to),
            tube: (color: number, x: number, y: number, z: number, r: number, h: number, to = into) => put(stub, color, x, y + h / 2, z, [r, h, r], [0, 0, 0], to), orb: (color: number, x: number, y: number, z: number, r: number, to = into) => put(ball, color, x, y, z, [r, r, r], [0, 0, 0], to),
            soft: (x: number, z: number, w: number, h: number, d: number, y = 0) => { const p = at(x, y + h / 2, z); L.soft(p[0], p[1], p[2], w / K, h / K, d / K, turn) },
        }
    }
    type Spot = ReturnType<typeof spot>

    // Plants
    const plant = (o: Spot, x: number, z: number, kind: 'bush' | 'palm' | 'flower' | 'snake', s = 1, bloom = 0xe0407a, y = 0, pot = CLAY) => {
        o.put(cup, pot, x, y + 0.2 * s, z, [0.22 * s, 0.4 * s, 0.22 * s]); o.tube(0x3b2a1d, x, y + 0.37 * s, z, 0.19 * s, 0.04 * s); if (!y) o.soft(x, z, 0.4 * s, 0.9 * s, 0.4 * s)
        if (kind === 'bush' || kind === 'flower') {
            for (const [a, b, c, r] of [[0, 0.66, 0, 0.3], [0.16, 0.56, 0.1, 0.21], [-0.15, 0.58, 0.08, 0.22], [0.02, 0.56, -0.17, 0.21]]) o.put(blob, next(), x + a * s, y + b * s, z + c * s, [r * s, r * s, r * s], [0, a * 9, 0])
            if (kind === 'flower') for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.1 + (i % 3) * 0.09; o.orb(bloom, x + Math.cos(a) * r * s, y + (0.96 - r * 0.9) * s, z + Math.sin(a) * r * s, 0.05 * s) }
        } else if (kind === 'snake') for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.03 + i * 0.012; o.put(blade, i % 2 ? 0x4c8a45 : 0x8fae4a, x + Math.cos(a) * r * s, y + 0.38 * s, z + Math.sin(a) * r * s, [0.05 * s, (0.5 + (i * 37 % 10) / 22) * s, 0.02 * s], [Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16]) }
        else { o.tube(0x7a5b38, x, y + 0.38 * s, z, 0.04 * s, 0.55 * s); for (let i = 0; i < 9; i++) { const a = i * 0.7, t = 0.75 + (i % 3) * 0.3; o.put(blade, next(), x, y + 0.9 * s, z, [0.1 * s, 0.62 * s, 0.03 * s], [Math.sin(a) * t, 0, -Math.cos(a) * t]) } }
    }
    /** A long box of flowers. */
    const bed = (o: Spot, x: number, z: number, len: number, blooms: number[], y = 0, pot = CLAY) => { o.b(pot, x, y, z, len, 0.34, 0.34); o.b(0x3b2a1d, x, y + 0.33, z, len - 0.06, 0.02, 0.28); if (!y) o.soft(x, z, len, 0.6, 0.34); for (let i = 0, m = Math.round(len / 0.24); i < m; i++) { const q = x + (i + 0.5 - m / 2) * len / m; o.put(blob, next(), q, y + 0.45, z, [0.17, 0.16 + (i * 7 % 5) * 0.015, 0.17], [0, i, 0]); for (let k = 0; k < 3; k++) o.orb(blooms[i % blooms.length], q - 0.07 + k * 0.07, y + 0.6 + (k % 2) * 0.03, z + (k - 1) * 0.07, 0.042) } }

    // Furniture; its back is at z 0 and it looks along z
    const sofa = (o: Spot, w: number, color: number, pillow: number) => { o.b(color, 0, 0.1, 0.45, w, 0.32, 0.85); o.b(color, 0, 0.3, 0.12, w, 0.55, 0.22); for (const k of [-1, 1]) { o.b(color, k * (w / 2 - 0.1), 0.2, 0.45, 0.2, 0.42, 0.85); o.put(unit, pillow, k * (w / 2 - 0.42), 0.62, 0.34, [0.4, 0.36, 0.13], [-0.25, 0, 0]); for (const z of [0.1, 0.8]) o.b(DARK, k * (w / 2 - 0.1), 0, z, 0.06, 0.1, 0.06) } const m = Math.round((w - 0.4) / 0.75); for (let i = 0; i < m; i++) o.b(0xffffff & (color + 0x0c0c0c), (i + 0.5 - m / 2) * (w - 0.42) / m, 0.42, 0.53, (w - 0.42) / m - 0.02, 0.1, 0.62); o.soft(0, 0.45, w, 0.75, 0.9) }
    const table = (o: Spot, w: number, d: number, h: number, color = WOOD) => { o.b(color, 0, h - 0.05, 0, w, 0.05, d); for (const a of [-1, 1]) for (const b of [-1, 1]) o.b(DARK, a * (w / 2 - 0.07), 0, b * (d / 2 - 0.07), 0.06, h - 0.05, 0.06); o.soft(0, 0, w, h, d) }
    const chair = (o: Spot, color = WOOD, seat = CREAM) => { o.b(seat, 0, 0.44, 0, 0.44, 0.06, 0.44); for (const a of [-1, 1]) for (const b of [-1, 1]) o.b(color, a * 0.19, 0, b * 0.19, 0.045, b < 0 ? 0.95 : 0.44, 0.045); o.b(color, 0, 0.72, -0.19, 0.4, 0.2, 0.03); o.soft(0, 0, 0.42, 0.9, 0.42) }
    const picture = (o: Spot, w: number, h: number, colors: number[], y = 1.35) => { o.b(GOLD, 0, y, 0.02, w, h, 0.04); o.b(colors[0], 0, y + 0.05, 0.035, w - 0.1, h - 0.1, 0.03); o.b(colors[1], 0, y + 0.05, 0.045, w - 0.1, (h - 0.1) * 0.42, 0.03); o.put(stub, colors[2], w * 0.16, y + h * 0.62, 0.05, [h * 0.13, 0.03, h * 0.13], [Math.PI / 2, 0, 0]) }
    const lamp = (o: Spot, x: number, z: number, y = 0, h = 1.5) => { o.tube(GOLD, x, y, z, 0.12, 0.03); o.tube(GOLD, x, y, z, 0.015, h); o.put(cup, 0xfff1d0, x, y + h + 0.05, z, [0.16, -0.26, 0.16], [0, 0, 0], L.lamps) }
    const sleep = (o: Spot, w: number, cover: number, frame = DARK) => { o.b(frame, 0, 0.08, 1.05, w + 0.1, 0.26, 2.1); o.b(frame, 0, 0, 0.05, w + 0.24, 1.15, 0.1); o.b(0xe9d9bf, 0, 0.35, 0.11, w, 0.7, 0.05); o.b(WHITE, 0, 0.34, 1.08, w, 0.2, 1.98); o.b(cover, 0, 0.53, 1.42, w + 0.06, 0.05, 1.32); o.b(cover, 0, 0.3, 2.09, w + 0.06, 0.26, 0.03); for (const k of [-1, 1]) o.b(cover, k * (w / 2 + 0.02), 0.34, 1.42, 0.03, 0.2, 1.32); o.b(WHITE, 0, 0.56, 0.86, w + 0.04, 0.04, 0.24); for (const k of [-1, 1]) { o.put(unit, WHITE, k * w / 4, 0.62, 0.36, [w / 2 - 0.12, 0.13, 0.4], [-0.25, 0, 0]); o.put(unit, GOLD, -w / 4 + k * 0.12, 0.72 + k * 0.02, 0.5 + k * 0.07, [0.36, 0.1, 0.24], [-0.7, k * 0.2, 0]) } o.soft(0, 1.05, w + 0.1, 0.58, 2.1) }
    const side = (o: Spot, x: number, light = true) => { o.b(WOOD, x, 0, 0.24, 0.45, 0.48, 0.4); o.b(DARK, x, 0.22, 0.445, 0.4, 0.02, 0.02); o.orb(GOLD, x, 0.35, 0.455, 0.02); if (light) lamp(o, x, 0.24, 0.48, 0.3); o.soft(x, 0.24, 0.45, 0.6, 0.4) }
    const wardrobe = (o: Spot, w: number, h = 2.2) => { o.b(WOOD, 0, 0, 0.3, w, h, 0.58); const m = Math.round(w / 0.55); for (let i = 0; i < m; i++) { const x = (i + 0.5 - m / 2) * w / m; o.b(0xa8744a, x, 0.08, 0.6, w / m - 0.03, h - 0.14, 0.02); o.b(GOLD, x + (i % 2 ? -1 : 1) * (w / m / 2 - 0.07), 1, 0.62, 0.02, 0.22, 0.02) } o.soft(0, 0.3, w, h, 0.6) }
    const curtain = (o: Spot, w: number, h: number, y: number, color: number) => { o.put(stub, GOLD, 0, y + h + 0.06, 0.09, [0.018, w + 0.7, 0.018], [0, 0, Math.PI / 2]); for (const k of [-1, 1]) for (let i = 0; i < 4; i++) o.b(i % 2 ? color : color - 0x0a0a0a, k * (w / 2 + 0.24 - i * 0.1), y, 0.07 + (i % 2) * 0.03, 0.1, h + 0.05, 0.05) }
    const rug = (o: Spot, w: number, d: number, a: number, b: number) => { o.b(a, 0, 0, 0, w, 0.012, d); o.b(b, 0, 0, 0, w - 0.24, 0.016, d - 0.24); o.b(a, 0, 0, 0, w - 0.5, 0.02, d - 0.5) }
    const books = (o: Spot, w: number, shelves: number, h = 2.1) => { o.b(DARK, 0, 0, 0.02, w, h, 0.04); for (const k of [-1, 1]) o.b(WOOD, k * w / 2, 0, 0.16, 0.04, h, 0.3); for (let s = 0; s <= shelves; s++) o.b(WOOD, 0, s * (h - 0.04) / shelves, 0.16, w, 0.04, 0.3); const C = [0xa33b32, 0x2f5f8a, 0xd0a23c, 0x3d7a5a, 0xe6dcc6, 0x6a3f72, 0xc7683a]; for (let s = 0; s < shelves; s++) for (let x = -w / 2 + 0.07, i = s * 5; x < w / 2 - 0.1; i++) { const t = 0.035 + (i * 13 % 5) * 0.008, H = 0.2 + (i * 29 % 7) * 0.016; if (i % 11 === 7) { x += 0.14; continue } o.b(C[(i * 3 + s) % C.length], x + t / 2, s * (h - 0.04) / shelves + 0.04, 0.16, t, H, 0.19); x += t + 0.004 } o.soft(0, 0.16, w, h, 0.32) }
    const basin = (o: Spot) => { o.b(WOOD, 0, 0.3, 0.25, 0.9, 0.5, 0.46); o.b(WHITE, 0, 0.8, 0.26, 0.98, 0.06, 0.52); o.put(cup, WHITE, 0, 0.92, 0.28, [0.22, 0.13, 0.18]); o.b(0x9fd0e6, 0, 0.965, 0.28, 0.26, 0.022, 0.2); o.tube(STEEL, 0, 0.86, 0.08, 0.015, 0.28); o.b(STEEL, 0, 1.13, 0.14, 0.03, 0.02, 0.14); o.b(GOLD, 0, 1.25, 0.02, 0.84, 0.94, 0.03); o.b(0xbfd6de, 0, 1.29, 0.03, 0.76, 0.86, 0.03); o.b(0xfff1d0, 0, 2.24, 0.06, 0.6, 0.06, 0.07, L.lamps); o.b(0xe9a13c, 0.36, 0.86, 0.15, 0.06, 0.15, 0.06); o.soft(0, 0.26, 0.98, 0.95, 0.52) }
    const loo = (o: Spot) => { o.b(WHITE, 0, 0.38, 0.1, 0.42, 0.42, 0.18); o.b(STEEL, 0, 0.8, 0.1, 0.07, 0.015, 0.05); o.b(WHITE, 0, 0, 0.36, 0.24, 0.3, 0.42); o.put(cup, WHITE, 0, 0.34, 0.45, [0.2, 0.18, 0.26]); o.put(stub, 0xe9e9e6, 0, 0.445, 0.45, [0.21, 0.035, 0.27]); o.put(unit, WHITE, 0, 0.64, 0.23, [0.38, 0.42, 0.03], [-0.16, 0, 0]); o.tube(WHITE, 0.42, 0.62, 0.06, 0.055, 0.1); o.b(STEEL, -0.36, 0.5, 0.03, 0.03, 0.22, 0.03); o.soft(0, 0.36, 0.44, 0.8, 0.72) }
    const shower = (o: Spot, w = 1) => { o.b(WHITE, 0, 0, w / 2, w, 0.05, w); o.tube(STEEL, 0, 1, 0.05, 0.014, 1.2); o.b(STEEL, 0, 2.18, 0.2, 0.03, 0.03, 0.34); o.put(stub, STEEL, 0, 2.15, 0.36, [0.12, 0.03, 0.12]); o.b(STEEL, 0, 1.05, 0.06, 0.22, 0.05, 0.08); o.b(0xffffff, 0, 0.05, w, w, 1.95, 0.02, L.glass); o.soft(0, w, w, 2, 0.05) }
    const tub = (o: Spot) => { o.b(WHITE, 0, 0, 0.42, 1.75, 0.56, 0.8); o.b(0x8fd0ea, 0, 0.545, 0.42, 1.55, 0.02, 0.6); o.b(STEEL, 0.72, 0.56, 0.14, 0.04, 0.2, 0.04); for (const [x, r] of [[-0.5, 0.07], [-0.38, 0.05], [-0.44, 0.06]]) o.orb(WHITE, x, 0.57, 0.42 + x * 0.2, r); o.soft(0, 0.42, 1.75, 0.56, 0.8) }
    const towel = (o: Spot, c: number) => { o.b(STEEL, 0, 1.3, 0.06, 0.6, 0.02, 0.02); o.b(c, 0, 0.85, 0.07, 0.4, 0.46, 0.04) }
    return { spot, plant, bed, sofa, table, chair, picture, lamp, sleep, side, wardrobe, curtain, rug, books, basin, loo, shower, tub, towel, C: { WOOD, DARK, CREAM, WHITE, STEEL, GOLD, BLACK, CLAY } }
}

const Q = Math.PI / 2, G = 0.25, U = 4.62, R = 9.3 // the floors: ground, upper, terrace
/** The names of the rooms: where they begin and end. */
const ROOMS: [string, number, number, number, number, number][] = [
    ['Kitchen', G, -13, -10.5, -3, -4.5], ['Store room', G, -3, -10.5, 1, -4.5], ['Toilet', G, 5.2, -8.1, 13, -4.5], ['Dining room', G, 4.9, -4.5, 13, 5.5], ['Living room', G, -13, -4.5, 4.9, 5.5], ['Stairs', G, 1, -10.5, 13, -4.5],
    ['Bathroom', U, -13, -10.5, -4.9, -4.5], ['Bedroom', U, -13, -4.5, -4.9, 5.5], ['Guest room', U, 4.9, -4.5, 13, 5.5], ['Balcony', U, -5.1, 5.5, 5.1, 8.9], ['Lounge', U, -4.9, -4.5, 4.9, 5.5], ['Library', U, -4.9, -10.5, 4, -4.5], ['Stairs', U, 4, -10.5, 13, -4.5],
    ['Garden room', R, 1.7, -10.5, 12.5, 0], ['Terrace', R, -13, -10.5, 13, 5.5],
]
/** The stove on the worktop in the kitchen. */
export const STOVE = { x: -8 + 0.9 / 0.82, y: G + 0.9 / 0.82, z: -10.2 + 0.32 / 0.82 }
/** The beds upstairs: where the head end stands, which way the feet point, and how wide they are in metres. */
export const BEDS = [{ x: -12.72, z: -0.5, turn: Math.PI / 2, w: 1.8 }, { x: 12.72, z: -0.5, turn: -Math.PI / 2, w: 1.5 }]
export const roomAt = (x: number, y: number, z: number) => { const f = y < G - 0.15 ? -1 : y < U - 0.5 ? G : y < R - 0.5 ? U : y < R + 4 ? R : -1; return ROOMS.find((r) => r[1] === f && x > r[2] && z > r[3] && x < r[4] && z < r[5])?.[0] || '' }

/** Everything that stands in the villa. Gives back where the fans hang. */
export function fillRooms(L: Lists, K: number) {
    const F = furnish(L, K), { spot, plant, bed, sofa, table, chair, picture, lamp, sleep, side, wardrobe, curtain, rug, books, basin, loo, shower, tub, towel, C } = F
    const fruit = (o: Spot2, x: number, y: number, z: number) => { o.put(cup, C.CREAM, x, y + 0.05, z, [0.17, 0.09, 0.17]); for (const [a, b, c] of [[-0.06, 0xe8a020, 0], [0.06, 0xd23c2e, 0.03], [0, 0xe8c52a, -0.06], [0.01, 0x7cb342, 0.07]]) o.orb(b, x + a, y + 0.12, z + c, 0.055) }, screen = (o: Spot2, w: number, y: number) => { o.b(C.BLACK, 0, y, 0.05, w, w * 0.57, 0.05); o.b(0x24405c, 0, y + 0.03, 0.077, w - 0.06, w * 0.57 - 0.06, 0.004) }
    type Spot2 = ReturnType<typeof spot>

    // Living room
    { const o = spot(-10.5, G, -4.38); o.b(C.WOOD, 0, 0.05, 0.22, 2, 0.4, 0.42); for (const k of [-0.66, 0, 0.66]) o.b(0xa8744a, k, 0.1, 0.435, 0.6, 0.3, 0.01); o.soft(0, 0.22, 2, 0.5, 0.42); screen(o, 1.5, 0.75); plant(o, 1.25, 0.25, 'snake', 0.9, 0, 0, C.WHITE) }
    rug(spot(-10.4, G, -0.3), 3.1, 2.3, 0x8f2f2b, 0xe3cf9f); sofa(spot(-10.4, G, 2.6, Math.PI), 2.4, 0x3f5f78, 0xe0a53a); sofa(spot(-12.72, G, -0.5, Q), 1.4, 0x3f5f78, 0xe0a53a)
    { const o = spot(-10.3, G, -0.5); table(o, 1.1, 0.6, 0.42); plant(o, -0.3, 0, 'flower', 0.5, 0xf2c230, 0.42, C.WHITE); o.b(0xb04a3a, 0.28, 0.42, 0.05, 0.24, 0.03, 0.17); o.b(0x3a6ea5, 0.28, 0.45, 0.05, 0.2, 0.025, 0.15) }
    { const o = spot(-10.4, G, 2.6); plant(o, -1.3, 1.4, 'palm', 1.45, 0, 0, C.WHITE); plant(o, 1.75, 1.75, 'bush', 1.15); lamp(o, -1.6, 0.15) } plant(spot(-2.8, G, 4.3), 0, 0, 'palm', 1.25, 0, 0, C.WHITE); plant(spot(2.6, G, 4.75), 0, 0, 'snake', 1.2)
    { const o = spot(-3.8, G, -4.38); o.b(C.WOOD, 0, 0, 0.18, 1, 0.8, 0.34); o.soft(0, 0.18, 1, 0.8, 0.34); plant(o, -0.3, 0.18, 'flower', 0.45, 0xffffff, 0.8, C.GOLD); lamp(o, 0.3, 0.18, 0.8, 0.28); picture(o, 0.95, 0.65, [0xf2c48a, 0x2f6f8f, 0xe8643c]) }
    rug(spot(0, G, 3.6), 1.8, 1.1, 0x6e4a2c, 0xc9a36b); picture(spot(4.78, G, 3.9, -Q), 0.9, 0.7, [0xbfdcea, 0x3d7a4f, 0xf3d25a]); picture(spot(-12.72, G, 3.9, Q), 0.9, 1.1, [0xe9d8c0, 0x9a3f35, 0xd9a441])
    for (const x of [-9.8, -6.8]) curtain(spot(x, G, 5.18, Math.PI), 1.72, 2.35, 0.55, 0xd8b36a)
    for (const z of [-2.5, 1.5]) curtain(spot(-12.72, G, z, Q), 1.64, 2.25, 0.55, 0xd8b36a)

    // Dining room
    { const o = spot(8.9, G, 0.4, Q); rug(o, 3, 2.3, 0x35566b, 0xd9cba8); table(o, 2, 0.95, 0.76, 0x7a4a2a); o.b(0xf3ead8, 0, 0.76, 0, 1.9, 0.012, 0.32); fruit(o, 0, 0.77, 0); for (const x of [-0.62, 0, 0.62]) for (const k of [-1, 1]) { const c = o.put(unit, C.WHITE, x, 0.775, k * 0.33, [0.24, 0.012, 0.24]); void c; o.tube(0xa8d3e6, x + 0.17, 0.76, k * 0.24, 0.028, 0.1) } }
    for (const k of [-1, 1]) for (const d of [-0.62, 0, 0.62]) chair(spot(8.9 + k * 0.82, G, 0.4 + d / K, -k * Q), 0x7a4a2a)
    { const o = spot(9, G, -4.38); o.b(C.WOOD, 0, 0, 0.22, 1.8, 0.9, 0.42); for (const k of [-0.6, 0, 0.6]) { o.b(0xa8744a, k, 0.08, 0.435, 0.55, 0.74, 0.01); o.orb(C.GOLD, k + 0.2, 0.5, 0.45, 0.02) } o.soft(0, 0.22, 1.8, 0.9, 0.42); picture(o, 1.5, 0.8, [0xf6d9a0, 0x31607a, 0xe2542f]); for (const [x, c] of [[-0.6, 0x9a3f35], [-0.42, 0xd9a441], [0.5, 0x3a6ea5]]) { o.put(cup, c, x, 1, 0.22, [0.08, 0.2, 0.08]); o.orb(c, x, 0.97, 0.22, 0.09) } }
    plant(spot(11.6, G, 4.2), 0, 0, 'palm', 1.4, 0, 0, C.WHITE); plant(spot(12, G, -3.7), 0, 0, 'bush', 1.1); curtain(spot(7.2, G, 5.18, Math.PI), 1.3, 1.75, 0.95, 0x6f9a8d); for (const z of [-2.5, 1.5]) curtain(spot(12.72, G, z, -Q), 1.64, 2.25, 0.55, 0x6f9a8d)

    // Kitchen: fridge, worktop with sink and stove, cupboards, and a table in the middle
    { const o = spot(-8, G, -10.2), TOP = 0.9
        o.b(C.STEEL, -3.3, 0.04, 0.36, 0.85, 1.85, 0.7); o.b(0x8d959c, -3.3, 1.18, 0.715, 0.85, 0.015, 0.01); for (const y of [0.55, 1.3]) o.b(C.BLACK, -2.97, y, 0.73, 0.03, 0.42, 0.03); o.soft(-3.3, 0.36, 0.85, 1.9, 0.7)
        o.b(0xe9e2d2, 0.55, 0.08, 0.3, 6.7, TOP - 0.12, 0.56); o.b(C.BLACK, 0.55, TOP - 0.04, 0.31, 6.76, 0.04, 0.62); o.b(0xcfe3e0, 0.55, TOP, 0.012, 6.7, 0.55, 0.02); o.soft(0.55, 0.3, 6.7, TOP, 0.6)
        for (let i = 0; i < 11; i++) { const x = -2.5 + i * 0.61; o.b(0x2f6f6a, x, 0.12, 0.585, 0.58, 0.7, 0.015); o.b(C.GOLD, x, 0.72, 0.6, 0.2, 0.02, 0.015); if (i < 4 || i > 6) { o.b(0x2f6f6a, x, 1.5, 0.19, 0.58, 0.72, 0.36); o.b(C.GOLD, x, 1.56, 0.38, 0.2, 0.02, 0.015) } }
        for (const x of [-2.5, 2.38]) o.b(0xfff1d0, x + 0.9, 1.47, 0.2, 1.6, 0.02, 0.05, L.lamps)
        o.b(0x8d959c, -1.4, TOP - 0.005, 0.32, 0.66, 0.012, 0.42); o.b(0x5d656b, -1.4, TOP + 0.005, 0.32, 0.56, 0.006, 0.32); o.tube(C.STEEL, -1.4, TOP, 0.08, 0.016, 0.3); o.b(C.STEEL, -1.4, TOP + 0.29, 0.17, 0.03, 0.02, 0.2)
        o.b(C.BLACK, 0.9, TOP, 0.32, 0.78, 0.05, 0.46); for (const x of [0.7, 1.1]) o.tube(0x3a3d42, x, TOP + 0.05, 0.32, 0.1, 0.025); for (const x of [0.75, 1.05]) o.tube(C.STEEL, x, TOP + 0.01, 0.56, 0.022, 0.03); o.b(C.STEEL, 0.9, 1.66, 0.26, 0.9, 0.14, 0.5); o.b(C.STEEL, 0.9, 1.8, 0.15, 0.3, 1.3, 0.28)
        o.tube(0xa33b32, 1.1, TOP + 0.075, 0.32, 0.12, 0.17); o.orb(C.BLACK, 1.1, TOP + 0.27, 0.32, 0.025)
        for (const [i, c] of [0xd9a441, 0xa33b32, 0x6b4a2c, 0xe8dcc0, 0x7a8f3c].entries()) { o.tube(c, 1.75 + i * 0.17, TOP, 0.17, 0.06, 0.16); o.tube(C.STEEL, 1.75 + i * 0.17, TOP + 0.16, 0.17, 0.062, 0.025) } o.b(C.STEEL, 3.2, TOP, 0.28, 0.5, 0.3, 0.36); o.b(C.BLACK, 3.14, TOP + 0.04, 0.462, 0.32, 0.22, 0.004); plant(o, -0.6, 0.2, 'bush', 0.45, 0, TOP, C.WHITE) }
    { const o = spot(-7.6, G, -7); o.b(0x2f6f6a, 0, 0, 0, 1.7, 0.86, 0.72); o.b(C.BLACK, 0, 0.86, 0, 1.9, 0.045, 0.9); o.soft(0, 0, 1.9, 0.9, 0.9); fruit(o, 0.55, 0.905, 0); o.b(C.WOOD, -0.35, 0.905, 0.05, 0.42, 0.025, 0.28); for (const x of [-0.45, -0.35, -0.26]) o.orb(0xd23c2e, x, 0.96, 0.05, 0.035); o.b(C.STEEL, -0.28, 0.935, 0.14, 0.2, 0.006, 0.03) } for (const x of [-8.4, -6.8]) { const o = spot(x, G, -5.85); o.tube(C.WOOD, 0, 0.62, 0, 0.17, 0.05); for (const a of [-0.1, 0.1]) for (const b of [-0.1, 0.1]) o.b(C.DARK, a, 0, b, 0.035, 0.62, 0.035); o.soft(0, 0, 0.3, 0.66, 0.3) }
    curtain(spot(-12.72, G, -6.5, Q), 1.64, 1.35, 1.4, 0x2f6f6a); plant(spot(-3.7, G, -5.2), 0, 0, 'snake', 1, 0, 0, C.WHITE)

    // Store room: racks with boxes and jars, sacks, gas cylinders, a ladder, a bucket
    for (const k of [-1, 1]) { const o = spot(k < 0 ? -2.88 : 0.88, G, -7.6, -k * Q); for (const x of [-1.35, 0, 1.35]) for (const z of [0.03, 0.42]) o.b(0x6d757b, x, 0, z, 0.04, 2.05, 0.04); for (let s = 0; s < 4; s++) { const y = 0.12 + s * 0.6; o.b(0x8d959c, 0, y, 0.22, 2.74, 0.03, 0.44); for (let x = -1.2, i = s * 3 + (k > 0 ? 5 : 0); x < 1.15; i++) { const w = 0.24 + (i * 7 % 4) * 0.07, h = 0.2 + (i * 5 % 4) * 0.07; if (i % 4 === 1) { o.tube([0xd9a441, 0xa33b32, 0x3a6ea5, 0xe8dcc0][i % 4 + (i >> 2) % 3], x + 0.1, y + 0.03, 0.22, 0.09, 0.26); x += 0.27 } else { o.b([0xc39a63, 0xb5874f, 0xd0ab78][i % 3], x + w / 2, y + 0.03, 0.22, w, h, 0.34); o.b(0xe9dcc0, x + w / 2, y + 0.03 + h * 0.4, 0.392, w * 0.4, h * 0.3, 0.004); x += w + 0.07 } } } o.soft(0, 0.22, 2.75, 2, 0.44) }
    { const o = spot(-1, G, -10.2); for (const [x, c] of [[-0.62, 0xc62f2b], [-0.25, 0xc62f2b]]) { o.tube(c, x, 0.03, 0.3, 0.16, 0.5); o.tube(c, x, 0.53, 0.3, 0.1, 0.1); o.tube(C.STEEL, x, 0.6, 0.3, 0.035, 0.07) } for (const [x, y, z] of [[0.3, 0.16, 0.34], [0.68, 0.16, 0.36], [0.5, 0.44, 0.34]]) { o.put(ball, 0xd9c7a0, x, y, z, [0.22, 0.17, 0.27]); o.b(0x9a3f35, x, y + 0.02, z + 0.255, 0.14, 0.08, 0.02) } o.soft(0, 0.32, 1.7, 0.6, 0.5); for (const k of [-0.2, 0.2]) o.put(unit, 0xd0a23c, k, 1.35, 0.12, [0.05, 1.5, 0.05], [-0.06, 0, 0]); for (let i = 0; i < 5; i++) o.b(0xd0a23c, 0, 0.75 + i * 0.28, 0.13, 0.4, 0.035, 0.04) }
    { const o = spot(0.3, G, -5.1); o.put(cup, 0x3a6ea5, 0, 0.15, 0, [0.15, 0.28, 0.15]); o.put(stub, C.WOOD, 0.06, 0.7, -0.03, [0.014, 1.3, 0.014], [0.12, 0, -0.12]) }

    // Toilet downstairs, bathroom upstairs
    loo(spot(7.6, G, -7.93)); basin(spot(9.6, G, -7.93)); shower(spot(12.1, G, -7.93)); towel(spot(6.4, G, -4.62, Math.PI), 0xe0a53a); plant(spot(12.3, G, -5.1), 0, 0, 'snake', 0.85, 0, 0, C.WHITE); rug(spot(9.6, G, -6.5), 0.9, 0.6, 0x3a7f92, 0xe8f1f2)
    tub(spot(-12.75, U, -7, Q)); loo(spot(-10.3, U, -10.22)); basin(spot(-8.3, U, -10.22)); shower(spot(-5.75, U, -10.22), 1.1); towel(spot(-10.9, U, -4.62, Math.PI), 0xc2577a); towel(spot(-6.1, U, -4.62, Math.PI), 0x3a7f92); plant(spot(-12.2, U, -5.2), 0, 0, 'snake', 0.9, 0, 0, C.WHITE); rug(spot(-8.3, U, -8.6), 0.9, 0.6, 0xc2577a, 0xf6e6ea)

    // Bedroom, looking out to the sea
    rug(spot(-9.4, U, -0.5), 3.4, 2.9, 0x6d5a8a, 0xe4dcea); { const b = BEDS[0], o = spot(b.x, U, b.z, b.turn); sleep(o, b.w, 0x6d5a8a); for (const k of [-1, 1]) side(o, k * 1.22) } wardrobe(spot(-10.9, U, -4.38), 2.3)
    { const o = spot(-6.8, U, 4.95, Math.PI); table(spot(-6.8, U, 4.7), 1.2, 0.5, 0.74); o.b(C.BLACK, 0.1, 0.74, 0.25, 0.36, 0.015, 0.24); o.put(unit, 0x24405c, 0.1, 0.86, 0.14, [0.36, 0.24, 0.012], [-0.25, 0, 0]); lamp(o, -0.45, 0.15, 0.74, 0.28); chair(spot(-6.8, U, 3.75), C.WOOD, 0x6d5a8a) }
    { const o = spot(-5.02, U, 1.6, -Q); o.b(C.WOOD, 0, 0.15, 0.18, 1.5, 0.35, 0.34); o.soft(0, 0.18, 1.5, 0.5, 0.34); screen(o, 1.15, 0.8) } plant(spot(-11.8, U, 4.3), 0, 0, 'palm', 1.3, 0, 0, C.WHITE); plant(spot(-5.6, U, 3.9), 0, 0, 'flower', 0.8, 0xffffff)
    for (const x of [-9.8, -6.8]) curtain(spot(x, U, 5.18, Math.PI), 1.72, 2.3, 0.62, 0x8b78a8); for (const z of [-2.5, 1.5]) curtain(spot(-12.72, U, z, Q), 1.72, 2.3, 0.62, 0x8b78a8); { const o = spot(-12.72, U, -0.5, Q); picture(o, 1, 0.6, [0xf0b98a, 0x356a8c, 0xfff0c0], 1.6) }

    // Guest room
    rug(spot(9.6, U, -0.5), 3.2, 2.7, 0x3d7a5a, 0xe2ead6); { const b = BEDS[1], o = spot(b.x, U, b.z, b.turn); sleep(o, b.w, 0x3d7a5a, C.WOOD); for (const k of [-1, 1]) side(o, k * 1.06); picture(o, 0.9, 0.6, [0xbfdcea, 0x3d7a4f, 0xf3d25a], 1.6) } wardrobe(spot(9.5, U, -4.38), 1.8); plant(spot(12.1, U, 4.6), 0, 0, 'bush', 1.2, 0, 0, C.WHITE); plant(spot(6, U, 4.3), 0, 0, 'palm', 1.2)
    for (const x of [6.8, 9.8]) curtain(spot(x, U, 5.18, Math.PI), 1.72, 2.3, 0.62, 0x9cc08a); for (const z of [-2.5, 1.5]) curtain(spot(12.72, U, z, -Q), 1.72, 2.3, 0.62, 0x9cc08a)

    // Lounge and library, between the bedrooms
    sofa(spot(-4.78, U, 2.3, Q), 1.9, 0xa8553a, 0xf0dcae); rug(spot(-2.6, U, 2.3), 2, 2.2, 0xa8553a, 0xf0dcae); { const o = spot(-2.3, U, 2.3); o.tube(C.WOOD, 0, 0.4, 0, 0.36, 0.04); o.tube(C.DARK, 0, 0, 0, 0.05, 0.4); plant(o, 0, 0, 'flower', 0.42, 0xe0407a, 0.44, C.WHITE); o.soft(0, 0, 0.6, 0.44, 0.6) } picture(spot(-4.78, U, 2.3, Q), 1.5, 0.8, [0xf6c98f, 0x2b5f86, 0xf7e7b0], 1.3)
    picture(spot(4.78, U, 2.2, -Q), 1.3, 0.9, [0xcfe6ef, 0x2f7d6b, 0xe9643c], 1.2); { const o = spot(4.78, U, 2.2, -Q); o.b(C.WOOD, 0, 0, 0.16, 1.3, 0.75, 0.3); o.soft(0, 0.16, 1.3, 0.75, 0.3); lamp(o, 0.45, 0.16, 0.75, 0.3); plant(o, -0.4, 0.16, 'snake', 0.5, 0, 0.75, C.GOLD) } plant(spot(-3.9, U, 4.3), 0, 0, 'palm', 1.2, 0, 0, C.WHITE); plant(spot(4.2, U, 4.7), 0, 0, 'bush', 1.1)
    books(spot(-3.2, U, -10.22), 2, 5); books(spot(-0.4, U, -10.22), 2, 5); rug(spot(-1.8, U, -7.2), 2.4, 1.8, 0x35566b, 0xd9cba8); sofa(spot(-4.72, U, -7.2, Q), 1.2, 0x56724e, 0xe9dcc0); { const o = spot(-4.4, U, -5.4); lamp(o, 0, 0) } table(spot(-1.7, U, -7.2), 0.7, 0.7, 0.45); { const o = spot(-1.7, U, -7.2); o.b(0xa33b32, 0, 0.45, 0, 0.26, 0.035, 0.19); o.b(0xf7f7f4, 0.02, 0.485, 0.01, 0.24, 0.025, 0.17) } plant(spot(1.6, U, -9.3), 0, 0, 'palm', 1.3); picture(spot(9, U, -4.62, Math.PI), 1.2, 0.8, [0xf2c48a, 0x7a3f6a, 0xf7e7b0]); plant(spot(12.2, U, -5.1), 0, 0, 'snake', 1)

    /** Small lamps on a string that hangs through between two points. */
    const bulbs = (a: V3, b: V3, m: number, drop = 0.35) => { const p = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - drop * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; for (let i = 0; i <= m; i++) { const q = p(i / m); L.lamps.push({ geo: ball, color: [0xffd27a, 0xffe7b0, 0xffb36b][i % 3], at: [q[0], q[1] - 0.07, q[2]], scale: [0.06, 0.08, 0.06] }); if (i < m) { const r = p((i + 1) / m), d = new THREE.Vector3(r[0] - q[0], r[1] - q[1], r[2] - q[2]), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); L.outside.push({ geo: stub, color: 0x2a2a2a, at: [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2, (q[2] + r[2]) / 2], scale: [0.012, d.length(), 0.012], turn: [e.x, e.y, e.z] }) } } }
    const garland = (a: V3, b: V3, m: number, drop: number) => { for (let i = 0; i <= m; i++) { const t = i / m; L.outside.push({ geo: ball, color: i % 4 === 3 ? 0xf7f2e0 : i % 2 ? 0xf28a1c : 0xf5b921, at: [a[0] + (b[0] - a[0]) * t, a[1] - drop * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t], scale: [0.075, 0.075, 0.075] }) } }
    const open = (X: number, Y: number, Z: number, t = 0) => spot(X, Y, Z, t, L.outside), ROSES = [0xe0407a, 0xffffff, 0xf2c230], MARIGOLD = [0xf28a1c, 0xf5b921, 0xd23c2e]

    // Balcony: flowers along the rail, a swing, a table for two, lights and marigolds
    for (const x of [-3.4, 0, 3.4]) bed(open(x, U, 8.5), 0, 0, 2.5, x ? ROSES : MARIGOLD); for (const s of [-1, 1]) plant(open(s * 2.4, U, 6.4), 0, 0, 'palm', 1.15, 0, 0, C.WHITE)
    { const o = open(-3.6, U, 6.9); o.tube(C.WHITE, 0, 0.7, 0, 0.36, 0.035); o.tube(C.GOLD, 0, 0, 0, 0.03, 0.7); o.tube(C.GOLD, 0, 0, 0, 0.2, 0.03); plant(o, 0, 0, 'flower', 0.36, 0xe0407a, 0.735, C.GOLD); for (const k of [-0.18, 0.18]) o.tube(C.WHITE, k, 0.735, 0.16, 0.03, 0.06); o.soft(0, 0, 0.6, 0.75, 0.6); chair(open(-3.6 - 0.9, U, 6.9, Q), C.GOLD, 0xe0a53a); chair(open(-3.6 + 0.9, U, 6.9, -Q), C.GOLD, 0xe0a53a) }
    { const o = open(3.9, U, 6.9, -Q); for (const k of [-0.78, 0.78]) { for (const a of [-1, 1]) o.put(unit, C.DARK, k, 0.95, a * 0.24, [0.05, 1.95, 0.05], [-a * 0.25, 0, 0]); for (const z of [-0.17, 0.17]) o.tube(C.GOLD, k * 0.84, 0.45, z, 0.01, 1.42) } o.b(C.DARK, 0, 1.86, 0, 1.7, 0.06, 0.06); o.b(C.WOOD, 0, 0.42, 0, 1.3, 0.05, 0.46); o.b(0xe0a53a, 0, 0.47, 0.02, 1.2, 0.07, 0.4); o.b(C.WOOD, 0, 0.55, -0.22, 1.3, 0.38, 0.04); for (const k of [-0.42, 0.42]) o.put(unit, 0xa33b32, k, 0.68, -0.1, [0.32, 0.3, 0.1], [-0.25, 0, 0]); o.soft(0, 0, 1.6, 0.9, 0.5) }
    for (const s of [-1, 1]) { const o = open(s * 4.9, U, 8.68); o.tube(C.GOLD, 0, 0, 0, 0.025, 2.5); bulbs([s * 4.9, U + 2.95, 8.68], [s * 4.9, U + 3.2, 5.6], 9) } bulbs([-4.9, U + 2.95, 8.68], [0, U + 2.95, 8.68], 14); bulbs([0, U + 2.95, 8.68], [4.9, U + 2.95, 8.68], 14); { const o = open(0, U, 8.72); o.tube(C.GOLD, 0, 0, 0, 0.02, 2.45) }
    for (let i = 0; i < 6; i++) garland([-5 + i * 10 / 6, 5.7, 8.97], [-5 + (i + 1) * 10 / 6, 5.7, 8.97], 14, 0.35); for (let i = 0; i < 3; i++) garland([-1.5 + i, 7.75, 5.75], [-0.5 + i, 7.75, 5.75], 9, 0.3); for (let i = 0; i < 3; i++) garland([-1.6 + i * 3.2 / 3, 3.72, 5.75], [-1.6 + (i + 1) * 3.2 / 3, 3.72, 5.75], 10, 0.3)

    // Terrace: a garden on the half that is not for the helicopter
    { const o = open(7, R, 2.6); o.b(0x5c9a44, 0, 0, 0, 8.7, 0.02, 3.7) } for (const x of [2.7, 5.6, 8.5, 11.4]) bed(open(x, R, 4.72), 0, 0, 2.2, x > 5 && x < 9 ? MARIGOLD : ROSES); for (const z of [1.1, 3]) bed(open(12.35, R, z, Q), 0, 0, 1.3, ROSES, 0, C.WHITE); bed(open(1, R, 3.1, Q), 0, 0, 2, [0x8b5fc0, 0xffffff], 0, C.WHITE)
    for (const [x, z, k, s] of [[5.2, 0.8, 'palm', 1.15], [8.9, 0.8, 'palm', 1.15], [11.6, 0.6, 'bush', 1.3], [3, 0.6, 'snake', 1.2], [1.1, 4.7, 'bush', 1.25], [3.9, 0.55, 'flower', 0.9], [10.6, 0.6, 'flower', 1]] as const) plant(open(x, R, z), 0, 0, k, s, 0xf2557a, 0, s > 1.1 ? C.WHITE : C.CLAY)
    { const o = open(7.4, R, 2.1); o.tube(C.WOOD, 0, 0.68, 0, 0.45, 0.04); for (const k of [-0.2, 0.2]) o.tube(0xe8a020, k, 0.72, 0.14, 0.035, 0.12); o.soft(0, 0, 0.7, 0.72, 0.7); chair(open(7.4 - 1, R, 2.1, Q), C.WHITE, 0x3a7f92); chair(open(7.4 + 1, R, 2.1, -Q), C.WHITE, 0x3a7f92) }
    for (const x of [2.6, 3.9]) { const o = open(x, R, 3.05); o.b(C.WOOD, 0, 0.18, 0.15, 0.62, 0.06, 1.35); o.b(C.CREAM, 0, 0.24, 0.15, 0.56, 0.07, 1.3); o.put(unit, C.WOOD, 0, 0.44, -0.72, [0.62, 0.05, 0.66], [-0.75 + Math.PI, 0, 0]); o.put(unit, C.CREAM, 0, 0.48, -0.7, [0.56, 0.06, 0.62], [-0.75 + Math.PI, 0, 0]); for (const a of [-0.26, 0.26]) for (const z of [-0.45, 0.75]) o.b(C.DARK, a, 0, z, 0.05, 0.18, 0.05); o.soft(0, 0, 0.62, 0.4, 1.7) }
    for (const x of [2, 7, 12]) { open(x, R, 5).tube(C.GOLD, 0, 0, 0, 0.025, 2.4); bulbs([x, R + 2.85, 5], [x, R + 2.9, 0.1], 12, 0.5) } bulbs([2, R + 2.85, 5], [7, R + 2.85, 5], 14, 0.5); bulbs([7, R + 2.85, 5], [12, R + 2.85, 5], 14, 0.5)

    // Garden room, where the stairs come up
    sofa(spot(2, R, -3.9, Q), 1.8, 0x56724e, 0xf2c230); rug(spot(4.3, R, -3.9), 2, 2, 0x56724e, 0xe9dcc0); table(spot(4.5, R, -3.9), 0.6, 0.9, 0.42); plant(spot(4.5, R, -3.9), 0, 0, 'flower', 0.42, 0xffffff, 0.42, C.GOLD); picture(spot(2, R, -3.9, Q), 1.3, 0.8, [0xbfe3ea, 0x3d7a4f, 0xf5b921]); plant(spot(2.9, R, -1.3), 0, 0, 'palm', 1.35, 0, 0, C.WHITE); plant(spot(2.5, R, -7.3), 0, 0, 'bush', 1.2); plant(spot(11.2, R, -1.1), 0, 0, 'palm', 1.35); plant(spot(11.8, R, -4.2), 0, 0, 'snake', 1.2, 0, 0, C.WHITE); books(spot(12.22, R, -2.6, -Q), 1.1, 4, 1.7)
    return { fans: [[-10.2, 4.28, -0.2], [8.9, 4.28, 0.4], [-9.2, 9.02, 0.6], [9.2, 9.02, 0.6], [-1.6, 9.02, 0.6], [6.8, 12.3, -4.2]] as V3[] }
}
