import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER } from '../src/physics.ts'
import { Game, idle, type Input } from '../src/game.ts'
import { MISSIONS } from '../src/jobs.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { PAINTS, PRICES, TRIAL } from '../src/showroom.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const run = (g: Game, s: number, input: Partial<Input> = {}) => { for (let i = 0; i < s * 60; i++) g.step({ ...idle(), ...input }) }, press = (g: Game) => g.step({ ...idle(), use: true })
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), towards = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.atan2(b.x - a.x, b.z - a.z)
const start = () => { const g = new Game(new THREE.Scene(), buildCity(data)); g.limit(0, 0); const d = g.place.showroom!.door; g.place.update(d, true); g.world.step(); g.me.place(d); run(g, 0.3); return g }
/** In front of a car in the showroom, on the side of the way in. */
const standAt = (g: Game, i: number) => { const r = g.place.showroom!, s = r.stands[i], d = r.dealer.at.clone().lerp(r.door, 0.45).sub(s.at).setY(0); if (d.length() < 2) d.set(Math.sin(r.dealer.yaw), 0, Math.cos(r.dealer.yaw)); g.me.place(s.at.clone().add(d.normalize().multiplyScalar(3.2))); g.me.vel.set(0, 0, 0); run(g, 0.2) }

test('one walks in through the door, up to the salesman and every car', () => {
    const g = start(), r = g.place.showroom!; assert.ok(!r.inside(g.me.pos)); const to = r.dealer.at; for (let i = 0; i < 60 * 4 && !r.inside(g.me.pos); i++) g.step({ ...idle(), z: 1, yaw: towards(g.me.pos, to) }); assert.ok(r.inside(g.me.pos), 'in')
    for (let i = 0; i < r.stands.length; i++) { standAt(g, i); assert.ok(r.inside(g.me.pos)); assert.equal(g.atStand()?.i, i); assert.equal(g.offer()?.short, 'Look'); assert.ok(!g.canRide(), 'not to be driven off') }
    const s = Math.sin(r.dealer.yaw), c = Math.cos(r.dealer.yaw); g.me.place(new THREE.Vector3(to.x + s * 2.2, to.y, to.z + c * 2.2)); run(g, 0.3); assert.equal(g.offer()?.short, 'Talk'); press(g); assert.equal(g.said?.who, 'Mr Kapoor')
})

test('buying: only with the money, in the chosen colour, and the car has a place at home', () => {
    const g = start(), r = g.place.showroom!; standAt(g, 1); press(g); assert.equal(g.list, 'shop'); assert.ok(!g.offers()[0].ok); g.pick(0); assert.equal(g.owned.length, 0); assert.equal(g.list, 'shop')
    g.money = 3000; const was = r.stands[1].paint; g.pick(1); assert.notEqual(r.stands[1].paint, was); g.pick(0); assert.equal(g.money, 3000 - PRICES.car); assert.deepEqual(g.owned, [{ kind: 'car', colour: PAINTS[r.stands[1].paint][1] }]); assert.equal(g.list, null); run(g, 1)
    const v = g.fleet.at(-1)!; assert.ok(g.cars.includes(v)); assert.ok(flat(v.body.translation(), r.ready.at) < 0.5, 'outside'); assert.ok(v.up() > 0.98 && v.harm === 0); assert.equal(v.paintColour, g.owned[0].colour)
    assert.ok(g.goTo(g.place.named!.find((n) => n.name === 'CSMT')!.at)); run(g, 1); assert.ok(!g.cars.includes(v)); g.toHome(); run(g, 1.5); assert.ok(g.cars.includes(v)); assert.ok(flat(v.body.translation(), g.place.home!.bays[0].at) < 0.3, 'in the car court'); assert.ok(v.up() > 0.98)
})

test('what was bought comes back with a saved game, goes with a new one, and there is an end to it', () => {
    const g = start(), n = g.fleet.length; g.setOwned(PAINTS.map(([, colour], i) => ({ kind: (['sport', 'suv', 'car', 'bike'] as const)[i % 4], colour }))); assert.equal(g.fleet.length, n + 8); run(g, 1.5)
    for (const v of g.fleet.slice(n)) { assert.ok(g.cars.includes(v), v.kind); assert.ok(flat(v.body.translation(), v.base!.at) < 0.3); assert.ok(v.up() > 0.98); assert.equal(v.harm, 0) } for (const a of g.fleet.slice(n)) for (const b of g.fleet.slice(n)) if (a !== b) assert.ok(!a.touches(b))
    g.money = 1e6; standAt(g, 1); press(g); assert.match(g.offers()[0].about, /full/); g.pick(0); assert.equal(g.owned.length, 8); g.list = null; g.setOwned([]); assert.equal(g.fleet.length, n); run(g, 0.5); assert.equal(g.owned.length, 0)
})

test('a test drive: at the wheel at once, and over when the time is up or the car is left', () => {
    const g = start(); standAt(g, 0); press(g); g.pick(2); assert.ok(g.trial && g.driving && g.car === g.trial.v); assert.equal(g.jobs!.view().title, 'Test drive'); const v = g.trial!.v; let fast = 0; for (let i = 0; i < 120; i++) { g.step({ ...idle(), z: 1 }); fast = Math.max(fast, v.speed) } assert.ok(fast > 9, `${fast}`); assert.ok(g.trial!.left < TRIAL - 1.9)
    g.trial!.left = 0.05; run(g, 0.5); assert.ok(!g.trial && !g.driving); assert.ok(!g.cars.includes(v)); assert.equal(g.me.state, 'up'); assert.match(g.notice, /over/); run(g, 1)
    standAt(g, 4); press(g); g.pick(2); assert.equal(g.car.kind, 'bike'); run(g, 0.5); press(g); assert.ok(!g.driving); assert.ok(g.trial); g.toHome(); run(g, 0.2); assert.ok(!g.trial); assert.equal(g.money, 0); assert.ok(g.cars.includes(g.car))
    standAt(g, 0); g.jobs!.begin(MISSIONS[0]); g.list = 'shop'; assert.ok(!g.offers()[2].ok, 'not during a job')
})

/** The vehicle arrives and stands at the marker. */
const arrive = (g: Game) => { const k = g.jobs!.goal!; for (const v of g.cars) if (v !== g.car && flat(v.body.translation(), k.road) < 12) v.park(new THREE.Vector3(0, 0, 3000), 0); g.place.update(k.road, true); g.car.park(k.road, k.yaw); run(g, 0.6) }
const fetch = (g: Game) => { const j = g.jobs!; assert.match(j.view().goal, /Kapoor/); g.me.place(g.place.showroom!.dealer.at.clone().lerp(g.place.showroom!.door, 0.25)); run(g, 0.2); assert.match(j.view().goal, /show car/); const v = j.loan!; assert.ok(v); const p = v.point(v.spec.door, 0, 0); g.me.place(new THREE.Vector3(p.x, 0.2, p.z)); run(g, 0.2); press(g); assert.ok(g.driving && g.car === v); run(g, 0.1); return v }

test('the last job: the star of Mumbai, from start to finish, and the car stays', () => {
    const g = start(), j = g.jobs!; j.done = 6; assert.ok(!j.finale); g.toStand(); g.me.place(j.kaki.pos.clone().add(new THREE.Vector3(1.2, 0.05, 0))); run(g, 0.2); assert.ok(j.canTalk()); press(g); assert.equal(j.now!.m.title, 'The star of Mumbai')
    const v = fetch(g); assert.match(j.view().goal, /Mumbai Gate/); arrive(g); assert.match(j.view().goal, /Tara Devi/); arrive(g); assert.match(j.view().goal, /Lose the police/); g.police!.clear(); run(g, 0.1); assert.match(j.view().goal, /party/); arrive(g)
    assert.equal(j.now, null); assert.equal(j.done, 7); assert.ok(j.finale); assert.equal(g.money, 1500); assert.deepEqual(g.owned, [{ kind: 'sport', colour: PAINTS[0][1] }]); assert.ok(g.driving && g.car === v, 'still at the wheel'); assert.ok(g.fleet.includes(v) && v.base); assert.equal(j.teller !== undefined, true); run(g, 1); assert.ok(!j.canTalk())
})

test('the last job goes wrong: scratches, a car left alone, and another try', () => {
    const g = start(), j = g.jobs!; j.done = 6; j.begin(); const v = fetch(g); for (let i = 0; i < 7; i++) { j.bump(null, 5); run(g, 1) } assert.ok(j.failed); assert.ok(!j.loan); assert.ok(!g.driving); assert.ok(!g.cars.includes(v)); assert.equal(g.owned.length, 0); assert.equal(g.me.state, 'up')
    j.retry(); assert.equal(j.now!.m, MISSIONS[6]); fetch(g); press(g); assert.match(j.view().goal, /back into the show car/); assert.ok(g.goTo(g.place.named!.find((n) => n.name === 'CSMT')!.at)); run(g, 0.2); assert.ok(j.failed); assert.ok(!j.loan); assert.equal(j.done, 6)
})
