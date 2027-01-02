import * as THREE from 'three'
import type { RAPIER } from './physics.ts'
import type { CityData } from './city.ts'
import { painted } from './mesh.ts'
import { paint } from './props.ts'
import { Kit, poster } from './kit.ts'

/** An airfield on its own island in the bay, for the airliner: a runway from south to north, an apron beside it, and a causeway from Marine Drive. In metres: x to the east, z to the south. */
export const AIRPORT = 'Back Bay Airport'
const X = -748, Z = -20, KERB = 0.14, WIDE = 30, NORTH = -610, SOUTH = 62, APRON = { x1: 74, z0: -62, z1: 34 }, WAY = 5.2, SHORE = 205 // half the width of the runway's island, its ends; the apron; half the width of the causeway, and where it meets the promenade
const HELI = [47, -49], OLD = [54, -31]
const ROAD = { z0: Z - WAY, z1: Z + WAY }
/** Solid ground in the sea. by: this far inside it. */
export const onIsle = (x: number, z: number, by = 0) => { const a = x - X, b = z - Z; return Math.abs(a) < WIDE - by && b > NORTH + by && b < SOUTH - by || a >= WIDE - by && a < APRON.x1 - by && b > APRON.z0 + by && b < APRON.z1 - by || a >= APRON.x1 - by && a < SHORE && Math.abs(b) < WAY - by }
/** The pieces of a stretch of the sea wall that stay when the causeway goes through it. */
export function cutShore(a: THREE.Vector2, b: THREE.Vector2): [THREE.Vector2, THREE.Vector2][] {
    if (Math.abs((a.x + b.x) / 2 - X - SHORE) > 60) return [[a, b]]; const at = (z: number) => a.clone().lerp(b, (z - a.y) / (b.y - a.y)), lo = Math.min(a.y, b.y), hi = Math.max(a.y, b.y); if (hi <= ROAD.z0 || lo >= ROAD.z1) return [[a, b]]
    const out: [THREE.Vector2, THREE.Vector2][] = [], down = a.y < b.y; if (lo < ROAD.z0) out.push(down ? [a, at(ROAD.z0)] : [at(ROAD.z0), b]); if (hi > ROAD.z1) out.push(down ? [at(ROAD.z1), b] : [a, at(ROAD.z1)]); return out
}
/** Nothing stands where the causeway meets the promenade; the airport is on the map. Doing it twice changes nothing. */
export function clearAirport(data: CityData) {
    if (data.isle) return; for (const t of data.tiles) t.things = t.things.filter(([x, z]) => !(x / 10 < X + SHORE + 14 && x / 10 > X + SHORE - 12 && Math.abs(z / 10 - Z) < WAY + 2.5))
    const ring = (x0: number, z0: number, x1: number, z1: number) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].flatMap(([x, z]) => [Math.round((X + x) * 10), Math.round((Z + z) * 10)]); data.isle = { land: [ring(-WIDE, NORTH, WIDE, SOUTH), ring(WIDE - 1, APRON.z0, APRON.x1, APRON.z1), ring(APRON.x1 - 1, -WAY, SHORE + 2, WAY)], runway: ring(-19, NORTH + 12, 19, SOUTH - 8) }
    data.places.push({ name: AIRPORT, x: Math.round((X + SHORE + 8) * 10), z: Z * 10 })
}

export function buildAirport(scene: THREE.Object3D, world: RAPIER.World) {
    const kit = new Kit(scene, world, { x: X, z: Z, yaw: 0 }, KERB, ['ground', 'lamps', 'blue', 'glass']), deck = 0xb9b3a6, stone = 0x9c9486, tar = 0x43474c, white = 0xf4f4f0, yellow = 0xf2c312, orange = 0xe0702a, red = 0xc8321f, signs: THREE.BufferGeometry[] = []
    const slab = (x0: number, z0: number, x1: number, z1: number, color = deck) => { const nx = Math.ceil((x1 - x0) / 45), nz = Math.ceil((z1 - z0) / 45), w = (x1 - x0) / nx, d = (z1 - z0) / nz; for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) kit.solid(x0 + (i + 0.5) * w, -1.25, z0 + (k + 0.5) * d, w, 2.5, d); kit.box('ground', color, (x0 + x1) / 2, -1.25, (z0 + z1) / 2, x1 - x0, 2.5, z1 - z0) }
    slab(-WIDE, NORTH, WIDE, SOUTH); slab(WIDE, APRON.z0, APRON.x1, APRON.z1); slab(APRON.x1, -WAY, SHORE, WAY)
    const flat = (color: number, x: number, z: number, w: number, d: number, y = 0.012, t = 0) => kit.box('ground', color, x, y, z, w, 0.016, d, t)
    // the runway: numbers, bars at both ends, a line along the middle, lights
    const a = NORTH + 12, b = SOUTH - 8; flat(tar, 0, (a + b) / 2, 38, b - a, 0.008); for (const s of [-1, 1]) flat(white, s * 17.6, (a + b) / 2, 0.7, b - a, 0.02); for (let z = a + 62; z < b - 66; z += 30) flat(white, 0, z + 8, 0.7, 17, 0.02)
    for (const [z, s] of [[a, 1], [b, -1]]) { for (let i = 0; i < 10; i++) flat(white, (i - 4.5) * 3.4, z + s * 9, 1.7, 13, 0.02); for (const x of [-7, 7]) flat(white, x, z + s * 78, 4.4, 20, 0.02); for (const x of [-12, -9, -6, 6, 9, 12]) flat(white, x, z + s * 104, 1.6, 12, 0.02) }
    const digits = (text: string, z: number, turn: number) => { const g = new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2).rotateY(turn).translate(0, 0.032, z), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, map: paint(128, 128, (c) => { c.fillStyle = '#f4f4f0'; c.font = '800 104px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 64, 70) }) })); m.receiveShadow = true; kit.root.add(m) }; digits('36', b - 24, 0); digits('18', a + 24, Math.PI)
    for (let z = a; z <= b; z += 20) for (const s of [-1, 1]) { kit.tube('ground', 0x3a3d42, s * 20, 0.1, z, 0.09, 0.2); kit.orb('lamps', 0xffffff, s * 20, 0.24, z, 0.13) } for (let i = -8; i <= 8; i++) for (const z of [a - 2, b + 2]) kit.orb('blue', 0xffffff, i * 2.3, 0.16, z, 0.12)
    // taxi lines over the apron, the causeway with its middle line
    flat(tar, 52, -14, 43.5, 95.5, 0.006); flat(yellow, 15, 0, 30, 0.28, 0.03); flat(yellow, 42, 0, 26, 0.28, 0.024); for (const z of [-34, -48]) { flat(yellow, 52, z, 26, 0.24, 0.024); flat(white, 63, z, 0.24, 9, 0.024) } flat(0x565a5f, (APRON.x1 + SHORE) / 2, 0, SHORE - APRON.x1, 7.4, 0.01); for (let x = APRON.x1 + 4; x < SHORE - 3; x += 8) flat(white, x, 0, 3.6, 0.16, 0.022)
    // a low wall all around; above it nobody gets through either, because there is only the sea
    const wall = (x0: number, z0: number, x1: number, z1: number, high = 2.8) => { const w = Math.max(0.35, x1 - x0), d = Math.max(0.35, z1 - z0), x = (x0 + x1) / 2, z = (z0 + z1) / 2; kit.box('ground', 0xd9d3c4, x, 0.4, z, w, 0.8, d); kit.box('ground', stone, x, 0.83, z, w + 0.12, 0.08, d + 0.12); const n = Math.ceil(Math.max(w, d) / 60); for (let i = 0; i < n; i++) kit.solid(w > d ? x0 + (i + 0.5) * w / n : x, high / 2, w > d ? z : z0 + (i + 0.5) * d / n, w > d ? w / n : w, high, w > d ? d : d / n) }
    const e = 0.2; wall(-WIDE + e, NORTH, -WIDE + e, SOUTH); wall(-WIDE, NORTH + e, WIDE, NORTH + e, 0.87); wall(-WIDE, SOUTH - e, WIDE, SOUTH - e, 0.87); wall(WIDE - e, NORTH, WIDE - e, APRON.z0); wall(WIDE - e, APRON.z1, WIDE - e, SOUTH); wall(WIDE, APRON.z0 + e, APRON.x1, APRON.z0 + e); wall(WIDE, APRON.z1 - e, APRON.x1, APRON.z1 - e); wall(APRON.x1 - e, APRON.z0, APRON.x1 - e, -WAY); wall(APRON.x1 - e, WAY, APRON.x1 - e, APRON.z1); for (const s of [-1, 1]) wall(APRON.x1, s * (WAY - e), SHORE - 0.2, s * (WAY - e))
    for (let x = APRON.x1 + 12; x < SHORE - 8; x += 22) for (const s of [-1, 1]) { kit.tube('ground', 0x6d7276, x, 2.4, s * (WAY - 0.25), 0.07, 4.8); kit.box('ground', 0x6d7276, x, 4.8, s * (WAY - 0.9), 0.1, 0.08, 1.4); kit.box('lamps', 0xffffff, x, 4.73, s * (WAY - 1.5), 0.24, 0.08, 0.5); kit.box('ground', stone, x, -1.6, s * (WAY - 1), 1.6, 1.8, 1.2) }
    // the terminal: one tall hall with a glass front, open to look at only
    { const x = 53, z = 21, w = 30, d = 11, h = 7.2; kit.block('ground', 0xf1ece0, x, h / 2, z, w, h, d); kit.box('ground', orange, x, h + 0.25, z, w + 2, 0.5, d + 2.4); kit.box('ground', 0xfaf8f0, x, h + 0.62, z, w + 1, 0.26, d + 1.4); kit.box('glass', 0xffffff, x, 3, z - d / 2 - 0.03, w - 2, 5, 0.1); for (let i = 0; i <= 10; i++) kit.box('ground', 0xfaf8f0, x - w / 2 + 1 + i * (w - 2) / 10, 3, z - d / 2 - 0.1, 0.16, 5.2, 0.16); kit.box('ground', 0xfaf8f0, x, 2.7, z - d / 2 - 0.1, w - 2, 0.14, 0.16)
        for (const k of [-1, 1]) { kit.tube('ground', 0xfaf8f0, x + k * 15.2, 3.6, z - 6.4, 0.2, 7.2); kit.round(x + k * 15.2, 3.6, z - 6.4, 0.22, 7.2) } kit.box('ground', 0x1b2a44, x, 6.3, z - d / 2 - 0.16, 17, 1.35, 0.14); signs.push(poster(x, 6.3, z - d / 2 - 0.25, 16.8, 1.25, [0, 0, 1, 0.5], true)); kit.box('ground', 0x1b2a44, x + w / 2 + 0.1, 4.4, z, 0.14, 1.4, 9.4); signs.push(poster(0, 0, 0, 9, 1.1, [0, 0.5, 1, 1]).rotateY(Math.PI / 2).translate(x + w / 2 + 0.2, 4.4, z)) }
    { // the tower
        const x = 64, z = -53; kit.block('ground', 0xf1ece0, x, 7, z, 3.6, 14, 3.6); for (const y of [3, 7, 11]) kit.box('ground', orange, x, y, z, 3.7, 0.5, 3.7); kit.list.ground.push({ geo: new THREE.CylinderGeometry(3.5, 2.3, 1.4, 8), color: 0xfaf8f0, at: [x, 14.6, z] }); kit.list.glass.push({ geo: new THREE.CylinderGeometry(3.7, 3.2, 2.2, 8), color: 0xffffff, at: [x, 16.3, z] }); kit.list.ground.push({ geo: new THREE.CylinderGeometry(4, 4, 0.5, 8), color: orange, at: [x, 17.6, z] }); kit.tube('ground', 0x6d7276, x, 19.6, z, 0.07, 3.6); kit.orb('lamps', 0xffffff, x, 21.5, z, 0.22); kit.solid(x, 16, z, 6.6, 4, 6.6)
    }
    { // what stands about: a tug with two trailers, cases, cones, the wind sock
        const tug = (x: number, z: number) => { kit.box('ground', yellow, x, 0.55, z, 2.3, 0.6, 1.3); kit.box('ground', 0x2a2d31, x - 0.4, 1.05, z, 0.5, 0.5, 1); kit.box('ground', yellow, x + 0.5, 1.7, z, 1.3, 0.1, 1.3); for (const k of [-0.55, 0.55]) { kit.box('ground', 0x2a2d31, x + 1.05, 1.25, z + k, 0.07, 0.9, 0.07); for (const o of [-0.7, 0.7]) kit.list.ground.push({ geo: new THREE.CylinderGeometry(0.28, 0.28, 0.2, 14), color: 0x15171a, at: [x + o, 0.28, z + k * 1.15], turn: [Math.PI / 2, 0, 0] }) } kit.solid(x, 0.9, z, 2.4, 1.8, 1.4) }; tug(44, 6.4)
        for (const [i, x] of [47.4, 50.6].entries()) { kit.box('ground', 0x6d7276, x, 0.5, 6.4, 2.6, 0.12, 1.5); kit.box('ground', 0x2a2d31, x - 1.5, 0.45, 6.4, 0.6, 0.07, 0.07); for (const k of [-0.6, 0.6]) for (const o of [-0.8, 0.8]) kit.list.ground.push({ geo: new THREE.CylinderGeometry(0.2, 0.2, 0.14, 12), color: 0x15171a, at: [x + o, 0.2, 6.4 + k], turn: [Math.PI / 2, 0, 0] }); for (let n = 0; n < 6; n++) kit.box('ground', [0xb3231d, 0x2f4f77, 0x3f5b46, 0x7b5430, 0x24262a, 0xd8a24a][(n + i * 2) % 6], x - 0.8 + (n % 3) * 0.8, 0.84 + Math.floor(n / 3) * 0.5, 6.4 + (n % 2 - 0.5) * 0.2, 0.66, 0.5, 1); kit.solid(x, 0.9, 6.4, 2.6, 1.8, 1.5) }
        for (const [x, z] of [[30, 9], [30, -9], [34, -24], [34, 11]]) { kit.list.ground.push({ geo: new THREE.ConeGeometry(0.22, 0.7, 12), color: orange, at: [x, 0.36, z] }); kit.box('ground', 0x2a2d31, x, 0.03, z, 0.5, 0.06, 0.5) }
        const x = -25, z = 20; kit.tube('ground', 0xf4f4f0, x, 3, z, 0.07, 6); kit.round(x, 3, z, 0.12, 6); for (let i = 0; i < 5; i++) kit.list.ground.push({ geo: new THREE.CylinderGeometry(0.42 - i * 0.05, 0.47 - i * 0.05, 0.62, 14), color: i % 2 ? white : red, at: [x + Math.sin(0.5) * (0.4 + i * 0.6), 5.8 - i * 0.05, z - Math.cos(0.5) * (0.4 + i * 0.6)], turn: [-Math.PI / 2 + 0.08, 0, -0.5] })
    }
    { // where the blue helicopter and the old plane stand
        const ring = new THREE.Mesh(new THREE.CircleGeometry(4.3, 40).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(HELI[0], 0.045, HELI[1]), new THREE.MeshStandardMaterial({ roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, map: paint(256, 256, (c) => { c.fillStyle = '#2b4c7c'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#f3efe4'; c.lineWidth = 12; c.beginPath(); c.arc(128, 128, 114, 0, 7); c.stroke(); c.fillStyle = '#f3efe4'; c.font = '800 150px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('H', 128, 136) }) })); ring.receiveShadow = true; kit.root.add(ring)
    }
    const words = paint(1024, 256, (c) => { c.fillStyle = '#1b2a44'; c.fillRect(0, 0, 1024, 256); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fbf4e0'; c.font = '800 92px "Barlow Condensed", system-ui'; c.fillText('BACK BAY AIRPORT', 512, 68, 980); c.font = '800 96px "Barlow Condensed", system-ui'; c.fillText('BACK BAY AIRPORT', 512, 196, 980) })
    const sign = new THREE.MeshStandardMaterial({ map: words, color: words ? 0xffffff : 0x1b2a44, roughness: 0.6, emissive: words ? 0xffffff : 0, emissiveMap: words, emissiveIntensity: 0 }), lamps = new THREE.MeshStandardMaterial({ color: 0xfff6dd, emissive: 0xffe0a0, emissiveIntensity: 0.1 }), blue = new THREE.MeshStandardMaterial({ color: 0x9be0b0, emissive: 0x2bd070, emissiveIntensity: 0.2 }), glass = new THREE.MeshStandardMaterial({ color: 0x35505e, roughness: 0.12, metalness: 0.3, emissive: 0xffdca0, emissiveIntensity: 0 })
    kit.mesh('ground', painted); kit.mesh('lamps', lamps, false); kit.mesh('blue', blue, false); kit.mesh('glass', glass, false); for (const g of signs) kit.root.add(new THREE.Mesh(g, sign))
    return {
        /** Where the airliner stands: at the southern end of the runway, with all of it ahead. */
        stand: { at: kit.at(0, 0, 14), yaw: Math.PI }, inside: onIsle,
        /** The blue helicopter and the old plane, on the apron. */
        more: [{ kind: 'heli' as const, at: kit.at(HELI[0], 0, HELI[1]), yaw: -Math.PI / 2, dress: { colour: 0x1763d6, name: 'blue helicopter' } }, { kind: 'plane' as const, at: kit.at(OLD[0], 0, OLD[1]), yaw: -Math.PI / 2, dress: { colour: 0xb3231d, name: 'old plane' } }],
        night(k: number) { lamps.emissiveIntensity = 0.1 + k * 3; blue.emissiveIntensity = 0.2 + k * 2.6; glass.emissiveIntensity = k * 0.7; sign.emissiveIntensity = k * 0.8 },
    }
}
