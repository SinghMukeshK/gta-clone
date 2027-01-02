import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER, GROUP } from '../src/physics.ts'
import { Game, idle, type Input } from '../src/game.ts'
import { clock, darkness } from '../src/sky.ts'
import { buildCity, type CityData } from '../src/city.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const start = () => new Game(new THREE.Scene(), buildCity(data))
const run = (g: Game, seconds: number, input: Partial<Input> = {}, each?: () => void) => { for (let i = 0; i < seconds * 60; i++) { g.step({ ...idle(), ...input }); each?.() } }

test('the map holds the known places, and nothing on it is broken', () => {
    for (const n of ['CSMT', 'Churchgate Station', 'Marine Drive', 'Oval Maidan']) assert.ok(data.places.some((p) => p.name === n), n)
    const homes = data.tiles.flatMap((t) => t.homes); assert.ok(homes.length > 1200); assert.ok(homes.every((h) => h.p.length >= 6 && h.f >= 1 && h.f < 50))
    const c = data.places.find((p) => p.name === 'CSMT')!; for (const p of data.places) assert.ok(p.x > data.frame[0] && p.x < data.frame[2] && p.z > data.frame[1] && p.z < data.frame[3], `${p.name} is on the map`)
    assert.ok(homes.some((h) => { let on = false; for (let i = 0, j = h.p.length - 2; i < h.p.length; j = i, i += 2) if (h.p[i + 1] > c.z !== h.p[j + 1] > c.z && c.x < (h.p[j] - h.p[i]) * (c.z - h.p[i + 1]) / (h.p[j + 1] - h.p[i + 1]) + h.p[i]) on = !on; return on && h.g === 1 }), 'CSMT stands where its name is')
    assert.match(data.credit, /OpenStreetMap/)
})

test('starts on the promenade: player, people, autos and carts stand on the ground', () => {
    const g = start(); run(g, 3); assert.ok(g.me.grounded); assert.ok(g.me.pos.distanceTo(g.place.start) < 0.5)
    assert.ok(g.cars.length >= 3, `${g.cars.length} autos`); for (const a of g.cars.filter((a) => a.kind !== 'pedalo' && a.kind !== 'motorboat')) { assert.ok(a.up() > 0.95, 'upright'); assert.ok(a.kind === 'heli' || a.kind === 'plane' || a.kind === 'jet' || a.body.translation().y < (a.kind === 'bus' ? 1.3 : 0.9) && a.body.translation().y > 0.3, `${a.body.translation().y}`) }
    assert.ok(g.canRide() || g.cars[0].body.translation().x - g.me.pos.x < 30, 'an auto is close')
    for (const w of g.walkers) { assert.ok(w.points.length > 1, 'has a way to go'); assert.ok(w.who.pos.y > -0.1 && w.who.pos.y < 0.6, `person at ${w.who.pos.y}`) }
    const low = g.props.filter((p) => p.track.p1.y < 0.03); assert.equal(low.length, 0)
})

test('people keep walking instead of standing at walls', () => {
    const g = start(); run(g, 2); const before = g.walkers.map((w) => w.who.pos.clone()); let gone = 0; run(g, 12); g.walkers.forEach((w, i) => { if (w.who.pos.distanceTo(before[i]) > 4) gone++ })
    assert.ok(gone >= g.walkers.length * 0.75, `${gone} of ${g.walkers.length}`)
})

test('anywhere in the city: there is ground, there are walls, and the streets fill up', () => {
    const g = start(); let slow = 0
    for (const n of ['CSMT', 'Churchgate Station', 'Horniman Circle', 'Hutatma Chowk']) {
        const p = data.places.find((q) => q.name === n)!, r = data.roads.filter((x) => x.w > 60).flatMap((x) => { const o = []; for (let i = 0; i < x.p.length; i += 2) o.push([x.p[i] / 10, x.p[i + 1] / 10]); return o }).filter(([x, z]) => x < 830 && Math.abs(z) < 700).reduce((a, b) => Math.hypot(b[0] - p.x / 10, b[1] - p.z / 10) < Math.hypot(a[0] - p.x / 10, a[1] - p.z / 10) ? b : a)
        g.me.place(new THREE.Vector3(r[0], 0.3, r[1])); run(g, 1, {}, () => { const t = performance.now(); g.place.update(g.me.pos); slow = Math.max(slow, performance.now() - t) }); assert.ok(g.me.grounded, n)
        let walls = 0; for (let i = 0; i < 16; i++) if (g.world.castRay(new RAPIER.Ray({ x: r[0], y: 2, z: r[1] }, { x: Math.cos(i * 0.39), y: 0, z: Math.sin(i * 0.39) }), 150, true, undefined, GROUP.onlyWorld)) walls++
        assert.ok(walls >= 7, `${n}: walls in ${walls} of 16 directions`); run(g, 1.5)
        const near = g.walkers.filter((w) => w.who.pos.distanceTo(g.me.pos) < 130).length; assert.ok(near > 12, `${n}: ${near} people near`)
    }
    assert.ok(slow < 60, `loading a tile took ${slow} ms`)
})

test('drives a stretch of Marine Drive', () => {
    const g = start(), a = g.cars[0].body.translation(), side = g.cars[0].point(-1.4, 0, 0); g.me.place(new THREE.Vector3(side.x, 0.2, side.z)); void a; run(g, 0.3); g.step({ ...idle(), use: true }); assert.ok(g.driving)
    const from = g.cars[0].velocity().set(0, 0, 0).copy(g.cars[0].body.translation() as THREE.Vector3)
    run(g, 6, {}, undefined); for (let i = 0; i < 60 * 9; i++) { const s = lane(g); g.step({ ...idle(), z: 1, x: s }) }
    const gone = from.distanceTo(g.cars[0].body.translation() as THREE.Vector3); assert.ok(gone > 70, `went ${gone} m`); assert.ok(g.cars[0].up() > 0.9)
})
/** Steers along the road the auto is on. */
function lane(g: Game) {
    const p = g.car.point(0, 0, 9); let best = Infinity, q = [0, 0]
    for (const r of data.roads) if (/Netaji|Marine Drive/.test(r.n) && r.k === 'primary') for (let i = 2; i < r.p.length; i += 2) { const ax = r.p[i - 2] / 10, az = r.p[i - 1] / 10, vx = r.p[i] / 10 - ax, vz = r.p[i + 1] / 10 - az, t = Math.min(1, Math.max(0, ((p.x - ax) * vx + (p.z - az) * vz) / (vx * vx + vz * vz))), d = Math.hypot(p.x - ax - vx * t, p.z - az - vz * t); if (d < best) { best = d; q = [ax + vx * t, az + vz * t] } }
    const b = g.car.body.translation(), want = Math.atan2(q[0] - b.x, q[1] - b.z), off = Math.atan2(Math.sin(want - g.car.yaw()), Math.cos(want - g.car.yaw())); return Math.max(-1, Math.min(1, -off * 2.5))
}

test('shop signs can be read from the street', () => {
    const scene = new THREE.Scene(); new Game(scene, buildCity(data)); let right = 0, wrong = 0
    scene.traverse((o) => {
        const g = (o as THREE.Mesh).geometry; if (!g?.getAttribute?.('uv') || (o as THREE.InstancedMesh).isInstancedMesh) return
        const p = g.getAttribute('position'), n = g.getAttribute('normal'), u = g.getAttribute('uv')
        for (let i = 0; i + 2 < p.count; i += 3) { // walls that end where the shops do
            const top = Math.max(p.getY(i), p.getY(i + 1), p.getY(i + 2)); if (Math.abs(top - 3.7) > 0.001 || Math.abs(n.getY(i)) > 0.1) continue
            for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { if (p.getY(i + a) !== p.getY(i + b)) continue; const along = (p.getX(i + b) - p.getX(i + a)) * n.getZ(i) - (p.getZ(i + b) - p.getZ(i + a)) * n.getX(i); if (along * (u.getX(i + b) - u.getX(i + a)) > 0) right++; else wrong++ }
        }
    })
    assert.ok(right > 1000 && wrong === 0, `${right} right, ${wrong} mirrored`)
})

test('traffic: a minute without pile-ups, everybody gets somewhere', () => {
    const g = start(), gone = new Map(g.traffic!.drivers.map((d) => [d.v, 0])); let crashes = 0, tipped = 0; assert.ok(gone.size >= 12, `${gone.size} drivers`)
    run(g, 60, {}, () => { for (const d of g.traffic!.drivers) { gone.set(d.v, (gone.get(d.v) || 0) + Math.abs(d.v.speed) / 60); if (d.v.crash > 2.2) crashes++; if (d.v.up() < 0.7) tipped++ } })
    assert.equal(tipped, 0); assert.ok(crashes <= 6, `${crashes} crashes`); assert.ok([...gone.values()].filter((m) => m > 100).length >= gone.size - 3, [...gone.values()].map(Math.round).join(' '))
})

test('a driver stops for somebody standing in the road', () => {
    const g = start(); g.walkers.length = 0; run(g, 3); let tried = 0
    for (const d of g.traffic!.drivers.filter((x) => x.v.kind !== 'bus' && x.v.speed > 6).slice(0, 4)) {
        const p = d.way[Math.min(5, d.way.length - 1)]; if (g.me.state !== 'up') run(g, 9); g.me.place(new THREE.Vector3(p.x, 0.1, p.z)); let hit = false; run(g, 4, {}, () => { hit ||= g.me.state !== 'up' }); if (!hit) tried++
    }
    assert.ok(tried >= 2, `stopped ${tried} times`)
})

test('takes a cab from its driver, who lands on the road and gets up', () => {
    const g = start(); run(g, 1); const d = g.traffic!.drivers.find((x) => x.v.kind === 'taxi')!, v = d.v; v.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    const side = v.point(v.spec.door, 0, 0); g.me.place(new THREE.Vector3(side.x, 0.1, side.z)); g.step({ ...idle() }); g.step({ ...idle(), use: true })
    assert.ok(g.driving && g.car === v); assert.equal(v.driver, null); assert.ok(!g.traffic!.drives(v)); assert.equal(g.walkers.filter((w) => w.who.state === 'down').length, 1)
    run(g, 1.5, { z: 1 }); assert.ok(v.speed > 3, `${v.speed}`); run(g, 8); assert.ok(g.walkers.every((w) => w.who.state !== 'down'))
})

test('a cow stands up to a taxi, and butts whoever hits her', () => {
    const g = start(), c = g.cows[0]; run(g, 1); assert.ok(g.cows.length > 0)
    g.me.place(c.pos().add(new THREE.Vector3(0, 0.2, -1.5))); g.me.yaw = 0; g.step({ ...idle(), punch: true }); let down = false; run(g, 4, {}, () => { down ||= g.me.state === 'down' }); assert.ok(down, 'butted'); assert.ok(c.pos().y > -0.2 && c.pos().y < 0.5)
    run(g, 9); const at = g.place.start.clone(), v = g.cars[0]; v.park(at.clone().setY(0.14), 0); c.place(at.clone().add(new THREE.Vector3(0, 0, 14)), 1.57); v.body.setLinvel({ x: 0, y: 0, z: 14 }, true); let hard = 0; run(g, 1.6, {}, () => { hard = Math.max(hard, v.crash) }); assert.ok(hard > 2, `crash ${hard}`); assert.ok(c.pos().y < 0.6, 'she stays on her feet')
})

test('it is dark at night and light by day', () => { assert.equal(darkness(13), 0); assert.equal(darkness(23), 1); assert.equal(darkness(3), 1); assert.ok(darkness(18.4) > 0.2); assert.equal(clock(16.5), '4:30 pm'); assert.equal(clock(0), '12:00 am') })

test('the taxi at the start pulls away without hitting anything', () => {
    const g = start(), p = g.cars[0].point(-1.4, 0, 0); g.me.place(new THREE.Vector3(p.x, 0.2, p.z)); run(g, 0.2); g.step({ ...idle(), use: true }); assert.equal(g.car.kind, 'taxi'); run(g, 1.4, { z: 1 }); assert.ok(g.driving); assert.ok(g.car.speed > 5, `${g.car.speed}`)
})

test('no crash throws the driver out or sends anybody back to the start', () => {
    const g = start(), p = g.cars[0].point(-1.4, 0, 0); g.me.place(new THREE.Vector3(p.x, 0.2, p.z)); run(g, 0.2); g.step({ ...idle(), use: true }); let hard = 0
    for (const name of ['CSMT', 'Hutatma Chowk', 'Marine Drive']) for (const yaw of [0, 1.6, -1.6, 3.1]) {
        g.police!.clear(); const k = g.jobs!.stop(name); g.place.update(k.road, true); g.car.park(k.road, yaw); run(g, 0.1); g.car.body.setLinvel({ x: Math.sin(yaw) * 24, y: 0, z: Math.cos(yaw) * 24 }, true)
        run(g, 5, { z: 1 }, () => { hard = Math.max(hard, g.car.crash); assert.ok(g.driving, `in the taxi at ${name}`); assert.ok(Math.hypot(g.me.pos.x - k.road.x, g.me.pos.z - k.road.z) < 170, `still near ${name}`) })
    }
    assert.ok(hard > 8, `${hard}`)
    const k = g.jobs!.stop('Town Hall'); g.place.update(k.road, true); g.car.park(k.road, k.yaw); run(g, 0.5); g.car.body.setTranslation({ x: k.road.x, y: -6, z: k.road.z }, true); run(g, 1)
    assert.ok(g.driving); assert.ok(g.me.pos.y > -0.5); assert.ok(g.me.pos.distanceTo(k.road) < 30, 'back on the street close by, not at the start')
    g.step({ ...idle(), use: true }); assert.ok(!g.driving); run(g, 0.5); g.me.place(k.kerb.clone().setY(-6)); run(g, 1); assert.ok(g.me.pos.y > -0.5 && g.me.pos.distanceTo(k.kerb) < 30, 'on foot too')
    g.step(idle()); const v = g.cars[0]; v.park(k.road, k.yaw); const d = v.point(v.spec.door, 0, 0); g.me.place(new THREE.Vector3(d.x, 0.2, d.z)); run(g, 0.2); g.step({ ...idle(), use: true }); assert.ok(g.driving); v.body.setTranslation({ x: k.road.x, y: 1.5, z: k.road.z }, true); v.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true); run(g, 5); assert.ok(g.driving && v.up() > 0.9, 'back on its wheels')
})
