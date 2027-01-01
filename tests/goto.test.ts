import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER } from '../src/physics.ts'
import { Game, idle } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const run = (g: Game, s: number) => { for (let i = 0; i < s * 60; i++) g.step(idle()) }
const inside = (x: number, z: number, p: number[]) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c }
const homes = data.tiles.flatMap((t) => t.homes), housed = (x: number, z: number) => homes.some((h) => inside(x * 10, z * 10, h.p))
const west = (g: Game, z: number) => g.place.pads && (g.place as unknown as { area: { west(z: number): number } }).area.west(z)
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

test('a click anywhere on the land puts the player on open ground near it', () => {
    const g = new Game(new THREE.Scene(), buildCity(data)); let went = 0, far = 0; const tried: string[] = []
    for (const [x0, z0, x1, z1] of data.boxes) for (let i = 0; i < 7; i++) for (let k = 0; k < 9; k++) {
        const to = { x: (x0 + (x1 - x0) * (i + 0.5) / 7) / 10, z: (z0 + (z1 - z0) * (k + 0.5) / 9) / 10 }, land = to.x > (west(g, to.z) as number)
        if (!g.goTo(to)) { if (land) tried.push(`${to.x.toFixed()},${to.z.toFixed()}`); continue }
        went++; run(g, 0.3); const p = g.me.centre(); assert.ok(!housed(p.x, p.z), `in a house at ${p.x},${p.z}`); assert.ok(p.y > 0 && p.y < 3, `height ${p.y}`); const d = flat(p, to); far = Math.max(far, d)
    }
    assert.deepEqual(tried, [], 'land that could not be reached'); assert.ok(went > 70, `${went}`); assert.ok(far < 170, `${far}`)
})

test('the sea and the land beyond the map are refused, and the player stays', () => {
    const g = new Game(new THREE.Scene(), buildCity(data)), was = g.me.centre().clone(), [[, , , south], [, north, right]] = data.boxes
    for (const to of [{ x: was.x - 400, z: was.z }, { x: right / 10 + 300, z: north / 10 + 800 }, { x: 0, z: south / 10 + 500 }]) assert.equal(g.goTo(to), false)
    run(g, 0.5); assert.ok(flat(g.me.centre(), was) < 0.5)
})

test('a driver arrives on the street in the same vehicle, dents and all, and others are about', () => {
    const g = new Game(new THREE.Scene(), buildCity(data)), v = g.cars[0]; g.driving = true; g.car = v; run(g, 0.2); v.harm = 0.4
    for (const name of ['Mumbai Central', 'CSMT', 'Girgaon Chowpatty', 'Oval Maidan']) {
        const to = g.place.named!.find((p) => p.name === name)!.at; assert.ok(g.goTo(to), name); run(g, 1); const p = v.body.translation()
        assert.ok(g.driving && g.car === v); assert.ok(flat(p, to) < 220, `${name} ${flat(p, to)}`); assert.ok(v.up() > 0.95, name); assert.ok(p.y < 2, `${name} ${p.y}`); assert.ok(g.place.ways!.near(new THREE.Vector3(p.x, 0, p.z)).d < 12, name); assert.ok(Math.abs(v.harm - 0.4) < 0.01, `harm ${v.harm}`)
        assert.ok(g.cars.filter((o) => o.driver && flat(o.body.translation(), p) < 180).length >= 6, `${name}: traffic`); assert.ok(g.walkers.filter((w) => flat(w.who.pos, p) < 200).length >= 12, `${name}: people`)
    }
})

test('a pilot stays in the air, and somebody lying down gets up', () => {
    const g = new Game(new THREE.Scene(), buildCity(data)), to = g.place.named!.find((p) => p.name === 'CSMT')!.at, heli = g.aircraft.find((a) => a.kind === 'heli')!
    g.me.knock(new THREE.Vector3(2, 3, 0)); run(g, 0.3); assert.equal(g.me.state, 'down'); assert.ok(g.goTo(to)); run(g, 0.3); assert.equal(g.me.state, 'up'); assert.ok(flat(g.me.centre(), to) < 170)
    g.driving = true; g.car = heli; run(g, 0.1); assert.ok(g.goTo(g.place.start)); run(g, 1); const p = heli.body.translation(); assert.equal(g.flying, heli); assert.ok(p.y > 60 && flat(p, g.place.start) < 20)
})
