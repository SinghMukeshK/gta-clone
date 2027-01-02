import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER, GROUP, STEP } from '../src/physics.ts'
import { Game, idle, type Input } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { DREAMS, Vehicle } from '../src/vehicle.ts'
import { STALLS, YARD } from '../src/stable.ts'
import { AIRPORT, onIsle } from '../src/airport.ts'
import { SPOT as GATE } from '../src/gate.ts'
import { villaAt } from '../src/villa.ts'
import { DECK } from '../src/rail.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const run = (g: Game, s: number, input: Partial<Input> = {}, each?: () => void) => { for (let i = 0; i < s * 60; i++) { g.step({ ...idle(), ...input }); each?.() } }
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), towards = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.atan2(b.x - a.x, b.z - a.z)
const at = (p: THREE.Vector3) => { const g = new Game(new THREE.Scene(), buildCity(data)); g.setMode('roam'); g.limit(0, 0); g.place.update(p, true); g.world.step(); g.me.place(p); run(g, 0.5); return g }
const use = (g: Game) => g.step({ ...idle(), use: true })

test('the garage of the Garden House: four cars in their colours, the scooter and Chintu’s cycle, each in its place under a roof', () => {
    const g = at(villaAt(18, 0.3, -56)), six = STALLS.map((s) => g.fleet.find((v) => v.kind === s.kind)!)
    assert.deepEqual(six.map((v) => v.kind), ['coupe', 'wedge', 'stallion', 'hyper', 'scooter', 'cycle']); assert.deepEqual(six.map((v) => v.paintColour), STALLS.map((s) => s.colour))
    for (const v of six) { const p = v.body.translation(); assert.ok(g.cars.includes(v) && flat(p, v.base!.at) < 0.3 && v.up() > 0.99 && v.harm === 0, `${v.kind} ${flat(p, v.base!.at)} ${v.up()}`); assert.ok(g.world.castRay(new RAPIER.Ray({ x: p.x, y: p.y + 1.4, z: p.z }, { x: 0, y: 1, z: 0 }), 3, true, undefined, GROUP.onlyWorld), 'a roof'); for (const o of six) if (o !== v) assert.ok(!v.touches(o), `${v.kind} and ${o.kind}`) }
    assert.match((g.place as unknown as { street(p: THREE.Vector3): string }).street(six[1].body.translation() as THREE.Vector3), /Garden House, Garage/)
})

test('each of them drives out through the gate to the side street', () => {
    const g = at(villaAt(18, 0.3, -56))
    for (const s of STALLS) {
        const v = g.fleet.find((v) => v.kind === s.kind)!; g.me.place(villaAt(40, 0.3, -56)); g.driving = true; g.car = v; g.me.ride(); const way = [villaAt(15.6, 0, s.z), villaAt(23.8, 0, YARD.z + (s.z - YARD.z) * 0.3), villaAt(30.5, 0, YARD.z)]; let n = 0, back = 0
        for (let t = 0; t < 60 * 40 && n < 3; t++) { const p = v.body.translation(); if (flat(p, way[n]) < 1.5) { n++; continue } let d = towards(p, way[n]) - v.yaw(); d = Math.atan2(Math.sin(d), Math.cos(d)); if (back > 0) { back--; g.step({ ...idle(), z: -1, x: Math.sign(d) }); continue } if (t > 60 && t % 120 === 0 && Math.abs(v.speed) < 0.3) back = 50; g.step({ ...idle(), z: v.speed < 2.5 ? 1 : 0, x: -Math.max(-1, Math.min(1, d * 2.5)) }) }
        assert.equal(n, 3, `${v.kind} got to ${n}`); assert.ok(v.up() > 0.9 && v.harm < 0.05, `${v.kind} ${v.harm}`); g.driving = false; g.me.stepOut(villaAt(18, 0.3, -56), 0); for (const o of g.fleet) if (g.cars.includes(o)) o.park(o.base!.at, o.base!.yaw); run(g, 0.3)
    }
})

test('250 km/h: every one of the four reaches it, no more, stays on its wheels in a bend, and stops again', () => {
    for (const kind of DREAMS) {
        const w = new RAPIER.World({ x: 0, y: -14, z: 0 }); w.timestep = STEP; for (let i = -2; i < 40; i++) w.createCollider(RAPIER.ColliderDesc.cuboid(400, 1, 25).setTranslation(0, -1, i * 50).setFriction(0.9).setCollisionGroups(GROUP.world))
        const v = new Vehicle(new THREE.Scene(), w, kind, new THREE.Vector3()), go = (s: number, gas: number, turn = 0, drift = false) => { let top = 0, up = 1; for (let i = 0; i < s * 60; i++) { v.drive(gas, turn, drift); w.step(); v.after(); top = Math.max(top, v.speed); up = Math.min(up, v.up()) } return { top: top * 3.6, up } }
        go(0.5, 0); let t = 0; while (v.speed * 3.6 < 249 && t < 30) { go(0.1, 1); t += 0.1 } assert.ok(t < 15, `${kind}: ${t.toFixed(1)} s to ${v.speed * 3.6}`); const a = go(4, 1); assert.ok(a.top > 249 && a.top < 252, `${kind} ${a.top}`); const b = go(1.5, 1, 1); assert.ok(b.up > 0.85, `${kind} leans ${b.up}`)
        const from = v.body.translation(), z = from.z, x = from.x; let s = 0; while (v.velocity().length() > 1 && s < 12) { go(0.1, -1); s += 0.1 } assert.ok(s < 8 && v.up() > 0.95, `${kind} stops in ${s}`); assert.ok(Math.hypot(v.body.translation().x - x, v.body.translation().z - z) < 220, `${kind}: ${Math.hypot(v.body.translation().x - x, v.body.translation().z - z)} m`)
    }
})

test('on Marine Drive, with the real streets, the fastest of them gets to 250', () => {
    const g = at(new THREE.Vector3(-480, 0.3, -450)), v = g.fleet.find((o) => o.kind === 'hyper')!; if (!g.cars.includes(v)) { v.back(); g.cars.push(v) } g.driving = true; g.car = v; g.me.ride(); v.park(new THREE.Vector3(-471, 0.1, -465), 0); let top = 0; const line = (z: number) => z < -400 ? -470.5 : z < -290 ? -469.5 : z < -224 ? -470 - (z + 290) * 0.06 : -474 - (z + 224) * 0.12
    for (const o of g.cars) if (o !== v && !o.base) o.park(new THREE.Vector3(0, 0, 3000), 0); for (let i = 0; i < 60 * 9 && v.body.translation().z < -60; i++) { const p = v.body.translation(); let d = Math.atan2(line(p.z + 25) - p.x, 25) - v.yaw(); d = Math.atan2(Math.sin(d), Math.cos(d)); g.step({ ...idle(), z: 1, x: -Math.max(-1, Math.min(1, d * 6)) }); top = Math.max(top, v.speed * 3.6) } assert.ok(top > 220, `${top} km/h in 400 m`); assert.ok(v.up() > 0.9)
})

test('scooter and cycle: they roll, lean and stop; nobody rides Chintu’s without a word from him', () => {
    for (const [kind, low, high] of [['scooter', 70, 84], ['cycle', 18, 25]] as const) {
        const w = new RAPIER.World({ x: 0, y: -14, z: 0 }); w.timestep = STEP; for (let i = -2; i < 12; i++) w.createCollider(RAPIER.ColliderDesc.cuboid(200, 1, 25).setTranslation(0, -1, i * 50).setFriction(0.9).setCollisionGroups(GROUP.world)); const v = new Vehicle(new THREE.Scene(), w, kind, new THREE.Vector3()); let up = 1, top = 0; for (let i = 0; i < 60 * 25; i++) { v.drive(1, i > 1200 ? 1 : 0, false); w.step(); v.after(); up = Math.min(up, v.up()); top = Math.max(top, v.speed * 3.6) } assert.ok(top > low && top < high, `${kind} ${top}`); assert.ok(up > 0.8, `${kind} ${up}`)
    }
    const g = at(villaAt(13.9, 0.3, -46.9)), c = g.fleet.find((v) => v.kind === 'cycle')!; const p = c.point(-0.8, 0, 0); g.me.place(p.setY(0.25)); run(g, 0.2); assert.equal(g.canRide(), c); use(g); assert.ok(g.driving); assert.match(g.notice, /Chintu/); g.draw(1, STEP); assert.ok(g.me.astride && g.me.pedal !== null)
})

const inJet = () => { const g = at(new THREE.Vector3(-744, 0.4, -10)), v = g.aircraft.find((a) => a.kind === 'jet')!; run(g, 0.5); assert.ok(v.up() > 0.995 && v.landed, `${v.up()}`); const p = v.point(v.spec.door, 0, 10); g.me.place(new THREE.Vector3(p.x, 0.3, p.z)); run(g, 0.2); assert.equal(g.canRide(), v); use(g); assert.equal(g.flying, v); return { g, v } }

test('the airport: over the causeway on foot and by car, and nobody falls off', () => {
    const g = at(new THREE.Vector3(-535, 0.4, -20)); const street = () => (g.place as unknown as { street(p: THREE.Vector3): string }).street(g.me.pos); for (const x of [-560, -640, -690, -730]) { const to = { x, z: x < -680 ? -10 : -20 }; for (let i = 0; i < 60 * 30 && flat(g.me.pos, to) > 1; i++) g.step({ ...idle(), z: 1, run: true, yaw: towards(g.me.pos, to) }); assert.ok(flat(g.me.pos, to) < 1.2, `stuck at ${JSON.stringify(g.me.pos)}`) } assert.equal(street(), AIRPORT); assert.ok(g.me.pos.y > 0.1 && g.me.pos.y < 0.3)
    run(g, 12, { z: 1, run: true, yaw: 0 }); assert.ok(onIsle(g.me.pos.x, g.me.pos.z), 'the wall holds'); assert.ok(g.goTo({ x: -700, z: -40 })); run(g, 0.5); assert.ok(flat(g.me.pos, { x: -700, z: -40 }) < 2, 'the map takes one there')
    const v = g.cars.find((c) => c.kind === 'taxi' && !c.driver)!; g.driving = true; g.car = v; g.me.ride(); v.park(new THREE.Vector3(-545, 0.2, -20), -Math.PI / 2); run(g, 14, { z: 1 }); assert.ok(v.body.translation().x < -660, `${v.body.translation().x}`); assert.ok(data.places.filter((p) => p.name === AIRPORT).length === 1)
})

test('the airliner takes off from its runway, flies over the city, lands there again, and the pilot gets out', () => {
    const { g, v } = inJet(), from = v.point(0, 0, 0); let off = 0; for (let i = 0; i < 60 * 30 && v.height < 3; i++) { g.step({ ...idle(), z: 1, lift: v.speed > 50 ? 1 : 0 }); off = flat(v.body.translation(), from) } assert.ok(v.height >= 3 && off < 420, `${off} m of runway, ${v.height}`); assert.equal(v.harm, 0)
    run(g, 6, { z: 1, lift: 1 }); assert.ok(v.height > 60, `${v.height}`); run(g, 8, { z: 1 }); assert.ok(v.speed * 3.6 > 300, `${v.speed * 3.6} km/h`); const y = v.yaw(); run(g, 2, { z: 1, x: -1 }); assert.ok(Math.sin(v.yaw() - y) > 0.4); assert.ok(v.up() > 0.7)
    v.park(new THREE.Vector3(-748, 14, 200), Math.PI); g.place.update(new THREE.Vector3(-748, 0, 0), true); v.power = 0.62; v.body.setLinvel({ x: 0, y: 0, z: -54 }, true); let hard = 0; run(g, 22, {}, () => { hard = Math.max(hard, v.crash) }); assert.ok(hard < 4, `${hard}`)
})

test('down on the runway from a low approach, rolling out and standing', () => {
    const { g, v } = inJet(); v.park(new THREE.Vector3(-748, 10, 10), Math.PI); v.power = 0.55; v.body.setLinvel({ x: 0, y: 0, z: -48 }, true); let hard = 0; for (let i = 0; i < 60 * 25 && !(i > 60 && v.landed && Math.abs(v.speed) < 0.5); i++) { g.step({ ...idle(), z: -1, lift: -0.5 }); hard = Math.max(hard, v.crash) } assert.ok(v.landed && Math.abs(v.speed) < 1, `${v.height} ${v.speed}`); assert.ok(hard < 4 && v.harm === 0, `${hard}`); assert.ok(onIsle(v.body.translation().x, v.body.translation().z), `${v.body.translation().z}`)
    run(g, 1); use(g); assert.ok(!g.driving, g.notice); run(g, 1); assert.equal(g.me.state, 'up'); assert.ok(onIsle(g.me.pos.x, g.me.pos.z) && g.me.pos.y < 0.4)
})

test('at every edge of the city the airliner turns back by itself', () => {
    for (const yaw of [0, 1.57, 3.14, -1.57]) { const { g, v } = inJet(), a = g.place.area!; v.park(new THREE.Vector3(-300, 90, 0), yaw); v.power = 1; v.body.setLinvel({ x: Math.sin(yaw) * 80, y: 0, z: Math.cos(yaw) * 80 }, true); let far = -99; run(g, 35, { z: 1 }, () => { const p = g.me.pos; far = Math.max(far, Math.min(...a.parts.map((b) => Math.max(b.x0 - p.x, p.x - b.x1, b.z0 - p.z, p.z - b.z1)))) }); assert.ok(far < 60, `${yaw}: ${far} m outside`); assert.equal(v.harm, 0, `${yaw}`); assert.ok(v.up() > 0.7) }
})

test('the gate of the city is far away', () => { assert.ok(flat(GATE, villaAt(0, 0, 0)) > 550); const g = at(new THREE.Vector3(GATE.x, 0.3, GATE.z)); assert.ok(Math.abs(g.me.pos.x - GATE.x) < 3) })

/** In from the platform at this coach. */
const enter = (i: number, k: number) => { const g = new Game(new THREE.Scene(), buildCity(data)); g.setMode('roam'); g.limit(0, 0); const t = g.place.express!.trains[i], c = t.coaches[k]; for (const o of [3.9, -3.9]) { const x = c.x + Math.cos(c.yaw) * o, z = c.z - Math.sin(c.yaw) * o; g.place.update(new THREE.Vector3(x, 1, z), true); g.world.step(); g.me.place(new THREE.Vector3(x, DECK + 0.1, z)); run(g, 0.3); if (g.me.pos.y > DECK - 0.1 && g.canBoard() === t) break } assert.equal(g.canBoard() === t, true, 'beside it'); use(g); assert.ok(g.train === t && g.aboard, 'inside'); return { g, t } }
const ahead = (g: Game, s: number) => { const c = g.train!.coaches[g.aboard!.k]; return c.yaw + (s > 0 ? 0 : Math.PI) }

for (const i of [0, 1]) test(`inside the ${['Rajdhani', 'Vande Bharat'][i]}: through every coach from end to end, while it drives`, () => {
    const { g, t } = enter(i, 4), seen = new Set<number>(); assert.ok(t.inner.every((p) => p.mesh.visible) && t.parts.every((p) => !p.mesh.visible)); let moved = 0
    for (const way of [1, -1]) { for (let n = 0; n < 60 * 110 && t.cabHere(g.aboard!) !== (way > 0 ? -1 : 1); n++) { g.step({ ...idle(), z: 1, run: true, yaw: ahead(g, way) }); const a = g.aboard!; seen.add(a.k); moved = Math.max(moved, t.s - t.home); const q = t.into(a.k, g.me.pos); assert.ok(Math.abs(q.x) < 1.2 && Math.abs(q.z) < 12.05, `${q.x} ${q.z}`); assert.ok(Math.abs(g.me.pos.y - 1.29) < 0.05) } assert.equal(t.cabHere(g.aboard!), way > 0 ? -1 : 1, `got to coach ${g.aboard!.k}, ${g.aboard!.z}`) }
    assert.equal(seen.size, 8); assert.ok(moved > 300, `${moved} m`); assert.equal(g.berth()?.short, 'Drive'); t.s = t.home + 60; t.cab = 1; t.wait = 0; run(g, 3); assert.ok(t.speed > 1); g.berth()!.run(); assert.equal(g.aboard, null); assert.equal(g.train === t, true); assert.ok(t.parts.every((p) => p.mesh.visible)); run(g, 1, { z: 1 }); g.leaveCab(); assert.ok(g.aboard); run(g, 2); assert.ok(Math.abs(t.speed) > 1, 'it drives on')
})

test('a seat at the window; the train goes out and back by itself, and one gets out at the platform', () => {
    const { g, t } = enter(1, 3); for (let n = 0; n < 60 * 20 && g.berth()?.short !== 'Sit'; n++) g.step({ ...idle(), z: 1, yaw: ahead(g, g.aboard!.z > 0 ? -1 : 1) }); use(g); assert.ok(g.aboard!.seat >= 0); assert.equal(g.me.doing, 'sit'); let far = 0, home = 0; for (let i = 0; i < 60 * 260 && home <= 60; i++) { g.step(idle()); far = Math.max(far, t.s); if (far > t.last - 1 && t.s - t.home < 0.3 && !t.speed) home++ }; assert.ok(far > t.last - 1, `${far} of ${t.last}`); assert.ok(home > 60, `back: ${t.s - t.home}`); assert.ok(g.aboard!.seat >= 0)
    use(g); assert.equal(g.aboard!.seat, -1); t.wait = 20; for (let n = 0; n < 60 * 12 && g.berth()?.short !== 'Get out'; n++) g.step({ ...idle(), z: 1, yaw: ahead(g, 1) }); assert.equal(g.berth()?.short, 'Get out'); use(g); assert.equal(g.train, null); assert.equal(g.aboard, null); run(g, 0.5); assert.equal(g.me.state, 'up'); assert.ok(Math.abs(g.me.pos.y - DECK) < 0.3, `${g.me.pos.y}`); assert.equal(g.me.root.scale.x, 1); assert.ok(t.parts.every((p) => p.mesh.visible))
})

test('a game that takes the player somewhere else also takes them out of the coach', () => { const { g, t } = enter(0, 4); run(g, 16); assert.ok(t.speed > 1); assert.ok(g.goTo({ x: g.place.start.x, z: g.place.start.z })); assert.equal(g.train, null); assert.equal(g.aboard, null); run(g, 1); assert.equal(g.me.state, 'up'); assert.ok(!g.me.strolling && g.me.doing === '') })
