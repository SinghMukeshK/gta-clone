import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER } from '../src/physics.ts'
import { Game, idle } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { villaAt } from '../src/villa.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
/** Walks from place to place, as a player would with the keys; each place is x, z and the room it is in. */
const walk = (g: Game, way: [number, number, string?][]) => {
    for (const [x, z, room] of way) { const to = villaAt(x, 0, z); let i = 0; for (; i < 60 * 9 && flat(g.me.pos, to) > 0.3; i++) g.step({ ...idle(), z: 1, yaw: Math.atan2(to.x - g.me.pos.x, to.z - g.me.pos.z) }); assert.ok(i < 540, `stuck on the way to ${x},${z} ${room || ''}: ${flat(g.me.pos, to).toFixed(1)} m short, in "${g.place.home!.room(g.me.pos)}"`); assert.equal(g.me.state, 'up'); if (room) assert.equal(g.place.home!.room(g.me.pos), room) }
}
const city = (x: number, z: number, y = 0.3) => { const g = new Game(new THREE.Scene(), buildCity(data)); g.place.update(villaAt(0, 0, 0), true); g.world.step(); g.me.place(villaAt(x, y, z)); for (let i = 0; i < 20; i++) g.step(idle()); return g }

test('in by the front door, and through every room downstairs', () => {
    const g = city(0, 20); assert.equal(g.place.home!.room(g.me.pos), ''); assert.ok(!g.place.home!.under(g.me.pos))
    walk(g, [[0, 7], [0, 3, 'Living room'], [-6.8, -2.6], [-6.8, -5.4, 'Kitchen'], [-5.2, -7.5, 'Kitchen'], [-5.2, -5.6], [-7, -3.4, 'Living room'], [-1, -3.4], [-1, -6.5, 'Store room'], [-1, -3.4], [3, -3.4], [3, -5.7, 'Stairs'], [7, -5.7, 'Toilet'], [10.5, -5.7, 'Toilet'], [3, -5.7], [3, -2], [6.2, 0.5, 'Dining room'], [6.2, -2.8, 'Dining room'], [0, 0, 'Living room']])
    assert.ok(g.place.home!.under(g.me.pos)); assert.match((g.place as unknown as { street(p: THREE.Vector3): string }).street(g.me.centre()), /Golden Villa, Living room/)
})

test('up the stairs to the bedrooms, the bathroom and the balcony', () => {
    const g = city(2.5, -6); walk(g, [[2.6, -9.2, 'Stairs'], [11.4, -9.2, 'Stairs']]); assert.ok(Math.abs(g.me.pos.y - villaAt(0, 4.62, 0).y) < 0.1, `${g.me.pos.y}`)
    walk(g, [[11.4, -6.4, 'Stairs'], [2, -6, 'Library'], [0.5, -2.4, 'Lounge'], [-6.5, -2.4, 'Bedroom'], [-8, -3.4, 'Bedroom'], [-8, -7.4, 'Bathroom'], [-8, -3.2], [-6.3, -2.4], [-6.3, 2.2, 'Bedroom'], [-6.3, -2.4], [0, -2.4, 'Lounge'], [6.4, -2.4, 'Guest room'], [0, -2.4], [0, 4.5, 'Lounge'], [0, 7.2, 'Balcony']]); assert.ok(!g.place.home!.under(g.me.pos)); assert.ok(Math.abs(g.me.pos.y - villaAt(0, 4.62, 0).y) < 0.15)
    for (let i = 0; i < 180; i++) { const to = villaAt(0, 0, 20); g.step({ ...idle(), z: 1, yaw: Math.atan2(to.x - g.me.pos.x, to.z - g.me.pos.z) }) } assert.equal(g.place.home!.room(g.me.pos), 'Balcony', 'the rail holds')
})

test('on up to the terrace, to the helipad, and all the way down again', () => {
    const g = city(2, -6, 4.8); walk(g, [[2.6, -9.2, 'Library'], [11.4, -9.2, 'Garden room']]); assert.ok(Math.abs(g.me.pos.y - villaAt(0, 9.3, 0).y) < 0.1, `${g.me.pos.y}`)
    walk(g, [[11.2, -6.8], [7.5, -6], [7, -1.5, 'Garden room'], [7, 1.3, 'Terrace'], [1.9, 1.5, 'Terrace'], [-4, 0.5, 'Terrace'], [1.9, 1.5], [7, 1], [7, -1.5], [7.5, -6], [11.2, -6.8], [11.5, -9.2], [2.6, -9.2, 'Library'], [2, -6], [11.4, -6.4], [11.5, -9.2], [2.6, -9.2, 'Stairs']]); assert.ok(g.me.pos.y < 0.6, `down again: ${g.me.pos.y}`)
})
