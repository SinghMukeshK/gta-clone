import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER, STEP } from '../src/physics.ts'
import { Game, idle, type Input } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { GATEWAY, gatewayAt, onPier } from '../src/gateway.ts'
import { STADIUM, gateAt, inStadium, stadiumAt } from '../src/stadium.ts'
import { CELLS, ZOO, caged, inZoo, zooAt } from '../src/zoo.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
type At = (x: number, y: number, z: number) => THREE.Vector3
const run = (g: Game, s: number, input: Partial<Input> = {}, each?: () => void) => { for (let i = 0; i < s * 60; i++) { g.step({ ...idle(), ...input }); each?.() } }
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), use = (g: Game) => g.step({ ...idle(), use: true }), towards = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.atan2(b.x - a.x, b.z - a.z)
const put = (g: Game, p: THREE.Vector3) => { g.place.update(p, true); g.world.step(); g.me.place(p); g.me.vel.set(0, 0, 0); run(g, 0.3) }
const start = (p: THREE.Vector3) => { const g = new Game(new THREE.Scene(), buildCity(data)); g.setMode('roam'); g.limit(0, 0); put(g, p); return g }
const walk = (g: Game, at: At, way: [number, number][], fast = false) => { for (const [x, z] of way) { const to = at(x, 0, z); for (let i = 0; i < 60 * 40 && flat(g.me.pos, to) > 0.5; i++) g.step({ ...idle(), z: 1, run: fast, yaw: towards(g.me.pos, to) }); assert.ok(flat(g.me.pos, to) < 0.6, `stuck ${flat(g.me.pos, to).toFixed(1)} m before ${x}, ${z}, at height ${g.me.pos.y.toFixed(1)}`) } }
const street = (g: Game) => (g.place as unknown as { street(p: THREE.Vector3): string }).street(g.me.pos)

test('the Gateway: in from Marine Drive, through every arch, down to the water, and no way into the sea', () => {
    const g = start(gatewayAt(0, 0.1, 50)); assert.equal(data.places.filter((p) => p.name === GATEWAY).length, 1)
    walk(g, gatewayAt, [[0, 36], [0, 8], [0, -4], [12.7, -4], [12.7, 8], [12.7, -4], [22, -4], [22, -18], [0, -18], [-22, -18], [-22, -4], [-12.7, -4], [-12.7, -18], [-12.7, -4], [0, -4], [0, -20], [0, -29.5]]); assert.equal(street(g), GATEWAY); assert.ok(g.me.pos.y < -0.05 && g.me.pos.y > -1, `down the steps: ${g.me.pos.y}`)
    for (const [x, z] of [[0, -29], [30, 0], [-30, 0], [20, -24], [-20, -24]]) for (const yaw of [0, 1.57, 3.14, -1.57]) { put(g, gatewayAt(x, z < -28 ? -0.1 : 0.1, z)); for (const jump of [false, true]) run(g, 1.6, { z: 1, run: true, jump, yaw }); assert.ok(g.me.pos.y > -1, `into the sea from ${x}, ${z}`) }
})

test('the Gateway: pigeons fly up, the map takes one there, boats go around the pier', () => {
    const g = start(gatewayAt(0, 0.1, 50)), w = g.place.gateway!; assert.equal(w.flying, 0); let most = 0; for (const p of [[0, 36], [14, 28], [-14, 28], [0, 30], [0, 50]] as [number, number][]) { walk(g, gatewayAt, [p], true); most = Math.max(most, w.flying) } assert.ok(most > 3, `${most}`); run(g, 14); assert.equal(w.flying, 0, 'they come down again')
    assert.ok(g.goTo(g.place.named!.find((p) => p.name === GATEWAY)!.at)); assert.ok(onPier(g.me.pos.x, g.me.pos.z))
    const v = g.fleet.find((o) => o.kind === 'motorboat')!; if (!g.cars.includes(v)) { v.back(); g.cars.push(v) } g.driving = true; g.car = v; g.me.ride(); const p = gatewayAt(-70, 0, 20); v.shift(new THREE.Vector3(p.x, v.base!.at.y, p.z), Math.PI); let inside = false; run(g, 12, { z: 1 }, () => { const b = v.body.translation(); inside ||= onPier(b.x, b.z, 1.5) }); assert.ok(!inside, 'through the pier')
})

test('the stadium: in through each gate, up both tiers, and not through the wall', () => {
    const a = gateAt(0, 36), g = start(stadiumAt(a.x, 0.1, a.z)); assert.ok(!inStadium(g.me.pos))
    for (const n of [0, 1, 2]) { const p = (s: number): [number, number] => { const q = gateAt(n, s); return [q.x + (s > 28 ? 0.55 : 0), q.z + (s > 28 ? 0.2 : 0)] }, o = gateAt(n, 36); put(g, stadiumAt(o.x, 0.1, o.z)); walk(g, stadiumAt, [p(31), p(24), p(12), p(1), p(-6)]); assert.equal(street(g), STADIUM) }
    // along the lowest row to an aisle, then up to the last one
    const ring = (i: number, s: number): [number, number] => { const t = i / 80 * Math.PI * 2; return [(49 + s) * Math.cos(t), (59 + s) * Math.sin(t)] }; put(g, stadiumAt(ring(45, 1.3)[0], 0.1, ring(45, 1.3)[1])); walk(g, stadiumAt, [ring(45, 8)]); assert.ok(g.me.pos.y > 2, `${g.me.pos.y}`); walk(g, stadiumAt, [ring(45, 15), ring(45, 20), ring(45, 27.4)]); assert.ok(g.me.pos.y > 13, `${g.me.pos.y}`); run(g, 2, { z: 1, run: true, jump: true, yaw: -Math.PI / 2 }); assert.ok(inStadium(g.me.pos) && g.me.pos.y > 12, 'nobody falls off the top')
    for (const i of [10, 32, 48, 70]) { const q = ring(i, 32); put(g, stadiumAt(q[0], 0.1, q[1])); const c = stadiumAt(0, 0, 0); run(g, 3, { z: 1, run: true, yaw: towards(g.me.pos, c) }); assert.ok(!inStadium(g.me.pos), `through the wall at ${i}`) }
})

test('the match: balls, runs and cheers; the old block is gone and the map leads there', () => {
    const g = start(stadiumAt(20, 0.1, 30)), s = g.place.stadium!, before = { ...s.score }; let bats = 0, cheers = 0; for (let i = 0; i < 60 * 11 * 60; i++) { const n = s.step(STEP); if (n === 'bat') bats++; if (n === 'cheer' || n === 'roar') cheers++; if (i % 20 === 0) s.draw(50) }
    assert.ok(bats >= 59 && bats <= 61, `${bats}`); assert.ok(cheers > 5, `${cheers}`); assert.ok(s.score.balls !== before.balls && s.score.out < 10 && s.score.last.length <= 8)
    const c = stadiumAt(0, 0, 0); assert.ok(!g.place.built!(c.x, c.z)); assert.equal(data.places.filter((p) => p.name === STADIUM).length, 1); assert.ok(g.goTo(g.place.named!.find((p) => p.name === STADIUM)!.at)); assert.ok(flat(g.me.pos, c) < 130)
    const v = g.aircraft.find((o) => o.kind === 'heli')!; g.driving = true; g.car = v; g.me.ride(); run(g, 0.1); v.park(stadiumAt(20, 9, 25), 0); run(g, 9, { lift: -1 }); assert.ok(v.landed, 'a helicopter lands on the field')
})

test('the zoo: in through the gate, past every enclosure, and nobody gets in with the animals', () => {
    const g = start(zooAt(1.3, 0.1, 62)); walk(g, zooAt, [[1.3, 40], [0, 13], [-65, 13], [-92, 13], [-92, -9], [0, -9], [92, -9], [92, 13], [65, 13], [53, 24], [53, 13], [34, 13], [34, -9], [-34, -9], [-34, 13], [0, 13]], true); assert.equal(street(g), ZOO); assert.equal(data.places.filter((p) => p.name === ZOO).length, 1)
    for (const c of CELLS) { const edge = c.look < 0 ? c.z1 : c.z0; for (const x of [c.x0 + 4, c.feed, c.x1 - 4]) { put(g, zooAt(x, 0.1, edge - c.look * 2)); const yaw = towards(g.me.pos, zooAt(x, 0, edge + c.look * 5)); for (const jump of [false, true]) run(g, 0.9, { z: 1, run: true, jump, yaw }); const q = g.place.zoo!.local(g.me.pos); assert.ok(!(q.x > c.x0 && q.x < c.x1 && q.z > c.z0 && q.z < c.z1), `in with the ${c.name}`) } }
    for (const [x, z, a, b] of [[-97, 0, 0, 0], [97, 0, 0, 0], [30, 48, 30, 0], [0, -48, 0, 0]]) { put(g, zooAt(x, 0.1, z)); run(g, 2, { z: 1, run: true, jump: true, yaw: towards(g.me.pos, zooAt(a, 0, b)) }); assert.ok(!inZoo(g.me.pos) || g.place.zoo!.local(g.me.pos).z > 45, `over the fence at ${x}, ${z}`) }
    const lion = zooAt(-43, 0, -25); assert.ok(caged(lion.x, lion.z)); g.goTo(lion); assert.ok(!caged(g.me.pos.x, g.me.pos.z), 'the map does not take one in with the lions')
})

test('the animals stay in, keep out of ponds and rocks, and come when somebody feeds them', () => {
    const g = start(zooAt(0, 0.1, 13)), z = g.place.zoo!; for (let i = 0; i < 60 * 90; i++) { z.step(STEP); if (i % 30) continue; z.draw(STEP, 20); for (const e of z.pens) for (const a of e.all) { assert.ok(a.at.x > e.c.x0 && a.at.x < e.c.x1 && a.at.z > e.c.z0 && a.at.z < e.c.z1, `${a.kind} got out`); for (const [x, y, r] of e.c.not || []) if (a.at.y < 1) assert.ok(Math.hypot(a.at.x - x, a.at.z - y) > r * 0.72, `${a.kind} in the rocks`) } }
    for (const e of z.pens) { put(g, zooAt(e.c.feed, 0.1, e.out)); const o = g.offer(); assert.match(o!.say, /^feed the /, e.c.name); use(g); assert.match(g.notice, /over the fence/); let ate = false; run(g, 32, {}, () => { ate ||= e.all.some((a) => a.eats > 0) }); assert.ok(ate, `nobody ate: ${e.c.name}`) }
    put(g, zooAt(0, 0.1, 13)); assert.equal(g.offer(), null)
})
