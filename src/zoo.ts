import * as THREE from 'three'
import type { RAPIER } from './physics.ts'
import type { CityData } from './city.ts'
import type { Noise } from './sound.ts'
import { Animal, type Beast, type Pen } from './animals.ts'
import { join, painted } from './mesh.ts'
import { paint } from './props.ts'
import { Kit, outline, place, poster, within, type Spot } from './kit.ts'

/** The zoo in the middle of Cross Maidan. +z looks out of the gate, to the east; +x is north. In metres. */
export const ZOO = 'Mumbai Zoo', SPOT: Spot = { x: 103, z: -215, yaw: Math.PI / 2 }
const KERB = 0.14, WIDE = 95, BACK = -46, FRONT = 46, GATE = 4, WAYS = { back: -14, in0: -4, in1: 8, front: 18 } // the enclosures at the back end at WAYS.back, those in front begin at WAYS.front, the islands lie between
type V3 = [number, number, number]
type Cell = { name: string; x0: number; z0: number; x1: number; z1: number; ground: number; beasts: [Beast, number, number?][]; low?: number; fence: 'glass' | 'wood'; not?: [number, number, number][]; /** where one stands to feed them: x, and the way one looks: 1 along +z */ feed: number; look: 1 | -1; food: string; colour: number; fact: string; noise: Noise; pitch?: number }
const B = { z0: BACK + 1, z1: WAYS.back }, F = { z0: WAYS.front, z1: FRONT - 1 }, I = { z0: WAYS.in0, z1: WAYS.in1 }
export const CELLS: Cell[] = [
    { name: 'Elephants', x0: -94, x1: -59, ...B, ground: 0xc9a36b, beasts: [['elephant', 2], ['calf', 1, 0.52]], fence: 'wood', not: [[-87, -38, 5.2], [-64, -40, 2.4]], feed: -76, look: -1, food: 'sugar cane', colour: 0x8fbf4a, fact: 'An elephant eats 150 kilos of food in a day', noise: 'trumpet' },
    { name: 'Lions', x0: -57, x1: -29, ...B, ground: 0xc4ad62, beasts: [['lion', 1, 1.25], ['lioness', 2, 1.2]], fence: 'glass', not: [[-43, -37, 5], [-33, -41, 2]], feed: -43, look: -1, food: 'meat', colour: 0xb5382e, fact: 'You can hear a lion roar from 8 kilometres away', noise: 'roar' },
    { name: 'Giraffes and zebras', x0: -27, x1: 27, ...B, ground: 0xb9b65c, beasts: [['giraffe', 2], ['giraffe', 1, 0.66], ['zebra', 4, 1.1]], fence: 'wood', not: [[-20, -38, 3], [21, -36, 3], [2, -41, 3]], feed: 0, look: -1, food: 'leaves', colour: 0x5c9a3a, fact: 'No two zebras have the same stripes', noise: 'chew' },
    { name: 'Tigers', x0: 29, x1: 57, ...B, ground: 0x7f9a4c, beasts: [['tiger', 2, 1.25]], fence: 'glass', not: [[50, -39, 4.6], [36, -40, 4.2]], feed: 43, look: -1, food: 'meat', colour: 0xb5382e, fact: 'The tiger is the national animal of India', noise: 'roar', pitch: 1.2 },
    { name: 'Rhinos', x0: 59, x1: 94, ...B, ground: 0xa98f63, beasts: [['rhino', 2], ['rhino', 1, 0.55]], fence: 'wood', not: [[87, -38, 5], [65, -41, 2.4]], feed: 76, look: -1, food: 'grass', colour: 0x6da53e, fact: 'The Indian rhino has one horn, and it lives in Assam', noise: 'snort' },
    { name: 'Bears', x0: -94, x1: -68, ...F, ground: 0x8f9a58, beasts: [['bear', 2, 1.25]], fence: 'glass', not: [[-88, 39, 4.4], [-73, 40, 2.6]], feed: -81, look: 1, food: 'honey', colour: 0xe0a021, fact: 'The sloth bear was Baloo in the Jungle Book', noise: 'roar', pitch: 0.8 },
    { name: 'Spotted deer', x0: -66, x1: -40, ...F, ground: 0x86a552, beasts: [['deer', 4, 1.25], ['stag', 2, 1.35]], fence: 'wood', not: [[-60, 40, 2.6], [-45, 41, 2.4]], feed: -53, look: 1, food: 'grass', colour: 0x6da53e, fact: 'The chital keeps its white spots all its life', noise: 'chew' },
    { name: 'Crocodiles', x0: -38, x1: -12, ...F, ground: 0x4f7f78, beasts: [['crocodile', 3]], low: 0.1, fence: 'glass', not: [[-33, 41, 3]], feed: -25, look: 1, food: 'fish', colour: 0x9fb0bd, fact: 'Crocodiles have lived on Earth since the dinosaurs', noise: 'splash' },
    { name: 'Hippos', x0: 12, x1: 38, ...F, ground: 0x4a8296, beasts: [['hippo', 2, 1.1], ['hippo', 1, 0.6]], low: 0.42, fence: 'glass', not: [[32, 41, 3]], feed: 25, look: 1, food: 'melons', colour: 0x3f8f3a, fact: 'A hippo can hold its breath for five minutes', noise: 'snort', pitch: 0.7 },
    { name: 'Camels', x0: 68, x1: 94, ...F, ground: 0xd9bb7e, beasts: [['camel', 2]], fence: 'wood', not: [[88, 40, 2.6]], feed: 81, look: 1, food: 'hay', colour: 0xd9bb5a, fact: 'A thirsty camel drinks 100 litres in ten minutes', noise: 'snort', pitch: 1.3 },
    { name: 'Monkeys', x0: -62, x1: -36, ...I, ground: 0xb9a070, beasts: [['monkey', 7, 1.15]], fence: 'glass', not: [[-55, 2, 1.6], [-43, 2, 1.6]], feed: -49, look: -1, food: 'bananas', colour: 0xf2cf2a, fact: 'The bonnet monkey has a parting in its hair', noise: 'chatter' },
    { name: 'Flamingos', x0: -32, x1: -6, ...I, ground: 0x5fa9bd, beasts: [['flamingo', 11, 1.15]], low: 0.1, fence: 'wood', not: [[-19, 2, 2]], feed: -19, look: -1, food: 'shrimps', colour: 0xf58f7a, fact: 'Every winter thousands of flamingos come to Mumbai', noise: 'squawk', pitch: 0.7 },
    { name: 'Penguins', x0: 6, x1: 32, ...I, ground: 0xeaf3f7, beasts: [['penguin', 10, 1.2]], fence: 'glass', not: [[19, 3.5, 4]], feed: 12, look: -1, food: 'fish', colour: 0x9fb0bd, fact: 'The zoo in Byculla has penguins too', noise: 'squawk', pitch: 0.5 },
    { name: 'Parrots', x0: 36, x1: 62, ...I, ground: 0x86a552, beasts: [], fence: 'wood', feed: 49, look: -1, food: 'green chillies', colour: 0x35a33a, fact: 'Parrots do not feel how hot a chilli is', noise: 'squawk', pitch: 1.4 },
]
/** Where the picture of a board is on the sheet. */
const part = (i: number) => [(i % 2) / 2, Math.floor(i / 2) / 8, (i % 2) / 2 + 0.5, Math.floor(i / 2) / 8 + 0.125]
const local = (x: number, z: number) => within(SPOT, { x, z })
export const inZoo = (p: { x: number; z: number }) => { const q = local(p.x, p.z); return Math.abs(q.x) < WIDE && q.z > BACK && q.z < FRONT + 1 }
/** In with the animals, where nobody may stand. */
export const caged = (x: number, z: number) => { const q = local(x, z); return CELLS.some((c) => q.x > c.x0 - 0.6 && q.x < c.x1 + 0.6 && q.z > c.z0 - 0.6 && q.z < c.z1 + 0.6) }
export const zooAt = (x: number, y: number, z: number) => { const p = place(SPOT, x, z); return new THREE.Vector3(p.x, KERB + y, p.z) }

/** No trees of the park inside; the zoo is on the map, and the name of the park moves to what is left of it. Doing it twice changes nothing. */
export function clearZoo(data: CityData) {
    if (data.zoo) return; for (const t of data.tiles) t.things = t.things.filter(([x, z]) => { const p = local(x / 10, z / 10); return !(Math.abs(p.x) < WIDE + 2 && p.z > BACK - 2 && p.z < FRONT + 3 || Math.abs(p.x) < 8 && p.z > 0 && p.z < FRONT + 24) })
    data.zoo = { land: outline(SPOT, [[-WIDE, BACK], [WIDE, BACK], [WIDE, FRONT], [-WIDE, FRONT]]), cells: CELLS.map((c) => outline(SPOT, [[c.x0, c.z0], [c.x1, c.z0], [c.x1, c.z1], [c.x0, c.z1]])) }; const [x, z] = outline(SPOT, [[0, FRONT - 8]]); data.places.push({ name: ZOO, x, z }); const old = data.places.find((p) => p.name === 'Cross Maidan'); if (old) old.z = -3220
}

export function buildZoo(scene: THREE.Object3D, world: RAPIER.World) {
    const kit = new Kit(scene, world, SPOT, KERB, ['body', 'glass', 'lamps']), signs: THREE.BufferGeometry[] = [], wood = 0x8a5f38, pale = 0xb98a58, rock = [0x9a8f80, 0x857b6e, 0xaea393], put = (geo: THREE.BufferGeometry, color: number, at: V3, turn: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) => kit.list.body.push({ geo, color, at, turn, scale })
    const floor = (x0: number, z0: number, x1: number, z1: number, c: number, y: number) => kit.box('body', c, (x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, 0.03, z1 - z0); let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
    // the ways: a wide one in, two along the zoo, and across at both ends and in the middle
    const sand = 0xdcc79c; floor(-94.5, WAYS.back, 94.5, WAYS.front, sand, 0.022); floor(-10.5, WAYS.front, 10.5, FRONT, sand, 0.022); floor(-5, FRONT, 5, FRONT + 20, sand, 0.024); for (let x = -92; x < 94; x += 4) for (const z of [-9, 13]) kit.box('body', 0xcdb585, x, 0.032, z, 2.4, 0.02, 2.4, Math.PI / 4)
    const rocks = (x: number, z: number, r: number, h = 1) => { for (let i = 0; i < 7; i++) { const a = i * 0.9, d = i ? r * 0.55 : 0, s = r * (i ? 0.45 + rnd() * 0.2 : 0.62); put(new THREE.IcosahedronGeometry(s, 1), rock[i % 3], [x + Math.cos(a) * d, s * 0.35 * h, z + Math.sin(a) * d], [rnd(), rnd() * 6, 0], [1, h * 0.85, 1]) } }
    const tree = (x: number, z: number, h: number, palm = false) => { put(new THREE.CylinderGeometry(0.14, 0.26, h, 8), 0x7a5a3a, [x, h / 2, z]); if (palm) { for (let i = 0; i < 9; i++) { const a = i * 0.7; put(new THREE.BoxGeometry(0.42, 0.04, 2.3).translate(0, 0, 1.15).rotateX(0.35).rotateY(a), i % 2 ? 0x5d8f36 : 0x6fa03e, [x, h, z]) } } else for (const [a, b, c, r] of [[0, 0, 0, 1.7], [1.1, -0.5, 0.4, 1.2], [-1, -0.4, 0.6, 1.25], [0.2, -0.5, -1.1, 1.2]]) put(new THREE.IcosahedronGeometry(r * h / 4.4, 1), [0x5c8a38, 0x6b9a40][a > 0 ? 1 : 0], [x + a * h / 4.4, h + b, z + c * h / 4.4], [0, a, 0], [1, 0.8, 1]) }
    const pond = (x: number, z: number, r: number, c = 0x4f9fbe) => { put(new THREE.CylinderGeometry(r + 0.35, r + 0.35, 0.05, 28), 0xbfb39a, [x, 0.035, z]); put(new THREE.CylinderGeometry(r, r, 0.05, 28), c, [x, 0.05, z]) }

    // fences. high: how far up nobody gets over them
    const line = (x0: number, z0: number, x1: number, z1: number, kind: 'glass' | 'wood' | 'wall') => {
        const long = Math.hypot(x1 - x0, z1 - z0), t = Math.atan2(-(z1 - z0), x1 - x0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, n = Math.max(1, Math.round(long / 2.6)); kit.solid(mx, 0.55, mz, long, 1.1, 0.24, t); kit.veil(mx, 2.6, mz, long, 5.2, 0.24, t)
        if (kind === 'wall') { const k = Math.round(long / 0.34); for (let i = 0; i < k; i++) { const p = (i + 0.5) / k, h = 2.1 + rnd() * 0.35; kit.box('body', [0xa97b4b, 0xb98a58, 0x9a6d40][i % 3], x0 + (x1 - x0) * p, h / 2, z0 + (z1 - z0) * p, 0.3, h, 0.13, t) } for (const y of [0.6, 1.6]) kit.box('body', wood, mx, y, mz, long, 0.1, 0.2, t); return }
        for (let i = 0; i <= n; i++) kit.box('body', wood, x0 + (x1 - x0) * i / n, 0.68, z0 + (z1 - z0) * i / n, 0.16, 1.36, 0.16, t); kit.box('body', pale, mx, 1.38, mz, long + 0.1, 0.09, 0.24, t); if (kind === 'glass') { kit.box('body', 0x9a8f80, mx, 0.22, mz, long, 0.44, 0.2, t); kit.box('glass', 0xffffff, mx, 0.88, mz, long, 0.9, 0.05, t) } else for (const y of [0.35, 0.68, 1.02]) kit.box('body', pale, mx, y, mz, long, 0.1, 0.07, t)
    }
    line(-WIDE, BACK, WIDE, BACK, 'wall'); line(-WIDE, BACK, -WIDE, FRONT, 'wall'); line(WIDE, BACK, WIDE, FRONT, 'wall'); for (const s of [-1, 1]) line(s * GATE, FRONT, s * WIDE, FRONT, 'wall')

    // every enclosure: its ground, its fence, a board, and who lives there
    const pens = CELLS.map((c, n) => {
        floor(c.x0, c.z0, c.x1, c.z1, c.ground, 0.03); const island = c.z0 === I.z0, e = 0.15, side = island ? c.fence : 'wall'; line(c.x0 + e, c.z0 + e, c.x1 - e, c.z0 + e, island || c.look > 0 ? c.fence : 'wall'); line(c.x0 + e, c.z1 - e, c.x1 - e, c.z1 - e, island || c.look < 0 ? c.fence : 'wall'); line(c.x0 + e, c.z0, c.x0 + e, c.z1, side); line(c.x1 - e, c.z0, c.x1 - e, c.z1, side)
        const edge = c.look < 0 ? c.z1 : c.z0, out = edge - c.look * 1.3, pen: Pen = { x0: c.x0 + 0.7, x1: c.x1 - 0.7, z0: c.z0 + 0.7, z1: c.z1 - 0.7, not: c.not || [] }, all: Animal[] = []
        for (const [kind, many, size] of c.beasts) for (let i = 0; i < many; i++) { let at = new THREE.Vector3(), ok = false; for (let k = 0; k < 400 && !ok; k++) { at = new THREE.Vector3(pen.x0 + 2 + rnd() * (pen.x1 - pen.x0 - 4), 0.045, pen.z0 + 2 + rnd() * (pen.z1 - pen.z0 - 4)); ok = pen.not.every(([x, z, r]) => Math.hypot(x - at.x, z - at.z) > r + 1.4) && all.every((a) => a.at.distanceTo(at) > ((c.x1 - c.x0) / 9 + 0.4) * (k < 60 ? 1 : 0.4)) } all.push(new Animal(kit.root, kind, at, pen, size ?? 1, c.low ?? 0)) }
        { const x = c.feed + 2.6; kit.box('body', 0x2f6b46, x, 1.75, out + c.look * 1.05, 2.6, 0.95, 0.08); kit.box('body', wood, x, 2.27, out + c.look * 1.05, 2.8, 0.1, 0.16); signs.push(poster(x, 1.75, out + c.look * 1.0 , 2.5, 0.85, part(n), c.look > 0)); for (const s of [-1.2, 1.2]) kit.box('body', wood, x + s, 1.1, out + c.look * 1.05, 0.1, 2.2, 0.1) }
        { const x = c.feed - 1.2; kit.tube('body', c.colour, x, 0.95, out + c.look * 0.75, 0.26, 0.5); kit.tube('body', wood, x, 0.35, out + c.look * 0.75, 0.07, 0.7) } // the bucket with the food
        const lunch = new THREE.Mesh(join(Array.from({ length: 6 }, (_, i) => ({ geo: new THREE.IcosahedronGeometry(0.11, 1), color: c.colour, at: [Math.cos(i * 1.1) * 0.2, 0.1, Math.sin(i * 1.1) * 0.2] as V3, scale: [1, 0.7, 1.3] as V3 }))), painted); lunch.visible = false; lunch.position.set(c.feed, 0.05, edge + c.look * 1.1); kit.root.add(lunch); return { c, all, lunch, out, edge, left: 0 }
    })
    const pen = (n: string) => pens.find((p) => p.c.name === n)!
    // what stands in them
    pond(-87, -38, 4.6); rocks(-64, -40, 1.7); tree(-61.5, -18.5, 4.6); rocks(-43, -37, 4.2, 1.5); tree(-33, -41, 4.8); tree(-20, -38, 6.4); tree(21, -36, 6.8); pond(2, -41, 2.5); pond(50, -39, 4); rocks(36, -40, 3.6, 1.2); for (const x of [31.5, 41, 54.5]) tree(x, -43.5, 5, true); pond(87, -38, 4.4, 0x8a7a55); rocks(65, -41, 1.7)
    rocks(-88, 39, 3.8, 1.4); tree(-73, 40, 4.6); tree(-60, 40, 4.4); tree(-45, 41, 4); rocks(-33, 41, 2.6); tree(-14, 43, 4, true); rocks(32, 41, 2.6); tree(14, 43, 4.4, true); tree(88, 40, 4.6, true); for (let i = 0; i < 9; i++) put(new THREE.CylinderGeometry(0.4, 0.4, 0.03, 12), 0x4f8f45, [-37 + rnd() * 23, 0.055, 20 + rnd() * 22])
    { const hut = (x: number, z: number) => { for (const a of [-2, 2]) for (const b of [-1.6, 1.6]) kit.tube('body', wood, x + a, 1.5, z + b, 0.12, 3); put(new THREE.ConeGeometry(3.7, 1.7, 4).rotateY(Math.PI / 4), 0xc2a05a, [x, 3.8, z], [0, 0, 0], [1, 1, 0.8]) }; hut(-77, -40); hut(76, -40) }
    { // the monkeys' climbing trees, with some of them up there
        const p = pen('Monkeys').all; for (const x of [-55, -43]) { kit.tube('body', wood, x, 2, 2, 0.16, 4); for (const [y, r] of [[1.7, 1.3], [3, 1], [4, 0.75]]) put(new THREE.CylinderGeometry(r, r, 0.1, 14), pale, [x, y, 2]); for (const [y, r, a] of [[1.76, 1, 0.5], [3.06, 0.7, 3.5], [4.06, 0.3, 2]]) { const m = new Animal(kit.root, 'monkey', new THREE.Vector3(x + Math.cos(a) * r, y, 2 + Math.sin(a) * r), null, 1.1); m.yaw = -a + 1.57; p.push(m) } } for (const y of [2.6, 3.6]) put(new THREE.CylinderGeometry(0.03, 0.03, 12, 6), 0xd9c28a, [-49, y, 2], [0, 0, Math.PI / 2]); for (const x of [-52, -46]) { put(new THREE.TorusGeometry(0.42, 0.11, 8, 18), 0x22262b, [x, 1.75, 2]); kit.tube('body', 0xd9c28a, x, 2.9, 2, 0.02, 1.5) }
    }
    rocks(-19, 2, 1.7, 0.7); pond(19, 3.5, 3.7, 0x3f9fd0); for (const [x, z, s] of [[8.5, -2, 1.2], [29.5, 5.5, 1.6], [29, -2, 1]]) put(new THREE.IcosahedronGeometry(s, 1), 0xf7fcff, [x, s * 0.25, z], [0.4, x, 0], [1, 0.7, 1])
    { // the cage of the parrots
        const p = pen('Parrots').all, x0 = 36.3, x1 = 61.7, z0 = -3.7, z1 = 7.7, H = 5.2, mid = (z0 + z1) / 2; for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 24) { for (const z of [z0, z1]) kit.tube('body', 0x3f5b46, x, H / 2, z, 0.022, H); for (const s of [-1, 1]) put(new THREE.CylinderGeometry(0.022, 0.022, Math.hypot(5.7, 2), 5), 0x3f5b46, [x, H + 1, mid + s * 2.85], [s * Math.atan2(5.7, -2), 0, 0]) } for (let z = z0; z < z1; z += 0.95) for (const x of [x0, x1]) kit.tube('body', 0x3f5b46, x, H / 2, z, 0.022, H); for (const y of [2.6, H]) { for (const z of [z0, z1]) kit.box('body', 0x3f5b46, 49, y, z, x1 - x0, 0.09, 0.09); for (const x of [x0, x1]) kit.box('body', 0x3f5b46, x, y, mid, 0.09, 0.09, z1 - z0) } kit.box('body', 0x3f5b46, 49, H + 2, mid, x1 - x0, 0.1, 0.1)
        for (const [i, x] of [40, 49, 58].entries()) { kit.tube('body', wood, x, 1.6, mid + (i - 1), 0.11, 3.2); for (const [y, t] of [[2, 0.5], [2.7, 2], [3.2, 1.1]]) { put(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 6).rotateZ(Math.PI / 2).rotateY(t), pale, [x, y, mid + (i - 1)]); for (const d of [-1.1, -0.5, 0.7, 1.2]) { const m = new Animal(kit.root, 'parrot', new THREE.Vector3(x + Math.cos(t) * d, y + 0.02, mid + (i - 1) - Math.sin(t) * d), null, 1.5); m.yaw = t + (rnd() < 0.5 ? 0 : Math.PI); p.push(m) } } }
    }
    // the garden next to the gate: a kiosk, tables, and peacocks that nobody locks up
    const free: Animal[] = []; { floor(40, WAYS.front, 66, FRONT - 1, 0x86a552, 0.028); const at: Pen = { x0: 41, x1: 65, z0: 19.5, z1: 32, not: [] }; for (const x of [45, 53, 61]) { const a = new Animal(kit.root, 'peacock', new THREE.Vector3(x, 0.045, 25 + rnd() * 4), at, 1.25); free.push(a) }
        const x = 53, z = 41; kit.block('body', 0xf7f4ea, x, 0.55, z - 1.2, 7, 1.1, 0.7); kit.block('body', 0x2f6b46, x, 1.5, z + 1.6, 7, 3, 0.2); for (const s of [-3.4, 3.4]) { kit.box('body', 0xf7f4ea, x + s, 1.5, z - 1.4, 0.14, 3, 0.14); kit.box('body', 0x2f6b46, x + s, 1.5, z + 0.2, 0.1, 3, 2.8) } for (let i = 0; i < 12; i++) put(new THREE.BoxGeometry(0.64, 0.08, 4.4).rotateX(-0.14), i % 2 ? 0xf7f4ea : 0x2fae5a, [x - 3.52 + i * 0.64, 3.2, z - 0.2]); kit.box('body', 0x2f6b46, x, 3.75, z - 1.9, 7, 0.9, 0.1); signs.push(poster(x, 3.75, z - 1.97, 6.8, 0.84, part(14), true))
        for (const a of [44, 62]) { kit.tube('body', 0xf7f4ea, a, 1.25, 38, 0.05, 2.5); kit.round(a, 1.2, 38, 0.5, 2.4, true); put(new THREE.CylinderGeometry(0.65, 0.65, 0.06, 18), 0xf7f4ea, [a, 0.76, 38]); for (let i = 0; i < 8; i++) put(new THREE.ConeGeometry(1.7, 0.6, 2, 1, true, i * Math.PI / 4, Math.PI / 4), i % 2 ? 0xf7f4ea : 0x2fae5a, [a, 2.5, 38]); for (let i = 0; i < 3; i++) put(new THREE.CylinderGeometry(0.2, 0.17, 0.45, 10), 0xe87722, [a + Math.cos(i * 2.1) * 1.1, 0.23, 38 + Math.sin(i * 2.1) * 1.1]) } for (const a of [41.5, 64.5]) tree(a, 43, 4.6) }
    // benches, lamps, and trees along the ways
    for (const x of [-72, -34, 34, 72]) for (const z of [-5.2, 9.2]) if (Math.abs(x) !== 34) { kit.block('body', pale, x, 0.45, z, 2, 0.08, 0.5); for (const s of [-0.8, 0.8]) kit.box('body', wood, x + s, 0.21, z, 0.1, 0.42, 0.45) }
    for (const x of [-90, -65, -34, -3.5, 3.5, 34, 65, 90]) { kit.tube('body', 0x2f4a3a, x, 2, 2, 0.06, 4); kit.orb('lamps', 0xffffff, x, 4.15, 2, 0.24); kit.round(x, 2, 2, 0.1, 4, true) } for (const x of [-77, -69, 69, 77]) { tree(x, 2, 4.4); kit.round(x, 1.8, 2, 0.24, 3.6, true) } for (const s of [-1, 1]) for (const z of [24, 34]) { tree(s * 9.4, z, 4.2, true); kit.round(s * 9.4, 2, z, 0.25, 4, true) }

    // the gate: two rocky pillars with leaves, and the name between them
    for (const s of [-1, 1]) { const x = s * (GATE + 1); kit.solid(x, 2.8, FRONT, 1.9, 5.6, 1.9); for (let i = 0; i < 9; i++) put(new THREE.IcosahedronGeometry(1.12 - i * 0.045, 1), rock[i % 3], [x + (rnd() - 0.5) * 0.3, 0.4 + i * 0.62, FRONT + (rnd() - 0.5) * 0.3], [rnd() * 3, rnd() * 6, 0], [1, 0.72, 1]); for (let i = 0; i < 9; i++) put(new THREE.BoxGeometry(0.36, 0.04, 1.9).translate(0, 0, 0.95).rotateX(0.5).rotateY(i * 0.7), i % 2 ? 0x5d8f36 : 0x6fa03e, [x, 6, FRONT]); const f = new Animal(kit.root, 'calf', new THREE.Vector3(s * 8.4, 0.03, FRONT + 2.6), null, 0.72); f.yaw = -s * 0.35; free.push(f); kit.solid(s * 8.4, 1, FRONT + 2.6, 1.6, 2, 2.4) }
    kit.box('body', 0x6b4423, 0, 5.6, FRONT, 9, 1.9, 0.34); kit.box('body', 0x8a5f38, 0, 6.6, FRONT, 9.6, 0.2, 0.5); kit.box('body', 0x8a5f38, 0, 4.6, FRONT, 9.6, 0.2, 0.5); for (const b of [false, true]) signs.push(poster(0, 5.6, FRONT + (b ? -0.19 : 0.19), 8.6, 1.66, part(15), b)); for (const x of [-2.6, 0, 2.6]) { kit.tube('body', wood, x, 0.5, FRONT + 1.4, 0.14, 1); kit.round(x, 0.5, FRONT + 1.4, 0.16, 1) }

    const words = paint(1024, 1408, (c) => { c.textAlign = 'center'; c.textBaseline = 'middle'; const f = (t: string, y: number, px: number, k: string, x = 1) => { c.save(); c.scale(x, 1); c.font = `800 ${px}px "Barlow Condensed", system-ui`; c.fillStyle = k; c.fillText(t, 256 / x, y, 440 / x); c.restore() }
        for (let i = 0; i < 16; i++) { c.save(); c.translate((i % 2) * 512, Math.floor(i / 2) * 176); c.fillStyle = i < 15 ? '#2f6b46' : '#6b4423'; c.fillRect(0, 0, 512, 176); const p = CELLS[i]; if (p) { f(p.name.toUpperCase(), 62, 76, '#ffd76a'); f(p.fact, 130, 36, '#ffffff') } else if (i === 14) f('JUICE  ·  ICE CREAM  ·  CHAI', 92, 130, '#ffffff', 0.36); else f('MUMBAI ZOO', 94, 160, '#ffd76a', 0.56); c.restore() } })
    const sign = new THREE.MeshStandardMaterial({ map: words, color: words ? 0xffffff : 0x2f6b46, roughness: 0.7, emissive: words ? 0xffffff : 0, emissiveMap: words, emissiveIntensity: 0 }), lamps = new THREE.MeshStandardMaterial({ color: 0xfff6dd, emissive: 0xffe0a0, emissiveIntensity: 0.1 }), glass = new THREE.MeshStandardMaterial({ color: 0xcfe8ee, transparent: true, opacity: 0.22, roughness: 0.1, depthWrite: false })
    kit.mesh('body', painted); kit.mesh('glass', glass, false); kit.mesh('lamps', lamps, false); for (const g of signs) kit.root.add(new THREE.Mesh(g, sign))
    const middle = kit.at(0, 0, 0), every = [...pens.flatMap((p) => p.all.map((a) => ({ a, all: p.all }))), ...free.map((a) => ({ a, all: free }))]
    return {
        middle, pens, inside: inZoo, caged, at: (x: number, y: number, z: number) => kit.at(x, y, z), local: (p: THREE.Vector3) => { const q = within(SPOT, p); return new THREE.Vector3(q.x, p.y - KERB, q.z) },
        walks: [[[0, 62], [0, 13], [0, -9]], [[-3, 40], [-4, 13], [-90, 13]], [[3, 40], [4, 13], [90, 13]], [[0, -9], [-88, -9]], [[0, -9], [88, -9]], [[-65, 13], [-65, -9], [-34, -9], [-34, 13]], [[65, 13], [65, -9], [34, -9], [34, 13]]].map((w) => w.map(([x, z]) => kit.at(x, 0.05, z))),
        /** The enclosure whose feeding place this is. */
        near(p: THREE.Vector3) { return p.y > 1.5 ? null : pens.find((e) => Math.abs(p.x - e.c.feed) < 2.6 && Math.abs(p.z - e.out) < 1.9) || null },
        /** Food over the fence: the nearest of them comes. Returns false while they still eat. */
        feed(e: (typeof pens)[number]) { if (e.left > 0) return false; const spot = e.lunch.position, a = [...e.all].sort((a, b) => a.at.distanceTo(spot) - b.at.distanceTo(spot)); for (const [i, o] of a.slice(0, 2).entries()) if (!i || o.at.distanceTo(spot) < 6) o.call(spot.x + i * 1.4, spot.z); e.left = Math.min(30, 7 + (a[0]?.at.distanceTo(spot) ?? 0) / 1.2); e.lunch.visible = true; return true },
        step(dt: number) { for (const { a, all } of every) a.step(dt, all); for (const e of pens) if (e.left > 0 && (e.left -= dt) <= 0) e.lunch.visible = false },
        draw(dt: number, far: number) { kit.root.visible = far < 700; for (const { a } of every) { a.root.visible = far < 260; if (far < 200) a.draw(dt) } },
        night(k: number) { lamps.emissiveIntensity = 0.1 + k * 3; sign.emissiveIntensity = k * 0.6 },
    }
}
export type Zoo = ReturnType<typeof buildZoo>
