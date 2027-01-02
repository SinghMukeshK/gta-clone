import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER } from '../src/physics.ts'
import { Game, idle } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { villaAt } from '../src/villa.ts'
import { BAYS } from '../src/grounds.ts'
import { HOUSE_BEDS, HOUSE_SOFA, HOUSE_WARDROBES } from '../src/house.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), towards = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.atan2(b.x - a.x, b.z - a.z)
const at = (x: number, z: number, y = 0.3) => { const g = new Game(new THREE.Scene(), buildCity(data)), p = villaAt(x, y, z); g.limit(0, 0); g.place.update(p, true); g.world.step(); g.me.place(p); for (let i = 0; i < 20; i++) g.step(idle()); return g }
const street = (g: Game) => (g.place as unknown as { street(p: THREE.Vector3): string }).street(g.me.pos)
/** Walks from place to place; each is x, z and the room it is in. */
const walk = (g: Game, way: [number, number, string?][]) => { for (const [x, z, room] of way) { const to = villaAt(x, 0, z); let i = 0; for (; i < 60 * 14 && flat(g.me.pos, to) > 0.3; i++) g.step({ ...idle(), z: 1, yaw: towards(g.me.pos, to) }); assert.ok(i < 840, `stuck on the way to ${x},${z} ${room || ''}: ${flat(g.me.pos, to).toFixed(1)} m short, in "${g.place.home!.room(g.me.pos)}"`); assert.equal(g.me.state, 'up'); if (room) assert.equal(g.place.home!.room(g.me.pos), room) } }
const level = (g: Game, y: number) => assert.ok(Math.abs(g.me.pos.y - villaAt(0, y, 0).y) < 0.15, `${g.me.pos.y}`)

test('up the drive, in by the front door, through every room, and out into the garden at the back', () => {
    const g = at(-29.5, -20); walk(g, [[-29.5, -29], [-29.5, -33.5, 'Drawing room']]); assert.equal(street(g), 'Garden House, Drawing room'); assert.ok(g.place.home!.under(g.me.pos))
    walk(g, [[-34.5, -34.5, 'Drawing room'], [-37.5, -34.5, 'Garden bedroom'], [-37.9, -37.5], [-37.9, -41, 'Bathroom'], [-37.9, -37.5], [-37.5, -34.5], [-30, -35, 'Drawing room'], [-30, -42, 'Stairs'], [-30, -36.9], [-24, -35], [-21.8, -36, 'Dining room'], [-19, -37.7], [-19, -40.5, 'Kitchen'], [-21, -44.5, 'Kitchen'], [-21, -49]]); assert.match(street(g), /garden/); walk(g, [[-7.2, -49.4], [-7.2, -44, 'Party hall'], [-9.5, -35], [-14, -35, 'Dining room']])
})

test('up the stairs, over the terrace and the bridge, and into the first floor of the villa', () => {
    const g = at(-34.7, -42); walk(g, [[-34.7, -45.2, 'Stairs'], [-25.8, -45.2, 'Stairs']]); level(g, 4.62)
    walk(g, [[-25, -41.2, 'Stairs'], [-29.5, -41], [-29.5, -36, 'Lounge'], [-34.5, -34.5], [-37.5, -34.5, 'Blue bedroom'], [-37.9, -37.5], [-37.9, -41, 'Bathroom'], [-37.9, -37.5], [-37.5, -34.5], [-29.5, -34.5, 'Lounge'], [-29.5, -30.5, 'Balcony']]); assert.ok(!g.place.home!.under(g.me.pos))
    walk(g, [[-29.5, -34.5], [-24, -35.2], [-21.5, -35.2, 'Rose bedroom'], [-24, -35.2], [-29.5, -36], [-29.5, -41], [-24, -41.2], [-20, -41, 'Games gallery'], [-14, -42.6], [-11, -42.6, 'Terrace'], [-7, -38], [-7, -28, 'Bridge']]); level(g, 4.62); assert.equal(street(g), 'Garden House, Bridge')
    walk(g, [[-7, -20.7, 'Roof garden'], [9, -20.7]]); assert.equal(g.canRide(), null, 'the cars below are out of reach'); walk(g, [[11.7, -20.7], [11.7, -12, 'Roof garden'], [11.7, -9.4, 'Stairs']]); level(g, 4.62); assert.equal(street(g), 'Golden Villa, Stairs'); walk(g, [[11.4, -6.4], [2, -6, 'Library']])
})

test('beds, clothes and the television work there too', () => {
    for (const b of HOUSE_BEDS) { const o = new THREE.Vector3(Math.sin(b.turn) * 1.35 + Math.cos(b.turn) * (b.w / 2 + 0.55), 0, Math.cos(b.turn) * 1.35 - Math.sin(b.turn) * (b.w / 2 + 0.55)).divideScalar(0.82), g = at(b.x + o.x, b.z + o.z, b.y + 0.05); assert.ok(g.canSleep(), `${b.x} ${b.y}`) }
    for (const w of HOUSE_WARDROBES) assert.equal(at(w.x, w.z + 1.3, w.y + 0.05).offer()?.short, 'Clothes', `${w.x} ${w.y}`)
    const s = HOUSE_SOFA[1], g = at(s.x, s.z - 1.1, s.y + 0.05); assert.equal(g.offer()?.short, 'Sit'); g.offer()!.run(); assert.ok(g.sat!.tv >= 0); assert.equal(g.list, 'tv')
})

test('every place in the car court can still be reached, and a building is gone', () => {
    for (const b of [BAYS[0], BAYS[3], BAYS[7]]) {
        const g = at(-54, -24), v = g.cars.find((c) => c.kind === 'taxi' && !c.driver)!; g.car = v; g.driving = true; g.me.ride(); v.park(villaAt(-54, 0.2, -30), towards(villaAt(0, 0, 1), villaAt(0, 0, 0))); for (let i = 0; i < 20; i++) g.step(idle())
        const way = b.x < -50 ? [villaAt(b.x, 0, -57)] : [villaAt(-54, 0, -43.5), villaAt(b.x - 7.5, 0, -50), villaAt(b.x - 1.6, 0, -52.5), villaAt(b.x, 0, -57)]; let n = 0; for (let i = 0; i < 60 * 50 && n < way.length; i++) { const p = v.body.translation(); if (flat(p, way[n]) < 1.6) { n++; continue } let d = towards(p, way[n]) - v.yaw(); d = Math.atan2(Math.sin(d), Math.cos(d)); g.step({ ...idle(), z: v.speed < 2.5 ? 1 : 0, x: -Math.max(-1, Math.min(1, d * 2.5)) }) } assert.equal(n, way.length, `${b.x}: ${n}`); assert.ok(v.harm < 0.05, `${b.x}: ${v.harm}`)
    }
    const g = at(3, -50); assert.ok(g.place.home!.grounds(g.me.pos)); walk(g, [[3, -42], [12, -40], [12, -28], [-12, -27.4]]); assert.ok(data.tiles.flatMap((t) => t.homes).filter((h) => h.own && !h.g).length === 2)
})
