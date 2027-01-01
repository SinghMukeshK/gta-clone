import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER } from '../src/physics.ts'
import { Game, idle } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { ahead, boards, both, build, corners, streets } from '../src/signs.ts'
import { Batch } from '../src/mesh.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const place = (g: Game) => g.place as ReturnType<ReturnType<typeof buildCity>>

test('signs stand at most corners, beside the road, clear of houses, with the names of the streets there', () => {
    const g = new Game(new THREE.Scene(), buildCity(data)), { signs } = place(g), real = new Set(data.roads.map((r) => r.n)); assert.ok(signs.length > 450, `${signs.length} signs`)
    const within = (x: number, z: number, r: number[]) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const ax = r[i] / 10, az = r[i + 1] / 10, bx = r[j] / 10, bz = r[j + 1] / 10; if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) on = !on } return on }
    for (const s of signs) {
        assert.ok(s.corner.ways.length > 1 && s.corner.ways.every((w) => real.has(w.name))); assert.ok(Math.hypot(s.x - s.corner.x, s.z - s.corner.z) < 17)
        const t = data.tiles.find((t) => t.x === Math.floor(s.x / data.tile) && t.z === Math.floor(s.z / data.tile))!; assert.ok(!t.road.some((r) => within(s.x, s.z, r[0]) && !r.slice(1).some((h) => within(s.x, s.z, h))), 'not on the road'); assert.ok(!t.homes.some((h) => within(s.x, s.z, h.p)), 'not in a house')
    }
})

test('the words run to the right for whoever looks at a board, and across the way they come', () => {
    const s = { x: 0, z: 0, from: 0, to: 0, corner: { x: 3, z: 3, ways: [{ name: 'A Road', yaw: 0.4 }, { name: 'B Road', yaw: 1.9 }] } }, { cell, plain } = boards([s]), b = new Batch(); build(b, s, cell, plain)
    let seen = 0; for (let i = s.from + 24; i < s.to; i += 3) {
        const P = [0, 1, 2].map((k) => new THREE.Vector3(...b.pos.slice((i + k) * 3, (i + k) * 3 + 3))), U = [0, 1, 2].map((k) => b.uv.slice((i + k) * 2, (i + k) * 2 + 2)), n = new THREE.Vector3(...b.nor.slice(i * 3, i * 3 + 3)), right = new THREE.Vector3(0, 1, 0).cross(n)
        for (const [p, q] of [[0, 1], [1, 2], [2, 0]]) { const d = P[q].clone().sub(P[p]), along = d.dot(right), du = U[q][0] - U[p][0], dv = U[q][1] - U[p][1]; if (Math.abs(along) > 0.1) { assert.ok(along * du > 0, 'not mirrored'); seen++ } if (Math.abs(d.y) > 0.1) assert.ok(d.y * dv > 0, 'not upside down') }
        const way = s.corner.ways[i < s.from + 36 ? 0 : 1]; assert.ok(Math.abs(n.x * Math.sin(way.yaw) + n.z * Math.cos(way.yaw)) < 1e-6, 'a board lies along its own street')
    }
    assert.equal(seen, 16)
})

test('old names in brackets, and what comes next on the way', () => {
    assert.deepEqual(both('Patthe Bapurao Marg (Falkland Road)'), ['Patthe Bapurao Marg', 'Falkland Road']); assert.deepEqual(both('Mint Road'), ['Mint Road', ''])
    const all = corners(data), c = all.find((c) => c.ways.some((w) => w.name === 'Marine Drive') && c.ways.some((w) => w.name === 'Veer Nariman Road'))!; assert.ok(c)
    const w = c.ways.find((w) => w.name === 'Veer Nariman Road')!, p = { x: c.x - Math.sin(w.yaw) * 20, z: c.z - Math.cos(w.yaw) * 20 }, n = ahead([c], 'Veer Nariman Road', p, w.yaw)
    assert.equal(n?.name, 'Marine Drive'); assert.ok(Math.abs(n!.far - 20) < 0.01); assert.equal(ahead([c], 'Veer Nariman Road', p, w.yaw + Math.PI), null, 'not behind'); assert.equal(ahead([c], 'Mint Road', p, w.yaw), null, 'only on this street')
})

test('the map gets whole streets, not their pieces', () => {
    const l = streets(data); assert.equal(l[0].name, 'Marine Drive'); assert.ok(l[0].main && !l.at(-1)!.main, 'main roads first'); assert.ok(l[0].len > 25000); for (const s of l.slice(0, 40)) for (let i = 2; i < s.line.length; i += 2) assert.ok(Math.hypot(s.line[i] - s.line[i - 2], s.line[i + 1] - s.line[i - 1]) < 9000)
})

test('a sign hit fast falls over, one touched slowly stands, and it is back later', () => {
    let hit = 0
    for (const speed of [3, 14]) for (const pickOne of [40, 200, 330]) {
        const g = new Game(new THREE.Scene(), buildCity(data)), pl = place(g), s = pl.signs[pickOne], t = [...pl.signsOf].find(([, o]) => o.list.includes(s))!, v = g.cars.find((c) => c.kind === 'taxi')!
        pl.update(new THREE.Vector3(s.x, 0, s.z), true); g.me.place(new THREE.Vector3(s.x + 4, 0.3, s.z + 4)); v.body.setTranslation({ x: s.x, y: 0.75, z: s.z - v.spec.half[2] - 0.15 }, true); v.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); v.body.setLinvel({ x: 0, y: 0, z: speed }, true); v.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
        const at = pl.smash!(v), a = t[1].mesh.geometry.getAttribute('position')
        if (speed < 7) { assert.equal(at.length, 0); continue }
        assert.ok(at.some((p) => Math.hypot(p.x - s.x, p.z - s.z) < 0.01), 'it was hit'); hit++; assert.equal(a.getY(s.from), -5); assert.ok(pl.fallen!.some((f) => f.mesh.visible && (f.mesh as THREE.Mesh).geometry?.getAttribute('position')?.count === s.to - s.from), 'one lies about')
        for (let i = 0; i < 30; i++) g.step(idle()); pl.update(new THREE.Vector3(s.x + 900, 0, s.z + 900), true); for (let i = 0; i < 40; i++) pl.update(new THREE.Vector3(s.x + 900, 0, s.z + 900)); assert.ok(a.getY(s.from) > 0, 'standing again')
    }
    assert.equal(hit, 3)
})
