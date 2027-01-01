import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER } from '../src/physics.ts'
import { Game, idle, type Input } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { CHEATS, cheat, digits } from '../src/cheats.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const start = () => new Game(new THREE.Scene(), buildCity(data))
const run = (g: Game, seconds: number, input: Partial<Input> = {}, each?: () => void) => { for (let i = 0; i < seconds * 60; i++) { g.step({ ...idle(), ...input }); each?.() } }
const dial = (g: Game, word: string) => cheat(digits(word))!.run(g)
const ride = (g: Game, v = g.cars[0]) => { const p = v.point(v.spec.door, 0, 0); g.me.place(new THREE.Vector3(p.x, 0.2, p.z)); run(g, 0.1); g.step({ ...idle(), use: true }); assert.ok(g.driving && g.car === v) }

test('every code has its own number', () => {
    const all = CHEATS.map((c) => digits(c.word)); assert.equal(new Set(all).size, all.length); for (const d of all) assert.match(d, /^[2-9]{3,5}$/); assert.equal(digits('CASH'), '2274'); assert.equal(cheat('9999'), null); assert.equal(cheat(''), null)
})

test('money and police: CASH, COPS, CALM, SAFE', () => {
    const g = start(); g.limit(6, 2); dial(g, 'CASH'); assert.equal(g.money, 10000); assert.ok(g.changed)
    for (let s = 1; s <= 4; s++) { dial(g, 'COPS'); assert.equal(g.police!.stars, s) } assert.match(String(dial(g, 'COPS')), /already/); run(g, 2); dial(g, 'CALM'); assert.equal(g.police!.stars, 0); assert.equal(g.police!.jeeps.length, 0)
    dial(g, 'SAFE'); g.police!.crime(5); assert.equal(g.police!.stars, 0); dial(g, 'COPS'); assert.equal(g.police!.stars, 1, 'COPS ends SAFE')
})

test('on foot: RUSH, JUMP and FIST', () => {
    const g = start(); g.limit(0, 0); run(g, 0.5); const y = g.me.pos.y, high = () => { let h = 0; run(g, 0.05, { jump: true }); run(g, 3, {}, () => { h = Math.max(h, g.me.pos.y - y); assert.equal(g.me.state, 'up') }); return h }
    const low = high(); dial(g, 'JUMP'); const up = high(); assert.ok(up > 4.5 && low < 1.6, `${low} then ${up}`)
    const far = () => { g.me.place(g.place.start); const a = g.me.pos.clone(); run(g, 2, { z: 1, yaw: g.place.look, run: true }); return a.distanceTo(g.me.pos) }, slow = far(); dial(g, 'RUSH'); const fast = far(); assert.ok(fast > slow * 1.5, `${slow} then ${fast}`)
    dial(g, 'FIST'); const v = g.cars[0], p = v.point(2, 0, 0); g.me.place(new THREE.Vector3(p.x, g.place.start.y, p.z)); g.me.vel.set(0, 0, 0); run(g, 0.2); const to = new THREE.Vector3().copy(v.body.translation() as THREE.Vector3).sub(g.me.pos); g.me.yaw = Math.atan2(to.x, to.z); const at = new THREE.Vector3().copy(v.body.translation() as THREE.Vector3); run(g, 0.02, { punch: true }); run(g, 2); assert.ok(at.distanceTo(v.body.translation() as THREE.Vector3) > 3, `${at.distanceTo(v.body.translation() as THREE.Vector3)}`)
})

test('at the wheel: TANK, FAST and MEND', () => {
    const top = (fast: boolean) => { const g = start(); g.limit(0, 0); if (fast) dial(g, 'FAST'); ride(g); const v = g.car; let m = 0; run(g, 4, { z: 1 }, () => { m = Math.max(m, v.speed) }); return m }, slow = top(false), fast = top(true); assert.ok(fast > slow * 1.3, `${slow} then ${fast}`)
    const g = start(); assert.match(String(dial(g, 'MEND')), /first/); ride(g); dial(g, 'TANK'); run(g, 0.1); g.car.strike(new THREE.Vector3(0, 0, 1), 20); assert.equal(g.car.harm, 0); dial(g, 'TANK'); run(g, 0.1); g.car.strike(new THREE.Vector3(0, 0, 1), 20); assert.ok(g.car.harm > 0); dial(g, 'MEND'); assert.equal(g.car.harm, 0)
})

test('vehicles come to the kerb nearby, and one kind only ever once', () => {
    const g = start(); g.limit(6, 6); run(g, 0.5); const near = (v: { body: RAPIER.RigidBody }) => Math.hypot(v.body.translation().x - g.me.pos.x, v.body.translation().z - g.me.pos.z)
    for (const w of ['TAXI', 'AUTO', 'BUS', 'SUV', 'RACE', 'CHASE', 'HELP', 'TRUCK', 'BIKE', 'HELI']) { assert.match(String(dial(g, w)), /waiting/, w); const n = g.cars.length; run(g, 2); assert.match(String(dial(g, w)), /waiting/, w); assert.equal(g.cars.length, n); const v = w === 'HELI' ? g.aircraft[0] : g.cars[g.cars.length - 1]; run(g, 1); assert.ok(near(v) < 90, `${w} ${near(v)}`); assert.ok(v.up() > 0.9, w); assert.ok(v.harm < 0.1, `${w} harmed ${v.harm}`) }
})

test('BOOM blows up what is near, nobody is lost, and the streets fill again', () => {
    const g = start(); g.limit(10, 14); ride(g); run(g, 4); const drivers = () => g.cars.filter((v) => v.driver && !v.role).length, was = drivers(); let booms = 0; for (let i = 0; i < 4 && !booms; i++) { if (/back/.test(String(dial(g, 'BOOM')))) { g.bursts.length = 0; run(g, 3.5); booms = g.bursts.filter((b) => b.what === 'boom').length } else run(g, 5) }
    assert.ok(booms > 0); assert.ok(g.driving, 'the player stays in'); assert.equal(g.car.fire, 0); run(g, 6); assert.equal(g.walkers.length, 10)
    const k = g.jobs!.stop('CSMT'); g.place.update(k.road, true); g.car.park(k.road, k.yaw); run(g, 3); assert.equal(drivers(), was)
})

test('HEAD, COWS, NIGHT and DAY; those that last go off again', () => {
    const g = start(); run(g, 0.3); dial(g, 'HEAD'); g.draw(1, 1 / 60); assert.ok(g.me.joint.head.scale.x > 2 && g.walkers[0].who.joint.head.scale.x > 2); dial(g, 'HEAD'); g.draw(1, 1 / 60); assert.equal(g.me.joint.head.scale.x, 1); assert.equal(g.walkers[0].who.joint.head.scale.x, 1)
    dial(g, 'COWS'); for (const c of g.cows) assert.ok(c.pos().distanceTo(g.me.pos) < 9); run(g, 4); assert.equal(g.me.state, 'up'); assert.deepEqual((dial(g, 'NIGHT') as { hour: number }).hour, 21)
    for (const c of CHEATS.filter((c) => c.lasts)) { g.perks.clear(); c.run(g); assert.ok(g.perks.has(c.word)); c.run(g); assert.ok(!g.perks.has(c.word)) }
})

test('the siren: H switches it on in a police car, and it stops when the driver gets out', () => {
    const g = start(); g.limit(0, 0); dial(g, 'CHASE'); ride(g, g.cars.find((v) => v.kind === 'cop')!); g.step({ ...idle(), horn: true }); assert.ok(g.car.siren); g.step({ ...idle(), horn: true }); assert.ok(!g.car.siren)
    g.step({ ...idle(), horn: true }); run(g, 0.5); assert.ok(g.car.siren); g.step({ ...idle(), use: true }); run(g, 0.1); assert.ok(!g.driving); assert.ok(!g.car.siren)
})
