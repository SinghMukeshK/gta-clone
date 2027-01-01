import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER } from '../src/physics.ts'
import { Game, idle } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { CAST, isWho, type Who } from '../src/looks.ts'
import { film, APPS, VIDEOS } from '../src/apps.ts'
import { blank, read } from '../src/save.ts'
import { Fireworks } from '../src/fireworks.ts'
import { standing } from '../src/person.ts'
import { CHEATS } from '../src/cheats.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())

test('five characters: two more boys and two girls, each with a face and clothes of their own', () => {
    const all = Object.keys(CAST) as Who[]; assert.equal(all.length, 5); assert.equal(all.filter((w) => CAST[w].look.girl).length, 2)
    for (const k of ['skin', 'shirt', 'trousers', 'hair'] as const) assert.equal(new Set(all.map((w) => CAST[w].look[k])).size, 5, k)
    const faces = new Set<string>(); for (const w of all) {
        const o = standing(CAST[w].look), g = (o.children.find((c) => (c as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh).geometry, p = g.getAttribute('position'), c = g.getAttribute('color'); for (let i = 0; i < p.count * 3; i++) assert.ok(Number.isFinite(p.array[i]) && Number.isFinite(c.array[i]), `${w} has a hole`)
        g.computeBoundingBox(); const b = g.boundingBox!; assert.ok(b.min.y > -0.02 && b.max.y > 1.74 && b.max.y < 1.86, `${w} is ${b.max.y} m tall`); assert.ok(b.max.x < 0.4 && b.min.x > -0.4)
        let wide = 0, nose = 0; for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.6 && p.getY(i) < 1.64) { wide = Math.max(wide, p.getX(i)); nose = Math.max(nose, p.getZ(i)) } faces.add(`${wide.toFixed(4)} ${nose.toFixed(4)}`)
    } assert.equal(faces.size, 5)
})

test('another character moves and drives just like before', () => {
    const g = new Game(new THREE.Scene(), buildCity(data)); g.limit(0, 0); g.become('meera'); assert.equal(g.who, 'meera'); const from = g.me.pos.clone(); for (let i = 0; i < 90; i++) g.step({ ...idle(), z: 1, yaw: g.place.look }); assert.ok(g.me.pos.distanceTo(from) > 3); assert.equal(g.me.state, 'up'); assert.equal(g.startIn('taxi'), true); g.become('kabir'); g.step(idle()); assert.equal(g.driving, true)
})

test('the chosen character and the statement of the bank are kept, and nonsense is not', () => {
    assert.equal(read('{"money":5,"who":"riya"}', 6)!.who, 'riya'); assert.equal(read('{"money":5,"who":"toString"}', 6)!.who, 'dev'); assert.equal(isWho('constructor'), false)
    assert.deepEqual(read('{"money":5,"book":[{"what":"Taxi fare","sum":90},{"what":3,"sum":1},null,{"what":"x","sum":null}]}', 6)!.book, [{ what: 'Taxi fare', sum: 90 }]); assert.deepEqual(read('{"money":5,"book":"no"}', 6)!.book, []); assert.deepEqual(blank().book, [])
    const g = new Game(new THREE.Scene(), buildCity(data)); CHEATS.find((c) => c.word === 'CASH')!.run(g); g.paid(-150, 'Police: fine settled'); g.paid(0, 'nothing'); assert.equal(g.money, 9850); assert.deepEqual(g.book.map((e) => e.sum), [-150, 10000]); for (let i = 0; i < 50; i++) g.paid(1, 'x'); assert.equal(g.book.length, 30)
})

test('links of films are understood, other text is a search', () => {
    for (const l of ['https://www.youtube.com/watch?v=VTBjz2OHvjY', 'https://youtu.be/VTBjz2OHvjY?t=10', 'https://m.youtube.com/watch?app=desktop&v=VTBjz2OHvjY&t=3', 'https://youtube.com/shorts/VTBjz2OHvjY', ' youtube.com/live/VTBjz2OHvjY ']) assert.equal(film(l), 'VTBjz2OHvjY', l)
    for (const l of ['vande bharat', '', 'https://example.com/watch?v=VTBjz2OHvjY', 'https://youtube.com/watch?v=short', 'javascript:alert(1)']) assert.equal(film(l), null, l)
    assert.equal(Object.keys(APPS).length, 11); for (const [id] of VIDEOS) assert.match(id, /^[\w-]{11}$/)
})

test('fireworks go up, burst and are over', () => {
    const f = new Fireworks(new THREE.Scene()), at = new THREE.Vector3(5, 0, 5); let bangs = 0; f.start(6); for (let i = 0; i < 60 * 16; i++) f.frame(1 / 60, at, 0, 700, 1, (p) => { bangs++; assert.ok(p.y > 35 && p.y < 110, `${p.y}`); assert.ok(p.z > 30, 'in front') }); assert.ok(bangs > 8, `${bangs}`); assert.equal(f.busy, false)
})
