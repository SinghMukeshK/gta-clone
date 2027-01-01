import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER, GROUP } from '../src/physics.ts'
import { Game, idle, type Input } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { villaAt } from '../src/villa.ts'
import { Track, DECK } from '../src/rail.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const run = (g: Game, s: number, input: Partial<Input> = {}) => { for (let i = 0; i < s * 60; i++) g.step({ ...idle(), ...input }) }
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), towards = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.atan2(b.x - a.x, b.z - a.z)
const at = (to: THREE.Vector3) => { const g = new Game(new THREE.Scene(), buildCity(data)); g.limit(0, 0); assert.ok(g.goTo(to)); run(g, 1.5); return g }
const stands = (g: Game, v: Game['cars'][number]) => { const p = v.body.translation(); assert.ok(g.cars.includes(v), 'there'); assert.ok(flat(p, v.base!.at) < 0.3, `${v.kind} moved ${flat(p, v.base!.at)}`); assert.ok(v.up() > 0.99 && p.y > 0.2 && p.y < 1.4, `${v.kind} ${v.up()} ${p.y}`); assert.equal(v.harm, 0) }

test('the garage: ten cars of ten colours and five bikes, each in its place', () => {
    const g = at(villaAt(0, 0, 31)), all = g.fleet.filter((v) => v.kind !== 'bus'), cars = all.filter((v) => v.kind !== 'bike'), bikes = all.filter((v) => v.kind === 'bike')
    assert.equal(cars.length, 10); assert.equal(new Set(cars.map((v) => v.paintColour)).size, 10); assert.equal(bikes.length, 5); assert.equal(new Set(bikes.map((v) => v.paintColour)).size, 5); for (const v of all) stands(g, v)
    for (const a of all) for (const b of all) if (a !== b) assert.ok(!a.touches(b), 'room between them')
    assert.match(g.place.home!.room(villaAt(0, 0.1, -19)), /Garage/); for (const v of all) { const p = v.body.translation(), near = (x: number, y: number, z: number, most: number) => g.world.castRay(new RAPIER.Ray({ x: p.x, y: p.y + 1.4, z: p.z }, { x, y, z }), most, true, undefined, GROUP.onlyWorld); assert.ok(near(0, 1, 0, 3), 'a roof over it'); const s = Math.sin(v.base!.yaw), c = Math.cos(v.base!.yaw); const hits = [near(s, 0, c, 25), near(-s, 0, -c, 6), near(c, 0, -s, 42), near(-c, 0, s, 42)].filter(Boolean).length; assert.ok(hits >= 3 /* in front there may be an open doorway */, `walls around the ${v.kind} at ${g.fleet.indexOf(v)}: ${hits}`) } assert.ok(g.fleet.filter((v) => v.kind === 'bus').every((v) => !g.cars.includes(v)), 'the buses are far away')
})

test('each of them can be driven out through the side gate', () => {
    const g = at(villaAt(0, 0, 31))
    for (const v of g.fleet.filter((v) => v.kind !== 'bus')) {
        g.driving = true; g.car = v; g.me.ride(); const way = [v.base!.at.clone().add(villaAt(0, 0, -16.2).sub(villaAt(0, 0, -20.4))), villaAt(25, 0, -14.1), villaAt(31, 0, -14.1)]; let next = 0, back = 0, t = 0
        for (; t < 60 * 45 && next < 3; t++) { const p = v.body.translation(), to = way[next]; if (flat(p, to) < (next ? 2 : 1)) { next++; continue } let d = towards(p, to) - v.yaw(); d = Math.atan2(Math.sin(d), Math.cos(d)); if (back > 0) { back--; g.step({ ...idle(), z: -1, x: Math.sign(d) }); continue } if (t > 60 && t % 120 === 0 && Math.abs(v.speed) < 0.3) back = 50; g.step({ ...idle(), z: v.speed < 3 ? 1 : 0, x: -Math.max(-1, Math.min(1, d * 2)) }) }
        assert.equal(next, 3, `${v.kind} got to ${JSON.stringify(v.body.translation())}`); assert.ok(v.up() > 0.9); assert.ok(v.harm < 0.3, `${v.kind} harm ${v.harm}`)
        g.driving = false; g.me.place(villaAt(0, 0.3, 31)); for (const o of g.fleet) if (g.cars.includes(o)) o.park(o.base!.at, o.base!.yaw); run(g, 0.3)
    }
})

test('a car that was taken stays where it is left, and is back in its bay when nobody is near', () => {
    const g = at(villaAt(0, 0, 31)), v = g.fleet[3], left = g.place.start.clone().setY(0.3); v.shift(left.clone().add(new THREE.Vector3(6, 0, 0)), 0); run(g, 2); const p = v.body.translation(); assert.ok(flat(p, v.base!.at) > 20, 'still where it was left')
    assert.ok(g.goTo(g.place.named!.find((n) => n.name === 'Mumbai Central')!.at)); run(g, 1); assert.ok(!g.cars.includes(v)); assert.ok(g.goTo(villaAt(0, 0, 31))); run(g, 1.5); stands(g, v)
})

test('three buses in front of Mumbai Central, and one drives off', () => {
    const g = at(g0()), buses = g.fleet.filter((v) => v.kind === 'bus'); assert.equal(buses.length, 3); assert.equal(new Set(buses.map((v) => v.paintColour)).size, 3); for (const v of buses) { stands(g, v); assert.ok(flat(v.base!.at, g0()) < 60) }
    const v = buses[1], was = v.point(0, 0, 0); g.driving = true; g.car = v; run(g, 4, { z: 1 }); assert.ok(flat(v.body.translation(), was) > 8, `${flat(v.body.translation(), was)}`); assert.ok(v.harm < 0.05, `harm ${v.harm}`); assert.ok(v.up() > 0.95)
})
const g0 = () => { const p = data.places.find((p) => p.name === 'Mumbai Central')!; return new THREE.Vector3(p.x / 10, 0, p.z / 10) }

test('the Rajdhani and the Vande Bharat stand on their tracks, beside the same platform, and are solid', () => {
    const g = at(g0()), { trains } = g.place.express!, tracks = data.rails.map((r) => { const o: number[][] = []; for (let i = 0; i < r.length; i += 2) o.push([r[i] / 10, r[i + 1] / 10]); return new Track(o) })
    const inside = (x: number, z: number, r: number[]) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const ax = r[i] / 10, az = r[i + 1] / 10, bx = r[j] / 10, bz = r[j + 1] / 10; if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) on = !on } return on }
    assert.deepEqual(trains.map((t) => t.name), ['Rajdhani Express', 'Vande Bharat Express']); assert.deepEqual(trains.map((t) => t.coaches.length), [10, 8] /* an engine at both ends of the Rajdhani */); const seen: Set<number>[] = []
    for (const t of trains) {
        const decks = new Set<number>(); seen.push(decks)
        t.coaches.forEach((c, i) => {
            const s = Math.sin(c.yaw), k = Math.cos(c.yaw); for (const o of [-0.5, 0, 0.5]) { const x = c.x + s * c.long * o, z = c.z + k * c.long * o; assert.ok(Math.min(...tracks.map((r) => r.near(x, z).d)) < 0.4, `${t.name} ${i} off the track`); for (const a of [-1.62, 1.62]) assert.ok(!data.platforms.some((p) => inside(x + k * a, z - s * a, p.p)), `${t.name} ${i} in a platform`); data.platforms.forEach((p, n) => { for (const a of [-3.6, 3.6]) if (inside(x + k * a, z - s * a, p.p)) decks.add(n) }) }
            if (i) { const b = t.coaches[i - 1], gap = flat(b, c) - (b.long + c.long) / 2; assert.ok(gap > 0.2 && gap < 1, `gap ${gap}`) }
            const hit = g.world.castRay(new RAPIER.Ray({ x: c.x + k * 2.2, y: 2, z: c.z - s * 2.2 }, { x: -k, y: 0, z: s }), 3, true, undefined, GROUP.onlyWorld); assert.ok(hit && hit.timeOfImpact < 0.8, 'solid')
        })
    }
    assert.ok([...seen[0]].some((n) => seen[1].has(n)), 'one platform for both'); assert.equal(g.place.express!.places().length, 2)
})

test('from the platform one walks up to both trains', () => {
    const g = at(g0()), [a, b] = g.place.express!.trains.map((t) => t.coaches[2]), mid = new THREE.Vector3((a.x + b.x) / 2, DECK + 0.1, (a.z + b.z) / 2); assert.ok(flat(a, b) > 12)
    for (const c of [a, b]) { g.place.update(mid, true); g.me.place(mid); g.me.vel.set(0, 0, 0); run(g, 0.3); assert.ok(Math.abs(g.me.pos.y - DECK) < 0.2, `${g.me.pos.y}`); let close = 99; for (let i = 0; i < 60 * 6; i++) { g.step({ ...idle(), z: 1, yaw: towards(g.me.pos, c) }); const d = Math.abs((g.me.pos.x - c.x) * Math.cos(c.yaw) - (g.me.pos.z - c.z) * Math.sin(c.yaw)); close = Math.min(close, d); if (d < 3) break } assert.ok(close < 3.1, `${close} m`) }
})
