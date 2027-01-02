import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER } from '../src/physics.ts'
import { Game, idle } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { MODES, type Mode } from '../src/modes.ts'
import { Days, blank, read } from '../src/save.ts'
import { CHEATS } from '../src/cheats.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const city = () => new Game(new THREE.Scene(), buildCity(data)), run = (g: Game, s: number) => { for (let i = 0; i < s * 60; i++) g.step(idle()) }

test('what was kept comes back; old and broken ones too', () => {
    const s = { money: 320, done: 2, tale: 5, day: 4, hour: 21.5, mode: 'drive', car: 'bike', who: 'riya', wear: 'party', desk: { day: 4, done: 2 }, rested: true, food: { milk: 2, veg: 0, eggs: 9 }, fed: 3.5, owned: [{ kind: 'suv', colour: 0xf2c312 }], book: [{ what: 'Taxi fare', sum: 120 }] }; assert.deepEqual(read(JSON.stringify(s), 6), s)
    assert.deepEqual(read('{"money":150,"done":1}', 6), { ...blank(), money: 150, done: 1 }, 'from before there were modes')
    for (const none of [null, '', '{}', 'x{', '[]', 'null', '3']) assert.equal(read(none, 6), null)
    assert.deepEqual(read('{"money":-5,"done":99,"day":0,"hour":24,"mode":"toString","car":"heli"}', 6), { ...blank(), done: 6 })
    assert.deepEqual(read('{"owned":[{"kind":"bus","colour":1},{"kind":"toString","colour":15922962},null,3,{"kind":"bike","colour":15909650,"x":1}]}', 6), { ...blank(), owned: [{ kind: 'bike', colour: 0xf2c312 }] })
    assert.deepEqual(read('{"money":"a","done":null,"hour":"9","mode":"relax","car":"jeep"}', 6), { ...blank(), mode: 'relax' })
})

test('days are counted, and an evening of rest does not use them up', () => {
    const t = new Days(); assert.deepEqual([t.hour, t.day], [11, 1]); t.pass(12.5); assert.deepEqual([t.hour, t.day], [23.5, 1]); t.pass(1); assert.deepEqual([t.hour, t.day], [0.5, 2])
    t.to(9); assert.equal(t.day, 2); t.to(6); assert.deepEqual([t.hour, t.day], [6, 3], 'the next morning')
    t.enter('relax'); assert.equal(t.hour, MODES.relax.hour); assert.ok(!t.counts); t.pass(10); assert.deepEqual(t.real, { hour: 6, day: 3 }); t.enter('relax'); assert.equal(t.hour, 17.5); t.enter('roam'); assert.deepEqual([t.hour, t.day, t.counts], [6, 3, true])
})

test('each mode has its own rules for jobs and police', () => {
    const g = city(), { jobs, police, me } = g, near = () => { me.place(jobs!.kaki.pos.clone().add(new THREE.Vector3(1.5, 0.1, 0))); run(g, 0.1) }
    const seen = (m: Mode) => { g.setMode(m); near(); police!.clear(); police!.crime(4); const stars = police!.stars; police!.clear(); return { talk: jobs!.canTalk(), led: !!jobs!.target, blips: jobs!.blips().length, goal: !!jobs!.view().goal, police: stars > 0 } }
    assert.deepEqual(seen('missions'), { talk: true, led: true, blips: 2, goal: true, police: true })
    assert.deepEqual(seen('roam'), { talk: true, led: false, blips: 0, goal: false, police: true })
    assert.deepEqual(seen('drive'), { talk: false, led: false, blips: 0, goal: false, police: true })
    assert.deepEqual(seen('relax'), { talk: false, led: false, blips: 0, goal: false, police: false })
    assert.equal(CHEATS.find((c) => c.word === 'COPS')!.run(g), 'The police have the evening off')
})

test('changing puts a job back without blame, and sends the police home', () => {
    const g = city(); g.jobs!.begin(); assert.ok(g.jobs!.now); g.police!.crime(4); g.setMode('relax'); assert.equal(g.jobs!.now, null); assert.equal(g.jobs!.failed, false); assert.equal(g.jobs!.news, null); assert.equal(g.jobs!.done, 0); assert.equal(g.police!.stars, 0)
    run(g, 0.5); g.setMode('missions'); g.jobs!.begin(); assert.equal((g.jobs!.now as unknown as { m: { title: string } }).m.title, 'First fare')
})

test('no dents in Relax, dents elsewhere', () => {
    const g = city(), v = g.cars[0], way = new THREE.Vector3(0, 0, 1); g.setMode('relax'); run(g, 0.1); v.strike(way, 12); assert.equal(v.harm, 0); g.setMode('roam'); run(g, 0.1); v.strike(way, 12); assert.ok(v.harm > 0)
})

test('Drive starts at the wheel: on foot, from another vehicle, lying down and from the air', () => {
    const g = city(); g.setMode('drive')
    const at = (kind: 'sport' | 'bus' | 'bike' | 'taxi') => { assert.ok(g.startIn(kind), kind); run(g, 1); assert.ok(g.driving); assert.equal(g.car.kind, kind); assert.ok(g.car.up() > 0.9, kind); assert.ok(g.car.body.translation().y < 3); assert.equal(g.me.state, 'riding'); assert.ok(g.place.ways!.near(g.below().setY(0)).d < 15) }
    at('sport'); const car = g.car; at('sport'); assert.equal(g.car, car, 'the same one'); at('bus'); g.step({ ...idle(), use: true }); run(g, 0.5); assert.ok(!g.driving); g.me.knock(new THREE.Vector3(1, 3, 0)); run(g, 0.2); at('bike')
    const heli = g.aircraft.find((a) => a.kind === 'heli')!; g.step({ ...idle(), use: true }); g.car = heli; g.driving = true; g.goTo(g.place.named!.find((p) => p.name === 'CSMT')!.at); run(g, 0.2); assert.ok(g.flying); at('taxi'); assert.ok(heli.body.translation().y < 3, 'the helicopter is back at its place')
})

test('fares only where they belong', () => {
    const wants = (m: Mode) => { const g = city(); g.setMode(m); assert.ok(g.startIn('taxi')); for (let i = 0; i < 40; i++) { run(g, 1); if (g.jobs!.view().goal.startsWith('Somebody')) return true } return false }
    assert.ok(wants('drive')); assert.ok(!wants('roam')); assert.ok(!wants('relax'))
})
