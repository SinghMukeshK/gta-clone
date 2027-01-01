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

test('the wings: theatre, gym, games and music downstairs, and the rooms above them', () => {
    const g = city(-6, -3); walk(g, [[-12, -3, 'Living room'], [-14.6, -3, 'Home theatre'], [-14.6, -6.5, 'Gym'], [-14.6, -3], [-12, -3], [-6, -3], [0, -2], [6.2, 0.5, 'Dining room'], [6.2, 3.2], [10.5, 3.2], [12, 1.5, 'Dining room'], [14, 1.5, 'Games room'], [14, -3], [14.6, -6.5, 'Music room']])
    const u = city(-6.3, -2.4, 4.9); walk(u, [[-6.3, 2.2, 'Bedroom'], [-11.5, 2.9, 'Bedroom'], [-14.5, 2.9, 'Children’s room'], [-14.6, -3], [-14.6, -6, 'Play room']])
    const e = city(6.4, 2.6, 4.9); walk(e, [[11.5, 2.6, 'Guest room'], [14.3, 2.6, 'Study'], [15, -3], [14.6, -6, 'Guest bathroom']])
})

test('the second floor: hall, two bedrooms, bathroom, pooja room, balcony and the decks on the wings', () => {
    const g = city(2, -6, 4.8), y = villaAt(0, 9.3, 0).y; walk(g, [[2.6, -9.2, 'Library'], [11.4, -9.2, 'Stairs']]); assert.ok(Math.abs(g.me.pos.y - y) < 0.1, `${g.me.pos.y}`)
    walk(g, [[11.4, -6.4, 'Stairs'], [2.5, -6], [2.5, -3.2, 'Family hall'], [-2, -3.2], [-2, -6.5, 'Pooja room'], [-2, -3.2], [-6, -2.4, 'Master bedroom'], [-6, 0.8], [-11.6, 0.8], [-11.6, -6, 'Master bathroom'], [-11.6, 1.5], [-15.5, 1.5, 'Roof deck']]); assert.ok(!g.place.home!.under(g.me.pos)); assert.ok(Math.abs(g.me.pos.y - y) < 0.15)
    walk(g, [[-11.6, 1.5], [-6, 0.8], [-6, -2.4], [0, -2.6], [0, 4.5], [0, 7, 'Balcony'], [0, 4.5], [0, -2.6], [6, -2.4, 'Sunset bedroom'], [6, 1.2], [11.6, 1.5], [15.5, 1.5, 'Roof deck']])
    for (let i = 0; i < 240; i++) { const to = villaAt(40, 0, 1.5); g.step({ ...idle(), z: 1, yaw: Math.atan2(to.x - g.me.pos.x, to.z - g.me.pos.z) }) } assert.equal(g.place.home!.room(g.me.pos), 'Roof deck', 'the wall around it holds')
})

test('from the house into the garage, and out by its side door', () => {
    const g = city(2.3, -6.5); walk(g, [[2.3, -9, 'Stairs'], [2.3, -12, 'Garage']]); assert.ok(g.place.home!.under(g.me.pos)); walk(g, [[20, -12.5, 'Garage'], [22.15, -12.2], [22.15, -8, '']])
})

test('on up to the terrace, to the helipad, and all the way down again', () => {
    const g = city(2, -6, 9.5); walk(g, [[2.6, -9.2, 'Stairs'], [11.4, -9.2, 'Garden room']]); assert.ok(Math.abs(g.me.pos.y - villaAt(0, 13.98, 0).y) < 0.1, `${g.me.pos.y}`)
    walk(g, [[11.2, -6.8], [7.5, -6], [7, -1.5, 'Garden room'], [7, 1.3, 'Terrace'], [1.9, 1.5, 'Terrace'], [-4, 0.5, 'Terrace'], [1.9, 1.5], [7, 1], [7, -1.5], [7.5, -6], [11.2, -6.8], [11.5, -9.2], [2.6, -9.2, 'Stairs'], [2, -6], [11.4, -6.4], [11.5, -9.2], [2.6, -9.2, 'Library'], [2, -6], [11.4, -6.4], [11.5, -9.2], [2.6, -9.2, 'Stairs']]); assert.ok(g.me.pos.y < 0.6, `down again: ${g.me.pos.y}`)
})
