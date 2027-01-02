import * as THREE from 'three'
import type { RAPIER } from './physics.ts'
import type { CityData } from './city.ts'
import { painted } from './mesh.ts'
import { paint } from './props.ts'
import { SPEC, showcase, type Kind } from './vehicle.ts'
import { glowing } from './villa.ts'
import { Kit, outline, poster, within, type Spot } from './kit.ts'

/** The car showroom on Marine Drive, next to the Golden Villa. +z looks at the sea. */
export const SHOWROOM = 'Marine Motors', SPOT: Spot = { x: -464.6, z: -59.2, yaw: Math.atan2(-0.9906, -0.137) }
/** What is sold there, and for how much. */
export const PRICES = { sport: 7500, suv: 4800, car: 2500, bike: 1200 } satisfies Partial<Record<Kind, number>>
export type Sold = keyof typeof PRICES
export const NAMES: Record<Sold, string> = { sport: 'Sports car', suv: 'Off-roader', car: 'City car', bike: 'Motorbike' }
export const PAINTS = [['Red', 0xc4161c], ['White', 0xf4f4f0], ['Black', 0x1b1d21], ['Blue', 0x1f5fe0], ['Yellow', 0xf2c312], ['Green', 0x1f7a4d], ['Orange', 0xf07a1a], ['Silver', 0xaeb4ba]] as const
/** A car of the player's own. Those from the showroom are a little faster than the ones in the street. */
export type Owned = { kind: Sold; colour: number }
export const TUNED = 1.12, TRIAL = 120 // and how long a test drive takes, in seconds
export const isOwned = (o: unknown): o is Owned => !!o && typeof o === 'object' && typeof (o as Owned).kind === 'string' && Object.hasOwn(PRICES, (o as Owned).kind) && PAINTS.some(([, c]) => c === (o as Owned).colour)
export const RED = PAINTS[0][1]

const KERB = 0.14, X = 13, BACK = -12.4, FRONT = 7.4, HIGH = 6.2, DISC = 0.2, TURN = 2.7
/** The turntables, and what stands on each at first. */
const STANDS: { x: number; z: number; kind: Sold; paint: number }[] = [{ x: 0, z: -1.6, kind: 'sport', paint: 0 }, { x: -8.8, z: 3.9, kind: 'car', paint: 1 }, { x: -8.8, z: -2.5, kind: 'suv', paint: 5 }, { x: -8.8, z: -8.9, kind: 'sport', paint: 4 }, { x: 8.8, z: 3.9, kind: 'bike', paint: 6 }, { x: 8.8, z: -2.5, kind: 'suv', paint: 2 }, { x: 8.8, z: -8.9, kind: 'car', paint: 3 }]
/** Where the pictures for the walls are on the sheet of words. */
const ART = [[544, 232], [544, 496], [544, 760]]
const LINES = ['Welcome to Marine Motors! Walk up to any car, and press E.', 'The sports car? It is faster than the trains, and much louder.', 'Take one for a drive. Two minutes, no money. Bring all of it back, please.', 'What you buy stands in the car court of your villa. We even polish it.', 'Ours run a little faster than those in the street. It is the wax.']

/** The block that stood there goes; the showroom is on the map. Doing it twice changes nothing. */
export function clearShowroom(data: CityData) {
    if (data.places.some((p) => p.name === SHOWROOM)) return
    for (const t of data.tiles) t.homes = t.homes.filter(({ p }) => { let x = 0, z = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1] } const q = within(SPOT, { x: x / p.length / 5, z: z / p.length / 5 }); return Math.abs(q.x) > X || Math.abs(q.z) > X })
    const S = data.tile; data.tiles.find((t) => t.x === Math.floor(SPOT.x / S) && t.z === Math.floor(SPOT.z / S))!.homes.push({ p: outline(SPOT, [[-X, BACK], [X, BACK], [X, FRONT], [-X, FRONT]]), f: 2, s: 0, c: 'f4f5f6', g: 1, own: 1 })
    const [x, z] = outline(SPOT, [[0, 14]]); data.places.push({ name: SHOWROOM, x, z })
}

export function buildShowroom(scene: THREE.Object3D, world: RAPIER.World) {
    const kit = new Kit(scene, world, SPOT, KERB, ['outside', 'inside', 'gold', 'glass', 'lamps', 'neon']), white = 0xf4f5f6, black = 0x1a1c22, grey = 0x8d959c, red = 0xc4161c, D = FRONT - BACK, mid = (FRONT + BACK) / 2
    // floor, back and side walls, roof
    kit.block('outside', 0xc9ccd0, 0, -0.06, 0.15, X * 2 + 0.6, 0.24, 25.3); kit.box('inside', 0xe9ebed, 0, 0.065, mid, X * 2 - 0.3, 0.02, D - 0.2); for (let i = 1; i < 9; i++) kit.box('inside', 0xd2d6da, -X + i * X * 2 / 9, 0.078, mid, 0.04, 0.006, D - 0.3); for (let i = 1; i < 7; i++) kit.box('inside', 0xd2d6da, 0, 0.078, BACK + i * D / 7, X * 2 - 0.4, 0.006, 0.04)
    kit.block('outside', white, 0, HIGH / 2, BACK, X * 2 + 0.3, HIGH, 0.3); kit.box('inside', 0x23262d, 0, HIGH / 2, BACK + 0.18, X * 2 - 0.2, HIGH, 0.06)
    for (const s of [-1, 1]) { kit.block('outside', white, s * X, HIGH / 2, mid, 0.3, HIGH, D); kit.box('inside', 0xe3e6e9, s * (X - 0.18), HIGH / 2, mid, 0.06, HIGH, D - 0.2); for (let i = 0; i < 3; i++) kit.box('inside', black, s * (X - 0.23), 3, STANDS[i + 1].z, 0.05, 2.76, 4.76) }
    kit.block('outside', white, 0, HIGH + 0.35, mid + 0.9, X * 2 + 1.6, 0.7, D + 2.6); kit.box('inside', 0xf4f5f6, 0, HIGH - 0.02, mid, X * 2 - 0.2, 0.04, D); kit.box('gold', 0, 0, HIGH + 0.1, FRONT + 2.24, X * 2 + 1.7, 0.16, 0.1); kit.box('outside', black, 0, HIGH + 1.8, FRONT + 1.93, 17, 2.2, 0.5); kit.solid(0, HIGH + 1.8, FRONT + 1.93, 17, 2.2, 0.5)
    // the front: glass from floor to ceiling, and a wide way in
    const DOOR = 2.6; for (const s of [-1, 1]) {
        const w = X - DOOR, x = s * (DOOR + w / 2); kit.box('glass', 0xffffff, x, 2.95, FRONT, w, 5.7, 0.06); kit.solid(x, HIGH / 2, FRONT, w, HIGH, 0.2); for (let i = 0; i <= 4; i++) kit.box('outside', black, s * (DOOR + i * w / 4), HIGH / 2, FRONT, i ? 0.12 : 0.26, HIGH, 0.26); for (const y of [0.16, 3.4, HIGH - 0.2]) kit.box('outside', black, x, y, FRONT, w, 0.14, 0.2)
        kit.tube('outside', white, s * (X - 0.2), HIGH / 2, FRONT + 1.7, 0.26, HIGH); kit.round(s * (X - 0.2), HIGH / 2, FRONT + 1.7, 0.28, HIGH); kit.box('outside', 0x3a3f48, s * 3.5, 0.34, FRONT + 1.5, 1.2, 0.6, 1.2); kit.solid(s * 3.5, 0.34, FRONT + 1.5, 1.2, 0.6, 1.2); kit.orb('outside', 0x3b7d42, s * 3.5, 1.1, FRONT + 1.5, 0.66)
    }
    kit.box('outside', black, 0, 4.9, FRONT, DOOR * 2, 2.6, 0.2); kit.solid(0, 4.9, FRONT, DOOR * 2, 2.6, 0.2); kit.box('outside', 0x8c2f2a, 0, 0.07, FRONT + 1.6, 4, 0.03, 3.4)
    for (const x of [-9, -3, 3, 9]) for (const z of [-9.5, -4.5, 0.5, 5]) kit.box('lamps', 0xffffff, x, HIGH - 0.07, z, 3.4, 0.06, 0.24)
    kit.box('neon', red, 0, 4.35, BACK + 0.26, 15, 0.08, 0.08); kit.box('neon', red, 0, 1.9, BACK + 0.26, 15, 0.08, 0.08)
    // the desk, and somewhere to sit
    kit.block('inside', white, 0, 0.55, -8.9, 3.6, 1.05, 0.9); kit.box('inside', 0x6b4a2c, 0, 1.11, -8.9, 3.9, 0.07, 1.1); kit.box('inside', red, 0, 0.5, -8.43, 3.4, 0.12, 0.03); kit.box('inside', black, 0.9, 1.4, -8.95, 0.7, 0.45, 0.05); kit.box('inside', grey, 0.9, 1.17, -8.95, 0.1, 0.1, 0.1)
    for (const s of [-1, 1]) { kit.block('inside', 0x3a3f48, s * 4.4, 0.32, -10.9, 2.2, 0.5, 0.9); kit.box('inside', 0x3a3f48, s * 4.4, 0.75, -11.3, 2.2, 0.6, 0.2) }
    // the turntables
    for (const { x, z } of STANDS) { kit.tube('inside', 0x3a3f48, x, DISC / 2, z, TURN, DISC); kit.round(x, DISC / 2, z, TURN, DISC); kit.tube('neon', 0xffffff, x, 0.1, z, TURN + 0.04, 0.05); kit.round(x, 0.9, z, 1.55, 1.6, true) }

    // the words: the name outside and inside, and a plate with the price beside each turntable
    const words = paint(1024, 1024, (c) => {
        c.fillStyle = '#16181d'; c.fillRect(0, 0, 1024, 1024); c.textBaseline = 'middle'; c.textAlign = 'center'; const say = (t: string, x: number, y: number, size: number, k: string, wide = 980) => { c.font = `800 ${size}px "Barlow Condensed", system-ui`; c.fillStyle = k; c.fillText(t, x, y, wide) }
        say('MARINE MOTORS', 512, 68, 128, '#fff8e8'); say('CARS FOR THE CITY OF DREAMS', 512, 176, 64, '#ff5a50'); for (const [i, k] of (Object.keys(PRICES) as Sold[]).entries()) { const y = 224 + i * 130; c.fillStyle = '#fbfbf8'; c.fillRect(0, y, 512, 124); c.fillStyle = '#c4161c'; c.fillRect(0, y, 14, 124); say(NAMES[k], 262, y + 42, 62, '#1a1c22', 460); say('₹' + PRICES[k].toLocaleString('en-IN'), 262, y + 92, 56, '#c4161c', 460) }
        // three pictures for the walls: a car by the sea, in the evening, by day and at night
        for (const [i, [sky, low, sun, body, a, b]] of ([['#3b2a5c', '#f08a4b', '#ffe3a0', '#16181d', 'BORN FOR', 'MARINE DRIVE'], ['#2f7fc4', '#cfe9f5', '#fff6c8', '#c4161c', 'ANY ROAD.', 'ANY RAIN.'], ['#0b1026', '#2a3a72', '#f4f2e4', '#f2c312', 'THE CITY', 'NEVER SLEEPS']] as const).entries()) {
            const [x, y] = ART[i], g = c.createLinearGradient(0, y, 0, y + 176); g.addColorStop(0, sky); g.addColorStop(1, low); c.fillStyle = g; c.fillRect(x, y, 448, 252); c.fillStyle = sun; c.beginPath(); c.arc(x + 350, y + 120, 34, 0, 7); c.fill(); c.fillStyle = sky; for (let k = 0; k < 9; k++) c.fillRect(x + k * 34, y + 176 - 22 - (k * 37 % 5) * 9, 30, 60); c.fillStyle = '#22262e'; c.fillRect(x, y + 176, 448, 76); c.fillStyle = '#e9e4d2'; for (let k = 0; k < 6; k++) c.fillRect(x + 12 + k * 78, y + 232, 44, 5)
            c.fillStyle = body; c.beginPath(); c.moveTo(x + 196, y + 204); c.lineTo(x + 198, y + 172); c.lineTo(x + 240, y + 166); c.lineTo(x + 276, y + 138); c.lineTo(x + 338, y + 138); c.lineTo(x + 374, y + 168); c.lineTo(x + 424, y + 178); c.lineTo(x + 430, y + 204); c.fill(); c.fillStyle = '#bfe0ea'; c.beginPath(); c.moveTo(x + 256, y + 166); c.lineTo(x + 281, y + 145); c.lineTo(x + 333, y + 145); c.lineTo(x + 358, y + 167); c.fill(); for (const w of [240, 384]) { c.fillStyle = '#0d0e11'; c.beginPath(); c.arc(x + w, y + 204, 20, 0, 7); c.fill(); c.fillStyle = '#aeb4ba'; c.beginPath(); c.arc(x + w, y + 204, 10, 0, 7); c.fill() }
            say(a, x + 120, y + 44, 46, '#fff8e8', 200); say(b, x + 120, y + 88, 46, '#fff8e8', 210)
        }
    }), lit = new THREE.MeshStandardMaterial({ map: words, color: words ? 0xffffff : 0x16181d, roughness: 0.5, emissive: words ? 0xffffff : 0, emissiveMap: words, emissiveIntensity: 0.12 })
    const show = (g: THREE.BufferGeometry) => { const o = new THREE.Mesh(g, lit); kit.root.add(o) }; show(poster(0, HIGH + 1.8, FRONT + 2.2, 15.5, 1.95, [0, 0, 1, 0.128])); show(poster(0, 3.35, BACK + 0.25, 11, 1.4, [0, 0, 1, 0.128])); show(poster(0, 2.3, BACK + 0.25, 7.6, 0.6, [0.1, 0.132, 0.9, 0.212])); show(poster(0, 4.6, FRONT + 0.12, 4.9, 0.62, [0, 0, 1, 0.128]))
    for (const s of [-1, 1]) for (const [i, [x, y]] of ART.entries()) show(poster(s * (X - 0.27), 3, STANDS[i + 1].z, 4.6, 2.6, [x / 1024, y / 1024, (x + 448) / 1024, (y + 252) / 1024], false, -s * Math.PI / 2))
    for (const s of STANDS) { const o = s.x ? -Math.sign(s.x) : 0, x = s.x + o * 2.95, z = s.z + (o ? 1.5 : 3.05), i = Object.keys(PRICES).indexOf(s.kind), y = 224 + i * 130, turn = o * Math.PI / 2; kit.tube('inside', grey, x, 0.5, z, 0.03, 0.9); show(poster(x, 1.1, z, 0.95, 0.24, [0, y / 1024, 0.5, (y + 124) / 1024], false, turn)); kit.box('inside', black, x - o * 0.02, 1.1, z - (o ? 0 : 0.02), 1, 0.29, 0.02, turn) }

    const strength = { value: 0.25 }, neon = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xff8078, emissiveIntensity: 0.3 }), lamps = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e0, emissiveIntensity: 0.9 })
    kit.mesh('outside', painted); kit.mesh('inside', glowing(strength)); kit.mesh('gold', new THREE.MeshStandardMaterial({ color: 0xd4a72f, roughness: 0.34, metalness: 0.4 })); kit.mesh('glass', new THREE.MeshStandardMaterial({ color: 0xbfe0ea, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.2, depthWrite: false }), false); kit.mesh('lamps', lamps, false); kit.mesh('neon', neon, false)

    // the cars themselves: only to look at, until one is taken
    const cars = new THREE.Group(), shine = { value: 0.12 }, body = glowing(shine); body.roughness = 0.4; kit.root.add(cars) // lit by the lamps of the room
    const stands = STANDS.map((s, i) => { const o = new THREE.Group(), spec = SPEC[s.kind]; o.position.set(s.x, DISC + spec.radius + spec.rest - spec.hub - 0.1, s.z); o.rotation.y = s.x ? -Math.sign(s.x) * 0.9 : 0.5; cars.add(o); return { ...s, i, o, at: kit.at(s.x, 0.1, s.z) } })
    const dress = (i: number) => { const s = stands[i]; for (const c of [...s.o.children]) { s.o.remove(c); c.traverse((m) => { if (m instanceof THREE.Mesh) m.geometry.dispose() }) } const m = showcase(s.kind, PAINTS[s.paint][1]); m.traverse((o) => { o.castShadow = false; if (o instanceof THREE.Mesh && o.material.vertexColors && !o.material.transparent) o.material = body }); s.o.add(m) }; stands.forEach((_, i) => dress(i))
    return {
        stands, dealer: { at: kit.at(0, 0.1, -9.9), yaw: SPOT.yaw, lines: LINES },
        /** Where a car waits for who bought it, or takes it for a drive: in the lane in front, looking to Marine Drive. */
        ready: { at: kit.at(0, 0.02, 17.7).setY(0.05), yaw: SPOT.yaw + Math.PI / 2 }, door: kit.at(0, 0.1, FRONT + 3),
        inside(p: THREE.Vector3) { const q = within(SPOT, p); return Math.abs(q.x) < X && q.z > BACK && q.z < FRONT && p.y < HIGH },
        /** The car the player stands at. */
        near(p: THREE.Vector3) { let best: (typeof stands)[number] | null = null, least = 3.9; if (Math.abs(p.y - KERB) > 0.8) return null; for (const s of stands) { const d = Math.hypot(s.at.x - p.x, s.at.z - p.z); if (d < least) { least = d; best = s } } return best },
        /** The next colour for the car on this turntable. */
        repaint(i: number) { stands[i].paint = (stands[i].paint + 1) % PAINTS.length; dress(i) },
        night(k: number) { strength.value = 0.25 + k * 0.4; shine.value = 0.12 + k * 0.5; lit.emissiveIntensity = 0.12 + k * 0.8; neon.emissiveIntensity = 0.3 + k * 1.6; lamps.emissiveIntensity = 0.9 + k * 1.4 },
        /** Each picture: the turntables go round. */
        live(p: THREE.Vector3, dt: number) { const far = Math.hypot(p.x - SPOT.x, p.z - SPOT.z); cars.visible = far < 130; if (far < 70) for (const s of stands) s.o.rotation.y += 0.3 * dt },
    }
}
