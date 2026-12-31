import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { RAPIER } from '../src/physics.ts'
import { Game, idle, type Input } from '../src/game.ts'
import { buildBlock } from '../src/block.ts'

before(() => RAPIER.init())
const start = () => new Game(new THREE.Scene(), buildBlock)
const run = (g: Game, seconds: number, input: Partial<Input> = {}, each?: () => void) => { for (let i = 0; i < seconds * 60; i++) { g.step({ ...idle(), ...input }); each?.() } g.draw(1, 1 / 60) }
const tap = (g: Game, input: Partial<Input>) => g.step({ ...idle(), ...input })
const board = (g: Game) => { const p = g.car.body.translation(); g.me.place(new THREE.Vector3(p.x, 0.15, p.z - 1.8)); run(g, 0.2); tap(g, { use: true }); assert.ok(g.driving, 'in the auto') }

test('walks, runs faster, jumps and lands', () => {
    const g = start(); run(g, 0.5); assert.ok(g.me.grounded)
    let z = g.me.pos.z; run(g, 1, { z: -1 }); const walked = Math.abs(g.me.pos.z - z)
    z = g.me.pos.z; run(g, 1, { z: -1, run: true }); const ran = Math.abs(g.me.pos.z - z)
    assert.ok(walked > 2 && ran > walked * 1.7, `${walked} ${ran}`)
    const y = g.me.pos.y; let top = 0; tap(g, { jump: true }); run(g, 1.2, {}, () => { top = Math.max(top, g.me.pos.y - y) })
    assert.ok(top > 0.8 && top < 1.6, `jump ${top}`); assert.ok(g.me.grounded && Math.abs(g.me.pos.y - y) < 0.05)
})

test('right is right: with the camera looking along +z, x goes down', () => { const g = start(); run(g, 0.3); const x = g.me.pos.x; run(g, 0.5, { x: 1 }); assert.ok(g.me.pos.x < x - 0.8) })

test('falls over, stays in one piece, gets up on the ground', () => {
    const g = start(); run(g, 0.5, { z: -1, run: true }); tap(g, { flop: true, z: -1, run: true }); assert.equal(g.me.state, 'down')
    let low = 9, stretch = 0
    run(g, 1.2, {}, () => { low = Math.min(low, g.me.centre().y); g.draw(1, 1 / 60); stretch = Math.max(stretch, g.me.joint.head.getWorldPosition(new THREE.Vector3()).distanceTo(g.me.centre())) })
    assert.ok(low > 0.1 && low < 0.45, `hips ${low}`); assert.ok(stretch < 0.95, `head ${stretch} from the hips`)
    run(g, 8); assert.equal(g.me.state, 'up'); assert.ok(g.me.pos.y > 0.1 && g.me.pos.y < 0.4)
    run(g, 1, {}, () => g.draw(1, 1 / 60)); assert.ok(Math.abs(g.me.joint.hips.position.y - 0.92) < 0.1, 'stands straight again')
})

test('the third punch knocks a person down, and they get up again', () => {
    const g = start(); const { who } = g.walkers[0]
    for (let i = 0; i < 3; i++) { assert.equal(who.state, 'up'); g.me.place(who.pos.clone().add(new THREE.Vector3(0, 0, -1))); g.me.yaw = 0; tap(g, { punch: true }); run(g, 0.4) }
    assert.equal(who.state, 'down'); g.me.place(new THREE.Vector3(0, 0.2, 5)); run(g, 9); assert.notEqual(who.state, 'down')
})

test('the auto pulls away, brakes, steers the right way and stays upright', () => {
    const g = start(); run(g, 1.5); assert.ok(g.car.up() > 0.99, 'level'); assert.ok(Math.abs(g.car.speed) < 0.05, 'parked')
    board(g); const x = g.car.body.translation().x; run(g, 2, { z: 1 }); const v = g.car.speed
    assert.ok(v > 6 && v < 17, `speed ${v}`); assert.ok(g.car.body.translation().x > x + 5, 'forwards is +z of the auto')
    const yaw = g.car.yaw(); run(g, 0.7, { z: 0.3, x: 1 }); assert.ok(g.car.yaw() < yaw - 0.15, `right turn ${yaw} ${g.car.yaw()}`)
    run(g, 2.5, { z: -1 }, () => assert.ok(g.car.up() > 0.75, `tipped ${g.car.up()}`)); assert.ok(g.car.speed < 1, `stopped ${g.car.speed}`)
})

test('full lock at full speed does not turn it over', () => {
    const g = start(); g.car.body.setTranslation({ x: -20, y: 0.8, z: 35.5 }, true); board(g); let worst = 1
    run(g, 2.6, { z: 1 }); run(g, 1.2, { z: 1, x: 1 }, () => { worst = Math.min(worst, g.car.up()) }); assert.ok(worst > 0.7, `${worst}`)
})

test('running into a person throws them; hitting a wall leaves the driver in', () => {
    const g = start(); g.car.body.setTranslation({ x: -25, y: 0.8, z: 35.5 }, true); board(g)
    const { who } = g.walkers[0]; who.place(new THREE.Vector3(-8, 0.05, 35.5)); g.walkers[0].pace = 0
    let thrown = false; run(g, 2.6, { z: 1 }, () => { thrown ||= who.state === 'down' }); assert.ok(thrown, 'thrown')
    let hard = 0; run(g, 6, { z: 1 }, () => { hard = Math.max(hard, g.car.crash) }); assert.ok(hard > 6.5, `a hard crash: ${hard}`); assert.ok(g.driving); assert.equal(g.me.state, 'riding')
})

test('gets out standing when slow, rolling when fast', () => {
    const g = start(); board(g); tap(g, { use: true }); assert.equal(g.me.state, 'up'); assert.ok(!g.driving); run(g, 0.5); assert.ok(g.me.grounded)
    board(g); run(g, 2, { z: 1 }); tap(g, { use: true }); assert.equal(g.me.state, 'down'); run(g, 9); assert.equal(g.me.state, 'up')
})

test('half a minute of the block: loose things rest, nobody falls through or gets lost', () => {
    const g = start(); run(g, 30)
    for (const w of g.walkers) { assert.equal(w.who.state, 'up'); assert.ok(w.who.pos.y > -0.1 && w.who.pos.y < 0.5, `${w.who.pos.y}`) }
    for (const p of g.props) { assert.ok(p.track.p1.y > 0, 'through the ground'); assert.ok(p.track.p1.distanceTo(p.home) < 0.6, `moved ${p.track.p1.distanceTo(p.home)} from ${p.home.toArray()}`) }
})
