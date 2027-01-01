import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER } from '../src/physics.ts'
import { Game, NIGHT, idle } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { villaAt } from '../src/villa.ts'
import { ALARM, DAY, Days, blank, read } from '../src/save.ts'
import { GOOD_SLEEP } from '../src/modes.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const run = (g: Game, s: number) => { for (let i = 0; i < Math.round(s * 60); i++) g.step(idle()) }, press = (g: Game) => g.step({ ...idle(), use: true })
/** In the villa, on the upper floor at this place. */
const at = (x: number, z: number, y = 4.62) => { const g = new Game(new THREE.Scene(), buildCity(data)); g.place.update(villaAt(0, 0, 0), true); g.world.step(); g.me.place(villaAt(x, y + 0.08, z)); run(g, 0.4); return g }

for (const [room, x, z, y] of [['Bedroom', -9.3, -2.4, 4.62], ['Guest room', 9.5, 1.4, 4.62], ['Master bedroom', -6.6, -1.9, 9.3], ['Sunset bedroom', 6.8, -1.9, 9.3], ['Children’s room', -17, 0.4, 4.62]] as const) test(`a night in the bed: ${room}`, () => {
    const g = at(x, z, y), home = g.place.home!; assert.equal(home.room(g.me.pos), room); const bed = g.canSleep(); assert.ok(bed, 'beside the bed')
    press(g); assert.ok(g.sleeper); assert.equal(g.canSleep(), null); run(g, 1); assert.ok(g.veil < 0.1)
    g.draw(1, 0.5); g.me.root.updateMatrixWorld(true); const head = g.me.joint.head.getWorldPosition(new THREE.Vector3()), hips = g.me.joint.hips.getWorldPosition(new THREE.Vector3()), floor = villaAt(0, y, 0).y
    for (const p of [head, hips]) assert.ok(p.y > floor + 0.5 && p.y < floor + 0.95, `lies on the mattress: ${p.y - floor}`); assert.ok(head.distanceTo(bed.lie) > 1.3); assert.ok(Math.hypot(head.x - bed.middle.x, head.z - bed.middle.z) < 1)
    const up = new THREE.Vector3(0, 0, 1).applyQuaternion(g.me.root.quaternion); assert.ok(up.y > 0.99, 'on the back')
    run(g, 1.3); assert.ok(g.veil > 0.99, `dark ${g.veil}`); assert.ok(!g.morning); run(g, 0.5); assert.ok(g.morning && g.changed && g.rested)
    for (let i = 0; i < 60; i++) g.step({ ...idle(), x: 1, z: 1, run: true, jump: true, punch: true, use: true, flop: true }); assert.ok(g.sleeper, 'no key gets one up sooner')
    run(g, NIGHT.end - 3.6); assert.equal(g.sleeper, null); assert.equal(g.veil, 0); assert.equal(g.me.state, 'up'); assert.match(g.notice, /Good morning!.*₹50/)
    run(g, 0.5); assert.equal(home.room(g.me.pos), room); assert.ok(Math.abs(g.me.pos.y - floor) < 0.1, `on the floor: ${g.me.pos.y - floor}`); const p = g.me.pos.clone(); for (let i = 0; i < 60; i++) g.step({ ...idle(), z: 1, yaw: bed.yaw }); assert.ok(g.me.pos.distanceTo(p) > 1.5, 'free to walk away')
})

test('no sleep away from a bed, with the police outside, or during a job', () => {
    const g = at(0, 0); assert.equal(g.canSleep(), null); press(g); assert.equal(g.sleeper, null)
    g.me.place(villaAt(-9.3, 0.4, -2.4)); run(g, 0.3); assert.equal(g.canSleep(), null, 'not from the kitchen below')
    const h = at(-9.3, -2.4); h.police!.crime(4); press(h); assert.equal(h.sleeper, null); assert.match(h.notice, /police/); h.police!.clear(); h.jobs!.begin(); press(h); assert.equal(h.sleeper, null); assert.match(h.notice, /job/)
})

test('whatever takes the player out of bed leaves a player on their feet', () => {
    for (const [why, out] of [['another mode', (g: Game) => g.setMode('relax')], ['a new game', (g: Game) => g.toStand()], ['a place on the map', (g: Game) => assert.ok(g.goTo(g.place.start))], ['a vehicle', (g: Game) => assert.ok(g.startIn('taxi'))]] as [string, (g: Game) => void][]) {
        const g = at(-9.3, -2.4); press(g); run(g, 2); assert.ok(g.sleeper); out(g); run(g, 0.5); assert.equal(g.sleeper, null, why); assert.ok(!g.me.lying, why); assert.equal(g.veil, 0); assert.equal(g.me.state, why === 'a vehicle' ? 'riding' : 'up', why); assert.ok(!g.morning && !g.rested, why)
    }
})

test('a good sleep pays once, with the next taxi fare; Relax is only for fun', () => {
    const fare = (g: Game) => { const j = g.jobs!; g.startIn('taxi'); j.begin({ title: 'Taxi fare', talk: [['Passenger', 'Churchgate, please.']], pay: 100, kind: 'taxi', steps: [], end: ['Passenger', 'Thank you.'] }, 1); run(g, 0.2); assert.equal(j.now, null) }
    const g = at(-9.3, -2.4); press(g); run(g, NIGHT.end + 0.1); assert.ok(g.rested); const had = g.money; fare(g); assert.equal(g.money - had, 100 + GOOD_SLEEP); assert.ok(!g.rested); assert.equal(g.book[0].what, 'Good sleep'); fare(g); assert.equal(g.money - had, 200 + GOOD_SLEEP)
    const r = at(-9.3, -2.4); r.setMode('relax'); press(r); run(r, NIGHT.end + 0.1); assert.ok(r.morning && !r.rested); assert.equal(r.notice, 'Good morning!')
})

test('the alarm rings at half past six, the next time it is half past six', () => {
    const t = new Days(); t.begin(22, 3); t.to(ALARM); assert.deepEqual([t.hour, t.day], [6.5, 4]); t.begin(2, 4); t.to(ALARM); assert.deepEqual([t.hour, t.day], [6.5, 4], 'past midnight it is the same day'); assert.equal(DAY / 60, 24)
    t.begin(9, 4); t.enter('relax'); t.to(ALARM); assert.deepEqual(t.real, { hour: 9, day: 4 }, 'the real day waits'); assert.equal(read(JSON.stringify({ ...blank(), rested: true }), 6)!.rested, true); assert.equal(read('{"money":5,"rested":"yes"}', 6)!.rested, false)
})

test('a game begins in front of the house, from wherever the player was', () => {
    const g = new Game(new THREE.Scene(), buildCity(data)), home = g.place.home!, ok = (why: string) => { run(g, 0.6); assert.equal(g.me.state, 'up', why); assert.ok(g.me.grounded, why); assert.ok(g.me.pos.distanceTo(g.door.at) < 0.5, `${why}: ${g.me.pos.distanceTo(g.door.at)}`); assert.ok(!home.under(g.me.pos), why); assert.ok(g.me.pos.distanceTo(villaAt(0, 0, 0)) < 20) }
    g.toHome(); ok('first'); for (let i = 0; i < 60 * 5; i++) g.step({ ...idle(), z: 1, yaw: g.door.yaw }); assert.ok(home.under(g.me.pos), 'straight on is the front door')
    for (const kind of ['taxi', 'bus', 'heli'] as const) { assert.ok(g.startIn(kind), `a ${kind} from the house`); run(g, 0.3); g.toHome(); ok(kind) }
    g.me.knock(new THREE.Vector3(3, 3, 0)); run(g, 0.3); g.toHome(); ok('lying down'); g.goTo({ x: g.place.start.x, z: g.place.start.z }); g.toHome(); ok('teleport')
    g.toStand(); run(g, 0.3); assert.ok(g.me.pos.distanceTo(g.place.start) < 0.5, 'a job is tried again from the stand')
})
