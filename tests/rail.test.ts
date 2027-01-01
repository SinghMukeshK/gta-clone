import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER, GROUP } from '../src/physics.ts'
import { Game, idle, type Input } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const start = () => new Game(new THREE.Scene(), buildCity(data)), run = (g: Game, seconds: number, input: Partial<Input> = {}, each?: () => void) => { for (let i = 0; i < seconds * 60; i++) { g.step({ ...idle(), ...input }); each?.() } }
const go = (g: Game, x: number, z: number, y = 0.3) => { const p = new THREE.Vector3(x, y, z); g.me.place(p); g.me.vel.set(0, 0, 0); g.place.update(p, true); g.step(idle()) }
/** Lets the trains run on without the rest of the game. */
const skip = (g: Game, until: () => boolean) => { const r = g.place.rail! as unknown as { move(dt: number): void }; for (let i = 0; i < 60 * 1200; i++) { r.move(1 / 60); if (until()) return } assert.fail('never happened') }

test('trains keep to their timetable: they stop at every station, never overtake and never touch', () => {
    const g = start(), r = g.place.rail!, move = (r as unknown as { move(dt: number): void }).move.bind(r), stood = new Map<string, number>(); assert.ok(r.trains.length >= 6 && r.every > 100)
    for (let i = 0; i < 1200 * 4; i++) {
        const was = r.trains.map((t) => ({ ...t })); move(0.25)
        r.trains.forEach((t, k) => { if (t.up === was[k].up) assert.ok(t.s >= was[k].s - 0.01 && t.s - was[k].s < 17 * 0.25 + 0.1, `jumped ${t.s - was[k].s}`); if (t.speed < 0.01) for (const h of r.halts) if (Math.abs((t.up ? h.back : h.out) - t.s) < 0.1) stood.set(h.name + t.up, (stood.get(h.name + t.up) || 0) + 0.25) })
        for (const up of [true, false]) { const on = r.trains.filter((t) => t.up === up).map((t) => t.s).sort((a, b) => a - b); for (let k = 1; k < on.length; k++) assert.ok(on[k] - on[k - 1] > 190, `${on[k] - on[k - 1]} m apart`) }
        // leaving Churchgate and coming in share a track
        const leaving = r.trains.some((t) => !t.up && t.s < 420 + 164), coming = r.trains.some((t) => t.up && r.back.length - t.s < 420 && t.speed > 0.1); assert.ok(!(leaving && coming), 'two trains on one track at Churchgate')
    }
    assert.equal(stood.size, 8, [...stood.keys()].join()); for (const [k, s] of stood) assert.ok(s > 20, `${k} ${s}`)
})

test('Mumbai Central: one walks up to the train, and it has walls and a platform', () => {
    const g = start(), c = data.places.find((p) => p.name === 'Mumbai Central')!; go(g, c.x / 10, c.z / 10); run(g, 1); assert.ok(g.me.grounded && g.me.pos.y < 0.4, `${g.me.pos.y}`)
    assert.ok(g.world.castRay(new RAPIER.Ray({ x: g.me.pos.x, y: 2, z: g.me.pos.z }, { x: 0, y: 0, z: -1 }), 30, true, undefined, GROUP.onlyWorld), 'the front'); assert.ok(g.walkers.filter((w) => w.who.pos.distanceTo(g.me.pos) < 60).length >= 5, 'people in front of it')
    const k = g.jobs!.stop('Mumbai Central'); assert.ok(Math.hypot(k.road.x - c.x / 10, k.road.z - c.z / 10) < 60)
    // up the ramp at the southern end of the platform
    const deck = data.platforms.filter((p) => p.n === 'Mumbai Central').map((p) => { let x = 0, z = -Infinity; for (let i = 0; i < p.p.length; i += 2) if (p.p[i + 1] > z) { z = p.p[i + 1]; x = p.p[i] } return { x: x / 10, z: z / 10 } }).filter((p) => p.z > -3845)
    assert.equal(deck.length, 2); for (const d of deck) { go(g, d.x - 1.85, d.z + 5.4); run(g, 0.3); let high = 0; run(g, 3, { z: 1, yaw: Math.PI - 0.3 }, () => { high = Math.max(high, g.me.pos.y) }); assert.ok(high > 0.8 && high < 1.3, `on the platform: ${high}`) }
})

test('a train throws whoever stands in its way, and a taxi too; then it is gone', () => {
    const g = start(), r = g.place.rail!; g.limit(0, 0); const h = r.halts.find((h) => h.name === 'Mumbai Central')!
    skip(g, () => r.trains.some((t) => t.up && Math.abs(t.s - h.back - 30) < 2)); const t = r.trains.find((t) => t.up && Math.abs(t.s - h.back - 30) < 3)!, p = r.back.at(t.s + 45); go(g, p.x, p.z); let down = false; run(g, 9, {}, () => { down ||= g.me.state === 'down' }); assert.ok(down, 'knocked over'); run(g, 9); assert.equal(g.me.state, 'up'); assert.ok(g.me.pos.y > -0.3 && g.me.pos.distanceTo(new THREE.Vector3(p.x, 0, p.z)) < 60)
    const v = g.cars[0]; skip(g, () => r.trains.some((t) => t.up && Math.abs(t.s - h.back - 30) < 2)); const q = r.back.at(r.trains.find((t) => t.up && Math.abs(t.s - h.back - 30) < 3)!.s + 60); go(g, q.x + 14, q.z); v.park(new THREE.Vector3(q.x, 0, q.z), q.yaw + 1.5); let hard = 0, top = 0; run(g, 20, {}, () => { hard = Math.max(hard, v.crash); top = Math.max(top, v.body.translation().y); assert.ok(Number.isFinite(v.body.translation().x)) })
    const b = v.body.translation(); assert.ok(hard > 2, `crash ${hard}`); assert.ok(top < 12, `flew ${top} m high`); assert.ok(Math.hypot(b.x - q.x, b.z - q.z) < 250 && b.y > 0 && b.y < 9, `${b.x - q.x} ${b.y} ${b.z - q.z}`)
})

test('the barriers at the station shut before a train comes, drivers wait, and the road opens again', () => {
    const g = start(), r = g.place.rail!, c = r.crossings.reduce((a, b) => Math.hypot(a.x + 1071, a.z + 3825) < Math.hypot(b.x + 1071, b.z + 3825) ? a : b); go(g, c.x + 25, c.z + 3); let shut = 0, hit = 0, bad = 0; for (const v of [...g.traffic!.drivers]) g.traffic!.send(v.v, g.me.pos, 20, 170, g.things())
    run(g, r.every, {}, () => { if (c.down > 0.5) shut++; for (const d of g.traffic!.drivers) if (d.v.crash > 4) hit++; for (const t of r.trains) { const way = t.up ? r.back : r.out, s = way.near(c.x, c.z).s; if (t.s > s - 3 && t.s - 160 < s && c.down < 0.99) bad++ } })
    assert.equal(bad, 0, 'open while a train passes'); const part = shut / 60 / r.every; assert.ok(part > 0.1 && part < 0.65, `shut ${Math.round(part * 100)}% of the time`); assert.ok(hit < 40, `${hit} steps with a crash`)
})

test('the city goes on from Marine Drive to Mumbai Central, and ends at a wall everywhere', () => {
    const g = start(), ways = g.place.ways!, a = g.jobs!.stop('Marine Drive'), b = g.jobs!.stop('Mumbai Central'), len = ways.length(a.road, b.road); assert.ok(len > 3500 && len < 7000, `${Math.round(len)} m`)
    for (const n of ['Mumbai Central', 'Grant Road', 'Charni Road', 'Girgaon Chowpatty', 'Marine Lines']) { const k = g.jobs!.stop(n); g.me.place(k.kerb); g.place.update(k.kerb, true); run(g, 1.5); assert.ok(g.me.grounded, n); assert.ok(g.walkers.filter((w) => w.who.pos.distanceTo(g.me.pos) < 130).length > 12, n) }
    const inner = (x: number, z: number) => data.boxes.some(([p, q, r, s]) => x * 10 > p && x * 10 < r && z * 10 > q && z * 10 < s)
    for (const [x, z, dx, dz] of [[-400, -700, 0, -1], [0, -700, 0, -1], [-1000, -4200, 0, -1], [-300, -3000, 1, 0], [-1700, -3000, -1, 0], [800, 0, 1, 0]]) { const hit = g.world.castRay(new RAPIER.Ray({ x, y: 45, z }, { x: dx, y: 0, z: dz }), 4000, true, undefined, GROUP.onlyWorld)!; assert.ok(hit, `${x},${z} is open`); assert.ok(inner(x + dx * hit.timeOfImpact, z + dz * hit.timeOfImpact), `${x},${z}: wall after ${hit.timeOfImpact}`) }
    assert.ok(g.world.castRay(new RAPIER.Ray({ x: -400, y: 45, z: -700 }, { x: 0, y: 0, z: -1 }), 4000, true, undefined, GROUP.onlyWorld)!.timeOfImpact > 300, 'no wall between the two parts')
})
