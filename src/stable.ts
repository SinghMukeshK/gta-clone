import * as THREE from 'three'
import type { Piece } from './mesh.ts'
import { WHITE, type Batch } from './mesh.ts'
import { paint } from './props.ts'
import type { Kind } from './vehicle.ts'

/** The garage behind the Garden House: four fast cars, a scooter and Chintu's cycle, and a gate of its own to the side street. In the measures of the villa. */
export const STABLE = { x0: 4.9, x1: 13.4, z0: -63.9, z1: -46.1, high: 3.9 }
/** Its gate in the southern wall: the middle, and half its width. */
export const YARD = { z: -56, half: 5.2 }
/** Who stands where, looking at the gate. */
export const STALLS: { kind: Kind; colour: number; x: number; z: number }[] = [{ kind: 'coupe', colour: 0xc8141c, x: 9.3, z: -61.9 }, { kind: 'wedge', colour: 0x0d4a2a, x: 9.3, z: -58.4 }, { kind: 'stallion', colour: 0xe0100c, x: 9.3, z: -54.9 }, { kind: 'hyper', colour: 0x6fc3ee, x: 9.3, z: -51.4 }, { kind: 'scooter', colour: 0x58b9a6, x: 9.6, z: -48.9 }, { kind: 'cycle', colour: 0xff8a1f, x: 9.9, z: -47.3 }]
export const inStable = (x: number, y: number, z: number) => x > STABLE.x0 && x < STABLE.x1 && z > STABLE.z0 && z < STABLE.z1 && y < STABLE.high - 0.3

type Put = (to: Piece[], color: number, x: number, y: number, z: number, w: number, h: number, d: number, t?: number) => void
type Kit = { P: Piece[]; gold: Piece[]; lamps: Piece[]; inside: Piece[]; floor: Batch; box: Put; tube: (to: Piece[], color: number, x: number, y: number, z: number, r: number, h: number) => void; block(color: number, x: number, y: number, z: number, w: number, h: number, d: number): void; solid(x: number, y: number, z: number, w: number, h: number, d: number, t?: number): void; round(x: number, y: number, z: number, r: number, h: number): void; tiles(y: number, x0: number, x1: number, z0: number, z1: number, a: number, b: number, size: number): void }
export function buildStable({ P, gold, lamps, inside, floor, box, tube, block, solid, round, tiles }: Kit) {
    const { x0: A, x1: B, z0: N, z1: S, high: H } = STABLE, ochre = 0xf0c06a, white = 0xfbf7ee, cream = 0xf8efdc, clay = 0xb8532f, dark = 0x22262b, mid = (N + S) / 2, deep = B - A, long = S - N, DOOR = -47.6
    // walls, with a small door to the garden at the back of the two-wheelers; the front is open
    const back = (z0: number, z1: number, y0 = 0, y1 = H) => { const z = (z0 + z1) / 2, y = (y0 + y1) / 2; block(ochre, A + 0.15, y, z, 0.3, y1 - y0, z1 - z0); box(inside, cream, A + 0.33, y, z, 0.06, y1 - y0, z1 - z0) }; back(N, DOOR - 0.8); back(DOOR + 0.8, S); back(DOOR - 0.8, DOOR + 0.8, 2.7)
    for (const [z, k] of [[N + 0.15, 1], [S - 0.15, -1]]) { block(ochre, (A + B) / 2, H / 2, z, deep, H, 0.3); box(inside, cream, (A + B) / 2, H / 2, z + k * 0.18, deep - 0.3, H, 0.06) }
    block(white, (A + B) / 2 + 0.3, H + 0.15, mid, deep + 1.2, 0.3, long + 0.7); box(inside, 0xfaf5ea, (A + B) / 2, H - 0.03, mid, deep - 0.3, 0.06, long - 0.5); box(P, clay, (A + B) / 2 + 0.3, H + 0.38, mid, deep + 1.5, 0.16, long + 1); box(P, white, B + 0.1, H - 0.35, mid, 0.3, 0.7, long); box(gold, 0, B + 0.27, H - 0.68, mid, 0.06, 0.07, long)
    for (const z of [N + 0.3, -60.15, -56.65, -53.15, -49.7, S - 0.3]) { block(white, B - 0.1, H / 2, z, 0.34, H, 0.34); for (const [y, c] of [[0.3, 0xe9bd27], [0.6, dark]]) box(P, c, B - 0.1, y, z, 0.37, 0.3, 0.37) }
    tiles(0.06, A + 0.3, B - 0.3, N + 0.3, S - 0.3, 0xf2f3f4, 0x2b2f35, 1.1); solid((A + B) / 2, 0.005, mid, deep, 0.11, long)
    floor.flat([[B - 0.3, N, 24.6, N, 24.6, S + 0.6, B - 0.3, S + 0.6].map((v) => v * 10)], 0.055, 2.6, WHITE); floor.flat([[24.4, YARD.z - YARD.half, 28.4, YARD.z - YARD.half, 28.4, YARD.z + YARD.half, 24.4, YARD.z + YARD.half].map((v) => v * 10)], 0.02, 2.6, WHITE); floor.flat([[2, DOOR - 0.9, A, DOOR - 0.9, A, DOOR + 0.9, 2, DOOR + 0.9].map((v) => v * 10)], 0.05, 2.6, WHITE)
    for (const { kind, colour, x, z } of STALLS) {
        const slim = kind === 'scooter' || kind === 'cycle'; box(lamps, 0, x, H - 0.1, z, slim ? 1.6 : 3.4, 0.06, 0.16); if (slim) { if (kind === 'scooter') box(inside, colour, A + 0.4, 2.2, z, 0.05, 1.5, 1) ; continue }
        box(inside, colour, A + 0.4, 2.1, z, 0.05, 1.5, 2.6); box(inside, 0xffffff, A + 0.43, 2.1, z, 0.03, 0.12, 2.6); box(P, 0xe9bd27, A + 1.1, 0.14, z, 0.2, 0.16, 2); for (const s of [-1, 1]) box(P, 0xe9bd27, x + 0.3, 0.07, z + s * 1.55, 6.4, 0.012, 0.09)
    }
    // tyres, a red tool chest, a pump for the cycle
    for (let i = 0; i < 3; i++) tube(P, 0x17181a, A + 1, 0.2 + i * 0.27, N + 1, 0.42, 0.25); round(A + 1, 0.45, N + 1, 0.42, 0.9); tube(P, 0x19a0a8, A + 0.8, 0.4, S - 0.9, 0.05, 0.7); box(P, dark, A + 0.8, 0.78, S - 0.9, 0.08, 0.05, 0.36)
    // the gate to the side street
    for (const s of [-1, 1]) { const z = YARD.z + s * (YARD.half + 0.5); block(white, 23.8, 1.9, z, 1, 3.8, 1); box(gold, 0, 23.8, 3.85, z, 1.16, 0.14, 1.16); box(P, ochre, 23.8, 0.3, z, 1.14, 0.6, 1.14) }
    if (typeof document === 'undefined') return [] // the words over the front, and Chintu's own
    const board = (text: string, ink: string, ground: string | null, w: number, h: number, size: number) => { const px = Math.min(1024, Math.round(w * 110)), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.7, map: paint(px, Math.round(px * h / w), (c) => { const t = px * h / w; if (ground) { c.fillStyle = ground; c.fillRect(0, 0, px, t) } c.fillStyle = ink; c.font = `800 ${t * size}px "Barlow Condensed", system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, px / 2, t * 0.54, px * 0.94) }) })); m.rotation.y = Math.PI / 2; return m }
    const name = board('GARDEN HOUSE GARAGE', '#8a3f22', null, 9, 0.6, 0.95); name.position.set(B + 0.27, H - 0.34, mid); const his = board('CHINTU’S! DO NOT TOUCH', '#ffffff', '#19a0a8', 1.5, 0.5, 0.42); his.position.set(A + 0.45, 3.2, DOOR); return [name, his]
}
