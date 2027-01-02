import * as THREE from 'three'
import { RAPIER, GROUP, damp } from './physics.ts'
import { Batch, join, painted, WHITE, type Piece } from './mesh.ts'
import { paint } from './props.ts'
import type { CityData } from './city.ts'
import { makeStove } from './kitchen.ts'
import { BAYS, GATES, LAND, buildGrounds } from './grounds.ts'
import { STABLE, STALLS, YARD, buildStable } from './stable.ts'
import { BRIDGE, HOUSE, HOUSE_BEDS, buildHouse, houseRoom } from './house.ts'
import { BEDS, STOVE, fillRooms, roomAt, type Lists } from './rooms.ts'

/**
 * The Golden Villa, across Marine Drive from the taxi stand. Its measures are those of the 3D model it was made from (Golden_Villa.glb),
 * with x along the front, z out to the sea; K makes a unit of the model a length in the city. Its garden is narrower than in the model; the land beside it is in grounds.ts.
 */
const KERB = 0.14, K = 0.82, NAME = 'Golden Villa', AT = { x: -456.7, z: -108.15 }, YAW = Math.atan2(-0.98881, -0.14919), SIN = Math.sin(YAW), COS = Math.cos(YAW)
const SIDE = 23.8, BACK = -23.5, FRONT = 27.5, EDGE = 0.75 // the walls, and how far their posts reach out
const G = 0.25, U = 4.62, T = 9.3, R = 13.98 // its floors: ground, first, second, terrace
const CORE = 13, WING = 20.5, BEHIND = -10.7 // half the width of the house: its middle, which has three floors, and with the wings, which have two; and where the garage begins
/** The pool on its raised deck: the deck, the water in it, and how high they are. */
const DECK = { x0: -22.4, x1: -5, z0: 10.6, z1: 25.8, y: 1.6 }, POOL = { x0: -20.4, x1: -7.6, z0: 14, z1: 22, y: 1.45 }
type V3 = [number, number, number]
const FOUNTAIN = [13.4, 22]
const DRIVE = [-17.2, -11.1], DEEP = -17.1, TALL = 4.1 // the door of the garage in the side wall, how far the bays reach, and its ceiling
/** Ten cars, each in its own colour, and five bikes. */
const CARS = [['sport', 0xd21f26], ['car', 0xf07a1a], ['suv', 0xf2c312], ['car', 0x7cc142], ['sport', 0x0f8f83], ['suv', 0x4fb4e8], ['car', 0x20409a], ['sport', 0x7b3fa8], ['car', 0xf06ba8], ['suv', 0xf4f4f0]] as const, BIKES = [0xd01f1a, 0x1f63d6, 0xf2c312, 0x2b9a4b, 0xf07a1a]
const bay = (i: number) => -11.65 + i * 3.5, stand = (i: number) => -21.7 + i * 1.8

const out = (x: number, z: number) => ({ x: AT.x + (x * COS + z * SIN) * K, z: AT.z + (z * COS - x * SIN) * K })
const into = (x: number, z: number) => { const a = x - AT.x, b = z - AT.z; return { x: (a * COS - b * SIN) / K, z: (a * SIN + b * COS) / K } }
const outline = (p: number[][]) => p.flatMap(([x, z]) => { const q = out(x, z); return [Math.round(q.x * 10), Math.round(q.z * 10)] }), ring = (x0: number, z0: number, x1: number, z1: number) => outline([[x0, z0], [x1, z0], [x1, z1], [x0, z1]])

/** Whether a point, in the measures of the villa, is on its grounds: those around the house, or the land beside it. */
const onGrounds = (x: number, z: number, by = 0) => Math.abs(x) < SIDE + EDGE + by && z > BACK - EDGE - by && z < FRONT + EDGE + by || x > LAND.north - EDGE - by && x < (z < BACK ? LAND.far + EDGE + by : LAND.south) && z > LAND.east - EDGE - by && z < LAND.west + EDGE + by

/** Makes room for the villa in the city: the blocks that stood there go, with the lanes between them. Doing it twice changes nothing. */
export function clearPlot(data: CityData) {
    if (data.villa) return
    const inside = (x: number, z: number, by = 0) => { const p = into(x / 10, z / 10); return onGrounds(p.x, p.z, by) }
    for (const t of data.tiles) {
        t.homes = t.homes.filter(({ p }) => { let x = 0, z = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1] } return !inside(x / p.length * 2, z / p.length * 2) })
        t.things = t.things.filter(([x, z]) => !inside(x, z, 0.5)).map((o) => { const p = into(o[0] / 10, o[1] / 10); if (p.z < FRONT || p.z > FRONT + 6 || Math.abs(p.x) > 5) return o; const q = out(p.x < 0 ? -8 : 8, p.z); return [Math.round(q.x * 10), Math.round(q.z * 10), ...o.slice(2)] }) // nothing stands in front of the gate
    }
    for (const t of data.tiles) t.things = t.things.map((o) => { const p = into(o[0] / 10, o[1] / 10); if (p.x < SIDE || p.x > 34 || p.z < DRIVE[0] - 1.5 || p.z > DRIVE[1] + 1.5) return o; const q = out(p.x, -7.8); return [Math.round(q.x * 10), Math.round(q.z * 10), ...o.slice(2)] }) // nor at the way out of the garage
    for (const t of data.tiles) t.things = t.things.map((o) => { const p = into(o[0] / 10, o[1] / 10); if (p.x < SIDE || p.x > 34 || Math.abs(p.z - YARD.z) > YARD.half + 1.2) return o; const q = out(p.x, YARD.z - YARD.half - 2.2); return [Math.round(q.x * 10), Math.round(q.z * 10), ...o.slice(2)] }) // nor at the gate of the garage behind
    data.roads = data.roads.filter((r) => r.k !== 'service' || !r.p.some((x, i) => i % 2 === 0 && inside(x, r.p[i + 1])))
    const S = data.tile * 10, home = data.tiles.find((t) => t.x === Math.floor(AT.x * 10 / S) && t.z === Math.floor(AT.z * 10 / S))!
    const o = SIDE + 0.2, w = WING + 0.2; home.homes.push({ p: [[-o, BACK - 0.2], [o, BACK - 0.2], [o, BEHIND], [w, BEHIND], [w, 5.7], [-w, 5.7], [-w, BEHIND], [-o, BEHIND]].flatMap(([x, z]) => { const p = out(x, z); return [Math.round(p.x * 10), Math.round(p.z * 10)] }), f: 4, s: 0, c: 'f6f7fa', own: 1 }, { p: ring(HOUSE.x0, HOUSE.z0, HOUSE.end, HOUSE.z1), f: 2, s: 0, c: 'f0c06a', own: 1 })
    const gate = out(0, 20); data.places.unshift({ name: NAME, x: Math.round(gate.x * 10), z: Math.round(gate.z * 10) })
    data.villa = { lawn: outline([[SIDE + EDGE, BACK - EDGE], [SIDE + EDGE, FRONT + EDGE], [LAND.north - EDGE, FRONT + EDGE], [LAND.north - EDGE, LAND.east - EDGE], [LAND.far + EDGE, LAND.east - EDGE]]), paths: [ring(-3.1, 6, 3.1, FRONT + EDGE), ring(GATES.sea - 3, GATES.lane - 3, GATES.sea + 3, FRONT + EDGE), ring(LAND.north - EDGE, GATES.lane - 3, GATES.sea - 3, GATES.lane + 3), ring(LAND.north + 2.5, LAND.east + 2.5, GATES.sea + 3, GATES.lane - 3), ring(STABLE.x0, STABLE.z0, LAND.far + EDGE, STABLE.z1)], pool: ring(POOL.x0, POOL.z0, POOL.x1, POOL.z1) }
}

/** Paint that shines a little by itself, for the rooms and for who is in them: cheaper than lamps that light the whole city. */
export function glowing(strength: { value: number }) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })
    m.onBeforeCompile = (s) => { s.uniforms.uGlow = strength; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, aside = (viewMatrix * vec4(0.8, 0.0, 0.6, 0.0)).xyz; totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.86, 0.66) * uGlow * (0.8 + 0.16 * dot(normal, up) + 0.1 * dot(normal, aside)) + diffuseColor.rgb * vec3(0.17, 0.18, 0.2) * max(0.0, -dot(normal, up)); }') }
    m.customProgramCacheKey = () => 'glowing'; m.userData.glow = true; return m
}

export function buildVilla(scene: THREE.Object3D, world: RAPIER.World) {
    const all = new THREE.Group(), turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), YAW); all.position.set(AT.x, KERB, AT.z); all.quaternion.copy(turn); all.scale.setScalar(K); scene.add(all)
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(AT.x, KERB, AT.z).setRotation(turn))
    const add = (d: RAPIER.ColliderDesc, x: number, y: number, z: number, t = 0) => world.createCollider(d.setTranslation(x * K, y * K, z * K).setRotation({ x: 0, y: Math.sin(t / 2), z: 0, w: Math.cos(t / 2) }).setFriction(0.9).setCollisionGroups(GROUP.world), body)
    const solid = (x: number, y: number, z: number, w: number, h: number, d: number, t = 0) => add(RAPIER.ColliderDesc.cuboid(w / 2 * K, h / 2 * K, d / 2 * K), x, y, z, t), round = (x: number, y: number, z: number, r: number, h: number) => add(RAPIER.ColliderDesc.cylinder(h / 2 * K, r * K), x, y, z)
    const white = 0xf6f7fa, black = 0x1a1a24, grey = 0x9ca5b0, wood = 0x7b5430, unit = new THREE.BoxGeometry(1, 1, 1), ball = new THREE.IcosahedronGeometry(1, 2), stub = new THREE.CylinderGeometry(1, 1, 1, 20), blob = new THREE.IcosahedronGeometry(1, 0)
    const P: Piece[] = [], gold: Piece[] = [], panes: Piece[] = [], glass: Piece[] = [], lamps: Piece[] = [], bulbs: Piece[] = [], water: Piece[] = []
    const box = (to: Piece[], color: number, x: number, y: number, z: number, w: number, h: number, d: number, t = 0) => to.push({ geo: unit, color, at: [x, y, z], scale: [w, h, d], turn: [0, t, 0] })
    /** A box that can be bumped into as well. */
    const block = (color: number, x: number, y: number, z: number, w: number, h: number, d: number) => { box(P, color, x, y, z, w, h, d); solid(x, y, z, w, h, d) }
    const tube = (to: Piece[], color: number, x: number, y: number, z: number, r: number, h: number) => to.push({ geo: stub, color, at: [x, y, z], scale: [r, h, r] }), orb = (to: Piece[], color: number, x: number, y: number, z: number, r: number) => to.push({ geo: ball, color, at: [x, y, z], scale: [r, r, r] })

    // The grounds: a lawn that covers the old drive, and the paving
    const W = (SIDE + EDGE) * 2, D = FRONT - BACK + EDGE * 2, mid = (FRONT + BACK) / 2; box(P, 0x4f8a3c, 0, -0.11, mid, W, 0.28, D); solid(0, -0.195, mid, W, 0.5, D)
    const floor = new Batch(); for (const [x0, z0, x1, z1] of [[-3.1, 6.5, 3.1, FRONT + EDGE], [3.1, 6.45, 13.45, 15.95], [-10.2, 6.5, -3.1, 9.2], [3.1, 15.95, 13.45, 18]]) floor.flat([[x0, z0, x1, z0, x1, z1, x0, z1].map((v) => v * 10)], 0.055, 2.6, WHITE)
    const bricks = new THREE.MeshStandardMaterial({ roughness: 0.78, map: paint(256, 256, (c) => { c.fillStyle = '#b5b8bd'; c.fillRect(0, 0, 256, 256); for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) { const g = 196 + (x * 37 + y * 53 & 31); c.fillStyle = `rgb(${g},${g + 1},${g + 4})`; c.fillRect(x * 64 + (y % 2 ? 34 : 2), y * 32 + 2, 60, 28) } }, [1, 1]) })

    // The wall around it, and the gate, which stands open
    const wall = (x0: number, z0: number, x1: number, z1: number) => { const x = (x0 + x1) / 2, z = (z0 + z1) / 2, w = Math.abs(x1 - x0) + 0.6, d = Math.abs(z1 - z0) + 0.6; block(white, x, 1, z, w, 2, d); box(gold, 0, x, 2.08, z, w + 0.08, 0.18, d + 0.08); box(gold, 0, x, 0.55, z, w + 0.06, 0.12, d + 0.06) }
    for (const s of [-1, 1]) wall(s * 5.4, FRONT, s * SIDE, FRONT); wall(SIDE, BEHIND + 0.5, SIDE, FRONT) // on the other side the land goes on
    const post = (x: number, z: number, w = 1.2, h = 2.6, r = 0.38) => { block(white, x, h / 2, z, w, h, w); box(gold, 0, x, h + 0.1, z, w * 1.13, w / 6, w * 1.13); box(gold, 0, x, h * 0.4, z, w * 1.08, w / 10, w * 1.08); orb(gold, 0, x, h + w / 6 + r * 0.9, z, r) }
    for (const z of [-4, 5, 14]) post(SIDE, z); for (const s of [-1, 1]) { for (const x of [10.5, 17.2, SIDE]) post(s * x, FRONT); post(s * 4.6, FRONT, 2.2, 4.81, 0.7) }
    for (const s of [-1, 1]) {
        const t = s < 0 ? 1.38 : Math.PI - 1.38, ux = -s * 0.19, uz = -0.982, on = (d: number): [number, number] => [s * 3.6 + ux * d, FRONT - 0.5 + uz * d], [mx, mz] = on(1.8)
        for (const [y, h] of [[0.25, 0.16], [1.3, 0.12], [2.35, 0.16]]) box(gold, 0, mx, y, mz, 3.6, h, 0.12, t); for (let i = 0; i <= 10; i++) { const [x, z] = on(i * 0.36); box(gold, 0, x, 1.3, z, 0.1, 2.24, 0.1, t) } orb(gold, 0, mx, 1.3, mz, 0.28); solid(mx, 1.3, mz, 3.6, 2.3, 0.14, t)
        box(P, 0x2f6b2c, s * 3.55, 0.5, 16.5, 0.86, 1, 14.5); solid(s * 3.55, 0.5, 16.5, 0.86, 1, 14.5)
        for (const z of [11.2, 15, 18.8, 22.6]) { tube(P, grey, s * 3.55, 1.35, z, 0.1, 2.7); orb(lamps, 0, s * 3.55, 2.8, z, 0.28); round(s * 3.55, 1.5, z, 0.14, 3) }
    }

    const fleet = [...CARS.map(([kind, colour], i) => ({ kind, colour: colour as number, at: villaAt(bay(i), 0.06, -20.4), yaw: YAW })), ...BIKES.map((colour, i) => ({ kind: 'bike' as const, colour, at: villaAt(stand(i), 0.06, -20.9), yaw: YAW })), ...STALLS.map(({ kind, colour, x, z }) => ({ kind, colour, at: villaAt(x, 0.06, z), yaw: YAW + Math.PI / 2 }))]

    // The house
    const inside: Piece[] = [], cream = 0xf6ecd9, UP = T - U, WINGS = [-18.3, -15.2, 15.2, 18.3].flatMap((x) => [[x, 6.85, 2.1, 2.5], [x, 2.45, 2.1, 2.6]]), HIGHER = [-9.8, -6.8, 6.8, 9.8].map((x) => [x, 6.85 + UP, 2.1, 2.5]), CUT = [[-9.8, 6.85, 2.1, 2.5], [-6.8, 6.85, 2.1, 2.5], [6.8, 6.85, 2.1, 2.5], [9.8, 6.85, 2.1, 2.5], [-9.8, 2.45, 2.1, 2.6], [-6.8, 2.45, 2.1, 2.6], [7.2, 2.6, 1.6, 1.8]], SIDES = [-6.5, -2.5, 1.5].flatMap((z) => [[z, 6.85, 2.1, 2.5], [z, 2.45, 2, 2.4]])
    type Hole = number[] // middle, height of its middle, width, height
    /** A wall with openings. along 'x' or 'z', at: where it stands; skins: how far each layer is from there, how thick it is, its list and colour. */
    const pierced = (along: 'x' | 'z', at: number, from: number, to: number, y0: number, y1: number, holes: Hole[], skins: [number, number, Piece[], number][], lo: number, hi: number) => {
        const part = (a: number, b: number, c: number, d: number) => { if (b - a < 0.01 || d - c < 0.01) return; const m = (a + b) / 2, y = (c + d) / 2; for (const [o, t, list, color] of skins) { const e = list === inside && lo !== -hi ? 0.15 : 0, p = a + (a === from ? e : 0), q = b - (b === to ? e : 0); along === 'x' ? box(list, color, (p + q) / 2, y, at + o, q - p, d - c, t) : box(list, color, at + o, y, (p + q) / 2, t, d - c, q - p) } along === 'x' ? solid(m, y, at + (lo + hi) / 2, b - a, d - c, hi - lo) : solid(at + (lo + hi) / 2, y, m, hi - lo, d - c, b - a) }
        const cuts = [...new Set([from, to, ...holes.flatMap(([m, , w]) => [m - w / 2, m + w / 2])])].sort((a, b) => a - b)
        for (let i = 1; i < cuts.length; i++) { const a = cuts[i - 1], b = cuts[i], m = (a + b) / 2; let y = y0; for (const [, h, , t] of holes.filter((o) => Math.abs(o[0] - m) < o[2] / 2).sort((p, q) => p[1] - q[1])) { part(a, b, y, h - t / 2); y = h + t / 2 } part(a, b, y, y1) }
    }
    // outside white, inside cream; with the windows and the two doors in front
    const coats = (s: number): [number, number, Piece[], number][] => [[s * 0.08, 0.16, P, white], [s * 0.24, 0.16, inside, cream]]
    pierced('x', 5.5, -WING, WING, 0, 9.2, [...CUT, ...WINGS, [0, 1.9, 2.8, 3.3], [0, 6.11, 2.6, 2.98]], coats(-1), -0.32, 0); pierced('x', -10.5, -WING, WING, 0, 9.2, [[2.3, G + 1.35, 1.5, 2.7], [11.7, U + 1.35, 1.5, 2.7]], coats(1), 0, 0.32)
    pierced('x', 5.5, -CORE, CORE, 9.2, 13.88, [...HIGHER, [0, 6.11 + UP, 2.6, 2.98]], coats(-1), -0.32, 0); pierced('x', -10.5, -CORE, CORE, 9.2, 13.88, [], coats(1), 0, 0.32)
    for (const s of [-1, 1]) { pierced('z', s * WING, -10.5, 5.5, 0, 9.2, SIDES, coats(-s), s > 0 ? -0.32 : 0, s > 0 ? 0 : 0.32); pierced('z', s * CORE, -10.5, 5.5, 9.2, 13.88, [[-6.5, 6.85 + UP, 2.1, 2.5], [-2.5, 6.85 + UP, 2.1, 2.5], [1.5, T + 1.35, 1.5, 2.7]], coats(-s), s > 0 ? -0.32 : 0, s > 0 ? 0 : 0.32) }
    // the walls between the rooms
    const inner = (along: 'x' | 'z', at: number, from: number, to: number, floor: number, top: number, doors: [number, number, number?][], color = cream) => { pierced(along, at, from, to, floor, top, doors.map(([m, w, h = 2.7]) => [m, floor + h / 2, w, h]), [[0, 0.2, inside, color]], -0.1, 0.1); for (const [m, w, h = 2.7] of doors) for (const [o, y, a, b] of [[-w / 2, h / 2, 0.1, h], [w / 2, h / 2, 0.1, h], [0, h, w + 0.1, 0.1]]) along === 'x' ? box(inside, 0x8a5a34, m + o, floor + y, at, a, b, 0.27) : box(inside, 0x8a5a34, at, floor + y, m + o, 0.27, b, a) }
    const LOW = 4.3, HIGH = 9.04, TOP = 13.72; inner('x', -4.5, -12.7, 1, G, LOW, [[-7, 2.8], [-1, 1.5]]); inner('x', -4.5, 5.1, 12.7, G, LOW, []); for (const x of [-3, 1]) inner('z', x, -10.2, -4.6, G, LOW, []); inner('z', 5.2, -8.05, -4.6, G, LOW, [[-5.7, 1.5]]); inner('x', -8.05, 5.1, 12.7, G, LOW, []); inner('z', 4.9, -4.5, 5.2, G, LOW, [[0.4, 4.2, 3.1]])
    inner('x', -4.5, -12.7, -4.8, U, HIGH, [[-8, 1.5]], 0xefe6ef); inner('x', -4.5, 4.8, 12.7, U, HIGH, []); inner('z', -4.9, -10.2, -4.6, U, HIGH, []); inner('z', -4.9, -4.4, 5.2, U, HIGH, [[-2.4, 1.5]], 0xefe6ef); inner('z', 4.9, -4.5, 5.2, U, HIGH, [[-2.4, 1.5]], 0xe9f0e4); inner('x', -8.05, 5.2, 10.5, U, HIGH, [])
    for (const [f, top, west, east, a, b] of [[G, LOW, -3, 1.5, 0xe2d6e0, 0xdfe6ea], [U, HIGH, 2.9, 2.6, 0xe6eef5, 0xefe6d6]]) { inner('z', -CORE + 0.1, -10.2, 5.2, f, top, [[west, 1.5]]); inner('z', CORE - 0.1, -10.2, 5.2, f, top, [[east, 1.5]]); inner('x', -4.5, -20.2, -CORE, f, top, [[-14.6, 1.5]], a); inner('x', -4.5, CORE, 20.2, f, top, [[14.6, 1.5]], b) }
    inner('x', -4.5, -12.7, -4.8, T, TOP, [[-11.6, 1.5]], 0xe9e4f2); inner('x', -4.5, 4.8, 12.7, T, TOP, [], 0xf5e6da); inner('z', -4.9, -10.2, -4.6, T, TOP, []); for (const [x, c] of [[-4.9, 0xe9e4f2], [4.9, 0xf5e6da]]) inner('z', x, -4.4, 5.2, T, TOP, [[-2.4, 1.5]], c); inner('x', -8.05, 5.2, 10.5, T, TOP, []); inner('x', -4.5, -4.8, 1.1, T, TOP, [[-2, 1.8]], 0xf7ecd0); inner('z', 1, -10.2, -4.6, T, TOP, [], 0xf7ecd0)
    // floors, each room in its own; there is a way through for the stairs
    const slab = (y0: number, y1: number, color: number, x0: number, x1: number, z0: number, z1: number, list = inside) => box(list, color, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0), HOLE = [6.3, 10.5, -10.2, -8.15]
    const deck = (y0: number, y1: number, color: number, list = inside, x = 12.84, back = -10.34, front = 5.34) => { for (const [a, b, c, d] of [[-x, HOLE[0], back, front], [HOLE[1], x, back, front], [HOLE[0], HOLE[1], HOLE[3], front]]) { slab(y0, y1, color, a, b, c, d, list); solid((a + b) / 2, (y0 + y1) / 2, (c + d) / 2, b - a, y1 - y0, d - c) } }
    slab(0, G, 0xd9c4a0, -20.34, 20.34, -10.34, 5.5); solid(0, G / 2, -2.42, 40.7, G, 15.84); deck(LOW, U, 0xf4efe4, inside, 20.34); deck(HIGH, T, 0xf4efe4, inside, 20.34); deck(TOP, R, 0xd8c6a4, P); slab(TOP - 0.03, TOP, 0xf4efe4, -12.84, HOLE[0], -10.34, 5.34); slab(TOP - 0.03, TOP, 0xf4efe4, HOLE[0], 12.84, HOLE[3], 5.34)
    const tiles = (y: number, x0: number, x1: number, z0: number, z1: number, a: number, b: number, size: number) => { const m = Math.round((x1 - x0) / size), k = Math.round((z1 - z0) / size), w = (x1 - x0) / m, d = (z1 - z0) / k; slab(y, y + 0.008, a, x0, x1, z0, z1); for (let i = 0; i < m; i++) for (let j = i % 2; j < k; j += 2) slab(y, y + 0.012, b, x0 + i * w, x0 + (i + 1) * w, z0 + j * d, z0 + (j + 1) * d) }
    const planks = (y: number, x0: number, x1: number, z0: number, z1: number, tones: number[]) => { const k = Math.round((z1 - z0) / 0.42), d = (z1 - z0) / k; for (let j = 0; j < k; j++) slab(y, y + 0.01, tones[(j * 5 + (j >> 1)) % tones.length], x0, x1, z0 + j * d, z0 + (j + 1) * d) }
    tiles(G, -12.7, 12.7, -4.4, 5.3, 0xe9dcc2, 0xe1d1b2, 1.2); tiles(G, 1.1, 5.1, -10.2, -4.4, 0xe9dcc2, 0xe1d1b2, 1); tiles(G, -12.7, -3.1, -10.2, -4.4, 0xf2f0ea, 0xa9c4c0, 0.8); tiles(G, -2.9, 0.9, -10.2, -4.4, 0xb9b3a8, 0xb0a99d, 0.8); tiles(G, 5.3, 12.7, -7.95, -4.6, 0xf2f5f6, 0x8fb9c6, 0.6); tiles(U, -12.7, -5, -10.2, -4.6, 0xf7f0f2, 0xd9b3c0, 0.6)
    const OAK = [0xb07a48, 0xa56f40, 0xba8452, 0x9e693c]; planks(U, -12.7, 6.3, -4.4, 5.3, OAK); planks(U, 6.3, 12.7, -8.1, 5.3, OAK); planks(U, -4.8, 6.3, -10.2, -4.4, OAK); planks(U, 10.5, 12.7, -10.2, -8.1, OAK); tiles(R, 1.9, 6.3, -10.2, -0.2, 0xe5d3b0, 0xc98f63, 0.8); tiles(R, 6.3, 12.3, -8.1, -0.2, 0xe5d3b0, 0xc98f63, 0.8); tiles(R, 10.5, 12.3, -10.2, -8.1, 0xe5d3b0, 0xc98f63, 0.8)
    slab(G, G + 0.01, 0x55283a, -20.2, -13.1, -4.4, 5.2); tiles(G, -20.2, -13.1, -10.2, -4.6, 0x4a4f55, 0x43484e, 1); planks(G, 13.1, 20.2, -4.4, 5.2, OAK); planks(G, 13.1, 20.2, -10.2, -4.6, [0x8f5f38, 0x845533, 0x99683f]); planks(U, -20.2, -13.1, -4.4, 5.2, [0xd9b98a, 0xd0ae7d, 0xe0c296]); tiles(U, -20.2, -13.1, -10.2, -4.6, 0xfbe3a8, 0x9fd3c7, 1); planks(U, 13.1, 20.2, -4.4, 5.2, [0x8f5f38, 0x845533, 0x99683f]); tiles(U, 13.1, 20.2, -10.2, -4.6, 0xf2f5f6, 0xa9cdb4, 0.7)
    planks(T, -12.7, 6.3, -4.4, 5.3, OAK); planks(T, 6.3, 12.7, -8.1, 5.3, OAK); planks(T, 1.1, 6.3, -10.2, -4.4, OAK); planks(T, 10.5, 12.7, -10.2, -8.1, OAK); tiles(T, -12.7, -5, -10.2, -4.6, 0xf7f5f0, 0xb9bfd8, 0.6); tiles(T, -4.8, 0.9, -10.2, -4.6, 0xfbf8f0, 0xe7c980, 0.8)
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) for (let j = 0; j < 19; j++) box(P, (i + j) % 2 ? 0xc98f63 : 0xe5d3b0, s * (13.45 + i * 0.83), T + 0.008, -9.9 + j * 0.82, 0.82, 0.016, 0.81) // the decks on the wings
    for (const [y, x0, x1, z0, z1, c, gap] of [[G, 5.3, 12.7, -7.95, -4.6, 0xa9d0da, 0], [U, -12.68, -5, -10.18, -4.6, 0xe6c3ce, -8], [T, -12.68, -5, -10.18, -4.6, 0xaab3d6, -11.6], [U, 13.1, 20.18, -10.18, -4.6, 0x8fbf9f, 14.6]]) for (const [a, b, d, e] of [[x0, x1, z0, z0 + 0.02], [x0, x1, z1 - 0.02, z1]]) { const door = gap && d > -5 ? [[a, gap - 0.8], [gap + 0.8, b]] : [[a, b]]; for (const [p, q] of door) slab(y, y + 1.5, c, p, q, d, e) }
    // the stairs: three flights, one above the other
    for (const [y0, y1] of [[G, U], [U, T], [T, R]]) {
        const rise = y1 - y0, run = 6.5, x0 = 4, a = Math.atan2(rise, run), len = Math.hypot(rise, run), m = 16, q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a), cx = x0 + run / 2 + Math.sin(a) * 0.1, cy = (y0 + y1) / 2 - Math.cos(a) * 0.1
        world.createCollider(RAPIER.ColliderDesc.cuboid(len / 2 * K, 0.1 * K, 1.02 * K).setTranslation(cx * K, cy * K, -9.18 * K).setRotation(q).setFriction(0.9).setCollisionGroups(GROUP.world), body)
        for (let i = 0; i < m; i++) { const x = x0 + (i + 0.5) * run / m, y = y0 + (i + 0.72) * rise / m; box(inside, 0xa56f40, x, y - 0.04, -9.18, run / m + 0.05, 0.08, 2.04); box(inside, cream, x - run / m / 2 + 0.02, y - rise / m / 2 - 0.04, -9.18, 0.03, rise / m, 2.04) }
        for (const z of [-10.16, -8.19]) { inside.push({ geo: unit, color: 0x8a5a34, at: [x0 + run / 2, (y0 + y1) / 2 + 1.2, z + (z < -9 ? 0.05 : -0.05)], scale: [len, 0.09, 0.07], turn: [0, 0, a] }, { geo: unit, color: cream, at: [x0 + run / 2 + 0.1, (y0 + y1) / 2 - 0.16, z], scale: [len, 0.42, 0.05], turn: [0, 0, a] }) }
    }
    const rail = (along: 'x' | 'z', at: number, from: number, to: number) => { const m = (from + to) / 2, w = to - from, put = (v: number, y: number, a: number, h: number) => along === 'x' ? box(inside, 0x8a5a34, v, R + y, at, a, h, 0.07) : box(inside, 0x8a5a34, at, R + y, v, 0.07, h, a); put(m, 1.25, w, 0.09); for (let v = from; v <= to + 0.01; v += w / Math.round(w / 0.35)) put(v, 0.62, 0.05, 1.24); along === 'x' ? solid(m, R + 0.65, at, w, 1.3, 0.1) : solid(at, R + 0.65, m, 0.1, 1.3, w) }; rail('x', -8.1, 6.3, 10.5); rail('z', 6.3, -10.2, -8.1)
    /** A gold band around the house, with gaps for the doors. */
    const band = (y: number, h: number, o: number, half = WING, gap = 0, behind = 0) => { const a = half + o, t = o + 0.02; for (const s of [-1, 1]) box(gold, 0, s * (half + o / 2), y, -2.5, t, h, 16 + o * 2); if (!behind) box(gold, 0, 0, y, -10.5 - o / 2, a * 2, h, t); for (const s of gap ? [-1, 1] : [0]) box(gold, 0, s * (a + gap) / 2, y, 5.5 + o / 2, gap ? a - gap : a * 2, h, t) }
    band(0.22, 0.44, 0.18, WING, 1.6, 1); band(4.6, 0.28, 0.2, WING, 5.1); band(9.2, 0.32, 0.23, WING, 5.1); band(13.88, 0.32, 0.23, CORE); for (const x of [-12.8, -5, 5, 12.8]) { box(gold, 0, x, 7, 5.6, 0.26, 14, 0.2); box(gold, 0, x, 9.25, -10.6, 0.26, 9.4, 0.2) }
    for (const [half, h] of [[WING, 9.6], [CORE, 14.28]]) for (const s of [-1, 1]) for (const z of [5.5, -10.5]) { block(white, s * half, h / 2, z, 0.86, h, 0.86); orb(gold, 0, s * half, h + 0.3, z, 0.32) }
    for (const s of [-1, 1]) for (const z of [5.17, -10.17]) { for (const x of [CORE - 0.33, CORE + 0.27, WING - 0.33]) box(inside, cream, s * x, 4.64, z, 0.4, 8.78, 0.4); box(inside, cream, s * (CORE - 0.33), 11.5, z, 0.4, 4.4, 0.4) } // the corners, seen from the rooms
    for (const s of [-1, 1]) { for (const z of [5.3, -10.3]) { block(white, s * 16.75, 9.6, z, 7.1, 0.86, 0.44); box(gold, 0, s * 16.75, 10.05, z, 7.2, 0.16, 0.56) } block(white, s * 20.4, 9.6, -2.5, 0.44, 0.86, 15.8); box(gold, 0, s * 20.4, 10.05, -2.5, 0.56, 0.16, 15.9) }
    for (const [x, z, w] of [[0, 5.3, 26.2], [-5.7, -10.3, 14.8], [12.8, -10.3, 0.6]]) { block(white, x, R + 0.3, z, w, 0.86, 0.44); box(gold, 0, x, R + 0.75, z, w + 0.1, 0.16, 0.56) } for (const x of [-12.9, 12.9]) { block(white, x, R + 0.3, -2.5, 0.44, 0.86, 15.8); box(gold, 0, x, R + 0.75, -2.5, 0.56, 0.16, 15.9) }
    // its front door, and the balconies above it, each on four columns
    block(white, 0, 0.09, 6.4, 9.6, 0.18, 2.6); block(white, 0, 0.13, 6.2, 9.2, 0.25, 2.2)
    for (const y of [U, T]) {
        block(white, 0, y - 0.17, 7.1, 10.2, 0.34, 3.6); box(gold, 0, 0, y + 0.02, 8.93, 10.36, 0.2, 0.08); for (const x of [-5.14, 5.14]) box(gold, 0, x, y + 0.02, 7.2, 0.08, 0.2, 3.5); for (let i = 0; i < 14; i++) for (let j = 0; j < 5; j++) box(P, (i + j) % 2 ? 0xc98f63 : 0xe5d3b0, -4.73 + i * 0.728, y + 0.004, 5.66 + j * 0.69, 0.72, 0.012, 0.68)
        for (const [x, z, w, d] of [[0, 8.85, 10.1, 0.1], [-5, 7.15, 0.1, 3.4], [5, 7.15, 0.1, 3.4]]) { box(glass, 0, x, y + 0.58, z, w, 1, d); solid(x, y + 0.58, z, w, 1, d) } box(gold, 0, 0, y + 1.1, 8.85, 10.2, 0.08, 0.14); for (const x of [-5, 5]) box(gold, 0, x, y + 1.1, 7.15, 0.14, 0.08, 3.4)
    }
    for (const x of [-4.3, -1.5, 1.5, 4.3]) { tube(P, white, x, 2.2, 8.35, 0.3, 4.3); round(x, 2.2, 8.35, 0.3, 4.3); for (const y of [0.25, 4.25]) box(gold, 0, x, y, 8.35, 0.72, 0.18, 0.72) }
    for (const x of [-5, -1.7, 1.7, 5]) { tube(P, white, x, U + 2.17, 8.72, 0.14, 4.34); round(x, U + 2.17, 8.72, 0.14, 4.34); for (const y of [U + 1.1, T - 0.42]) box(gold, 0, x, y, 8.72, 0.36, 0.14, 0.36) }
    // doors: two leaves each, which open for whoever comes near
    const doors: { at: THREE.Vector3; leaves: THREE.Group[]; open: number }[] = [], plate = new THREE.MeshStandardMaterial({ color: black, roughness: 0.5 }), brass = new THREE.MeshStandardMaterial({ color: 0xd4a72f, roughness: 0.34, metalness: 0.4 })
    const door = (x: number, y0: number, z: number, w: number, h: number, t = 0.3, side = false) => {
        const trim = (a: number, y: number, b: number, c: number) => side ? box(gold, 0, x, y, z + a, t + 0.12, c, b) : box(gold, 0, x + a, y, z, b, c, t + 0.12); for (const s of [-1, 1]) trim(s * (w / 2 + 0.06), y0 + h / 2, 0.2, h); trim(0, y0 + h + 0.06, w + 0.32, 0.2)
        const both = new THREE.Group(); both.position.set(x, y0 + 0.02, z); both.rotation.y = side ? Math.PI / 2 : 0; all.add(both)
        const leaves = [-1, 1].map((s) => { const g = new THREE.Group(), panel = new THREE.Mesh(new THREE.BoxGeometry(w / 2 - 0.02, h - 0.04, 0.08).translate(-s * w / 4, h / 2, 0), plate), grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.7, 0.2).translate(-s * (w / 2 - 0.16), h * 0.48, 0), brass); panel.castShadow = true; g.add(panel, grip); g.position.x = s * w / 2; both.add(g); return g }); doors.push({ at: new THREE.Vector3(x, y0, z), leaves, open: 0 })
    }
    for (const y of [U, T]) door(0, y, 5.34, 2.6, 2.98); door(0, G, 5.34, 2.8, 3.3); for (const s of [-1, 1]) door(s * (CORE - 0.16), T, 1.5, 1.5, 2.7, 0.3, true); door(2.3, G, -10.44, 1.5, 2.7, 0.46); door(11.7, U, -10.44, 1.5, 2.7, 0.46) // the last one: over the roof of the garage to the Garden House
    const window = (x: number, y: number, z: number, w: number, h: number, side = 0) => {
        const put = (to: Piece[], a: number, b: number, c: number, d: number, t: number) => side ? box(to, 0, x - side * 0.14, y + b, z + a, t, d, c) : box(to, 0, x + a, y + b, z - 0.14, c, d, t)
        for (const s of [-1, 1]) { put(gold, s * (w / 2 + 0.03), 0, 0.14, h + 0.2, 0.52); put(gold, 0, s * (h / 2 + 0.03), w + 0.2, 0.14, 0.52) } put(gold, 0, 0, 0.07, h, 0.1); put(panes, 0, 0, w, h, 0.05); side ? solid(x - side * 0.14, y, z, 0.1, h, w) : solid(x, y, z - 0.14, w, h, 0.1)
    }
    for (const x of [-9.8, -6.8, 6.8, 9.8]) window(x, 6.85, 5.54, 2.1, 2.5); for (const x of [-9.8, -6.8]) window(x, 2.45, 5.54, 2.1, 2.6); window(7.2, 2.6, 5.54, 1.6, 1.8); for (const [x, y, w, h] of [...WINGS, ...HIGHER]) window(x, y, 5.54, w, h)
    for (const s of [-1, 1]) { for (const z of [-6.5, -2.5, 1.5]) { window(s * (WING + 0.04), 6.85, z, 2.1, 2.5, s); window(s * (WING + 0.04), 2.45, z, 2, 2.4, s) } for (const z of [-6.5, -2.5]) window(s * (CORE + 0.04), 6.85 + UP, z, 2.1, 2.5, s) }

    // The garage behind the house: a closed hall with ten cars and five bikes, a wide door to the side street, and doors to the house and the garden
    const hall: [number, number, Piece[], number][] = [[-0.1, 0.2, P, white], [0.1, 0.2, inside, 0xe8eaec]], turned = hall.map(([o, ...x]) => [-o, ...x]) as typeof hall, E = BACK + 0.2, gate = (DRIVE[0] + DRIVE[1]) / 2
    pierced('x', BACK, -SIDE - 0.2, SIDE + 0.2, 0, TALL, [], hall, -0.2, 0.2); pierced('z', -SIDE, E, BEHIND, 0, TALL, [], hall, -0.2, 0.2); pierced('z', SIDE, E, BEHIND, 0, TALL, [[gate, 1.75, DRIVE[1] - DRIVE[0], 3.5]], turned, -0.2, 0.2); for (const s of [-1, 1]) { const a = s * WING, b = s * (SIDE + 0.2); pierced('x', BEHIND + 0.05, Math.min(a, b), Math.max(a, b), 0, TALL, [[s * 22.15, 1.5, 1.6, 3]], turned, -0.2, 0.2); door(s * 22.15, 0.06, BEHIND + 0.05, 1.6, 2.94, 0.42) }
    for (const [a, b, y] of [[-WING, 1.5, 0], [3.1, WING, 0], [1.5, 3.1, 2.98]]) box(inside, 0xe8eaec, (a + b) / 2, (y + TALL) / 2, -10.72, b - a, TALL - y, 0.04); block(0xa4a8ac, 2.3, 0.15, -10.56, 1.5, 0.2, 0.5) // the back wall of the house, with the way in
    block(white, 0, TALL + 0.17, (BACK + BEHIND) / 2, SIDE * 2 + 0.6, 0.34, BEHIND - BACK + 0.5); box(inside, 0xf4f5f6, 0, TALL - 0.01, (BACK + BEHIND) / 2, SIDE * 2 - 0.2, 0.04, BEHIND - BACK); box(gold, 0, 0, TALL + 0.2, BACK - 0.28, SIDE * 2 + 0.7, 0.3, 0.08); for (const s of [-1, 1]) box(gold, 0, s * (SIDE + 0.32), TALL + 0.2, (BACK + BEHIND) / 2, 0.08, 0.3, BEHIND - BACK + 0.6)
    for (const [x, z, w, d] of [[(BRIDGE.x0 - SIDE - 0.2) / 2, BACK, BRIDGE.x0 + SIDE + 0.2, 0.3], [(BRIDGE.x1 + SIDE + 0.2) / 2, BACK, SIDE + 0.2 - BRIDGE.x1, 0.3], [-SIDE, (BACK + BEHIND) / 2, 0.3, BEHIND - BACK], [SIDE, (BACK + BEHIND) / 2, 0.3, BEHIND - BACK]]) block(white, x, TALL + 0.6, z, w, 0.56, d)
    box(inside, 0xaeb4ba, 0, 0, (BACK + BEHIND) / 2, SIDE * 2 - 0.1, 0.11, BEHIND - BACK); box(P, 0xa4a8ac, 26, 0, gate, 4.7, 0.11, DRIVE[1] - DRIVE[0]); box(inside, 0xc4cad0, 0, 0.056, (E + DEEP) / 2, SIDE * 2 - 0.5, 0.01, DEEP - E); box(inside, 0xe9bd27, 0, 0.062, DEEP + 0.1, SIDE * 2 - 0.5, 0.012, 0.1)
    for (let i = 0; i < 6; i++) { box(inside, 0xf4f4f0, -18 + i * 7, 0.062, gate, 2.2, 0.012, 0.16); for (const s of [-1, 1]) box(inside, 0xf4f4f0, -17.3 + i * 7, 0.062, gate + s * 0.3, 1, 0.012, 0.16, s * 0.75) } // arrows to the way out
    for (const x of [-13.4, -6.4, 0.6, 7.6, 14.6, 21.6]) { const z = DEEP - 0.25; tube(inside, 0xf4f5f6, x, TALL / 2, z, 0.17, TALL); round(x, TALL / 2, z, 0.17, TALL); for (const [y, c] of [[0.35, 0xe9bd27], [0.65, 0x1a1a24], [0.95, 0xe9bd27]]) tube(inside, c, x, y, z, 0.185, 0.3) }
    for (let i = 0; i <= 10; i++) box(inside, 0xf4f4f0, bay(i) - 1.75, 0.065, -20.3, 0.1, 0.012, 5.4); for (let i = 0; i < 5; i++) box(inside, 0xe9bd27, stand(i) - 0.9, 0.065, -20.9, 0.08, 0.012, 3.6)
    for (let i = 0; i < 10; i++) { box(inside, 0xe9bd27, bay(i), 0.13, E + 0.5, 2, 0.16, 0.2); box(lamps, 0, bay(i), TALL - 0.06, -20, 1.5, 0.06, 0.22); box(inside, CARS[i][1], bay(i), 2.6, E + 0.03, 1.1, 0.7, 0.04) } for (const i of [0.5, 3]) box(lamps, 0, stand(i), TALL - 0.06, -20, 1.5, 0.06, 0.22); for (let i = 0; i < 7; i++) box(lamps, 0, -20.4 + i * 6.8, TALL - 0.06, gate, 2.4, 0.06, 0.22)
    { // a workbench with tools at the far end, and a stack of tyres
        const x = -SIDE + 0.75; box(inside, 0xb5302a, x, 0.5, -14, 0.9, 0.9, 3.4); box(inside, 0x6b4a2c, x, 1, -14, 1.05, 0.12, 3.6); solid(x, 0.55, -14, 1.05, 1.1, 3.6); for (let i = 0; i < 4; i++) { box(inside, 0x8d959c, x + 0.46, 0.5, -15.3 + i * 0.86, 0.02, 0.7, 0.74); box(inside, 0xe3e6e8, x + 0.49, 0.72, -15.3 + i * 0.86, 0.03, 0.05, 0.3) }
        box(inside, 0x3c4a57, x - 0.5, 2.1, -14, 0.06, 1.3, 3.4); for (let i = 0; i < 9; i++) box(inside, [0xe3e6e8, 0xe0a53a, 0xb9c0c6][i % 3], x - 0.44, 2.1 + (i % 2) * 0.16, -15.4 + i * 0.35, 0.05, 0.5 + (i * 7 % 4) * 0.12, 0.08); box(inside, 0x2f6fb0, x, 1.24, -14.8, 0.5, 0.36, 0.7)
        for (let i = 0; i < 4; i++) { tube(inside, 0x1d1f22, x + 0.05, 0.22 + i * 0.3, -11.6, 0.44, 0.27); tube(inside, 0xb9c0c6, x + 0.05, 0.22 + i * 0.3, -11.6, 0.24, 0.28) } round(x + 0.05, 0.65, -11.6, 0.44, 1.3)
    }
    const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.44, DRIVE[1] - DRIVE[0]).translate(0, -1.72, 0), new THREE.MeshStandardMaterial({ color: 0xdfe3e6, roughness: 0.5, metalness: 0.25, map: paint(64, 256, (c) => { for (let i = 0; i < 16; i++) { const g = c.createLinearGradient(0, i * 16, 0, i * 16 + 16); g.addColorStop(0, '#ffffff'); g.addColorStop(0.8, '#c9ced2'); g.addColorStop(1, '#7c8388'); c.fillStyle = g; c.fillRect(0, i * 16, 64, 16) } }) })); shutter.position.set(SIDE, 3.5, gate); shutter.castShadow = true; all.add(shutter); let lifted = 0
    box(inside, 0x8d959c, SIDE - 0.45, 3.72, gate, 0.5, 0.5, 6.5); for (const s of [-1, 1]) box(gold, 0, SIDE, 1.75, gate + s * 3.1, 0.52, 3.5, 0.14)
    { const o = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.9), new THREE.MeshStandardMaterial({ roughness: 0.5, map: paint(512, 77, (c) => { c.fillStyle = '#1a1a24'; c.fillRect(0, 0, 512, 77); c.fillStyle = '#e2bb4e'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 58px system-ui'; c.fillText('GARAGE', 256, 42) }) })); o.position.set(SIDE + 0.5, TALL + 0.1, gate); o.rotation.y = Math.PI / 2; all.add(o); box(P, black, SIDE + 0.42, TALL + 0.1, gate, 0.12, 1.06, 6.2) }

    // The pool, on a deck that one climbs by a few steps
    const { x0, x1, z0, z1 } = DECK, Y = DECK.y, W0 = POOL, stone = 0xefe6d6, blue = 0x58bfe0
    for (const [a, b, c, d] of [[x0, x1, z0, W0.z0], [x0, x1, W0.z1, z1], [x0, W0.x0, W0.z0, W0.z1], [W0.x1, x1, W0.z0, W0.z1]]) { block(stone, (a + b) / 2, Y / 2, (c + d) / 2, b - a, Y, d - c); for (let i = 0, m = Math.round((d - c) / 0.5); i < m; i++) box(P, [0xb98a5c, 0xb08152, 0xc19466][(i * 5 + (i >> 1)) % 3], (a + b) / 2, Y + 0.012, c + (i + 0.5) * (d - c) / m, b - a, 0.024, (d - c) / m - 0.03) }
    for (const [a, c, w, d] of [[(W0.x0 + W0.x1) / 2, W0.z0, W0.x1 - W0.x0 + 0.5, 0.25], [(W0.x0 + W0.x1) / 2, W0.z1, W0.x1 - W0.x0 + 0.5, 0.25], [W0.x0, (W0.z0 + W0.z1) / 2, 0.25, W0.z1 - W0.z0], [W0.x1, (W0.z0 + W0.z1) / 2, 0.25, W0.z1 - W0.z0]]) { const s = w > d ? [0, c < 18 ? 1 : -1] : [a < -14 ? 1 : -1, 0]; box(P, white, a - s[0] * 0.1, Y + 0.03, c - s[1] * 0.1, w, 0.08, d); box(P, blue, a + s[0] * 0.01, Y / 2, c + s[1] * 0.01, w > d ? w - 0.5 : 0.04, Y, w > d ? 0.04 : d); box(P, 0x1f5f9a, a + s[0] * 0.03, Y - 0.14, c + s[1] * 0.03, w > d ? w - 0.5 : 0.04, 0.22, w > d ? 0.04 : d) }
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(W0.x1 - W0.x0, W0.z1 - W0.z0).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.6, color: 0x7fd6ee, map: paint(256, 256, (c) => { c.fillStyle = '#d8f4fb'; c.fillRect(0, 0, 256, 256); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { c.fillStyle = ['#ffffff', '#e6f8fd', '#f3fcff'][(x * 7 + y * 5) % 3]; c.fillRect(x * 16 + 1, y * 16 + 1, 14, 14) } }, [5, 3]) })); bed.position.set((W0.x0 + W0.x1) / 2, 0.1, (W0.z0 + W0.z1) / 2); bed.receiveShadow = true; all.add(bed)
    for (const z of [16, 18, 20]) box(P, 0x2a78b5, (W0.x0 + W0.x1) / 2 - 1, 0.105, z, W0.x1 - W0.x0 - 3.6, 0.01, 0.14); for (let i = 0; i < 4; i++) box(P, 0xbfe9f5, W0.x1 - 0.3 - i * 0.6, 0.6 - i * 0.15, 15.2, 0.6, 1.2 - i * 0.3, 2.4) // lanes on the bottom, and the steps out
    { const run = 2.5, rise = Y - 0.055, t = Math.atan2(rise, run), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), t); world.createCollider(RAPIER.ColliderDesc.cuboid(Math.hypot(rise, run) / 2 * K, 0.1 * K, 1.2 * K).setTranslation((W0.x1 - run / 2 + Math.sin(t) * 0.1) * K, (Y + 0.055 - Math.cos(t) * 0.2) / 2 * K, 15.2 * K).setRotation(q).setFriction(0.9).setCollisionGroups(GROUP.world), body) }
    for (const z of [14.15, 16.35]) { for (const [x, y, h] of [[W0.x1 + 0.35, Y + 0.5, 1], [W0.x1 - 1.1, Y / 2 + 0.5, 2.2]]) tube(P, 0xd5dade, x, y, z, 0.045, h); P.push({ geo: unit, color: 0xd5dade, at: [W0.x1 - 0.38, Y + 0.97, z], scale: [1.56, 0.08, 0.08], turn: [0, 0, 0.04] }) }
    const ripples = paint(256, 256, (c) => { c.fillStyle = '#8fd8ee'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#ffffff'; for (const [w, a] of [[7, 0.25], [2.5, 0.8]]) { c.lineWidth = w; c.globalAlpha = a; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { const x = i * 43 + (j * 29 % 31) + ox, y = j * 43 + (i * 37 % 29) + oy, q = 17 + (i * 7 + j * 11) % 9; c.beginPath(); for (let k = 0; k <= 6; k++) { const a = k * Math.PI / 3, r = q * (0.82 + ((i + j * 3 + k % 6) * 13 % 7) * 0.06); c[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r) } c.stroke() } } c.globalAlpha = 1 }, [4, 2.5])
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(W0.x1 - W0.x0, W0.z1 - W0.z0).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x49c3ee, map: ripples, transparent: true, opacity: 0.5, roughness: 0.06, metalness: 0.1, emissive: 0x2fb4f0, emissiveIntensity: 0, depthWrite: false })); surface.position.set((W0.x0 + W0.x1) / 2, W0.y, (W0.z0 + W0.z1) / 2); all.add(surface)
    for (let i = 0; i < 4; i++) { const h = (i + 1) * 0.32, a = 8.8 + i * 0.45; block(stone, -8, h / 2, (a + z0) / 2, 3.6, h, z0 - a); box(P, 0xb98a5c, -8, h + 0.01, a + 0.22, 3.6, 0.02, 0.42) }
    for (const [a, c, b, d] of [[x0, z0, -9.9, z0], [-6.1, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]]) { const w = Math.max(0.08, b - a), l = Math.max(0.08, d - c), x = (a + b) / 2 + (a === b ? (a < -14 ? 0.1 : -0.1) : 0), z = (c + d) / 2 + (c === d ? (c < 18 ? 0.1 : -0.1) : 0); box(glass, 0, x, Y + 0.55, z, w, 1, l); solid(x, Y + 0.6, z, w, 1.2, l); box(gold, 0, x, Y + 1.09, z, w + 0.05, 0.08, l + 0.05); box(gold, 0, x, Y - 0.1, z, w + 0.24, 0.16, l + 0.24) }

    // The roof: the rooms on top, a sunshade, and the helipad
    const TOPS = [[4.2, R + 1.5, 2, 1.8], [9.8, R + 1.5, 2, 1.8], [7, R + 1.35, 2.2, 2.7]]; pierced('x', 0, 1.7, 12.5, R, R + 3.1, TOPS, [[-0.07, 0.14, P, white], [-0.2, 0.12, inside, cream]], -0.26, 0); pierced('x', -10.5, 1.7, 12.5, R, R + 3.1, [], [[0.07, 0.14, P, white], [0.2, 0.12, inside, cream]], 0, 0.26); for (const [x, s] of [[1.7, 1], [12.5, -1]]) pierced('z', x, -10.5, 0, R, R + 3.1, [], [[s * 0.07, 0.14, P, white], [s * 0.2, 0.12, inside, cream]], s > 0 ? 0 : -0.26, s > 0 ? 0.26 : 0)
    box(gold, 0, 7.1, R + 3.18, -5.25, 11.1, 0.2, 10.8); slab(R + 3.04, R + 3.08, 0xf4efe4, 1.8, 12.4, -10.4, -0.1); solid(7.1, R + 3.15, -5.25, 11.1, 0.25, 10.8); for (const s of [[1.63, -5.25, 0.14, 10.8], [12.57, -5.25, 0.14, 10.8], [3.7, 0.07, 4.2, 0.14], [10.4, 0.07, 4.3, 0.14]]) box(gold, 0, s[0], R + 0.1, s[1], s[2], 0.18, s[3]); for (const x of [4.2, 9.8]) window(x, R + 1.5, 0.04, 2, 1.8); door(7, R, -0.13, 2.2, 2.7, 0.2)
    tube(P, grey, 7.4, R + 1.1, 2.1, 0.05, 2); P.push({ geo: new THREE.ConeGeometry(1.5, 0.42, 12), color: 0xf1f5fa, at: [7.4, R + 2.1, 2.1] }); round(7.4, R + 1.1, 2.1, 0.08, 2)
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 11.5).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, emissive: 0xffffff, emissiveIntensity: 0, map: paint(512, 512, (c) => { c.fillStyle = '#2c5282'; c.fillRect(0, 0, 512, 512); for (const [r, w, k] of [[215, 20, '#d9b340'], [190, 6, '#f5efdc']] as const) { c.strokeStyle = k; c.lineWidth = w; c.beginPath(); c.arc(256, 256, r, 0, 7); c.stroke() } c.fillStyle = '#f8fafc'; c.fillRect(191, 181, 32, 153); c.fillRect(289, 181, 32, 153); c.fillRect(191, 245, 130, 28) }) }))
    pad.material.emissiveMap = pad.material.map; if (!pad.material.map) { pad.material.color.set(0x2c5282); pad.material.emissive.set(0) } pad.position.set(-6.4, R + 0.08, -2.5); pad.receiveShadow = true; all.add(pad); solid(-6.4, R - 0.02, -2.5, 11.5, 0.2, 11.5)

    // The fountain and the gazebo on the other side of the path, benches and trees
    { const [x, z] = FOUNTAIN; tube(P, white, x, 0.32, z, 3.4, 0.64); round(x, 0.32, z, 3.4, 0.64); tube(water, 0, x, 0.6, z, 2.95, 0.14); tube(P, white, x, 1.1, z, 0.4, 2.1); round(x, 1.2, z, 0.45, 2.4); gold.push({ geo: new THREE.CylinderGeometry(1.3, 0.65, 0.3, 20), color: 0, at: [x, 1.95, z] }); orb(gold, 0, x, 2.4, z, 0.3) }
    tube(P, white, 14.5, 0.17, 12.2, 3.8, 0.34); round(14.5, 0.17, 12.2, 3.8, 0.34); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, x = 14.5 + Math.cos(a) * 3.1, z = 12.2 + Math.sin(a) * 3.1; tube(P, white, x, 1.8, z, 0.14, 3.1); round(x, 1.8, z, 0.14, 3.1) }
    gold.push({ geo: new THREE.ConeGeometry(5.23, 1.64, 8), color: 0, at: [14.5, 4.1, 12.2] }); { const c: number[] = [0, 0.82 * K, 0]; for (let i = 0; i < 8; i++) c.push(Math.cos(i * Math.PI / 4) * 5.23 * K, -0.82 * K, Math.sin(i * Math.PI / 4) * 5.23 * K); add(RAPIER.ColliderDesc.convexHull(new Float32Array(c))!, 14.5, 4.1, 12.2) }
    for (const [x, z, t] of [[-16.6, 10, 0.05], [20.6, 13, 1.5], [19.4, 21.4, -1.3]]) { box(P, wood, x, 0.5, z, 1.8, 0.12, 0.55, t); for (const s of [-0.72, 0.72]) box(P, wood, x + Math.cos(t) * s, 0.25, z - Math.sin(t) * s, 0.12, 0.5, 0.45, t); solid(x, 0.28, z, 1.8, 0.56, 0.55, t) }
    const trunk = new THREE.CylinderGeometry(0.2, 0.3, 2.2, 8), tree = (x: number, z: number, s: number, i: number) => {
        const leaf = i % 2 ? 0x4f9a4a : 0x3b7d42, t: V3 = [0, i, 0]; P.push({ geo: trunk, color: 0x6b4026, at: [x, 1.1 * s, z], scale: [s, s, s] }, { geo: blob, color: leaf, at: [x, 3 * s, z], scale: [1.32 * s, 1.32 * s, 1.32 * s], turn: t }, { geo: blob, color: leaf, at: [x + 0.55 * s, 3.55 * s, z + 0.36 * s], scale: [0.98 * s, 0.98 * s, 0.98 * s], turn: t }); round(x, 1.5 * s, z, 0.3 * s, 3 * s)
    }; for (const [i, [x, z, s]] of [[21.2, 8.3, 1.05], [21.2, 17.6, 1.1], [20.9, 25.2, 1.05], [6.4, 24.9, 0.95], [6.3, 20, 0.85]].entries()) tree(x, z, s, i)
    const light = buildGrounds({ P, gold, lamps, box, tube, orb, block, solid, round, wall, post, tree, floor })

    // What is in the rooms
    const list: Lists = { inside, outside: P, lamps: bulbs, glass, soft: (x, y, z, w, h, d, t) => { add(RAPIER.ColliderDesc.cuboid(w / 2 * K, h / 2 * K, d / 2 * K), x, y, z, t).setCollisionGroups(GROUP.prop) } }, { fans, screens } = fillRooms(list, K), second = buildHouse({ P, gold, panes, lamps, inside, list, K, floor, box, tube, orb, block, solid, round, pierced, inner, tiles, planks, door, tree, hull: (p) => { add(RAPIER.ColliderDesc.convexHull(new Float32Array(p.map((v) => v * K)))!, 0, 0, 0) }, slope: (x, y, z, len, wide, a) => { world.createCollider(RAPIER.ColliderDesc.cuboid(len / 2 * K, 0.1 * K, wide / 2 * K).setTranslation(x * K, y * K, z * K).setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a)).setFriction(0.9).setCollisionGroups(GROUP.world), body) } }), others: THREE.Vector3[] = []
    for (const o of buildStable({ P, gold, lamps, inside, floor, box, tube, block, solid, round, tiles })) all.add(o)
    fans.push(...second.fans); screens.push(...second.screens); light.push(...second.light); all.add(floor.mesh(bricks))
    const wing: Piece[] = [{ geo: stub, color: 0xc9992e, at: [0, -0.3, 0], scale: [0.16, 0.14, 0.16] }, { geo: stub, color: 0xc9992e, at: [0, -0.12, 0], scale: [0.03, 0.3, 0.03] }]; for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; wing.push({ geo: unit, color: 0x6b4a2c, at: [Math.cos(a) * 0.55, -0.3, -Math.sin(a) * 0.55], scale: [0.85, 0.02, 0.2], turn: [0.12, a, 0] }) }

    // What shines at night
    const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o), strength = { value: 0.1 }, home = glowing(strength), strings = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffc46b, emissiveIntensity: 0.15 }), rooms = std({ color: 0x9cc8e6, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.3, depthWrite: false }), globes = std({ color: 0xfffaf0, emissive: 0xffe9c4, emissiveIntensity: 0.25 }), pond = std({ color: 0x269ef3, roughness: 0.1, emissive: 0x2a9df0, emissiveIntensity: 0 })
    for (const [list, m, cast] of [[P, painted, true], [gold, std({ color: 0xd4a72f, roughness: 0.34, metalness: 0.4 }), true], [panes, rooms, false], [lamps, globes, false], [inside, home, true], [bulbs, strings, false], [water, pond, false], [glass, std({ color: 0xb5ddf7, transparent: true, opacity: 0.4, roughness: 0.08, depthWrite: false }), false]] as const) { const o = new THREE.Mesh(join(list), m); o.castShadow = cast; o.receiveShadow = true; all.add(o) }
    const shine = new THREE.MeshBasicMaterial({ color: 0xffc36b, transparent: true, opacity: 0, visible: false, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, map: paint(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#6a6a6a'); g.addColorStop(1, '#000000'); c.fillStyle = g; c.fillRect(0, 0, 128, 128) }) })
    const pools = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), shine, 12 + light.length); [[-3.3, 11.2, 4], [3.3, 11.2, 4], [-3.3, 16.9, 4.5], [3.3, 16.9, 4.5], [-3.3, 22.6, 4], [3.3, 22.6, 4], [FOUNTAIN[0], FOUNTAIN[1], 6], [14.5, 12.2, 6.5], [-16.7, 8, 4.5], [16.7, 8, 4.5], [26.2, gate, 4], [-8, 8, 3], ...light.map(([x, z]) => [x, z, 4.5])].forEach(([x, z, r], i) => pools.setMatrixAt(i, new THREE.Matrix4().makeScale(r, 1, r).setPosition(x, 0.16 + i * 0.004, z))); pools.computeBoundingSphere(); all.add(pools)
    const spin = fans.map((p) => { const o = new THREE.Mesh(join(wing), home); o.position.set(...p); all.add(o); return o }), own = { value: 0 }; let skin: THREE.Material | null = null
    const local = (p: THREE.Vector3) => { const q = into(p.x, p.z); return { x: q.x, y: (p.y - KERB) / K, z: q.z } }, roof = (r: string) => !r || ['Terrace', 'Balcony', 'Roof deck', 'Roof garden', 'Bridge', 'Swimming pool'].includes(r)
    const named = (q: { x: number; y: number; z: number }) => q.z > BACK && q.z < BEHIND && Math.abs(q.x) < SIDE && q.y < 9 ? q.y < TALL - 0.3 ? 'Garage' : 'Roof garden' : q.x > DECK.x0 && q.x < DECK.x1 && q.z > DECK.z0 && q.z < DECK.z1 && q.y < 5 ? 'Swimming pool' : roomAt(q.x, q.y, q.z) || houseRoom(q.x, q.y, q.z)
    const beds = [...BEDS, ...HOUSE_BEDS].map(({ x, y, z, turn, w }) => { const at = (a: number, h: number, b: number) => villaAt(x + (a * Math.cos(turn) + b * Math.sin(turn)) / K, y + h / K, z + (b * Math.cos(turn) - a * Math.sin(turn)) / K); return { lie: at(w / 4, 0.7, 2.04), middle: at(0, 0.6, 1.05), side: at(w / 2 + 0.55, 0.02, 1.35), yaw: YAW + turn, wide: w } })
    const pans = makeStove(() => glowing(strength)); pans.root.position.set(STOVE.x, STOVE.y, STOVE.z); pans.root.scale.setScalar(1 / K); all.add(pans.root)
    const stove = { top: villaAt(STOVE.x - 0.2 / K, STOVE.y, STOVE.z), stand: villaAt(STOVE.x - 0.24 / K, G, STOVE.z + 0.72 / K), yaw: YAW + Math.PI, show: pans.show }
    return {
        /** for the family, and what it uses. */
        at: villaAt, yaw: YAW, paint: glowing(strength), feet: others, screens,
        fleet, beds, stove, /** the car court, for cars that are bought */ bays: BAYS.map(({ x, z }) => ({ at: villaAt(x, 0.06, z), yaw: YAW })), /** anywhere on its land, also outdoors */ grounds: (p: THREE.Vector3) => { const q = into(p.x, p.z); return onGrounds(q.x, q.z) }, door: { at: villaAt(0, 0.15, 15.5), yaw: YAW + Math.PI }, // where a game begins: on the path, looking at the house
        night(k: number) { strength.value = 0.2 + k * 0.32; strings.emissiveIntensity = 0.15 + k * 2.2; globes.emissiveIntensity = 0.25 + k * 2.6; pond.emissiveIntensity = k * 0.45; surface.material.emissiveIntensity = k * 0.55; pad.material.emissiveIntensity = k * 0.5; shine.opacity = k * 0.8; shine.visible = k > 0.02 },
        /** The room these feet are in; nothing outside. */
        room: (p: THREE.Vector3) => named(local(p)),
        /** Whether that is in the Garden House. */
        second: (p: THREE.Vector3) => { const q = local(p); return !!houseRoom(q.x, q.y, q.z) },
        /** How high the water stands where these feet are; null on dry land. */
        water(p: THREE.Vector3) { const q = local(p); return q.x > POOL.x0 && q.x < POOL.x1 && q.z > POOL.z0 && q.z < POOL.z1 && q.y < POOL.y ? KERB + POOL.y * K : null },
        /** Whether there is a ceiling overhead, so that the camera keeps close. */
        under: (p: THREE.Vector3) => !roof(named(local(p))),
        /** Each picture: doors open, fans turn, and the player is lit as the room is. */
        live(feet: THREE.Vector3, body: THREE.Mesh, dt: number) {
            const q = local(feet), near = Math.abs(q.x) < 80 && Math.abs(q.z) < 80; if (!near && own.value < 0.01) return
            const all = [q, ...others.map(local)]; for (const d of doors) { const to = all.some((o, i) => Math.hypot(o.x - d.at.x, o.z - d.at.z) < (i ? 2.2 : 4) && Math.abs(o.y - d.at.y) < 2) ? 1 : 0; d.open = damp(d.open, to, 6, dt); d.leaves[0].rotation.y = d.open * 1.5; d.leaves[1].rotation.y = -d.open * 1.5 }
            { const to = Math.abs(q.z - gate) < 7 && Math.abs(q.x - SIDE) < 13 && q.y < 4 ? 1 : 0; lifted = damp(lifted, to, 4, dt); shutter.scale.y = 1 - 0.95 * lifted; if (ripples) { ripples.offset.x += dt * 0.022; ripples.offset.y += dt * 0.014 } }
            for (const o of spin) o.rotation.y += dt * 5
            if (!skin) { skin = glowing(own); body.material = skin } own.value = damp(own.value, roof(named(q)) ? 0 : strength.value, 8, dt)
        },
    }
}
/** Places at the villa, in the city's metres: to keep its gate free, and for the tests. */
export const villaAt = (x: number, y: number, z: number) => { const p = out(x, z); return new THREE.Vector3(p.x, KERB + y * K, p.z) }
