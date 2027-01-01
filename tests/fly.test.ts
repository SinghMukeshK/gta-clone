import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER } from '../src/physics.ts'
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

test('flying into buildings: the pilot stays in, and nobody is sent back to the start', () => {
    for (const kind of ['heli', 'plane']) { const { g, v } = board(kind); let hard = 0
        for (const [name, yaw] of [['CSMT', 0], ['CSMT', 2], ['Hutatma Chowk', 1], ['Hutatma Chowk', 4], ['Horniman Circle', 5]] as const) {
            const k = g.jobs!.stop(name); g.place.update(k.road, true); v.park(k.road.clone().setY(9), yaw); v.body.setLinvel({ x: Math.sin(yaw) * 25, y: 0, z: Math.cos(yaw) * 25 }, true); run(g, 7, { z: 1 }, () => { hard = Math.max(hard, v.crash); assert.ok(g.flying === v); assert.ok(g.me.pos.y > -1) }); const p = g.me.pos.clone(); run(g, 6, { z: 1, lift: 1 }); assert.ok(g.me.pos.y > p.y - 12)
        }
        assert.ok(hard > 5, `${kind} ${hard}`); assert.ok(v.up() > 0.5, `${kind} is level again: ${v.up()}`) }
})

test('the edge of the city and the sea: turned back, never lost', () => {
    for (const kind of ['heli', 'plane']) for (const yaw of [0, 1.57, 3.14, -1.57]) { const { g, v } = board(kind), a = g.place.area!; v.park(new THREE.Vector3(0, 100, 0), yaw); v.power = 1; v.body.setLinvel({ x: Math.sin(yaw) * 40, y: 0, z: Math.cos(yaw) * 40 }, true)
        let far = 0, low = 99, high = 0; run(g, 40, { z: 1, lift: 0.3 }, () => { const p = g.me.pos; far = Math.max(far, Math.min(...a.parts.map((b) => Math.max(b.x0 - p.x, p.x - b.x1, b.z0 - p.z, p.z - b.z1)))); low = Math.min(low, p.y); high = Math.max(high, p.y) }); assert.ok(far < 90, `${kind} ${yaw}: ${far} m outside`); assert.ok(high < 180); assert.ok(low > 40) }
    const { g, v } = board('heli'); v.park(new THREE.Vector3(-700, 20, -100), 0); run(g, 15, { lift: -1 }); assert.ok(g.me.pos.y > -0.5, 'stays above the waves'); assert.ok(!v.landed); g.step({ ...idle(), use: true }); assert.ok(g.driving)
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
