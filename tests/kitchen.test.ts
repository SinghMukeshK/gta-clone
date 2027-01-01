import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { RAPIER } from '../src/physics.ts'
import { Game, idle } from '../src/game.ts'
import { buildCity, type CityData } from '../src/city.ts'
import { Cooking, DISHES, GOODS, MOST, firstFood } from '../src/kitchen.ts'
import { blank, read } from '../src/save.ts'

const data: CityData = JSON.parse(fs.readFileSync(new URL('../public/city.json', import.meta.url), 'utf8'))
before(() => RAPIER.init())
const run = (g: Game, s: number, input = {}) => { for (let i = 0; i < Math.round(s * 60); i++) g.step({ ...idle(), ...input }) }, press = (g: Game) => g.step({ ...idle(), use: true })
const atStove = () => { const g = new Game(new THREE.Scene(), buildCity(data)), s = g.place.home!.stove; g.place.update(s.stand, true); g.world.step(); g.me.place(s.stand.clone().setY(s.stand.y + 0.1)); run(g, 0.4); return g }
/** Cook in the best moments. */
const well = (c: Cooking, pass: (dt: number) => void, act: () => void) => { for (let i = 0; i < 4000 && c.phase === 'cook'; i++) { const w = c.step!.wait; if (!w || c.t > w[0] + 0.3) act(); else pass(1 / 60) } }

for (const d of DISHES) test(`${d.name}: well timed it is perfect, and it is never lost`, () => {
    const c = new Cooking(d); well(c, (dt) => c.pass(dt), () => c.act()); assert.equal(c.phase, 'served'); assert.ok(c.perfect); assert.equal(c.hours, d.hours)
    c.pass(60); assert.equal(c.phase, 'served', 'it waits to be eaten'); c.act(); assert.equal(c.phase, 'eat'); let done = false; for (let i = 0; i < 400 && !done; i++) done = c.pass(1 / 60); assert.ok(done); assert.equal(c.left, 0); assert.equal(c.act(), null)
    const late = new Cooking(d); for (let i = 0; i < 6000 && late.phase === 'cook'; i++) { if (!late.step!.wait) late.act(); late.pass(1 / 60) } assert.equal(late.phase, 'served', 'nobody has to do anything for it to get ready'); assert.ok(!late.perfect); assert.ok(late.hours > 0 && late.hours < d.hours)
    const early = new Cooking(d); while (!early.step!.wait) early.act(); const n = early.at; early.act(); assert.equal(early.slips, 0, 'a double press costs nothing'); early.pass(1); early.act(); assert.equal(early.at, n); assert.equal(early.slips, 1)
})

test('breakfast at the stove: cook, eat, and run faster until it wears off', () => {
    const g = atStove(); assert.equal(g.place.home!.room(g.me.pos), 'Kitchen'); assert.ok(g.canCook()); press(g); assert.equal(g.list, 'stove'); assert.ok(g.offers().every((o) => o.ok)); g.pick(2); const c = g.cook!; assert.ok(c); assert.equal(g.list, null)
    well(c, () => g.step(idle()), () => press(g)); assert.equal(c.phase, 'served'); assert.equal(g.food.eggs, 1, 'not used up before it is eaten'); g.draw(1, 1 / 60); press(g); run(g, 1); assert.equal(g.me.doing, 'eat'); g.draw(1, 1 / 60); run(g, 3)
    assert.equal(g.cook, null); assert.equal(g.me.doing, ''); assert.deepEqual(g.food, { milk: 1, veg: 1, eggs: 0 }); assert.equal(g.fed, 8); assert.ok(g.changed); assert.match(g.notice, /Delicious!.*8 hours/)
    press(g); assert.ok(!g.offers()[2].ok); g.pick(2); assert.equal(g.cook, null, 'no eggs left'); press(g); assert.equal(g.list, null)
    const speed = (fed: number) => { g.toStand(); g.fed = fed; run(g, 0.5); const yaw = g.me.yaw; run(g, 1.2, { z: 1, yaw, run: true }); return Math.hypot(g.me.vel.x, g.me.vel.z) }, slow = speed(0), fast = speed(3); assert.ok(fast > slow + 1, `${slow} ${fast}`)
})

test('walking away, another mode or a teleport ends the cooking and costs nothing', () => {
    for (const [why, out] of [['walk', (g: Game) => run(g, 1, { z: 1, yaw: g.me.yaw + Math.PI })], ['mode', (g: Game) => g.setMode('drive')], ['new game', (g: Game) => g.toStand()], ['map', (g: Game) => assert.ok(g.goTo(g.place.start))], ['vehicle', (g: Game) => assert.ok(g.startIn('taxi'))]] as [string, (g: Game) => void][]) {
        const g = atStove(); press(g); g.pick(0); press(g); run(g, 0.3); assert.ok(g.cook); out(g); run(g, 0.4); assert.equal(g.cook, null, why); assert.equal(g.me.doing, '', why); assert.deepEqual(g.food, firstFood(), why); assert.equal(g.fed, 0, why)
        g.draw(1, 1 / 60)
    }
})

test('in Relax cooking needs nothing and gives nothing but joy', () => {
    const g = atStove(); g.food = { milk: 0, veg: 0, eggs: 0 }; g.setMode('relax'); g.me.place(g.place.home!.stove.stand.clone()); run(g, 0.4); press(g); assert.equal(g.list, 'stove'); g.pick(1); const c = g.cook!; assert.ok(c)
    well(c, () => g.step(idle()), () => press(g)); press(g); run(g, 4); assert.equal(g.cook, null); assert.equal(g.fed, 0); assert.deepEqual(g.food, { milk: 0, veg: 0, eggs: 0 })
})

test('a street cart sells food, for money, until the fridge is full', () => {
    const g = atStove(), cart = g.place.carts.find((c) => c[0].mesh.visible) ?? g.place.carts[0], p = cart[0].track.p1.clone(); g.place.update(p, true); g.world.step(); let found = false
    for (let a = 0; a < 16 && !found; a++) { g.me.place(new THREE.Vector3(p.x + Math.cos(a * Math.PI / 8) * 1.7, 0.1, p.z + Math.sin(a * Math.PI / 8) * 1.7)); run(g, 0.3); found = g.canBuy() } assert.ok(found, 'beside a cart')
    g.money = 100; press(g); assert.equal(g.list, 'cart'); g.pick(0); assert.equal(g.food.milk, 2); assert.equal(g.money, 100 - GOODS.milk.price); assert.match(g.book[0].what, /Milk/); g.money = 1000; for (let i = 0; i < 20; i++) g.pick(0); assert.equal(g.food.milk, MOST); assert.equal(g.money, 1000 - (MOST - 2) * GOODS.milk.price)
    g.money = 10; g.pick(1); assert.equal(g.food.veg, 1, 'not enough money'); g.me.place(new THREE.Vector3(p.x + 6, 0.1, p.z + 6)); run(g, 0.2); assert.equal(g.list, null, 'walked away')
})

test('food and strength are kept; an older game gets a first breakfast', () => {
    assert.deepEqual(read('{"money":5}', 6)!.food, firstFood()); assert.equal(read('{"money":5}', 6)!.fed, 0)
    const s = read(JSON.stringify({ ...blank(), food: { milk: 99, veg: -3, eggs: 'many' }, fed: 1e9 }), 6)!; for (const n of Object.values(s.food)) assert.ok(Number.isInteger(n) && n >= 0 && n <= MOST); assert.equal(s.fed, 24)
})
