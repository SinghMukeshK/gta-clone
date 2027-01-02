import * as THREE from 'three'
import type { Batch, Piece } from './mesh.ts'
import { WHITE } from './mesh.ts'
import { YARD } from './stable.ts'

/** The land beside the villa, in the measures of the villa: from its old wall to PM Shukla Marg, and back behind the villa. far: how far it goes on there, where the Garden House has its own garden. */
export const LAND = { north: -64, south: -23.8, east: -66, west: 27.5, far: 23.8 }
/** Its two gates: to Marine Drive, and to PM Shukla Marg. */
export const GATES = { sea: -29.5, lane: -25 }
/** The car court: places for the cars that the player buys. */
export const BAYS = Array.from({ length: 8 }, (_, i) => ({ x: -58.5 + i * 3.9, z: -58 }))

type Put = (to: Piece[], color: number, x: number, y: number, z: number, w: number, h: number, d: number, t?: number) => void
type Kit = {
    P: Piece[]; gold: Piece[]; lamps: Piece[]; box: Put; tube: (to: Piece[], color: number, x: number, y: number, z: number, r: number, h: number) => void; orb: (to: Piece[], color: number, x: number, y: number, z: number, r: number) => void
    block(color: number, x: number, y: number, z: number, w: number, h: number, d: number): void; solid(x: number, y: number, z: number, w: number, h: number, d: number, t?: number): void; round(x: number, y: number, z: number, r: number, h: number): void
    wall(x0: number, z0: number, x1: number, z1: number): void; post(x: number, z: number, w?: number, h?: number, r?: number): void; tree(x: number, z: number, s: number, i: number): void; floor: Batch
}

/** The garden with Chintu's cricket pitch, the drive between the two gates, and the car court. Gives back where the lamps shine. */
export function buildGrounds({ P, gold, lamps, box, tube, orb, block, solid, round, wall, post, tree, floor }: Kit) {
    const { north: N, south: S, east: E, west: W, far: F } = LAND, white = 0xf6f7fa, black = 0x1a1a24, wood = 0x7b5430, grey = 0x9ca5b0, A = GATES.sea, B = GATES.lane
    const cut = [E - 0.75, -35, -4, W + 0.75]; for (let i = 1; i < cut.length; i++) { const a = cut[i - 1], b = cut[i], x = (N + S - 1.5) / 2; box(P, 0x4f8a3c, x, -0.11, (a + b) / 2, S - N, 0.28, b - a); solid(x, -0.195, (a + b) / 2, S - N, 0.5, b - a) } // in pieces: on one huge box the physics is out
    for (const [a, b] of [[S - 0.75, 0], [0, F + 0.75]]) { const z = (E - 25) / 2; box(P, 0x4f8a3c, (a + b) / 2, -0.11, z, b - a, 0.28, -24.25 - E + 0.75); solid((a + b) / 2, -0.195, z, b - a, 0.5, -24.25 - E + 0.75) } // behind the villa
    const pave = (x0: number, z0: number, x1: number, z1: number) => floor.flat([[x0, z0, x1, z0, x1, z1, x0, z1].map((v) => v * 10)], 0.055, 2.6, WHITE)
    pave(A - 3, B + 3, A + 3, W + 0.75); pave(N - 0.75, B - 3, A + 3, B + 3); pave(N + 2.5, E + 2.5, A + 3, B - 3); pave(A + 3, 6.5, -10.2, 9.2) // the last one: the way over from the house

    // The wall, with a gate to each street
    wall(N, W, A - 4, W); wall(A + 4, W, S, W); wall(N, W, N, B + 4); wall(N, B - 4, N, E); wall(N, E, F, E); wall(F, E, F, YARD.z - YARD.half); wall(F, YARD.z + YARD.half, F, -24.2)
    for (const x of [-56.5, -48.5, -40.5]) post(x, W); for (const z of [16, 5, -6, -38, -52]) post(N, z); for (const x of [-54, -44, -34, S, -12, 0, 12]) post(x, E); for (const z of [-34, -44]) post(F, z); post(N, W); post(N, E); post(F, E)
    for (const s of [-1, 1]) { post(A + s * 3.9, W, 1.7, 3.9, 0.55); post(N, B + s * 3.9, 1.7, 3.9, 0.55) }
    const leaf = (x: number, z: number, along: 'x' | 'z') => { // the gates stand open, against the drive
        const put = (d: number, y: number, l: number, h: number, t: number) => along === 'z' ? box(gold, 0, x, y, z + d, t, h, l) : box(gold, 0, x + d, y, z, l, h, t); for (const [y, h] of [[0.3, 0.14], [1.3, 0.1], [2.2, 0.14]]) put(0, y, 2.7, h, 0.1); for (let i = 0; i < 8; i++) put(-1.35 + i * 0.386, 1.25, 0.08, 2, 0.08); along === 'z' ? solid(x, 1.25, z, 0.14, 2.1, 2.7) : solid(x, 1.25, z, 2.7, 2.1, 0.14)
    }
    for (const s of [-1, 1]) { leaf(A + s * 3.35, W - 2.2, 'z'); leaf(N + 2.2, B + s * 3.35, 'x') }

    // The car court: a roof over eight places, each with a number of its own colour
    const back = E + 3, front = BAYS[0].z + 3.9, x0 = BAYS[0].x - 2.3, x1 = BAYS[7].x + 2.3, mid = (x0 + x1) / 2, H = 3.5
    box(P, 0xc4cad0, mid, 0.056, (back + front) / 2, x1 - x0, 0.012, front - back); block(white, mid, H, (back + front) / 2, x1 - x0 + 0.6, 0.3, front - back + 0.8); box(gold, 0, mid, H + 0.02, front + 0.44, x1 - x0 + 0.7, 0.34, 0.08); box(P, black, mid, H - 0.02, front + 0.38, 11, 0.9, 0.12); block(white, mid, H / 2, back, x1 - x0, H, 0.3)
    for (let i = 0; i <= 8; i++) { const x = BAYS[0].x - 1.95 + i * 3.9; box(P, 0xf4f4f0, x, 0.068, BAYS[0].z, 0.1, 0.012, 6.6); if (i % 2 === 0) for (const z of [front, back + 0.5]) { tube(P, white, x, H / 2, z, 0.16, H); round(x, H / 2, z, 0.16, H); for (const [y, c] of [[0.35, 0xe9bd27], [0.65, black]]) tube(P, c, x, y, z, 0.175, 0.3) } }
    for (const { x } of BAYS) { box(P, 0xe9bd27, x, 0.13, back + 1.1, 2, 0.16, 0.2); box(lamps, 0, x, H - 0.18, BAYS[0].z, 1.4, 0.06, 0.22) }

    // The garden: a cricket pitch for Chintu, with a rope of white stones around it
    const cx = -48, cz = 3; box(P, 0xcdb27c, cx, 0.034, cz, 3.7, 0.02, 24.6); for (const s of [-1, 1]) {
        const z = cz + s * 10.9; for (const o of [-0.14, 0, 0.14]) tube(P, 0xe9d3a0, cx + o, 0.45, z, 0.028, 0.86); box(P, 0xe9d3a0, cx, 0.9, z, 0.36, 0.035, 0.05); for (const [o, w, d] of [[-1.5, 3.2, 0.07], [0, 3.2, 0.07]]) box(P, 0xffffff, cx, 0.048, z - s * (o + 1.5), w, 0.01, d); for (const a of [-1.6, 1.6]) box(P, 0xffffff, cx + a, 0.048, z - s * 0.75, 0.07, 0.01, 1.6)
    }
    for (let i = 0; i < 44; i++) { const a = i / 44 * Math.PI * 2; box(P, 0xffffff, cx + Math.cos(a) * 11.6, 0.09, cz + Math.sin(a) * 18, 0.5, 0.12, 0.2, -Math.atan2(Math.cos(a) * 18, -Math.sin(a) * 11.6)) }
    for (const [x, z, s] of [[-61, 24.4, 1.5], [-53, 24.8, 1.3], [-43, 24.9, 1.4], [-36.5, 24.2, 1.2], [-61.4, 10, 1.3], [-61.4, -3, 1.45], [-60.6, -16.8, 1.7], [-25.9, 1, 0.9], [-25.9, 19, 0.95]]) tree(x, z, s, Math.round(Math.abs(x + z)))
    { // swings
        const x = -43, z = -17.6; for (const s of [-2.3, 2.3]) for (const t of [-0.9, 0.9]) { P.push({ geo: new THREE.BoxGeometry(0.12, 3, 0.12), color: 0xc8321f, at: [x + s, 1.42, z + t / 1.35], turn: [-Math.sign(t) * 0.42, 0, 0] }) } box(P, 0xc8321f, x, 2.78, z, 4.9, 0.14, 0.14); for (const s of [-1.1, 1.1]) { for (const o of [-0.3, 0.3]) box(P, grey, x + s + o, 1.7, z, 0.03, 2.1, 0.03); box(P, 0xe9bd27, x + s, 0.64, z, 0.75, 0.07, 0.34) } for (const s of [-2.3, 2.3]) solid(x + s, 1.4, z, 0.2, 2.8, 1.8)
    }
    // flower beds along the drive, with ways through, and lamps between them
    const petals = [0xe0457b, 0xf2c312, 0xf4f4f0, 0xd9482b, 0x9b59b6]; for (const [a, b] of [[-16, -8], [-4, 4], [10, 23.5]]) { const z = (a + b) / 2; box(P, 0x2f6b2c, A - 4, 0.22, z, 1.1, 0.44, b - a); solid(A - 4, 0.22, z, 1.1, 0.44, b - a); for (let i = 0; i < (b - a) * 3; i++) box(P, petals[i * 7 % 5], A - 4.4 + (i * 37 % 9) * 0.1, 0.47, a + 0.2 + i / 3, 0.2, 0.14, 0.2, i) }
    for (const [x, z, t] of [[-35.6, 7, 1.57], [-35.6, -6, 1.57]]) { box(P, wood, x, 0.5, z, 1.8, 0.12, 0.55, t); for (const s of [-0.72, 0.72]) box(P, wood, x, 0.25, z + s, 0.45, 0.5, 0.12); solid(x, 0.28, z, 1.8, 0.56, 0.55, t) }
    const light = [[A - 4.3, -17.6], [A - 4, -6], [A - 4, 7], [A + 3.6, 16], [A + 3.6, -14], [-48, B + 3.6], [-58, B + 3.6], [-60.5, -33]]
    for (const [x, z] of light) { tube(P, grey, x, 1.6, z, 0.1, 3.2); orb(lamps, 0, x, 3.3, z, 0.3); round(x, 1.6, z, 0.14, 3.2) }
    return light
}
