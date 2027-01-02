import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER } from '../src/physics.ts'
import { Game, idle, type Input } from '../src/game.ts'
import { MISSIONS } from '../src/jobs.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { lasted } from '../src/save.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const start = () => new Game(new THREE.Scene(), buildCity(data))
const run = (g: Game, seconds: number, input: Partial<Input> = {}, each?: () => void) => { for (let i = 0; i < seconds * 60; i++) { g.step({ ...idle(), ...input }); each?.() } }
/** Puts the player into a vehicle of this kind without a driver. */
const board = (g: Game, kind = 'taxi') => { const v = g.cars.find((c) => c.kind === kind && !c.role && (kind === 'bus' || !c.driver))!; if (v.driver) { v.body.setLinvel({ x: 0, y: 0, z: 0 }, true) } const p = v.point(v.spec.door, 0, 0); g.me.place(new THREE.Vector3(p.x, 0.2, p.z)); for (let i = 0; i < 30 && !g.driving; i++) { v.body.setLinvel({ x: 0, y: 0, z: 0 }, true); g.step({ ...idle(), use: true }) } assert.ok(g.driving && g.car === v, `in the ${kind}`) }
/** The vehicle arrives and stands at the marker. */
const arrive = (g: Game) => { const k = g.jobs!.goal!; for (const v of g.cars) if (v !== g.car && Math.hypot(v.body.translation().x - k.road.x, v.body.translation().z - k.road.z) < 12) v.park(new THREE.Vector3(0, 0, 3000), 0); g.place.update(k.road, true); g.car.park(k.road, k.yaw); run(g, 0.6) }

test('every stop lies on a street, and there is a way between them', () => {
    const g = start(), names = data.places.map((p) => p.name), ways = g.place.ways!; let worst = 0
    for (const a of names) { const k = g.jobs!.stop(a); assert.ok(ways.near(k.road).d < 9, a); const p = data.places.find((q) => q.name === a)!; assert.ok(Math.hypot(k.road.x - p.x / 10, k.road.z - p.z / 10) < 200, `${a} is ${Math.round(Math.hypot(k.road.x - p.x / 10, k.road.z - p.z / 10))} m from its stop`)
        for (const b of names) { if (a === b) continue; const to = g.jobs!.stop(b), way = ways.path(k.road, to.road), len = ways.length(k.road, to.road), air = k.road.distanceTo(to.road); assert.ok(way.length > 2 || air < 60, `${a} to ${b}`); if (air > 60) worst = Math.max(worst, len / air); /* nearer ones may be on the two sides of Marine Drive */ const r = ways.reach(to.road); assert.ok(r.far(ways.near(k.road).edge) < 9000, `${a} to ${b} by car`) } }
    assert.ok(worst < 5, `longest way round: ${worst.toFixed(1)} times`)
})

test('the first job from start to finish: fetch, drop, get paid', () => {
    const g = start(), j = g.jobs!; run(g, 0.5); g.me.place(j.kaki.pos.clone().add(new THREE.Vector3(1.2, 0.05, 0))); run(g, 0.2); assert.ok(j.canTalk()); g.step({ ...idle(), use: true }); assert.equal(j.now!.m.title, 'First fare'); assert.ok(j.line)
    board(g); run(g, 0.1); assert.match(j.view().goal, /Pick up/); arrive(g); assert.match(j.view().goal, /Horniman/); arrive(g)
    assert.equal(j.done, 1); assert.equal(g.money, 150); assert.equal(j.now, null); assert.ok(g.changed)
})

test('the tiffins: in time it pays, too late it fails and can be tried again', () => {
    const g = start(), j = g.jobs!; run(g, 0.3); j.begin(MISSIONS[1]); const time = j.now!.left!; assert.ok(time > 90 && time < 420, `${time} s`); board(g); for (let i = 0; i < 5; i++) arrive(g); assert.equal(g.money, 250)
    j.begin(MISSIONS[1]); j.now!.left = 0.5; run(g, 1); assert.equal(j.now, null); assert.ok(j.failed); j.retry(); assert.ok(j.now); assert.ok(g.me.pos.distanceTo(j.kaki.pos) < 15)
})

test('Bunty’s boys come closer, hit back, and give up once knocked down', () => {
    const g = start(), j = g.jobs!; run(g, 0.3); j.begin(MISSIONS[2]); const k = j.stop('Cross Maidan'); g.me.place(k.kerb.clone().add(new THREE.Vector3(Math.sin(k.yaw) * 9, 0.1, Math.cos(k.yaw) * 9))); g.place.update(k.kerb, true)
    let down = false; run(g, 14, {}, () => { down ||= g.me.state === 'down' }); assert.ok(down, 'the player is knocked down when standing still'); assert.equal(g.police!.heat, 0)
    for (let i = 0; i < 60 * 60 && j.now; i++) { const b = j.boys.filter((w) => !w.out && w.who.state === 'up').sort((a, c) => a.who.pos.distanceTo(g.me.pos) - c.who.pos.distanceTo(g.me.pos))[0]; const d = b ? b.who.pos.clone().sub(g.me.pos) : new THREE.Vector3(), yaw = Math.atan2(d.x, d.z); g.step({ ...idle(), yaw, z: d.length() > 1.2 ? 1 : 0, punch: d.length() < 1.6 && i % 24 === 0 }) }
    assert.equal(j.now, null, `me ${g.me.state} ${g.me.pos.x.toFixed(1)},${g.me.pos.y.toFixed(1)},${g.me.pos.z.toFixed(1)}; ` + j.boys.map((w) => `${w.out ? 'out' : 'in'} ${w.who.state} ${w.who.pos.distanceTo(g.me.pos).toFixed(1)} m, y ${w.who.pos.y.toFixed(1)}`).join('; ')); assert.equal(g.money, 300); assert.equal(g.police!.heat, 0, 'they started it')
})

test('the groom: too many knocks and it is over', () => {
    const g = start(), j = g.jobs!; run(g, 0.3); board(g); j.begin(MISSIONS[3]); run(g, 0.1); arrive(g); for (let i = 0; i < 4; i++) { j.bump(null, 4); run(g, 1) } assert.ok(j.now); j.bump(null, 4); assert.equal(j.now, null); assert.ok(j.failed)
    j.begin(MISSIONS[3]); run(g, 0.1); for (let i = 0; i < 3 && j.now; i++) arrive(g); assert.equal(g.money, 400)
})

test('the bus: taking it brings the police; out of their sight they give up', () => {
    const g = start(), j = g.jobs!; run(g, 1); j.begin(MISSIONS[4]); board(g, 'bus'); run(g, 0.1); assert.ok(g.police!.stars >= 2, `${g.police!.stars} stars`); assert.match(j.view().goal, /Lose the police/)
    Object.assign(g.police!, { sight: () => false }); for (let i = 0; i < 60 * 60 && g.police!.stars; i++) g.step(idle())
    assert.equal(g.police!.stars, 0); run(g, 0.1); assert.match(j.view().goal, /Wankhede/); arrive(g); assert.equal(g.money, 600)
})

test('Bunty drives off, and gives up after four knocks', () => {
    const g = start(), j = g.jobs!; run(g, 0.3); board(g); g.limit(5, 0); j.begin(MISSIONS[5]); const k = j.stop('Hutatma Chowk'), v = g.cars.find((c) => c.role === 'rival')!; assert.ok(v.driver); g.place.update(k.road, true)
    g.car.park(k.road.clone().add(new THREE.Vector3(-Math.sin(k.yaw) * 14, 0, -Math.cos(k.yaw) * 14)), k.yaw); run(g, 4); assert.ok(v.speed > 4, `he drives at ${v.speed}`)
    for (let n = 0; n < 9 && j.now; n++) { run(g, 1); const p = v.point(0, 0, -9), y = v.yaw(); g.car.park(p.setY(0), y); if (!g.driving) break; g.car.body.setLinvel({ x: Math.sin(y) * (v.speed + 7), y: 0, z: Math.cos(y) * (v.speed + 7) }, true); run(g, 1.6, { z: 1 }) }
    assert.equal(j.now, null, `${j.now?.hits} hits`); assert.equal(g.money, 1000); assert.ok(!g.cars.includes(v))
})

test('police: knocking people down brings officers, they catch whoever stands still, and that costs', () => {
    const g = start(), p = g.police!; run(g, 0.5); g.money = 500; p.crime(0.3); assert.equal(p.stars, 0, 'one punch is nothing'); p.crime(1.2); assert.equal(p.stars, 1); p.crime(2); assert.equal(p.stars, 2)
    let near = false, i = 0; for (; i < 60 * 70 && p.stars; i++) { g.step(idle()); near ||= p.officers.some((w) => w.who.pos.distanceTo(g.me.pos) < 3) }
    assert.ok(near, 'they came'); assert.equal(g.money, 250, `caught after ${Math.round(i / 60)} s`); assert.equal(p.officers.length + p.jeeps.length, 0); const k = g.jobs!.stop('Azad Maidan'); assert.ok(g.me.pos.distanceTo(k.kerb) < 40); assert.equal(g.me.state, 'up')
    const a = g.arrest!; assert.equal(a.stars, 2); assert.equal(a.fine, 250); assert.ok(Math.abs(a.time - i / 60) < 0.1, `${a.time} s on the screen, ${i / 60} s in the chase`); assert.equal(p.chased, 0, 'the next chase starts at nothing')
    assert.equal(lasted(47.9), '47 s'); assert.equal(lasted(125), '2 min 05 s')
})

test('police: a runner gets away from officers on foot; jeeps keep after a taxi', () => {
    const g = start(), p = g.police!; run(g, 0.5); board(g); p.crime(3.5); let least = Infinity, upset = 0
    run(g, 40, {}, () => { for (const v of p.jeeps) { least = Math.min(least, Math.hypot(v.body.translation().x - g.me.centre().x, v.body.translation().z - g.me.centre().z)); if (v.up() < 0.6) upset++ } if (p.held > 0.3) p.grab = 0 })
    assert.ok(least < 16, `nearest jeep ${Math.round(least)} m`); assert.equal(upset, 0)
    p.crime(1); g.jobs!.fail(''); const m = g.money; p.clear(); assert.equal(p.stars, 0); assert.equal(g.money, m); assert.ok(g.cars.every((v) => v.role !== 'police'))
})

test('an officer close by takes the fine on the spot', () => {
    const g = start(), p = g.police!; run(g, 0.5); g.money = 300; p.crime(1.5); for (let i = 0; i < 60 * 40 && !p.price(); i++) g.step(idle()); assert.equal(p.price(), 100); g.pay(); assert.equal(g.money, 200); assert.equal(p.stars, 0)
})

test('an empty taxi finds a passenger, who pays by distance', () => {
    const g = start(), j = g.jobs!; run(g, 0.3); board(g); for (let i = 0; i < 1200 && !/Somebody/.test(j.view().goal); i++) g.step(idle()); assert.match(j.view().goal, /Somebody needs a taxi/)
    const t = j.target!.clone(); g.place.update(t, true); g.car.park(t, 0); run(g, 0.8); assert.equal(j.now?.m.title, 'Taxi fare'); arrive(g); assert.equal(j.now, null); assert.ok(g.money >= 40 && g.money < 400, `₹${g.money}`); assert.equal(j.done, 0)
})

test('fewer people and drivers on slow devices, and all of them back again', () => {
    const g = start(); run(g, 0.5); const cars = g.cars.length; g.limit(13, 8); assert.equal(g.walkers.length, 13); assert.equal(g.traffic!.drivers.length, 8); run(g, 3); g.limit(30, 14); assert.equal(g.walkers.length, 30); assert.equal(g.cars.length, cars); run(g, 3); for (const w of g.walkers) assert.ok(w.who.pos.y > -0.3 && w.who.pos.y < 1, `${w.who.pos.y}`)
})
