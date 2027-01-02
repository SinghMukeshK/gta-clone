import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER, STEP } from '../src/physics.ts'
import { Game, idle, type Input } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { Rails } from '../src/coaster.ts'
import { PARK, inPark, parkAt } from '../src/park.ts'
import { onIsle } from '../src/airport.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const run = (g: Game, s: number, input: Partial<Input> = {}, each?: () => void) => { for (let i = 0; i < s * 60; i++) { g.step({ ...idle(), ...input }); each?.() } }
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), use = (g: Game) => g.step({ ...idle(), use: true })
const start = (x = 0, y = 0.1, z = 66) => { const g = new Game(new THREE.Scene(), buildCity(data)); g.setMode('roam'); g.limit(0, 0); put(g, x, y, z); return g }
const put = (g: Game, x: number, y: number, z: number) => { const p = parkAt(x, y, z); g.place.update(p, true); g.world.step(); g.me.place(p); g.me.vel.set(0, 0, 0); run(g, 0.3) }
const walk = (g: Game, way: [number, number][]) => { for (const [x, z] of way) { const to = parkAt(x, 0, z); for (let i = 0; i < 60 * 30 && flat(g.me.pos, to) > 0.4; i++) { g.step({ ...idle(), z: 1, yaw: Math.atan2(to.x - g.me.pos.x, to.z - g.me.pos.z) }) } const l = g.place.park!.local(g.me.pos); assert.ok(flat(g.me.pos, to) < 0.5, `stuck at ${l.x.toFixed(1)}, ${l.y.toFixed(1)}, ${l.z.toFixed(1)} on the way to ${x}, ${z}`) } }
const named = (g: Game, n: string) => g.place.park!.rides.find((r) => r.name === n)!

test('the track: closed, smooth, above the ground, and far enough from itself', () => {
    const r = new Rails(), n = r.at.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n; assert.ok(r.at[i].distanceTo(r.at[j]) < 0.4, `gap at ${i}`); assert.ok(r.up[i].distanceTo(r.up[j]) < 0.08 && r.on[i].distanceTo(r.on[j]) < 0.12, `kink at ${i}`); assert.ok(Math.abs(r.up[i].dot(r.on[i])) < 1e-6); assert.ok(r.at[i].y > 0.9 && r.at[i].y < 27.5) }
    for (let i = 0; i < n; i += 2) for (let j = i + 40; j < n; j += 2) if (n - j + i > 40) assert.ok(r.at[i].distanceTo(r.at[j]) > 2.6, `${i} ${j}`); assert.ok(r.up.some((v) => v.y < -0.95), 'a loop')
})

// Read through functions: the checker would otherwise keep what an earlier assert said
const riding = (g: ReturnType<typeof start>) => g.fun?.name, posture = (g: ReturnType<typeof start>) => g.me.state as string

test('the park: on the map, in through the gate, to every ride, and no other way in', () => {
    const g = start(); assert.equal(data.places.filter((p) => p.name === PARK).length, 1); walk(g, [[0, 58], [0, 22], [-23, 21.5], [-23, 18.5], [-23, 21.5], [0, 22], [23, 21.5], [23, 16], [23, 22], [14, 33], [3, 43], [-14, 43.5], [-38, 43.5], [0, 43], [0, 2], [0, -3], [0, -6], [-11, -6], [11, -6], [0, -6], [0, 2], [0, 66]])
    for (const [x, z, yaw] of [[46, 0, -1], [-46, 0, 1], [20, 62, 2]] as const) { put(g, x, 0.1, z); for (const jump of [false, true]) for (const a of [0, 0.4, -0.4]) run(g, 1.5, { z: 1, run: true, jump, yaw: (yaw === 2 ? Math.PI : yaw * Math.PI / 2) - Math.PI / 2 + a }); assert.ok(!inPark({ x: g.me.pos.x, z: g.me.pos.z }) || g.place.park!.local(g.me.pos).z > 59, `got in at ${x}, ${z}`) }
    put(g, 0, 0.8, -6); for (const yaw of [0, 1.57, 3.14, -1.57, 0.7, -0.7]) for (const jump of [false, true]) { run(g, 2, { z: 1, run: true, jump, yaw }); const l = g.place.park!.local(g.me.pos); assert.ok(l.z > -9.2, `on the track: ${l.x} ${l.z}`); put(g, 0, 0.8, -6) }
})

test('the roller coaster: in, over the top, upside down, back again and out', () => {
    const g = start(6, 0.8, -6), c = g.place.park!.coaster; let high = 0, over = 1, most = 0; assert.match(g.offer()!.say, /roller coaster/); use(g); assert.equal(riding(g), 'Maharaja Coaster'); assert.equal(g.me.state, 'riding')
    let last = g.me.root.position.clone(), jerk = 0; for (let i = 0; i < 60 * 70 && g.fun; i++) { run(g, STEP); if (i === 600) { use(g); assert.ok(g.fun, 'nobody gets off on the way'); assert.match(g.notice, /Hold on/) } high = Math.max(high, g.me.pos.y); const v = g.view; if (v) { over = Math.min(over, new THREE.Vector3(0, 1, 0).applyQuaternion(v.turn).y); jerk = Math.max(jerk, last.distanceTo(g.me.root.position)) } most = Math.max(most, c.speed); last = g.me.root.position.clone() }
    assert.ok(!g.fun && posture(g) === 'up', 'out again'); assert.match(g.notice, /km\/h/); assert.ok(high > 24 && over < -0.9 && most > 18, `${high} ${over} ${most}`); assert.ok(jerk < 0.55, `a jump of ${jerk}`); const l = g.place.park!.local(g.me.pos); assert.ok(Math.abs(l.x) < 13 && l.z > -9 && l.z < -4 && l.y > 0.6, `${l.x} ${l.y} ${l.z}`); walk(g, [[0, -6], [0, 3]])
    put(g, -30, 1, 46); run(g, 12); assert.ok(c.speed > 0 || c.docked); put(g, 0, 0.8, -6); for (let i = 0; i < 60 * 60 && !c.docked; i++) run(g, STEP); run(g, 15); assert.ok(c.docked, 'it waits for somebody on the platform')
})

test('giant wheel, merry-go-round and pirate ship: on, round, and off where one got in', () => {
    const g = start(-23, 0.1, 18.6), w = named(g, 'Giant Wheel'); use(g); assert.ok(g.fun === w); let high = 0; run(g, 50, {}, () => high = Math.max(high, g.me.pos.y)); assert.ok(high > 24, `${high}`); use(g); assert.ok(!g.fun); let l = g.place.park!.local(g.me.pos); assert.ok(flat(l, { x: -23, z: 18.4 }) < 1.5 && l.y < 0.3, `${l.x} ${l.y} ${l.z}`)
    use(g); assert.ok(g.fun); let n = 0; while (g.fun && n++ < 60 * 120) run(g, STEP); assert.ok(!g.fun && n > 60 * 70, 'two rounds')
    put(g, 15.6, 0.1, 37); use(g); assert.equal(riding(g), 'Merry-go-round'); const from = g.me.pos.clone(); let far = 0; run(g, 9, {}, () => far = Math.max(far, flat(from, g.me.pos))); assert.ok(far > 7, `${far}`); use(g); assert.ok(!g.fun); l = g.place.park!.local(g.me.pos); assert.ok(flat(l, { x: 15.6, z: 37 }) < 1.5, `${l.x} ${l.z}`)
    put(g, 23, 0.1, 15.6); use(g); assert.equal(riding(g), 'Pirate Ship'); let lo = 9, hi = 0; run(g, 25, {}, () => { lo = Math.min(lo, g.me.pos.y); hi = Math.max(hi, g.me.pos.y) }); assert.ok(lo > 0.5 && hi > 6, `${lo} ${hi}`); use(g); assert.equal(g.me.state, 'up'); walk(g, [[23, 21], [0, 22]])
})

test('a ride ends when the player goes somewhere else; the police do not let anybody on', () => {
    const g = start(-23, 0.1, 18.6); use(g); assert.ok(g.fun); run(g, 15); assert.ok(g.goTo(g.place.named!.find((p) => p.name === 'CSMT')!.at)); run(g, 0.3); assert.ok(!g.fun && posture(g) === 'up' && g.me.pos.y < 1)
    put(g, -23, 0.1, 18.6); use(g); assert.ok(g.fun); run(g, 15); g.toHome(); run(g, 0.3); assert.ok(!g.fun && posture(g) === 'up' && g.me.pos.y < 2); assert.ok(flat(g.me.pos, g.door.at) < 2)
    put(g, -23, 0.1, 18.6); g.police!.crime(2); use(g); assert.ok(!g.fun); assert.match(g.notice, /police/); g.police!.clear()
    assert.ok(g.goTo(g.place.named!.find((p) => p.name === 'Azad Maidan')!.at)); assert.ok(!inPark(g.me.pos)); assert.ok(g.goTo(g.place.named!.find((p) => p.name === PARK)!.at)); assert.ok(inPark(g.me.pos))
})

test('at the airport: a blue helicopter and an old plane; both fly and land', () => {
    const g = start(), all = g.aircraft; assert.deepEqual(all.map((v) => v.spec.name), ['helicopter', 'plane', 'airliner', 'blue helicopter', 'old plane']); assert.equal(all[3].paintColour, 0x1763d6); for (const v of all.slice(3)) assert.ok(onIsle(v.home.at.x, v.home.at.z, 4))
    for (const v of all.slice(3)) {
        const p = v.home.at; g.place.update(p, true); g.world.step(); run(g, 1); g.me.place(new THREE.Vector3(p.x, 0.3, p.z + 1.9)); g.me.vel.set(0, 0, 0); run(g, 1); assert.ok(v.up() > 0.99, `${v.up()}`); for (const o of g.cars) if (o !== v) assert.ok(!o.touches(v)); assert.equal(g.canRide()?.spec.name, v.spec.name); use(g); assert.ok(g.flying === v)
        if (v.kind === 'heli') { run(g, 3, { lift: 1 }); assert.ok(v.height > 12, `${v.height}`); run(g, 8, { lift: -1 }) } else { run(g, 1.9, { z: 1 }); run(g, 4, { z: 1, lift: 1 }); assert.ok(v.height > 15 && !v.broken && v.harm === 0, `${v.height} ${v.harm}`); v.goHome(); run(g, 1) }
        assert.ok(v.landed && !v.broken); use(g); assert.ok(!g.driving); v.goHome()
    }
})
