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
const start = () => { const g = new Game(new THREE.Scene(), buildCity(data)), v = g.cars[0], p = v.point(v.spec.door, 0, 0); g.limit(4, 0); g.me.place(new THREE.Vector3(p.x, 0.2, p.z)); run(g, 0.2); g.step({ ...idle(), use: true }); assert.ok(g.driving); return { g, v } }
const shape = (g: Game) => (g.car.parts.soft[0].geometry.getAttribute('position').array as Float32Array)

test('a crash dents the body, breaks the glass and throws sparks; the taxi stand mends it', () => {
    const { g, v } = start(), k = g.jobs!.stop('Marine Drive'), clean = shape(g); g.place.update(k.road, true); v.park(k.road, -1.57); g.bursts.length = 0; v.body.setLinvel({ x: -22, y: 0, z: 0 }, true); let hard = 0; run(g, 2.5, { z: 1 }, () => { hard = Math.max(hard, v.crash) }); assert.ok(hard > 8)
    assert.ok(v.harm > 0.2, `${v.harm}`); assert.ok(g.driving); assert.equal(v.parts.panes.visible, false); assert.ok(g.bursts.some((b) => b.what === 'crash') && g.bursts.some((b) => b.what === 'glass'))
    const now = shape(g), from = v.parts.soft[0].geometry.userData.from as Float32Array; let deep = 0, moved = 0; for (let i = 0; i < now.length; i += 3) { const d = Math.hypot(now[i] - from[i], now[i + 1] - from[i + 1], now[i + 2] - from[i + 2]); deep = Math.max(deep, d); if (d > 0.02) moved++; assert.ok(Number.isFinite(d)) } assert.ok(deep > 0.15 && deep < 1.1, `${deep} m deep`); assert.ok(moved > 60 && moved < now.length / 3 * 0.8, `${moved} of ${now.length / 3}`)
    const h = g.place.parked[0]; g.place.update(g.place.start, true); const harm = v.harm; v.park(h.at, h.yaw); v.harm = harm; run(g, 3.5); assert.equal(v.harm, 0); assert.match(g.notice, /good as new/); assert.equal(v.parts.panes.visible, true); assert.equal(shape(g).length, clean.length)
})

test('badly damaged it burns, goes out while the driver stays, and blows up once left', () => {
    const { g, v } = start(); run(g, 0.5); for (let i = 0; i < 4; i++) v.strike(new THREE.Vector3(0, 0, 1), 14); assert.ok(v.fire > 0); run(g, 15); assert.equal(v.fire, 0); assert.ok(g.driving, 'the driver is safe'); assert.ok(!g.bursts.some((b) => b.what === 'boom'))
    v.mend(); for (let i = 0; i < 4; i++) v.strike(new THREE.Vector3(0, 0, 1), 14); g.step({ ...idle(), use: true }); assert.ok(!g.driving); g.bursts.length = 0; run(g, 2.5); assert.ok(!g.bursts.some((b) => b.what === 'boom'), 'time to run'); run(g, 3); assert.ok(g.bursts.some((b) => b.what === 'boom')); run(g, 9); assert.equal(g.me.state, 'up'); assert.ok(g.me.pos.distanceTo(g.place.start) < 60)
})

test('street lamps break when hit fast, stand when touched slowly, and are back later', () => {
    const { g, v } = start(), t = data.tiles.flatMap((q) => q.things).filter((q) => q[2] === 1).map((q) => new THREE.Vector3(q[0] / 10, 0, q[1] / 10)); let broke = 0, tried = 0, stood = 0
    for (const at of t.filter((q) => Math.abs(q.x) < 700 && Math.abs(q.z) < 600).slice(0, 400).filter((_, i) => i % 40 === 0)) {
        for (const [fast, out] of [[16, true], [4, false]] as const) { tried++; g.place.update(g.place.start, true); g.place.update(at, true); v.park(at.clone().add(new THREE.Vector3(-7, 0.1, 0)), 1.57); g.bursts.length = 0; v.body.setLinvel({ x: fast, y: 0, z: 0 }, true); run(g, 1.4); const post = g.bursts.filter((b) => b.what === 'post' && b.at.distanceTo(at) < 0.5).length; if (out && post) broke++; if (!out && !post) stood++; assert.ok(g.driving) }
    }
    assert.ok(broke >= tried / 2 * 0.7, `${broke} of ${tried / 2}`); assert.equal(stood, tried / 2)
})

test('a fruit cart bursts, and comes back when it is put somewhere else', () => {
    const { g, v } = start(), c = g.place.carts[0], p = c[0].track.p1.clone(); g.place.update(p, true); run(g, 0.3); v.park(new THREE.Vector3(p.x, 0.15, p.z - 8), 0); v.body.setLinvel({ x: 0, y: 0, z: 15 }, true); run(g, 1.5); assert.equal(c[0].mesh.visible, false); assert.ok(g.bursts.some((b) => b.what === 'wood')); g.toStand(); assert.equal(c[0].mesh.visible, true); run(g, 1); assert.ok(c[0].track.p1.y > 0.2)
})
