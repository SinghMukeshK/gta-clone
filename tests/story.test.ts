import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER } from '../src/physics.ts'
import { Game, idle, type Input } from '../src/game.ts'
import { STORY } from '../src/story.ts'
import { FAMILY } from '../src/family.ts'
import { CHAIRS } from '../src/rooms.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { villaAt } from '../src/villa.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const run = (g: Game, s: number, input: Partial<Input> = {}) => { for (let i = 0; i < s * 60; i++) g.step({ ...idle(), ...input }) }, press = (g: Game) => g.step({ ...idle(), use: true })
const start = (n: number) => { const g = new Game(new THREE.Scene(), buildCity(data)); g.limit(3, 0); g.toHome(); run(g, 0.3); g.jobs!.tale = n; return g }
/** Walks up to whoever has the next chapter, and presses E. */
const hear = (g: Game) => { const kin = g.jobs!.teller!, m = g.family!.members.find((o) => o.kin === kin)!, p = m.who.pos, yaw = m.who.yaw; g.me.place(new THREE.Vector3(p.x + Math.sin(yaw) * 1.1, p.y + 0.02, p.z + Math.cos(yaw) * 1.1)); g.me.yaw = yaw + Math.PI; const o = g.offer(); assert.equal(o?.short, 'Talk'); o!.run(); assert.ok(g.jobs!.now, kin); assert.equal(g.jobs!.line![0], FAMILY[kin].name.split(',')[0]); run(g, 0.1) }
const drive = (g: Game, kind = 'taxi') => { if (g.driving) return; const v = g.cars.find((c) => c.kind === kind && !c.driver && !c.role)!; g.car = v; g.driving = true; g.me.ride() }
const arrive = (g: Game) => { const k = g.jobs!.goal!; for (const v of g.cars) if (v !== g.car && Math.hypot(v.body.translation().x - k.road.x, v.body.translation().z - k.road.z) < 12) v.park(new THREE.Vector3(0, 0, 3000), 0); g.place.update(k.road, true); g.car.park(k.road, k.yaw); run(g, 0.6) }
const home = (g: Game) => { if (g.driving) { g.car.body.setLinvel({ x: 0, y: 0, z: 0 }, true); g.driving = false; g.me.root.scale.setScalar(1) } const at = villaAt(0, 0.28, 2); g.place.update(at, true); g.me.stepOut(at, 0); run(g, 0.3) }
const over = (g: Game, n: number) => { assert.equal(g.jobs!.now, null, g.jobs!.view().goal); assert.equal(g.jobs!.tale, n + 1); assert.equal(g.money, STORY[n].pay); assert.equal(g.jobs!.done, 0) }
const kin = (g: Game, k: string) => g.family!.members.find((m) => m.kin === k)!

test('the player is led to the family, or to Kaki when she is nearer', () => {
    const g = start(0), j = g.jobs!; assert.match(j.view().goal, /Talk to Mom/); assert.ok(j.close); g.me.place(j.kaki.pos.clone().add(new THREE.Vector3(1, 0.1, 0))); run(g, 0.2); assert.match(j.view().goal, /Kaki/)
    g.toHome(); g.clock = 23.5; run(g, 0.3); assert.match(j.view().goal, /Kaki/, 'Mom is asleep'); j.done = 99; assert.match(j.view().goal, /asleep/); j.tale = 8; assert.equal(j.view().goal, ''); assert.equal(j.teller, null)
    g.clock = 10; j.tale = 0; run(g, 0.2); g.setMode('relax'); const p = kin(g, 'mom').who.pos; g.me.place(p.clone().add(new THREE.Vector3(0, 0.02, 1))); g.offer()!.run(); assert.equal(j.now, null); assert.ok(g.said)
})

test('1: the letter', () => { const g = start(0); hear(g); assert.match(g.jobs!.view().title, /^1 of 8/); drive(g); arrive(g); assert.match(g.jobs!.view().goal, /home/i); home(g); over(g, 0); assert.equal(g.jobs!.teller, 'grandfather') })

test('2: Grandfather comes along, is not at home meanwhile, and is back afterwards', () => {
    const g = start(1); hear(g); run(g, 0.1); assert.ok(!kin(g, 'grandfather').who.root.visible); drive(g, 'bike'); arrive(g); assert.match(g.jobs!.view().goal, /back seat/); g.driving = false; g.me.stepOut(g.place.start.clone(), 0); drive(g); arrive(g); assert.match(g.jobs!.view().goal, /Chowpatty/); arrive(g); arrive(g); home(g); over(g, 1); run(g, 0.2); assert.ok(kin(g, 'grandfather').who.root.visible)
    g.jobs!.begin(STORY[1]); drive(g); arrive(g); for (let i = 0; i < 6; i++) { g.jobs!.bump(null, 5); run(g, 1) } assert.ok(g.jobs!.failed); g.jobs!.retry(); assert.equal(g.jobs!.now!.m, STORY[1], 'the same chapter again'); assert.ok(g.me.pos.distanceTo(g.door.at) < 3); assert.equal(g.jobs!.tale, 2)
})

test('3: Chintu, against the clock', () => { const g = start(2); hear(g); const t = g.jobs!.now!.left!; assert.ok(t > 70 && t < 400, `${t} s`); drive(g); arrive(g); arrive(g); over(g, 2); hear2(g) })
const hear2 = (g: Game) => { assert.equal(g.jobs!.teller, 'uncle') }

test('4: Mogra’s men', () => { const g = start(3); hear(g); const j = g.jobs!; assert.equal(j.boys.length, 3); g.me.place(j.stop('Charni Road').kerb); run(g, 0.1); for (const w of j.boys) w.who.knock(new THREE.Vector3(0, 3, 0)); run(g, 0.3); over(g, 3) })

test('5: the computer, the helicopter and the pictures', () => {
    const g = start(4); hear(g); const s = CHAIRS.study; g.family!.near = () => null; g.me.place(villaAt(s.x + 0.9, s.y + 0.03, s.z - 0.3)); run(g, 0.3); press(g); assert.ok(g.chore); for (let i = 0; i < 60 * 30 && g.chore; i++) { const c = g.chore.step; if (c && (!c.wait || g.chore.t > c.wait[0] + 0.1)) press(g); else run(g, 1 / 60) } run(g, 0.1); assert.equal(g.money, 0); assert.match(g.jobs!.view().goal, /helicopter/)
    press(g); run(g, 0.2); const h = g.aircraft.find((a) => a.kind === 'heli')!; g.car = h; g.driving = true; g.me.ride(); run(g, 0.1)
    for (const n of ['Marine Lines', 'Cross Maidan']) { assert.match(g.jobs!.view().goal, new RegExp(n)); const k = g.jobs!.goal!.road; g.place.update(k, true); for (const y of [12, 75]) { h.body.setTranslation({ x: k.x, y, z: k.z }, true); h.body.setLinvel({ x: 0, y: 0, z: 0 }, true); h.power = 1; if (y < 20) continue; run(g, 0.5, { lift: 1 }) } }
    assert.match(g.jobs!.view().goal, /Land/); home(g); over(g, 4)
})

test('6: with the train to the end of the line and back', () => {
    const g = start(5); hear(g); const t = g.place.express!.trains[1], j = g.jobs!; assert.ok(j.target); const c = t.coaches[2]; g.place.update(new THREE.Vector3(c.x, 0, c.z), true); g.me.place(new THREE.Vector3(c.x, 1, c.z)); g.train = t; g.me.ride(); run(g, 0.2); assert.match(j.view().goal, /end of the line/, 'not done at the start')
    for (let i = 0; i < 60 * 150 && /end of the line/.test(j.view().goal); i++) g.step({ ...idle(), z: 1 }); assert.match(j.view().goal, /back/); t.goHome(); run(g, 0.1); assert.match(j.view().goal, /tin home/); g.toHome(); home(g); over(g, 5)
})

test('7: the dent, and then Mogra', () => {
    const g = start(6); hear(g); const v = g.fleet.find((o) => o.harm > 0)!; assert.equal(v.kind, 'suv'); g.family!.near = () => null; const p = v.point(0, 0, v.spec.half[2] + 0.5); g.me.place(new THREE.Vector3(p.x, villaAt(0, 0.1, 0).y, p.z)); run(g, 0.4); assert.equal(g.canRepair(), v); press(g); for (let i = 0; i < 60 * 40 && g.chore; i++) { const c = g.chore.step; if (c && (!c.wait || g.chore.t > c.wait[0] + 0.1)) press(g); else run(g, 1 / 60) } run(g, 0.1)
    const j = g.jobs!; assert.match(j.view().goal, /Mogra/); const m = g.cars.find((o) => o.role === 'rival')!; assert.ok(m); for (let i = 0; i < 5; i++) { j.bump(m, 5); run(g, 1) } over(g, 6)
})

test('8: the hearing; the house is safe, and there is a feast', () => {
    const g = start(7); hear(g); drive(g); arrive(g); assert.match(g.jobs!.view().goal, /Lose the police/); assert.ok(g.police!.stars > 0); g.police!.clear(); run(g, 0.1); arrive(g); assert.match(g.jobs!.view().goal, /home/); assert.ok(!g.jobs!.party); home(g); over(g, 7); assert.ok(g.jobs!.party); assert.equal(g.jobs!.teller, null)
    g.family!.proud = true; const m = kin(g, 'dad'); assert.match(g.family!.talk(m)[1], /saved the house/); assert.match(g.family!.talk(m)[1], /./)
})
