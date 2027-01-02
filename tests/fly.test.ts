import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER, GROUP } from '../src/physics.ts'
import { Game, idle, type Input } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const run = (g: Game, seconds: number, input: Partial<Input> = {}, each?: () => void) => { for (let i = 0; i < seconds * 60; i++) { g.step({ ...idle(), ...input }); each?.() } }
const board = (kind: string) => { const g = new Game(new THREE.Scene(), buildCity(data)), v = g.aircraft.find((a) => a.kind === kind)!; run(g, 0.5); assert.ok(v.up() > 0.97, `stands upright: ${v.up()}`); const p = v.point(v.spec.door, 0, 0.3); g.me.place(new THREE.Vector3(p.x, 0.2, p.z)); run(g, 0.2); g.step({ ...idle(), use: true }); assert.equal(g.flying, v, `in the ${kind}`); return { g, v } }

test('helicopter: up, forward, turn, stands still in the air, lands, and the pilot gets out', () => {
    const { g, v } = board('heli'); run(g, 6, { lift: 1 }); assert.ok(v.height > 25, `${v.height} m`); assert.ok(v.up() > 0.95)
    const at = g.me.centre().clone(); run(g, 5, { z: 1 }); assert.ok(g.me.centre().distanceTo(at) > 70); const yaw = v.yaw(); run(g, 1, { x: 1 }); assert.ok(Math.sin(v.yaw() - yaw) < -0.5, 'D turns right'); run(g, 5); assert.ok(Math.abs(v.speed) < 1); const h = v.height; run(g, 3); assert.ok(Math.abs(v.height - h) < 0.5, 'hovers')
    g.step({ ...idle(), use: true }); assert.ok(g.driving, 'nobody steps out in the air'); assert.match(g.notice, /Land/)
    v.park(v.home.at.clone().setY(30), v.home.yaw); let hard = 0; run(g, 14, { lift: -1 }, () => { hard = Math.max(hard, v.crash) }); assert.ok(v.landed, `${v.height}`); assert.ok(hard < 3, `softly: ${hard}`); g.step({ ...idle(), use: true }); assert.ok(!g.driving); run(g, 1); assert.equal(g.me.state, 'up'); assert.ok(v.up() > 0.95)
})

test('plane: takes off along the promenade, flies, turns, and lands again', () => {
    const { g, v } = board('plane'), from = g.me.centre().clone(); let run0 = 0; for (let i = 0; i < 600 && v.height < 2; i++) { g.step({ ...idle(), z: 1, lift: v.speed > 16 ? 1 : 0 }); run0 = Math.hypot(g.me.pos.x - from.x, g.me.pos.z - from.z) } assert.ok(v.height >= 2, `${v.speed} m/s`); assert.ok(run0 < 110, `${run0} m of runway`)
    run(g, 5, { z: 1, lift: 1 }); assert.ok(v.height > 35, `${v.height} m`); assert.ok(v.speed > 30); const h = v.height; run(g, 2); assert.ok(Math.abs(v.height - h) < 8, 'keeps its height'); const y = v.yaw(); run(g, 1, { x: -1 }); assert.ok(Math.sin(v.yaw() - y) > 0.4, 'A turns left')
    v.park(v.home.at.clone().setY(6), v.home.yaw); v.body.setLinvel({ x: Math.sin(v.home.yaw) * 19, y: 0, z: Math.cos(v.home.yaw) * 19 }, true); let hard = 0; run(g, 9, { z: -1, lift: -0.4 }, () => { hard = Math.max(hard, v.crash) }); assert.ok(v.landed, `${v.height}`); assert.ok(g.driving)
    for (let i = 0; i < 300 && Math.abs(v.speed) > 0.5; i++) g.step(idle()); g.step({ ...idle(), use: true }); assert.ok(!g.driving, `${v.speed}`)
})

/** Flies this aircraft at a wall near this place, and gives back how it went. */
const into = (kind: string, fast: number, mode: 'roam' | 'relax' = 'roam') => {
    const { g, v } = board(kind), k = { road: g.jobs!.stop('Horniman Circle').road.clone() }; g.setMode(mode); g.place.update(k.road, true); g.world.step()
    // a house straight ahead, with nothing in the way of the wings
    const at = k.road, ray = (a: number, o: number) => g.world.castRayAndGetNormal(new RAPIER.Ray({ x: at.x + Math.cos(a) * o, y: 8.5, z: at.z - Math.sin(a) * o }, { x: Math.sin(a), y: 0, z: Math.cos(a) }), 70, true, undefined, GROUP.onlyWorld)
    let yaw = 0, found = false; for (const name of ['Horniman Circle', 'CSMT', 'Hutatma Chowk', 'Town Hall', 'Churchgate Station', 'St Thomas Cathedral']) { if (found) break; at.copy(g.jobs!.stop(name).road); g.place.update(at, true); g.world.step(); for (let a = 0; a < 6.28 && !found; a += 0.04) { const h = ray(a, 0); if (!h || h.timeOfImpact < 12 || h.timeOfImpact > 60 || h.normal.x * Math.sin(a) + h.normal.z * Math.cos(a) > -0.97 || !g.place.built!(at.x + Math.sin(a) * (h.timeOfImpact + 0.5), at.z + Math.cos(a) * (h.timeOfImpact + 0.5))) continue; if ([-5, -2.5, 2.5, 5].every((o) => (ray(a, o)?.timeOfImpact ?? 99) > h.timeOfImpact - 1)) { yaw = a; found = true } } } assert.ok(found, 'a wall')
    v.park(k.road.clone().setY(8.5), yaw); v.power = fast / 44; Object.assign(v, { rev: 1 }); v.body.setLinvel({ x: Math.sin(yaw) * fast, y: 0, z: Math.cos(yaw) * fast }, true); g.bursts.length = 0; let hard = 0; const seen = new Set<string>()
    let left = 50; for (let i = 0; i < 60 * 4 && left; i++) { g.step({ ...idle(), z: 1 }); if (hard) left--; hard = Math.max(hard, v.crash) < 2 ? 0 : Math.max(hard, v.crash) } for (const b of g.bursts) seen.add(b.what); return { g, v, hard, seen, y: 8.5 }
}

test('straight into a wall: it breaks, falls and lies there, marks the wall, and the pilot is still inside and can get out', () => {
    for (const kind of ['heli', 'plane']) {
        const { g, v, hard, seen, y } = into(kind, 26); assert.ok(hard > 5, `${kind} ${hard}`); assert.ok(v.broken, kind); assert.ok(seen.has('wall'), `${kind}: ${[...seen]}`); assert.ok(v.harm > 0.25)
        let spin = 0; run(g, 5, { z: 1, lift: 1 }, () => { const w = v.body.angvel(); spin = Math.max(spin, Math.hypot(w.x, w.y, w.z)); assert.ok(g.me.pos.distanceTo(v.body.translation() as THREE.Vector3) < 1e-3, 'in the cabin'); assert.ok(Number.isFinite(v.harm)) })
        assert.ok(v.body.translation().y < y - 4, `${kind} fell: ${v.body.translation().y}`); assert.ok(v.body.translation().y > 0); assert.ok(spin > 0.5, `${kind} tumbles ${spin}`); assert.ok(v.velocity().length() < 1.5, 'lies still')
        g.step({ ...idle(), use: true }); assert.ok(!g.driving, kind); run(g, 1); assert.equal(g.me.state === 'riding', false); const p = g.me.pos; assert.ok(p.y > -0.1 && p.y < 9, `${p.y}`); assert.ok(g.canRide() !== v, 'nobody takes a wreck'); assert.ok(Math.hypot(p.x - v.body.translation().x, p.z - v.body.translation().z) < 6)
        g.toStand(); run(g, 0.2); assert.ok(!v.broken && v.harm === 0, 'as new at its place')
    }
})

test('a gentle touch throws it back, and the pilot gets it under control again', () => {
    for (const kind of ['heli', 'plane'] as const) { const { g, v } = board(kind); v.park(new THREE.Vector3(0, 100, 0), 0); v.power = 0.7; v.body.setLinvel({ x: 0, y: 0, z: 25 }, true); run(g, 0.5, { z: 1 }); v.body.applyImpulse({ x: v.spec.mass * 6, y: 0, z: 0 }, true); v.body.applyTorqueImpulse({ x: 0, y: 0, z: v.spec.mass * 3 }, true); v.crash = 0
        g.world.step(); v.after(); assert.ok(v.crash > 4, `${v.crash}`); assert.ok(!v.broken); const x = v.velocity().x; g.step({ ...idle(), z: 1 }); assert.ok(v.velocity().x > x * 0.8, 'keeps going where it was thrown'); run(g, 5, { z: 1 }); assert.ok(v.up() > 0.9 && Math.abs(v.velocity().x) < 6 && v.body.translation().y > 60, `${kind} ${v.up()} ${v.velocity().x}`) }
})

test('a car that is hit is dented and thrown, its driver is out, and people nearby fall', () => {
    for (const kind of ['heli', 'plane']) {
        const { g, v } = board(kind), at = new THREE.Vector3(0, 0, 0), k = g.place.ways!.stop('', g.place.named!.find((n) => n.name === 'Oval Maidan')!.at), o = g.cars.find((c) => c.driver && c.kind === 'car' && !c.role)!, w = g.walkers[0]; at.copy(k.road)
        const s = Math.sin(k.yaw), c = Math.cos(k.yaw); g.place.update(at, true); g.traffic!.drop(o); o.park(at, k.yaw + 1.57); g.traffic!.join(o, 1); w.who.place(at.clone().add(new THREE.Vector3(-s * 2.5 + c * 1.6, 0.2, -c * 2.5 - s * 1.6))); w.points = []
        v.park(at.clone().add(new THREE.Vector3(-s * 9, 0.5, -c * 9)), k.yaw); v.power = 0.6; Object.assign(v, { rev: 1 }); v.body.setLinvel({ x: s * 24, y: 0, z: c * 24 }, true); let fast = 0, down = false; const was = o.body.translation(); run(g, 2.5, { z: 1 }, () => { fast = Math.max(fast, o.velocity().length()); down ||= w.who.state === 'down' })
        assert.ok(o.harm > 0.1, `${kind}: harm ${o.harm}`); assert.ok(fast > 4, `${kind}: ${fast} m/s`); assert.ok(Math.hypot(o.body.translation().x - was.x, o.body.translation().z - was.z) > 1.5); assert.ok(!o.driver, `${kind}: the driver is still in`); assert.ok(v.harm > 0.1)
    }
})

test('in Relax it bounces off, and nothing breaks', () => { const { v, seen } = into('heli', 26, 'relax'); assert.ok(!v.broken); assert.equal(v.harm, 0); assert.ok(!seen.has('wall')) })

test('a wreck in the sea: the pilot is back on land, and a new one stands at its place', () => {
    const { g, v } = board('heli'); v.park(new THREE.Vector3(g.place.start.x - 120, 12, g.place.start.z), 0); v.wreck(); run(g, 12); assert.ok(!g.driving, `${v.body.translation().y}`); assert.equal(g.me.state, 'up'); assert.ok(g.me.pos.y > 0); assert.ok(!v.broken)
})

test('the edge of the city and the sea: turned back, never lost', () => {
    for (const kind of ['heli', 'plane']) for (const yaw of [0, 1.57, 3.14, -1.57]) { const { g, v } = board(kind), a = g.place.area!; v.park(new THREE.Vector3(0, 100, 0), yaw); v.power = 1; v.body.setLinvel({ x: Math.sin(yaw) * 40, y: 0, z: Math.cos(yaw) * 40 }, true)
        let far = 0, low = 99, high = 0; run(g, 40, { z: 1, lift: 0.3 }, () => { const p = g.me.pos; far = Math.max(far, Math.min(...a.parts.map((b) => Math.max(b.x0 - p.x, p.x - b.x1, b.z0 - p.z, p.z - b.z1)))); low = Math.min(low, p.y); high = Math.max(high, p.y) }); assert.ok(far < 90, `${kind} ${yaw}: ${far} m outside`); assert.ok(high < 180); assert.ok(low > 40) }
    const { g, v } = board('heli'); v.park(new THREE.Vector3(-700, 20, -100), 0); run(g, 15, { lift: -1 }); assert.ok(g.me.pos.y > -0.5, 'stays above the waves'); assert.ok(!v.landed); g.step({ ...idle(), use: true }); assert.ok(g.driving)
})

test('over the bay: no wall out there, the plane turns back by itself', () => {
    for (const yaw of [-1.57, -1.2, -2]) { const { g, v } = board('plane'); v.park(new THREE.Vector3(-700, 40, -60), yaw); v.power = 1; v.body.setLinvel({ x: Math.sin(yaw) * 40, y: 0, z: Math.cos(yaw) * 40 }, true); let west = 0; run(g, 20, { z: 1, lift: 0.1 }, () => west = Math.min(west, v.body.translation().x)); assert.equal(v.harm, 0); assert.ok(west < -850 && west > -1080, `${west}`) }
})

test('in the air the police cannot catch anybody; an aircraft left far away comes back to its place', () => {
    const { g, v } = board('heli'); run(g, 6, { lift: 1 }); g.police!.crime(3.5); run(g, 25); assert.ok(g.driving); assert.equal(g.police!.held, 0); assert.ok(g.traffic!.drivers.length >= 10)
    g.police!.clear(); const k = g.jobs!.stop('CSMT'); g.place.update(k.road, true); v.park(k.road, 0); run(g, 1, { lift: -1 }); g.step({ ...idle(), use: true }); assert.ok(!g.driving); const o = g.jobs!.stop('Oval Maidan'); g.place.update(o.kerb, true); g.me.place(o.kerb); run(g, 2); assert.ok(Math.hypot(v.body.translation().x - v.home.at.x, v.body.translation().z - v.home.at.z) < 3)
})

test('brakes: S and the handbrake stop every vehicle quickly, straight or in a bend, and none turns over', async () => {
    const { Vehicle } = await import('../src/vehicle.ts'), { GROUP } = await import('../src/physics.ts')
    for (const kind of ['taxi', 'car', 'auto', 'bus', 'jeep', 'suv', 'sport', 'cop', 'ambulance', 'truck', 'bike'] as const) for (const [gas, drift, turn, most] of [[-1, false, 0, 22], [0, true, 0, 34], [-1, false, 1, 24], [0, true, 1, 60], [1, true, 1, 999]] as const) {
        const w = new RAPIER.World({ x: 0, y: -14, z: 0 }); w.timestep = 1 / 60; w.createCollider(RAPIER.ColliderDesc.cuboid(500, 1, 500).setTranslation(0, -1, 0).setFriction(0.9).setCollisionGroups(GROUP.world))
        const v = new Vehicle(new THREE.Scene(), w, kind, new THREE.Vector3()), v0 = Math.min(24, v.spec.top); for (let i = 0; i < 60; i++) { v.drive(0, 0, false); w.step(); v.after() }
        v.body.setLinvel({ x: 0, y: 0, z: v0 }, true); let t = 0, went = 0, up = 1; for (; t < 5 && (t < 0.05 || v.velocity().length() > 0.7); t += 1 / 60) { v.drive(gas, turn, drift); w.step(); v.after(); went += v.velocity().length() / 60; up = Math.min(up, v.up()) }
        assert.ok(went < most, `${kind} ${gas} ${drift} ${turn}: ${went.toFixed(0)} m`); assert.ok(up > 0.8, `${kind} ${gas} ${drift} ${turn} leans: ${up.toFixed(2)}`)
    }
})
