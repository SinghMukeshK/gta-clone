import * as THREE from 'three'
import { RAPIER, GROUP } from './physics.ts'
import { join, painted, type Piece } from './mesh.ts'
import { paint } from './props.ts'
import { BRIDGE, DECK } from './rail.ts'
import type { CityData } from './city.ts'

const KERB = 0.14, UP = new THREE.Vector3(0, 1, 0), FONT = '"Kohinoor Devanagari","Nirmala UI","Noto Sans Devanagari",system-ui', BLUE = '#12439a'
type V3 = [number, number, number]

/** A train seen from the front, drawn in white. */
function icon(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
    c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(-34, -48, 68, 78, 16); c.fill(); c.fillStyle = BLUE; c.fillRect(-24, -30, 48, 26); c.fillRect(-14, -42, 28, 6); for (const k of [-1, 1]) { c.beginPath(); c.arc(k * 18, 13, 6, 0, 7); c.fill() }
    c.strokeStyle = '#fff'; c.lineWidth = 7; c.beginPath(); c.moveTo(-18, 32); c.lineTo(-32, 52); c.moveTo(18, 32); c.lineTo(32, 52); c.moveTo(-26, 43); c.lineTo(26, 43); c.stroke(); c.restore()
}
const sign = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, glow = 0) => { const map = paint(w, h, draw), m = new THREE.MeshStandardMaterial({ map, roughness: 0.55 }); if (glow) { m.emissive.set(0xffffff); m.emissiveMap = map; m.emissiveIntensity = glow } return m }

/** Mumbai Central: the station, what stands in front of it, and the bridge over the local lines. */
export function buildCentral(scene: THREE.Object3D, world: RAPIER.World, data: CityData) {
    const [ax, az, bx, bz] = data.central.map((v) => v / 10), W = Math.hypot(bx - ax, bz - az), yaw = -Math.atan2(bz - az, bx - ax), turn = new THREE.Quaternion().setFromAxisAngle(UP, yaw), middle = new THREE.Vector3((ax + bx) / 2, KERB, (az + bz) / 2)
    const all = new THREE.Group(); all.position.copy(middle); all.quaternion.copy(turn); scene.add(all)
    const still = world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
    /** x along the front to the right, z out towards the road */
    const at = (x: number, z: number, y = 0) => new THREE.Vector3(x, y, z).applyQuaternion(turn).add(middle)
    const solid = (w: number, h: number, d: number, x: number, y: number, z: number) => { const p = at(x, z, y); world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(p.x, p.y, p.z).setRotation(turn).setFriction(0.9).setCollisionGroups(GROUP.world), still) }
    const box = new THREE.BoxGeometry(1, 1, 1), P: Piece[] = [], glass: Piece[] = [], lights: Piece[] = [], put = (to: Piece[], color: number, x: number, y: number, z: number, w: number, h: number, d: number, t?: V3) => to.push({ geo: box, color, at: [x, y, z], scale: [w, h, d], turn: t })
    const beige = 0xe4cfa6, cream = 0xf3e8cf, red = 0xa5402c, half = W / 2, DEEP = 54
    const plate = (m: THREE.Material, w: number, h: number, x: number, y: number, z: number, back = false) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); if (back) o.rotation.y = Math.PI; all.add(o) }

    // The building
    put(P, beige, 0, 5.3, -DEEP / 2, W, 10.6, DEEP); for (const [y, h] of [[4.95, 0.5], [9.95, 0.6]]) put(P, red, 0, y, -DEEP / 2, W + 0.3, h, DEEP + 0.3); put(P, cream, 0, 10.9, -DEEP / 2, W + 0.5, 0.35, DEEP + 0.5); put(P, 0x8f8a80, 0, 0.35, -DEEP / 2, W + 0.2, 0.7, DEEP + 0.2)
    put(P, beige, 0, 12.1, -3.2, 28, 3.6, 6.4); put(P, red, 0, 13.95, -3.2, 28.4, 0.35, 6.8); solid(W, 14, DEEP, 0, 5, -DEEP / 2)
    for (const s of [-1, 1]) {
        const x = s * 17.6; put(P, beige, x, 8.6, -2.4, 7.4, 17.2, 7.6); for (const y of [4.95, 9.95, 15.1]) put(P, red, x, y, -2.4, 7.7, 0.5, 7.9); put(P, cream, x, 17.35, -2.4, 8.5, 0.45, 8.7); put(P, red, x, 17.95, -2.4, 6.6, 0.8, 6.8); put(P, cream, x, 18.5, -2.4, 5.2, 0.4, 5.4); solid(7.4, 18, 7.6, x, 9, -2.4)
        for (const o of s < 0 ? [-1.5, 0, 1.5] : []) { put(P, cream, x + o, 12.55, 1.42, 1.15, 3.9, 0.12); put(glass, 0, x + o, 12.55, 1.48, 0.8, 3.5, 0.1) } for (const o of [-1.7, 1.7]) { put(P, cream, x + o, 7.5, 1.42, 1.9, 2.7, 0.12); put(glass, 0, x + o, 7.5, 1.48, 1.5, 2.3, 0.1) }
    }
    const windows = (x: number, z: number, side: number) => { const w = side ? 0.12 : 2.3, d = side ? 2.3 : 0.12; put(P, cream, x, 7.45, z, w, 2.9, d); put(glass, 0, x + side * 0.05, 7.45, z + (side ? 0 : 0.05), side ? 0.12 : 1.9, 2.5, side ? 1.9 : 0.12); put(P, cream, x + side * 0.07, 7.45, z + (side ? 0 : 0.07), side ? 0.12 : 0.1, 2.5, side ? 0.1 : 0.12) }
    for (let x = -half + 2.4; x < half - 1; x += 3.35) if (Math.abs(Math.abs(x) - 17.6) > 5) windows(x, 0.03, 0)
    for (let z = -3; z > -DEEP + 2; z -= 3.6) for (const s of [-1, 1]) windows(s * (half + 0.03), z, s)
    for (const s of [-1, 1]) for (let z = -5; z > -DEEP + 3; z -= 7.2) { put(P, 0x5b646a, s * (half + 0.05), 2, z, 0.14, 3.2, 3.4); put(P, 0xc9c3b4, s * (half + 0.1), 2, z, 0.14, 3.2, 0.1) }

    // The doors, behind glass, and the roof in front of them
    for (let x = -29; x <= 29; x += 1.45) put(P, 0xe9ecec, x, 2.25, 0.16, 0.1, 4, 0.14); for (const y of [0.3, 2.9, 4.2]) put(P, 0xe9ecec, 0, y, 0.16, 58, 0.12, 0.14); put(glass, 0, 0, 2.25, 0.08, 58, 4, 0.1)
    for (let x = -29; x <= 29; x += 9.67) { put(P, cream, x, 2.3, 0.3, 1.1, 4.6, 0.5) }
    put(P, 0xf2f1ec, 0, 4.75, 4.5, 64, 0.5, 9); put(P, red, 0, 4.75, 9.02, 64.1, 0.16, 0.1); put(P, 0xd8d6cf, 0, 5.05, 4.5, 63, 0.12, 8.4); { const p = at(0, 4.5, 4.75); world.createCollider(RAPIER.ColliderDesc.cuboid(32, 0.3, 4.5).setTranslation(p.x, p.y, p.z).setRotation(turn).setCollisionGroups(GROUP.world), still) }
    for (let x = -28; x <= 28; x += 4) for (const z of [2, 4.6, 7.2]) put(lights, 0, x, 4.49, z, 1.5, 0.06, 0.5)
    const post = new THREE.CylinderGeometry(0.2, 0.2, 1, 12); for (let x = -30; x <= 30; x += 10) { P.push({ geo: post, color: 0xf2f1ec, at: [x, 2.3, 8.3], scale: [1, 4.6, 1] }); put(P, 0x8f8a80, x, 0.3, 8.3, 0.6, 0.6, 0.6); solid(0.44, 4.6, 0.44, x, 2.3, 8.3) }

    // What is written on it
    const big = sign(2048, 340, (c) => { c.fillStyle = BLUE; c.fillRect(0, 0, 2048, 340); c.strokeStyle = '#fff'; c.lineWidth = 9; c.strokeRect(12, 12, 2024, 316); icon(c, 170, 168, 2.5); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `800 150px ${FONT}`; c.fillText('मुंबई सेंट्रल', 1160, 152, 1650); c.font = '800 136px system-ui'; c.fillText('MUMBAI CENTRAL', 1160, 296, 1650) }, 0.12)
    put(P, 0x0d2f6c, 0, 12.3, 0.3, 26.4, 4.5, 0.5); plate(big, 26, 4.3, 0, 12.3, 0.57)
    // the local trains are to the left of the station, as in the real one
    const way = (text: string, left: boolean) => sign(1024, 128, (c) => { c.fillStyle = '#15181c'; c.fillRect(0, 0, 1024, 128); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 78px system-ui'; c.fillText(text, left ? 565 : 460, 68, 800); c.fillStyle = '#f6c324'; c.fillRect(left ? 24 : 896, 14, 104, 100); c.strokeStyle = '#15181c'; c.lineWidth = 15; c.beginPath(); const x = left ? 76 : 948, k = left ? -1 : 1; c.moveTo(x - 34 * k, 64); c.lineTo(x + 32 * k, 64); c.moveTo(x + 4 * k, 34); c.lineTo(x + 34 * k, 64); c.lineTo(x + 4 * k, 94); c.stroke() }, 0.1)
    const boards = [way('Platform 1-6', true), way('Platform 7-12', false)]; for (const [i, x] of [-15, 15].entries()) { put(P, 0x15181c, x, 3.72, 8.75, 9.2, 1.25, 0.14); plate(boards[i], 9, 1.13, x, 3.72, 8.84); for (const o of [-3.5, 3.5]) put(P, 0x777b7e, x + o, 4.45, 8.75, 0.07, 0.3, 0.07) }
    const clock = new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.08, map: paint(256, 256, (c) => { c.fillStyle = '#2b2320'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#fbf6e8'; c.beginPath(); c.arc(128, 128, 116, 0, 7); c.fill(); c.strokeStyle = '#1c1a19'; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.lineWidth = i % 3 ? 6 : 13; c.beginPath(); c.moveTo(128 + Math.cos(a) * 88, 128 + Math.sin(a) * 88); c.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108); c.stroke() } }) }); clock.emissiveMap = clock.map
    { const o = new THREE.Mesh(new THREE.CircleGeometry(1.95, 36), clock); o.position.set(17.6, 12.6, 1.5); all.add(o); P.push({ geo: new THREE.CylinderGeometry(2.15, 2.15, 0.12, 32), color: 0x3a2d28, at: [17.6, 12.6, 1.41], turn: [Math.PI / 2, 0, 0] }) }
    const hand = (len: number, w: number) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.04).translate(0, len / 2 - 0.15, 0), new THREE.MeshStandardMaterial({ color: 0x17181a })); o.position.set(17.6, 12.6, 1.54); all.add(o); return o }, hours = hand(1.1, 0.17), minutes = hand(1.6, 0.11)
    // the board by the road
    const small = sign(1024, 300, (c) => { c.fillStyle = BLUE; c.fillRect(0, 0, 1024, 300); c.strokeStyle = '#fff'; c.lineWidth = 8; c.strokeRect(10, 10, 1004, 280); icon(c, 118, 148, 1.75); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `800 104px ${FONT}`; c.fillText('मुंबई सेंट्रल', 605, 132, 760); c.font = '800 88px system-ui'; c.fillText('MUMBAI CENTRAL', 605, 246, 760) }, 0.12)
    put(P, 0x0d2f6c, -24, 3.6, 18.2, 6.4, 1.9, 0.16); plate(small, 6.2, 1.8, -24, 3.6, 18.3); plate(small, 6.2, 1.8, -24, 3.6, 18.1, true); for (const o of [-2.5, 2.5]) { put(P, 0x5d6366, -24 + o, 1.9, 18.2, 0.16, 3.8, 0.14); solid(0.2, 3.8, 0.2, -24 + o, 1.9, 18.2) }

    // In front: a black and yellow kerb for the taxis, trees in beds, lamps, and the fence along the line
    for (let i = 0; i < 34; i++) put(P, i % 2 ? 0x24262a : 0xe9bd27, -32 + i * 1.1, 0.1, 15.6, 1.1, 0.2, 0.32)
    const crown = new THREE.IcosahedronGeometry(1, 1), trunk = new THREE.CylinderGeometry(0.13, 0.19, 1, 7); let n = 0
    for (const [x, z] of [[14, 18.6], [21, 18.6], [28, 18.4], [35.5, 11], [36, 4.5], [-36, 9]]) { put(P, 0xb5452f, x, 0.28, z, 2.4, 0.56, 2.4); put(P, 0x4d3b2a, x, 0.57, z, 2, 0.04, 2); P.push({ geo: trunk, color: 0x6b4d33, at: [x, 2, z], scale: [1, 3.4, 1] }); for (const [ox, y, oz, r] of [[0, 4.9, 0, 1.75], [1, 4.2, 0.5, 1.25], [-0.95, 4.3, 0.55, 1.3], [0.2, 4.2, -1.05, 1.2]]) P.push({ geo: crown, color: [0x5c7a38, 0x66863f, 0x527033][n++ % 3], at: [x + ox, y, z + oz], scale: [r, r * 0.8, r] }); solid(2.4, 0.6, 2.4, x, 0.28, z); solid(0.4, 4, 0.4, x, 2, z) }
    for (const x of [-33, -11, 11, 32]) { P.push({ geo: new THREE.CylinderGeometry(0.07, 0.11, 6.4, 8), color: 0x3c4245, at: [x, 3.2, 14.4] }); for (const s of [-1, 1]) { put(P, 0x3c4245, x + s * 0.6, 6.4, 14.4, 1.2, 0.09, 0.09); put(lights, 0, x + s * 1.1, 6.3, 14.4, 0.6, 0.1, 0.28) } solid(0.24, 6, 0.24, x, 3, 14.4) }
    for (const [x0, z0, x1, z1] of [[-half - 0.6, 1, -half - 3.2, 8], [-half - 5.2, 13.2, -half - 8.2, 20.5]]) { const len = Math.hypot(x1 - x0, z1 - z0), t = Math.atan2(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; for (const y of [0.35, 1.25]) put(P, 0xe7e4dc, cx, y, cz, 0.07, 0.09, len, [0, t, 0]); for (let d = 0; d <= len; d += 0.3) put(P, 0xe7e4dc, x0 + (x1 - x0) * d / len, 0.75, z0 + (z1 - z0) * d / len, 0.05, 1.4, 0.05); const p = at(cx, cz, 0.7); world.createCollider(RAPIER.ColliderDesc.cuboid(0.06, 0.75, len / 2).setTranslation(p.x, p.y, p.z).setRotation(turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, t))).setCollisionGroups(GROUP.world), still) }

    const panes = new THREE.MeshStandardMaterial({ color: 0x48707f, roughness: 0.18, metalness: 0.35, emissive: 0xffdf9f, emissiveIntensity: 0 }), lamps = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0cf, emissiveIntensity: 0.5 })
    for (const [list, m, cast] of [[P, painted, true], [glass, panes, false], [lights, lamps, false]] as const) { const o = new THREE.Mesh(join(list), m); o.castShadow = cast; o.receiveShadow = true; all.add(o) }
    bridge(scene, world, data)
    const walks = [[[-29, 9.9], [29, 9.9]], [[-34, 21.2], [34, 21.2]], [[-6, 9.8], [-7, 20]], [[5, 20], [5, 9.8]], [[-30, 12.5], [-half - 4, 11], [-half - 4.6, 10]]].map((w) => w.map(([x, z]) => at(x, z, 0.02)))
    const bays = [-27, -19.5, -12].map((x) => ({ at: at(x, 13.6).setY(0), yaw: yaw + Math.PI / 2 }))
    const buses = [[9, 0xb3231d], [17.5, 0x1d5fb0], [24.5, 0x1f8a4c]].map(([x, colour]) => ({ kind: 'bus' as const, at: at(x, 15.4), yaw, colour })) // between the trees, looking at the road
    return { middle: at(0, 12), walks, bays, buses, night(k: number) { panes.emissiveIntensity = k * 0.75; lamps.emissiveIntensity = 0.45 + k * 2.4; for (const m of [big, small, ...boards, clock]) m.emissiveIntensity = 0.1 + k * 0.75 }, time(h: number) { minutes.rotation.z = -(h % 1) * Math.PI * 2; hours.rotation.z = -(h % 12) / 12 * Math.PI * 2 } }
}

/** Over the local lines, from one platform to the other, with stairs at both ends. */
function bridge(scene: THREE.Object3D, world: RAPIER.World, data: CityData) {
    const middle = (x0: number, x1: number, z: number) => { let best: number[] | null = null; for (const d of data.platforms) if (d.n === 'Mumbai Central') { const xs: number[] = []; for (let i = 0, j = d.p.length - 2; i < d.p.length; j = i, i += 2) { const ax = d.p[j] / 10, az = d.p[j + 1] / 10, bx = d.p[i] / 10, bz = d.p[i + 1] / 10; if (az > z !== bz > z) xs.push(ax + (bx - ax) * (z - az) / (bz - az)) } xs.sort((a, b) => a - b); if (xs.length >= 2 && xs[0] > x0 && xs[1] < x1) best = xs } return best && { x: (best[0] + best[1]) / 2, w: best[1] - best[0] } }
    const a = middle(-1090, -1046, BRIDGE), b = middle(-1052, -1020, BRIDGE); if (!a || !b) return
    const still = world.createRigidBody(RAPIER.RigidBodyDesc.fixed()), P: Piece[] = [], box = new THREE.BoxGeometry(1, 1, 1), TOP = 6.9, steel = 0x3b6ea8, run = 12.5, wide = 2.4
    const put = (color: number, x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0) => P.push({ geo: box, color, at: [x, y, z], scale: [w, h, d], turn: [tilt, 0, 0] }), solid = (w: number, h: number, d: number, x: number, y: number, z: number, tilt = 0) => world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tilt)).setFriction(0.9).setCollisionGroups(GROUP.world), still)
    const x0 = a.x - wide / 2, x1 = b.x + wide / 2, mid = (x0 + x1) / 2, len = x1 - x0
    put(0xa8a59c, mid, TOP - 0.12, BRIDGE, len, 0.24, 3); solid(len, 0.24, 3, mid, TOP - 0.12, BRIDGE); put(steel, mid, TOP + 1.1, BRIDGE + 1.45, len, 0.1, 0.08); put(steel, mid, TOP - 0.3, BRIDGE + 1.45, len, 0.5, 0.1); put(steel, mid, TOP - 0.3, BRIDGE - 1.45, len, 0.5, 0.1); solid(len, 1.3, 0.1, mid, TOP + 0.6, BRIDGE + 1.48)
    for (let x = x0; x <= x1 + 0.01; x += len / 16) put(steel, x, TOP + 0.5, BRIDGE + 1.45, 0.07, 1.2, 0.07)
    const inner = [a.x + wide / 2, b.x - wide / 2], gap = inner[1] - inner[0]; put(steel, (inner[0] + inner[1]) / 2, TOP + 1.1, BRIDGE - 1.45, gap, 0.1, 0.08); solid(gap, 1.3, 0.1, (inner[0] + inner[1]) / 2, TOP + 0.6, BRIDGE - 1.48); for (let i = 0; i <= 11; i++) put(steel, inner[0] + gap * i / 11, TOP + 0.5, BRIDGE - 1.45, 0.07, 1.2, 0.07)
    for (const x of [x0, x1]) { put(steel, x, TOP + 1.1, BRIDGE, 0.08, 0.1, 3); solid(0.1, 1.3, 3, x, TOP + 0.6, BRIDGE) }
    for (const x of [a.x, b.x]) {
        for (const s of [-1, 1]) for (const z of [-1.3, 1.3]) { put(steel, x + s * 1.05, (TOP + DECK) / 2 - 0.1, BRIDGE + z, 0.22, TOP - DECK - 0.2, 0.22); solid(0.24, TOP - DECK - 0.3, 0.24, x + s * 1.05, (TOP + DECK) / 2 - 0.15, BRIDGE + z) }
        const rise = TOP - DECK, steps = 30, slope = Math.hypot(rise, run), tilt = -Math.atan2(rise, run), zm = BRIDGE - 1.5 - run / 2; for (let i = 0; i < steps; i++) put(0xa8a59c, x, TOP - rise * (i + 0.5) / steps - 0.07, BRIDGE - 1.5 - run * (i + 0.5) / steps, wide, 0.13, run / steps + 0.04)
        solid(wide, 0.2, slope + 0.1, x, DECK + rise / 2 - 0.08, zm, tilt); for (const s of [-1, 1]) { put(steel, x + s * wide / 2, DECK + rise / 2 - 0.15, zm, 0.09, 0.34, slope, tilt); put(steel, x + s * wide / 2, DECK + rise / 2 + 1, zm, 0.08, 0.09, slope, tilt); solid(0.1, 1.2, slope, x + s * wide / 2, DECK + rise / 2 + 0.5, zm, tilt); for (let i = 0; i <= 10; i++) put(steel, x + s * wide / 2, TOP - rise * i / 10 + 0.45, BRIDGE - 1.5 - run * i / 10, 0.06, 1.1, 0.06) }
    }
    const o = new THREE.Mesh(join(P), painted); o.castShadow = o.receiveShadow = true; scene.add(o)
}
