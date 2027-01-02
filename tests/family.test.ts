import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER, GROUP } from '../src/physics.ts'
import { Game, idle } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { villaAt } from '../src/villa.ts'
import { FAMILY, LINES, NODES, SPOTS, spotAt, wayBetween, type Kin } from '../src/family.ts'
import { CHAIRS, WARDROBES, type Seat } from '../src/rooms.ts'
import { SHIFTS } from '../src/household.ts'
import { outfits } from '../src/looks.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const run = (g: Game, s: number, input = {}) => { for (let i = 0; i < s * 60; i++) g.step({ ...idle(), ...input }) }, press = (g: Game) => g.step({ ...idle(), use: true })
const at = (x: number, y: number, z: number) => { const g = new Game(new THREE.Scene(), buildCity(data)); g.limit(0, 0); g.place.update(villaAt(0, 0, 0), true); g.world.step(); g.me.place(villaAt(x, y + 0.03, z)); run(g, 0.3); return g }
const KIN = Object.keys(FAMILY) as Kin[]
/** Keeps the family away from where something else is tried. */
const alone = (g: Game) => { g.family!.near = () => null }

test('every way through the house is free of walls', () => {
    const g = at(0, 0.25, 20), bad: string[] = []; let n = 0
    for (const l of LINES) l.split('-').forEach((b, i, all) => {
        if (!i) return; assert.ok(NODES[b], b); const p = villaAt(...NODES[all[i - 1]]), q = villaAt(...NODES[b]), d = q.clone().sub(p), len = d.length(); n++
        for (const h of [0.75, 1.3]) for (const s of [-0.14, 0, 0.14]) { const side = new THREE.Vector3(d.z, 0, -d.x).normalize().multiplyScalar(s), o = p.clone().add(side).setY(p.y + h), hit = g.world.castRay(new RAPIER.Ray(o, d.clone().normalize()), len, true, undefined, GROUP.onlyWorld); if (hit) { bad.push(`${all[i - 1]}-${b} at ${(hit.timeOfImpact / len).toFixed(2)} h${h}`); return } }
    })
    assert.deepEqual(bad, []); assert.ok(n > 50)
})

test('all day long each of them has a place of their own, and a way to it', () => {
    for (let h = 0; h < 24; h += 0.25) { const now = KIN.map((k) => spotAt(k, h)); assert.equal(new Set(now).size, 8, `two in one place at ${h}: ${now}`); for (const s of now) assert.ok(SPOTS[s] && NODES[SPOTS[s].node], s) }
    for (const k of KIN) { const d = FAMILY[k].day; d.forEach(([, s], i) => { const w = wayBetween(SPOTS[d.at(i - 1)![1]].node, SPOTS[s].node); assert.deepEqual(w.at(-1), NODES[SPOTS[s].node], `${k} to ${s}`); assert.deepEqual(w[0], NODES[SPOTS[d.at(i - 1)![1]].node]) }); assert.match(d.at(-1)![1], /^bed/, `${k} sleeps`) }
    assert.equal(KIN.filter((k) => spotAt(k, 20.5).match(/^(eat|serve)/)).length, 8, 'dinner together')
})

test('they are there when the player comes home, and walk to the next thing', () => {
    const g = at(0, 0.25, 1), f = g.family!; assert.equal(f.members.length, 8); assert.ok(f.here)
    for (const from of [6, 8.4, 11.9, 12.9, 19.9]) {
        g.clock = from; run(g, 0.1); for (const m of f.members) assert.ok(m.there, `${m.kin} at ${from}`)
        g.clock = from + 0.15; run(g, 75); for (const m of f.members) { assert.ok(m.there, `${m.kin} did not get to ${m.spot} from ${from}`); assert.equal(m.spot, spotAt(m.kin, g.clock)) }
    }
    const dad = f.members.find((m) => m.kin === 'dad')!; g.clock = 10; run(g, 0.1); assert.equal(g.place.home!.room(dad.who.pos), 'Garage')
    g.me.place(villaAt(0, 0.1, 110)); run(g, 0.3); assert.ok(!f.here); assert.ok(f.members.every((m) => !m.who.root.visible))
})

test('at night they sleep, and nobody lies down on top of them', () => {
    const g = at(-6, 9.3, -2.4), f = g.family!; g.clock = 23.9; g.me.place(g.place.home!.beds[2].side); run(g, 0.3); for (let i = 1; i < 6; i++) assert.ok(f.asleep(i), `bed ${i}`); assert.ok(!f.asleep(0), 'the player’s own'); const bed = g.canSleep(); assert.ok(bed); press(g); assert.ok(!g.sleeper); assert.match(g.notice, /sleeps here/); assert.equal(f.near(g.me.pos), null)
    g.me.place(g.place.home!.beds[0].side); run(g, 0.3); press(g); assert.ok(g.sleeper)
})

test('a word with each of them', () => {
    const g = at(0, 0.25, 1); g.jobs!.tale = 8; for (const m of g.family!.members) {
        const p = m.who.pos, yaw = m.who.yaw; g.me.place(new THREE.Vector3(p.x + Math.sin(yaw) * 1.1, p.y + 0.02, p.z + Math.cos(yaw) * 1.1)); g.me.yaw = yaw + Math.PI; const o = g.offer(); assert.ok(o, m.kin); assert.match(o.say, /^talk to /); o.run(); assert.equal(g.said!.who.length > 2, true); assert.ok(g.said!.words.length > 8); g.said = null
    }
    const before = g.folk().length; assert.ok(!g.folk().some((w) => g.family!.members.some((m) => m.who === w.who)), 'not among those who can be hit'); assert.ok(before >= 0)
})

test('the wardrobes: other clothes, for everybody who can be played', () => {
    for (const w of WARDROBES) { const g = at(w.x, w.y, w.z + 1.3); alone(g); run(g, 0.2); const o = g.offer(); assert.equal(o?.short, 'Clothes', `${w.x} ${w.y}`) }
    const w = WARDROBES[0], g = at(w.x, w.y, w.z + 1.3); alone(g); press(g); assert.equal(g.list, 'wardrobe'); const own = g.me.mesh.geometry; assert.equal(g.offers().length, 6)
    for (let i = 1; i < 6; i++) { g.pick(i); assert.equal(g.wear, outfits('dev')[i].key); assert.notEqual(g.me.mesh.geometry.uuid, own.uuid) } g.become('meera'); assert.equal(g.wear, 'party', 'kept on'); g.become('dev'); g.pick(0); assert.equal(g.me.mesh.geometry.uuid, own.uuid); press(g); assert.equal(g.list, null)
})

const sit = (s: Seat) => { const g = at(s.x + Math.sin(s.turn) * 1.1, s.y, s.z + Math.cos(s.turn) * 1.1); alone(g); return g }
test('television: from the sofa, and standing in front of it', () => {
    for (const s of [CHAIRS.living[1], CHAIRS.theatre[1], CHAIRS.back[1], CHAIRS.hall[1]]) { const g = sit(s); assert.equal(g.offer()?.short, 'Sit'); press(g); assert.ok(g.sat!.tv >= 0, 'a screen to look at'); assert.equal(g.list, 'tv'); g.pick(1); assert.equal(g.screens!.on[g.sat!.tv], 2); g.pick(4); assert.equal(g.screens!.on[g.sat!.tv], 0); press(g); assert.ok(g.sat); press(g); assert.ok(!g.sat); run(g, 0.5); assert.equal(g.me.state, 'up'); assert.ok(Math.abs(g.me.pos.y - villaAt(0, s.y, 0).y) < 0.1) }
    const g = at(-10.5, 0.25, -3); alone(g); assert.equal(g.offer()?.short, 'TV'); assert.equal(g.screens!.on.length, 7); g.step({ ...idle(), use: true }); assert.equal(g.list, 'tv'); run(g, 2, { z: 1, yaw: 0 }); run(g, 2, { z: 1, yaw: 2 }); assert.equal(g.list, null, 'closed by walking off')
})

/** Does every step at the best moment. */
const finish = (g: Game) => { for (let i = 0; i < 60 * 60 && g.chore; i++) { const s = g.chore.step; if (s && (!s.wait || g.chore.t > s.wait[0] + 0.1)) press(g); else run(g, 1 / 60) } assert.equal(g.chore, null) }
test('work at the computer pays, takes hours, and ends after three a day', () => {
    for (const s of [CHAIRS.study, CHAIRS.laptop]) { const g = at(s.x + 0.9, s.y, s.z - 0.3); alone(g); assert.equal(g.offer()?.short, 'Computer'); press(g); assert.ok(g.sat!.pc >= 0); assert.equal(g.list, 'desk') }
    const s = CHAIRS.study, g = at(s.x + 0.9, s.y, s.z - 0.3); alone(g); press(g); for (let i = 0; i < SHIFTS; i++) { assert.equal(g.list, 'desk'); g.pick(2); assert.ok(g.chore); finish(g) } assert.equal(g.money, 390); assert.equal(g.skip, 9); assert.ok(g.offers().every((o) => !o.ok)); g.day = 2; assert.ok(g.offers().every((o) => o.ok), 'the next day')
    g.pick(0); run(g, 1, { z: 1 }); assert.ok(!g.chore && !g.sat); assert.equal(g.money, 390, 'nothing for half the work'); run(g, 0.5); assert.equal(g.me.state, 'up')
    const r = at(s.x + 0.9, s.y, s.z - 0.3); alone(r); r.setMode('relax'); press(r); r.pick(0); finish(r); assert.equal(r.money, 0); assert.equal(r.skip, 0); r.pick(0); r.toHome(); assert.ok(!r.chore && !r.sat && !r.list); run(r, 1); assert.equal(r.me.state, 'up')
})

test('a dented car at home is repaired by the player', () => {
    const g = at(0, 0.06, -13); alone(g); assert.equal(g.canRepair(), null); g.dentOne(); const v = g.fleet.find((v) => v.harm > 0)!; assert.ok(v, 'one has a dent'); const p = v.point(0, 0, v.spec.half[2] + 0.5); g.me.place(new THREE.Vector3(p.x, villaAt(0, 0.1, 0).y, p.z)); run(g, 0.5); assert.equal(g.canRepair(), v)
    press(g); assert.equal(g.chore?.kind, 'repair'); run(g, 1, { z: 1, yaw: v.yaw() }); assert.ok(!g.chore); assert.ok(v.harm > 0, 'not done'); g.me.place(new THREE.Vector3(p.x, villaAt(0, 0.1, 0).y, p.z)); run(g, 0.5); press(g); finish(g); assert.equal(v.harm, 0); assert.match(g.notice, /yourself/); assert.equal(g.canRepair(), null)
    v.harm = 0.3; const door = v.point(v.spec.door * 0.95, 0, 0); g.me.place(new THREE.Vector3(door.x, villaAt(0, 0.1, 0).y, door.z)); run(g, 0.3); assert.equal(g.canRepair(), null); press(g); assert.ok(g.driving && g.car === v, `at its door one gets in: ${g.driving} ${g.car.kind} ${g.car.gap(door)} ${v.gap(door)} ${v.up()} ${g.me.pos.distanceTo(door)} ${g.me.state} ${g.offer()?.say} ${g.notice}`)
})
