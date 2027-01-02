import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER, STEP } from '../src/physics.ts'
import { Game, idle, type Input } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { Boat, SEA } from '../src/boat.ts'
import { onIsle } from '../src/airport.ts'
import { BOATS, CLUB, SPOT } from '../src/jetty.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
type P = { x: number; z: number }
const run = (g: Game, s: number, input: Partial<Input> = {}, each?: () => void) => { for (let i = 0; i < s * 60; i++) { g.step({ ...idle(), ...input }); each?.() } }
const flat = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z), towards = (a: P, b: P) => Math.atan2(b.x - a.x, b.z - a.z), spot = (x: number, z: number) => ({ x: SPOT.x + x, z: SPOT.z + z })
const start = () => { const g = new Game(new THREE.Scene(), buildCity(data)); g.setMode('roam'); g.limit(0, 0); const p = new THREE.Vector3(SPOT.x + 6, 0.3, SPOT.z); g.place.update(p, true); g.world.step(); g.me.place(p); run(g, 0.5); return g }
const walk = (g: Game, way: P[]) => { for (const to of way) { for (let i = 0; i < 60 * 15 && flat(g.me.pos, to) > 0.4; i++) g.step({ ...idle(), z: 1, yaw: towards(g.me.pos, to) }); assert.ok(flat(g.me.pos, to) < 0.5, `stuck at ${g.me.pos.x - SPOT.x}, ${g.me.pos.y}, ${g.me.pos.z - SPOT.z} on the way to ${to.x - SPOT.x}, ${to.z - SPOT.z}`) } }
const boats = (g: Game) => g.fleet.filter((v) => v instanceof Boat) as Boat[], use = (g: Game) => g.step({ ...idle(), use: true })
/** Steers to these places. */
const sail = (g: Game, v: Boat, way: P[], slow = 99) => { for (const to of way) { let i = 0; for (; i < 60 * 90 && flat(v.body.translation(), to) > 5; i++) { let d = towards(v.body.translation(), to) - v.yaw(); d = Math.atan2(Math.sin(d), Math.cos(d)); g.step({ ...idle(), z: v.speed > slow ? 0 : Math.abs(d) > 1.5 ? 0.3 : 1, x: -Math.max(-1, Math.min(1, d * 2)) }) } assert.ok(flat(v.body.translation(), to) <= 5, `at ${v.body.translation().x} ${v.body.translation().z}`) } }

test('the jetty: through the wall, down the ramp, along the deck; nobody falls into the sea', () => {
    const g = start(), street = () => (g.place as unknown as { street(p: THREE.Vector3): string }).street(g.me.pos); walk(g, [spot(0, 0), spot(-10, 0), spot(-18.6, 0)]); assert.ok(Math.abs(g.me.pos.y + 1.28) < 0.1, `${g.me.pos.y}`); assert.equal(street(), CLUB); walk(g, [spot(-20, -16), spot(-20, 16)])
    for (const yaw of [0, 1.57, 3.14, -1.57, -0.8, 2.2]) for (const jump of [false, true]) { run(g, 2.5, { z: 1, run: true, jump, yaw }); assert.ok(g.me.pos.y > -1.5, `${yaw} ${g.me.pos.y}`) } run(g, 0.6); walk(g, [spot(-20, 0), spot(-14, 0), spot(3, 0)]); assert.ok(g.me.pos.y > 0)
    assert.equal(data.places.filter((p) => p.name === CLUB).length, 1)
})

test('eight boats in eight colours float at the deck, apart from each other', () => {
    const g = start(), all = boats(g); run(g, 10); assert.equal(all.length, 8); assert.equal(new Set(all.map((v) => v.paintColour)).size, 8); assert.deepEqual(all.map((v) => v.paintColour), BOATS.map((b) => b.colour)); assert.equal(all.filter((v) => v.kind === 'pedalo').length, 4)
    for (const v of all) { const p = v.body.translation(); assert.ok(g.cars.includes(v)); assert.ok(Math.abs(p.y - SEA) < 0.15 && v.up() > 0.99, `${p.y}`); assert.ok(flat(p, v.base!.at) < 0.2, `${flat(p, v.base!.at)}`); assert.equal(v.harm, 0); for (const o of all) if (o !== v) assert.ok(!v.touches(o)) }
})

test('each boat: in from the deck, out into the bay, back again, and out onto the deck', () => {
    const g = start(); for (const [i, v] of boats(g).entries()) {
        const z = BOATS[i].z; g.me.place(new THREE.Vector3(SPOT.x - 22.7, -1.2, SPOT.z + z)); run(g, 0.2); assert.equal(g.canRide(), v, `${v.kind} ${i}`); use(g); assert.equal(g.sailing, v); g.draw(1, STEP); assert.equal(g.me.pedal !== null, v.kind === 'pedalo')
        sail(g, v, [spot(-50, z)], 7); use(g); if (v.speed < 3) assert.match(g.notice, /jetty/); assert.ok(g.driving, 'not at sea'); g.notice = ''
        sail(g, v, [spot(-75, z + 20), spot(-55, z + 2)], 6); sail(g, v, [spot(-31.5, z)], 2); for (let n = 0; n < 60 * 25 && (Math.abs(v.speed) > 1.5 || flat(v.body.translation(), spot(-24, z)) > 3.5); n++) { let d = towards(v.body.translation(), spot(-22, z)) - v.yaw(); d = Math.atan2(Math.sin(d), Math.cos(d)); g.step({ ...idle(), z: v.speed > 1.4 ? -1 : 0.4, x: -Math.max(-1, Math.min(1, d * 2)) }) } use(g); assert.ok(!g.driving, `${v.kind} ${g.notice} ${v.body.translation().x - SPOT.x}`); run(g, 0.5); assert.equal(g.me.state, 'up'); assert.ok(g.place.jetty!.inside(g.me.pos) && g.me.pos.y > -1.4, `${g.me.pos.y}`); assert.ok(v.harm < 0.3); v.park(v.base!.at, v.base!.yaw)
    }
})

test('speeds: one pedals at the pace of a runner, the motor boat goes 70 km/h; both stop by themselves and go back', () => {
    for (const [kind, low, high] of [['pedalo', 11, 14], ['motorboat', 68, 73]] as const) { const w = new RAPIER.World({ x: 0, y: -14, z: 0 }); w.timestep = STEP; const v = new Boat(new THREE.Scene(), w, kind, new THREE.Vector3(), 0, 0xff0000, { east: () => 9e3, x0: -9e3, z0: -9e3, z1: 9e3 }), go = (s: number, gas: number, turn = 0) => { let up = 1; for (let i = 0; i < s * 60; i++) { v.drive(gas, turn, false); w.step(); v.after(); up = Math.min(up, v.up()) } return up }
        go(12, 1); assert.ok(v.speed * 3.6 > low && v.speed * 3.6 < high, `${kind} ${v.speed * 3.6}`); const y = v.yaw(); assert.ok(go(1.5, 1, 1) > 0.85); assert.ok(Math.sin(v.yaw() - y) > 0.5, 'left is left'); go(14, 0); assert.ok(Math.abs(v.speed) < 0.5, `${v.speed}`); go(3, -1); assert.ok(v.speed < -0.5); assert.ok(Math.abs(v.body.translation().y - SEA) < 0.25) }
})

test('the whole bay by motor boat: never on land, never out of the bay, held by the causeway', () => {
    const g = start(), v = boats(g)[4]; g.driving = true; g.car = v; g.me.ride(); const shore = (p: P) => g.place.area!.west(p.z); let near = 99, edge = false // the third and fourth: around the pier of the Gateway
    for (const to of [spot(400, -60), spot(-130, -190), spot(-130, -300), spot(400, -500), spot(-100, -1200), spot(-1200, -600), spot(-800, 1200), spot(400, 350)]) for (let i = 0; i < 60 * 45; i++) { const p = v.body.translation(); let d = towards(p, to) - v.yaw(); d = Math.atan2(Math.sin(d), Math.cos(d)); g.step({ ...idle(), z: 1, x: -Math.max(-1, Math.min(1, d * 2)) }); near = Math.min(near, shore(p) - p.x); edge ||= v.edge; assert.ok(Math.abs(p.y - SEA) < 0.6, `${p.y} at ${p.x} ${p.z}`); assert.ok(!onIsle(p.x, p.z, 1), `on the island at ${p.x} ${p.z}`) }
    assert.ok(near > 10, `${near} m from the wall`); assert.ok(edge); assert.ok(v.up() > 0.9 && v.fire === 0 && v.harm <= 0.5); assert.ok(g.driving && g.sailing === v)
})

test('the map, the start and the garage menu take one out of a boat; the boat goes back to its rope', () => {
    for (const leave of [(g: Game) => { assert.ok(g.goTo({ x: SPOT.x + 30, z: SPOT.z - 120 })) }, (g: Game) => g.toHome(), (g: Game) => { assert.ok(g.startIn('taxi')) }]) { const g = start(), v = boats(g)[6]; g.driving = true; g.car = v; g.me.ride(); run(g, 8, { z: 1 }); leave(g); run(g, 1); assert.equal(g.sailing, null); assert.ok(g.me.centre().y > 0.2, `${g.me.centre().y}`); assert.equal(g.me.root.scale.x > 0.5, true) }
    const g = start(), v = boats(g)[0]; v.shift(new THREE.Vector3(SPOT.x - 120, 0, SPOT.z), 0); g.goTo({ x: -470, z: 130 }); run(g, 1.5); assert.ok(!g.cars.includes(v), 'put away'); g.goTo({ x: SPOT.x + 8, z: SPOT.z }); run(g, 1.5); assert.ok(g.cars.includes(v) && flat(v.body.translation(), v.base!.at) < 0.3)
})
