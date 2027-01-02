import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER } from '../src/physics.ts'
import { Game, idle, type Input } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { clearPlot, villaAt } from '../src/villa.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8')), before0 = { homes: data.tiles.flatMap((t) => t.homes).length, roads: data.roads.length, things: data.tiles.flatMap((t) => t.things).length }
before(() => RAPIER.init())
const run = (g: Game, s: number, input: Partial<Input> = {}) => { for (let i = 0; i < s * 60; i++) g.step({ ...idle(), ...input }) }
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
const towards = (a: THREE.Vector3, b: THREE.Vector3) => Math.atan2(b.x - a.x, b.z - a.z)
const city = () => { const g = new Game(new THREE.Scene(), buildCity(data)); g.place.update(villaAt(0, 0, 0), true); g.world.step(); return g }

test('the blocks make room for the villa and its land, and nothing else in the city changes', () => {
    clearPlot(data); clearPlot(data)
    assert.equal(data.tiles.flatMap((t) => t.homes).length, before0.homes - 2); assert.ok(before0.roads - data.roads.length <= 8 && before0.roads > data.roads.length, `${before0.roads - data.roads.length} drives`); assert.ok(before0.things - data.tiles.flatMap((t) => t.things).length <= 6)
    assert.equal(data.places.filter((p) => p.name === 'Golden Villa').length, 1); assert.equal(data.tiles.flatMap((t) => t.homes).filter((h) => h.own).length, 2, 'the villa and the Garden House')
})

test('the map takes the player to the path in front of the villa', () => {
    const g = city(), to = g.place.named!.find((p) => p.name === 'Golden Villa')!.at; assert.ok(g.goTo(to)); run(g, 0.5); const p = g.me.centre(); assert.ok(flat(p, to) < 1, `${flat(p, to)}`); assert.ok(p.y < 1.5); assert.ok(g.place.built!(villaAt(0, 0, 0).x, villaAt(0, 0, 0).z)); assert.ok(!g.place.built!(to.x, to.z))
})

test('on foot: in through the gate and up to the door, but not through the walls', () => {
    const g = city(), walk = (from: THREE.Vector3, to: THREE.Vector3, s: number) => { g.me.place(from); const yaw = towards(from, to); for (let i = 0; i < s * 60; i++) { g.step({ ...idle(), z: 1, yaw }); if (flat(g.me.pos, to) < 0.5) break } return flat(g.me.pos, to) }
    assert.ok(walk(villaAt(0, 0.2, 30), villaAt(0, 0, 6.4), 20) < 0.6, 'to the door'); assert.ok(g.me.pos.y > 0.2 && g.me.pos.y < 0.6, `on the step ${g.me.pos.y}`)
    assert.ok(walk(villaAt(14, 0.2, 30.5), villaAt(14, 0, 20), 6) > 6, 'the wall holds'); for (const x of [-12.2, -17, 17]) assert.ok(walk(villaAt(x, 0.3, 7.6), villaAt(x, 0, -1), 6) > 4, `the house holds at ${x}`)
})

test('a car drives in through the gate', () => {
    const g = city(), v = g.cars[0], from = villaAt(0, 1, 34), yaw = towards(from, villaAt(0, 0, 0)); g.driving = true; g.car = v; run(g, 0.1); for (const o of g.cars) if (o !== v && flat(o.body.translation(), from) < 30) o.stow()
    v.park(villaAt(0, 1, 31), yaw); v.harm = 0; for (let i = 0; i < 60 * 8 && flat(v.body.translation(), villaAt(0, 0, 15)) > 1.5; i++) g.step({ ...idle(), z: v.speed < 5 ? 1 : 0 }); assert.ok(flat(v.body.translation(), villaAt(0, 0, 15)) < 2, `${flat(v.body.translation(), villaAt(0, 0, 15))}`); assert.ok(v.up() > 0.97); assert.ok(v.harm < 0.02, `harm ${v.harm}`)
})

test('the helicopter lands on the roof, and the pilot gets out there and takes off again', () => {
    const g = city(), v = g.aircraft.find((a) => a.kind === 'heli')!, pad = villaAt(-6.4, 14.06, -2.5); g.driving = true; g.car = v; run(g, 0.1); v.park(pad.clone().setY(pad.y + 5), towards(pad, villaAt(-6.4, 0, 9))); run(g, 0.5)
    for (let i = 0; i < 60 * 15 && !v.landed; i++) g.step({ ...idle(), lift: -0.5 }); assert.ok(v.landed); run(g, 1); assert.ok(!v.broken && v.harm < 0.05, `harm ${v.harm}`); const p = v.body.translation(); assert.ok(p.y > pad.y && p.y < pad.y + 2.5, `${p.y}`); assert.ok(flat(p, pad) < 2.5, `${flat(p, pad)}`); assert.ok(v.up() > 0.97)
    g.step({ ...idle(), use: true }); assert.ok(!g.driving, 'out'); run(g, 1.5); assert.ok(Math.abs(g.me.pos.y - pad.y) < 0.6, `stands on the roof: ${g.me.pos.y}`); assert.ok(g.canRide() === v)
    g.step({ ...idle(), use: true }); assert.ok(g.driving); run(g, 6, { lift: 1 }); assert.ok(v.body.translation().y > pad.y + 5, `${v.body.translation().y}`)
})

test('the pool: up the steps, in for a swim, and out again', () => {
    const g = city(), to = (x: number, z: number, s = 8, jump = false) => { const q = villaAt(x, 0, z); for (let i = 0; i < s * 60 && flat(g.me.pos, q) > 0.4; i++) g.step({ ...idle(), z: 1, jump: jump && i % 50 === 20, yaw: towards(g.me.pos, q) }); return flat(g.me.pos, q) }, home = g.place.home!, deck = villaAt(0, 1.6, 0).y
    g.me.place(villaAt(-4, 0.3, 7.7)); run(g, 0.3); assert.equal(home.water(g.me.pos), null); assert.ok(to(-8, 7.9) < 0.5); assert.ok(to(-8, 12) < 0.5, 'up the steps'); assert.ok(Math.abs(g.me.pos.y - deck) < 0.1, `${g.me.pos.y}`); assert.equal(home.room(g.me.pos), 'Swimming pool'); assert.ok(!home.under(g.me.pos)); assert.ok(!g.me.swims)
    const noise = g.noise.bind(g); let splash = 0; g.noise = (what, ...rest) => { if (what === 'splash') splash++; noise(what, ...rest) }; to(-12, 18); assert.ok(g.me.swims, `in the water: ${g.me.depth}`); assert.equal(g.me.state, 'up'); assert.equal(splash, 1); const was = g.me.pos.clone(); run(g, 1, { z: 1, yaw: towards(was, villaAt(-18, 0, 18)) }); const far = flat(was, g.me.pos); assert.ok(far > 0.7 && far < 2, `swims slowly: ${far}`)
    g.draw(1, 0.5); g.me.root.updateMatrixWorld(true); const head = g.me.joint.head.getWorldPosition(new THREE.Vector3()), hips = g.me.joint.hips.getWorldPosition(new THREE.Vector3()), top = home.water(g.me.pos)!; assert.ok(Math.abs(hips.y - top) < 0.3 && Math.abs(head.y - top) < 0.45, `at the surface: ${hips.y - top} ${head.y - top}`)
    assert.ok(to(-10.5, 15.2, 10) < 0.5); assert.ok(to(-6.3, 15.2, 6) < 0.5, 'out by the steps'); assert.ok(Math.abs(g.me.pos.y - deck) < 0.1, `${g.me.pos.y}`); assert.ok(!g.me.swims)
    to(-14, 18); assert.ok(g.me.swims); to(-14, 23, 8, true); assert.ok(Math.abs(g.me.pos.y - deck) < 0.6, 'or over the edge with a jump'); to(-14, 30, 4); assert.equal(home.room(g.me.pos), 'Swimming pool', 'the rail holds')
})

test('who falls into the pool from high up is not hurt', () => {
    const g = city(); g.me.place(villaAt(-14, 20, 18)); run(g, 4); assert.equal(g.me.state, 'up'); assert.ok(g.me.swims)
    const h = city(); h.me.place(villaAt(-2, 20, 22)); let down = false; for (let i = 0; i < 180; i++) { h.step(idle()); down ||= h.me.state === 'down' } assert.ok(down, 'beside it, it does hurt')
})
