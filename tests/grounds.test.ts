import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER, GROUP } from '../src/physics.ts'
import { Game, idle, type Input } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { villaAt } from '../src/villa.ts'
import { LAND } from '../src/grounds.ts'
import { SPOT as GATE } from '../src/gate.ts'
import { place } from '../src/kit.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const run = (g: Game, s: number, input: Partial<Input> = {}) => { for (let i = 0; i < s * 60; i++) g.step({ ...idle(), ...input }) }
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), towards = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.atan2(b.x - a.x, b.z - a.z)
const at = (p: THREE.Vector3) => { const g = new Game(new THREE.Scene(), buildCity(data)); g.limit(0, 0); g.place.update(p, true); g.world.step(); g.me.place(p); run(g, 0.3); return g }
const walk = (g: Game, x: number, z: number, s = 30) => { const to = villaAt(x, 0, z); for (let i = 0; i < s * 60 && flat(g.me.pos, to) > 0.5; i++) g.step({ ...idle(), z: 1, yaw: towards(g.me.pos, to) }); return flat(g.me.pos, to) }
/** Steers through these points; gives back how many were reached. */
const steer = (g: Game, way: THREE.Vector3[], most = 5) => { const v = g.car; let n = 0; for (let i = 0; i < 60 * 50 && n < way.length; i++) { const p = v.body.translation(), to = way[n]; if (flat(p, to) < 2) { n++; continue } let d = towards(p, to) - v.yaw(); d = Math.atan2(Math.sin(d), Math.cos(d)); g.step({ ...idle(), z: v.speed < most ? 1 : 0, x: -Math.max(-1, Math.min(1, d * 2)) }) } return n }

test('the land is larger than before, and one walks over to it from the house', () => {
    const g = at(villaAt(-6, 0.3, 7.4)); for (const [x, z] of [[-20, 8], [-29, 8.3], [-34, 7], [-48, 3], [-56, 22], [-54, -25], [-54, -45]]) { const d = walk(g, x, z); assert.ok(d < 0.6, `stuck on the way to ${x}, ${z}: ${d} m`); assert.ok(g.me.pos.y < 0.6 && g.me.state === 'up') }
    assert.ok(g.place.home!.grounds(g.me.pos)); assert.equal(g.place.home!.room(g.me.pos), ''); assert.ok(!g.place.home!.under(villaAt(-48, 0.2, 3))); assert.match((g.place as unknown as { street(p: THREE.Vector3): string }).street(g.me.pos), /garden/)
    walk(g, -48, 0); assert.ok(walk(g, -48, 40, 12) > 8, 'the wall to the street holds'); walk(g, -58, 0); assert.ok(walk(g, -80, 0, 10) > 8, 'and the one in the north'); assert.ok(!g.place.home!.grounds(villaAt(-10, 0, -75)), 'the neighbours keep theirs')
    assert.ok((LAND.south - LAND.north) * (LAND.west - LAND.east) > 48 * 52, 'more than twice as much')
})

test('a car drives in from Marine Drive, through to the lane, and back to a place in the car court', () => {
    const g = at(villaAt(-29.5, 0.2, 20)), v = g.cars.find((c) => c.kind === 'taxi' && !c.driver)!; g.car = v; g.driving = true; g.me.ride(); v.park(villaAt(-29.5, 0.2, 35), towards(villaAt(0, 0, 1), villaAt(0, 0, 0))); run(g, 0.3)
    assert.equal(steer(g, [villaAt(-29.5, 0, 20), villaAt(-29.5, 0, -14), villaAt(-34, 0, -24), villaAt(-62, 0, -25), villaAt(-70, 0, -25)]), 5, JSON.stringify(v.body.translation())); assert.ok(v.harm < 0.05, `${v.harm}`); assert.ok(v.up() > 0.95)
    v.park(villaAt(-54.6, 0.2, -34), towards(villaAt(0, 0, 1), villaAt(0, 0, 0))); run(g, 0.3); assert.equal(steer(g, [villaAt(-54.6, 0, -57)], 3), 1); assert.ok(v.harm < 0.05)
})

test('the gate of the city: room for traffic below, solid pillars, a word for who comes in', () => {
    const on = (x: number, z: number, y = 0.3) => { const p = place(GATE, x, z); return new THREE.Vector3(p.x, y, p.z) }, g = at(on(-7.7, 14)); const up = (x: number) => { const p = on(x, 0); return g.world.castRay(new RAPIER.Ray({ x: p.x, y: 0.5, z: p.z }, { x: 0, y: 1, z: 0 }), 30, true, undefined, GROUP.onlyWorld)?.timeOfImpact ?? 99 }
    for (const x of [-12, -7.7, 0, 7.7, 12]) assert.ok(up(x) > 9 && up(x) < 12, `${up(x)} m at ${x}`)
    const ahead = towards(on(0, 1), on(0, 0)); for (const [kind, x] of [['truck', -7.7], ['bus', 7.7]] as const) { const v = kind === 'bus' ? g.fleet.find((c) => c.kind === 'bus')! : (g.deliver('truck'), g.cars.find((c) => c.kind === 'truck')!); if (!g.cars.includes(v)) { v.back(); g.cars.push(v) } for (const o of g.cars) if (o !== v && flat(o.body.translation(), on(x, 0)) < 40) o.park(new THREE.Vector3(0, 0, 3000), 0); g.car = v; g.driving = true; g.me.ride(); v.park(on(x, 14), ahead); run(g, 0.2); g.time += 20; g.notice = ''; let said = ''; for (let i = 0; i < 60 * 10 && flat(v.body.translation(), on(x, -12)) > 3; i++) { g.step({ ...idle(), z: 1 }); said ||= g.notice } assert.ok(flat(v.body.translation(), on(x, -12)) < 4, kind); assert.ok(v.harm < 0.02, `${kind} ${v.harm}`); assert.match(said, /Welcome to Mumbai/) }
    for (const x of [-17.2, 17.2]) assert.ok(g.world.castRay(new RAPIER.Ray(on(x, 6, 2), on(x, 0, 2).sub(on(x, 6, 2)).normalize()), 6, true, undefined, GROUP.onlyWorld), 'a pillar')
    assert.equal(data.places.filter((p) => p.name === 'Mumbai Gate').length, 1); assert.ok(flat(g.jobs!.stop('Mumbai Gate').road, on(-7.7, 0)) < 8, `${flat(g.jobs!.stop('Mumbai Gate').road, on(-7.7, 0))}`)
})
