import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER, STEP } from '../src/physics.ts'
import { Game, idle } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { Track } from '../src/rail.ts'
import { DECK } from '../src/rail.ts'

await RAPIER.init()
const data = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8')) as CityData
const local = data.lines.map((r) => { const o: number[][] = []; for (let i = 0; i < r.length; i += 2) o.push([r[i] / 10, r[i + 1] / 10]); return new Track(o) })
const fresh = () => { const g = new Game(new THREE.Scene(), buildCity(data)); g.setMode('roam'); return g }
const run = (g: Game, s: number, over: Partial<ReturnType<typeof idle>> = {}) => { for (let t = 0; t < s; t += STEP) g.step({ ...idle(), ...over }) }
/** On the platform beside one of the ends, then E. */
const board = (g: Game, i: number) => {
    const t = g.place.express!.trains[i], ends = [t.coaches[0], t.coaches[t.coaches.length - 1]]; for (const [c, o] of ends.flatMap((c) => [[c, 3.9], [c, -3.9]] as const)) { const x = c.x + Math.cos(c.yaw) * o, z = c.z - Math.sin(c.yaw) * o; g.place.update(new THREE.Vector3(x, 1, z), true); g.me.place(new THREE.Vector3(x, DECK + 0.1, z)); run(g, 0.3); if (g.me.pos.y > DECK - 0.1 && g.canBoard() === t) break }
    assert.equal(g.canBoard() === t, true, 'beside the train'); g.step({ ...idle(), use: true }); assert.equal(g.train === t, true, 'at the controls'); return t
}

for (const i of [0, 1]) test(['the Rajdhani', 'the Vande Bharat'][i] + ' goes up the line, stops by itself, and comes back to the platform', () => {
    const g = fresh(), t = board(g, i), other = g.place.express!.trains[1 - i], from = t.s; let top = 0, near = 99, gap = 99
    assert.equal(t.name, ['Rajdhani Express', 'Vande Bharat Express'][i])
    for (let s = 0; s < 150 && t.s < t.last - 0.2; s += STEP) { g.step({ ...idle(), z: 1 }); top = Math.max(top, t.speed); if (Math.random() < 0.02) for (const c of t.coaches) { near = Math.min(near, ...local.map((l) => l.near(c.x, c.z).d)); for (let k = 1; k < t.coaches.length; k++) gap = Math.min(gap, Math.hypot(t.coaches[k].x - t.coaches[k - 1].x, t.coaches[k].z - t.coaches[k - 1].z)) } }
    run(g, 1, { z: 1 }); assert.ok(t.last - t.s < 0.3 && t.speed === 0, `stands at the end, ${t.last - t.s}`); assert.ok(top * 3.6 > 105 && top <= t.top, `${top * 3.6} km/h`); assert.ok(near > 3.9, `local line ${near} m away`); assert.ok(gap > 19, `coaches ${gap} m apart`)
    assert.ok(Math.hypot(g.me.centre().x - t.tip().x, g.me.centre().z - t.tip().z) < 4, 'the driver is in the cab'); assert.equal(other.away, false); assert.ok(t.s > from + 1400)
    g.step({ ...idle(), use: true }); assert.equal(g.train === t, true, 'nobody gets out on the line')
    run(g, 0.5); run(g, 0.1, { z: -1 }); assert.equal(t.cab, -1, 'at the other end'); run(g, 1, { z: -1 }); assert.equal(t.cab, -1, 'only once for each press')
    for (let s = 0; s < 150 && t.s > t.home + 0.2; s += STEP) g.step({ ...idle(), z: 1 }); run(g, 1, { z: 1 }); assert.ok(t.s - t.home < 0.3 && t.speed === 0, `home again, ${t.s - t.home}`)
    g.step({ ...idle(), use: true }); assert.equal(g.train === null, true, 'got out'); run(g, 1); assert.equal(g.me.state, 'up'); assert.ok(g.me.pos.y > DECK - 0.15 && g.me.pos.y < DECK + 0.3, `stands on the platform, ${g.me.pos.y}`)
})

test('the ride ends with every other way to move, and a train left on the line goes home', () => {
    const g = fresh(), t = board(g, 1); run(g, 20, { z: 1 }); assert.ok(t.speed > 15); g.step({ ...idle(), use: true }); assert.equal(g.train === t, true, 'not while it moves')
    assert.equal(g.goTo({ x: g.place.start.x, z: g.place.start.z }), true); assert.equal(g.train === null, true); run(g, 1); assert.equal(g.me.state, 'up'); assert.equal(t.away, false); assert.equal(t.speed, 0)
    board(g, 0); run(g, 12, { z: 1 }); const raj = g.train!; g.toStand(); assert.equal(g.train === null, true); run(g, 0.5); assert.equal(g.me.state, 'up'); assert.equal(raj.away, false)
    board(g, 1); run(g, 5, { z: 1 }); assert.equal(g.startIn('taxi'), true); assert.equal(g.train === null && g.driving, true)
})

test('whoever stands on the track is thrown aside, and local trains cannot be taken', () => {
    const g = fresh(), t = board(g, 1); run(g, 8, { z: 1 }); const w = g.walkers[0].who, p = t.tip(); w.place(new THREE.Vector3(p.x + Math.sin(p.yaw) * 6, 0.1, p.z + Math.cos(p.yaw) * 6)); run(g, 1, { z: 1 }); assert.equal(w.state, 'down')
    g.toStand(); const near = g.place.rail!.places()[0]; assert.ok(near); let took = 0; for (const c of g.place.rail!.places()) for (let k = 0; k < c.length; k += 2) { if (g.place.express!.trains.some((e) => e.beside({ x: c[k], z: c[k + 1] }) < 3)) continue; if (g.place.express!.at({ x: c[k], z: c[k + 1] })) took++ } assert.equal(took, 0)
})
