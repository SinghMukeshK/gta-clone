import * as THREE from 'three'
import { RAPIER, GROUP, clamp } from './physics.ts'
import type { CityData } from './city.ts'
import { painted } from './mesh.ts'
import { paint } from './props.ts'
import { Kit, outline, poster, within, type Spot } from './kit.ts'
import { SEA, type Waters } from './boat.ts'

/** The boat club at Marine Drive: a jetty through the sea wall, a ramp, and a floating deck where the boats lie. In metres: x to the east, z to the south, 0 at the wall. */
export const CLUB = 'Marine Drive Boat Club', SPOT: Spot = { x: -519, z: -190, yaw: 0 }
const KERB = 0.14, WIDE = 1.7, HEAD = -10.5, NEAR = -17.5, FAR = -23.5, LONG = 18, DECK = -1.42 // half the width of the jetty; where the ramp begins; the floating deck from here to there, half its length, its height
/** The boats: what, in which colour, and where along the deck. */
export const BOATS: { kind: 'pedalo' | 'motorboat'; colour: number; z: number }[] = [{ kind: 'pedalo', colour: 0xffc21a, z: -15.8 }, { kind: 'pedalo', colour: 0xff5fa2, z: -12.6 }, { kind: 'pedalo', colour: 0x22b8c9, z: -9.4 }, { kind: 'pedalo', colour: 0xf4463a, z: -6.2 }, { kind: 'motorboat', colour: 0xff6a13, z: 4 }, { kind: 'motorboat', colour: 0x2456e6, z: 7.8 }, { kind: 'motorboat', colour: 0x35b234, z: 11.6 }, { kind: 'motorboat', colour: 0xc22fb0, z: 15.4 }]

/** The pieces of a stretch of the sea wall that stay when the jetty goes through it. */
export function cutJetty([a, b]: [THREE.Vector2, THREE.Vector2]): [THREE.Vector2, THREE.Vector2][] {
    const z0 = SPOT.z - WIDE, z1 = SPOT.z + WIDE, down = a.y < b.y, lo = Math.min(a.y, b.y), hi = Math.max(a.y, b.y); if (Math.abs((a.x + b.x) / 2 - SPOT.x) > 60 || hi <= z0 || lo >= z1) return [[a, b]]
    const at = (z: number) => a.clone().lerp(b, (z - a.y) / (b.y - a.y)), out: [THREE.Vector2, THREE.Vector2][] = []; if (lo < z0) out.push(down ? [a, at(z0)] : [at(z0), b]); if (hi > z1) out.push(down ? [at(z1), b] : [a, at(z1)]); return out
}
/** The way to the jetty is free, and it is on the map. Doing it twice changes nothing. */
export function clearJetty(data: CityData) {
    if (data.places.some((p) => p.name === CLUB)) return; for (const t of data.tiles) t.things = t.things.filter(([x, z]) => { const p = within(SPOT, { x: x / 10, z: z / 10 }); return !(p.x > -3 && p.x < 9 && Math.abs(p.z) < 3.5) })
    data.isle?.land.push(outline(SPOT, [[FAR, -LONG], [NEAR, -LONG], [NEAR, -WIDE], [1, -WIDE], [1, WIDE], [NEAR, WIDE], [NEAR, LONG], [FAR, LONG]])); const [x, z] = outline(SPOT, [[5, 0]]); data.places.push({ name: CLUB, x, z })
}

export function buildJetty(scene: THREE.Object3D, world: RAPIER.World, west: (z: number) => number) {
    const kit = new Kit(scene, world, SPOT, KERB, ['wood', 'lamps']), planks = [0xb98a58, 0xa97b4b, 0xc19766, 0xb08352], pole = 0x6b4a2c, gay = [0xffc21a, 0xff5fa2, 0x22b8c9, 0xf4463a, 0x35b234, 0x2456e6], white = 0xf7f4ea, slope = Math.atan2(-DECK, HEAD - NEAR), run = Math.hypot(DECK, HEAD - NEAR)
    // what one walks on
    kit.solid((HEAD + 1) / 2, -0.15, 0, 1 - HEAD, 0.3, WIDE * 2); kit.solid((NEAR + FAR) / 2, DECK - 0.5, 0, NEAR - FAR, 1, LONG * 2)
    { const m = [(HEAD + NEAR) / 2 + Math.sin(slope) * 0.1, DECK / 2 - Math.cos(slope) * 0.1]; world.createCollider(RAPIER.ColliderDesc.cuboid(run / 2 + 0.05, 0.1, WIDE).setTranslation(m[0], m[1], 0).setRotation({ x: 0, y: 0, z: Math.sin(slope / 2), w: Math.cos(slope / 2) }).setFriction(0.9).setCollisionGroups(GROUP.world), kit.body) }
    for (let i = 0, x = 0.8; x > HEAD; x -= 0.4, i++) kit.box('wood', planks[i % 4], x, -0.05, 0, 0.37, 0.1, WIDE * 2); for (let i = 0, d = 0.2; d < run; d += 0.4, i++) kit.list.wood.push({ geo: new THREE.BoxGeometry(0.37, 0.1, WIDE * 2), color: planks[i % 4], at: [HEAD - Math.cos(slope) * d, -0.05 - Math.sin(slope) * d, 0], turn: [0, 0, slope] })
    for (let i = 0, z = -LONG + 0.2; z < LONG; z += 0.4, i++) kit.box('wood', planks[i % 4], (NEAR + FAR) / 2, DECK - 0.05, z, NEAR - FAR, 0.1, 0.37); for (let z = -LONG + 2; z < LONG; z += 4) for (const x of [FAR + 1, NEAR - 1]) kit.box('wood', 0x2a6fa8, x, DECK - 0.45, z, 1.3, 0.7, 2.6); kit.box('wood', pole, (NEAR + FAR) / 2, DECK - 0.17, 0, NEAR - FAR + 0.1, 0.14, LONG * 2 + 0.1)
    for (let x = -1; x > HEAD; x -= 3) for (const s of [-1, 1]) kit.tube('wood', pole, x, -1.3, s * (WIDE - 0.15), 0.13, 2.4)
    // railings with ropes; above them a wall that only feet notice
    const shut = (x0: number, z0: number, x1: number, z1: number, y: number) => { world.createCollider(RAPIER.ColliderDesc.cuboid(Math.max(0.08, (x1 - x0) / 2), 1.5, Math.max(0.08, (z1 - z0) / 2)).setTranslation((x0 + x1) / 2, y + 1.5, (z0 + z1) / 2).setCollisionGroups(GROUP.prop), kit.body) }
    let n = 0; const rail = (x0: number, z0: number, x1: number, z1: number, y0: number, y1 = y0) => { const long = Math.hypot(x1 - x0, z1 - z0), k = Math.max(1, Math.round(long / 2)), along = Math.atan2(-(z1 - z0), x1 - x0), tip = Math.atan2(y1 - y0, long); for (let i = 0; i <= k; i++) { const t = i / k; kit.tube('wood', gay[n++ % 6], x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + 0.5, z0 + (z1 - z0) * t, 0.055, 1); kit.orb('wood', white, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + 1.03, z0 + (z1 - z0) * t, 0.08) } for (const h of [0.5, 0.88]) kit.list.wood.push({ geo: new THREE.CylinderGeometry(0.022, 0.022, long / Math.cos(tip), 6).rotateZ(-Math.PI / 2).rotateZ(tip).rotateY(along), color: white, at: [(x0 + x1) / 2, (y0 + y1) / 2 + h, (z0 + z1) / 2] }) }
    for (const s of [-1, 1]) { const z = s * (WIDE - 0.1); rail(-0.9, z, HEAD, z, 0); rail(HEAD, z, NEAR, z, 0, DECK); shut(NEAR, z - 0.05, 0.4, z + 0.05, DECK); shut(HEAD, z - 0.05, 0.4, z + 0.05, 0); rail(FAR + 0.1, s * (LONG - 0.1), NEAR - 0.1, s * (LONG - 0.1), DECK); shut(FAR, s * LONG - 0.1, NEAR, s * LONG + 0.1, DECK); const [a, b] = s < 0 ? [-LONG + 0.1, -WIDE] : [WIDE, LONG - 0.1]; rail(NEAR - 0.1, a, NEAR - 0.1, b, DECK); shut(NEAR - 0.15, a, NEAR, b, DECK) }
    shut(FAR - 0.05, -LONG, FAR + 0.05, LONG, DECK); for (const { z, colour } of BOATS) for (const s of [-1, 1]) { const o = z + s * 1.35; kit.tube('wood', pole, FAR + 0.14, DECK + 0.18, o, 0.09, 0.36); kit.tube('wood', colour, FAR + 0.14, DECK + 0.38, o, 0.12, 0.06) }
    // the arch over the way in, flags along the jetty and the deck
    for (const s of [-1, 1]) { kit.tube('wood', 0x2456e6, -0.3, 1.75, s * (WIDE + 0.15), 0.12, 3.5); kit.round(-0.3, 1.75, s * (WIDE + 0.15), 0.14, 3.5); kit.orb('wood', 0xffc21a, -0.3, 3.62, s * (WIDE + 0.15), 0.2) } kit.box('wood', 0xf7f4ea, -0.3, 3, 0, 0.1, 0.95, WIDE * 2 + 0.9); kit.box('wood', 0xf4463a, -0.3, 3.5, 0, 0.14, 0.08, WIDE * 2 + 0.9); kit.box('wood', 0xf4463a, -0.3, 2.5, 0, 0.14, 0.08, WIDE * 2 + 0.9)
    const flags = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, k: number) => { const pt = (t: number): [number, number, number] => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 0.35, z0 + (z1 - z0) * t], turn = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i < k; i++) { const p = pt((i + 0.5) / k); kit.list.wood.push({ geo: new THREE.ConeGeometry(0.13, 0.3, 3).scale(1, 1, 0.12), color: gay[i % 6], at: [p[0], p[1] - 0.15, p[2]], turn: [Math.PI, turn, 0] }); const q = pt(i / k), r = pt((i + 1) / k), a = new THREE.Vector3(...q), w = new THREE.Vector3(...r).sub(a), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), w.clone().normalize())), m = a.addScaledVector(w, 0.5); kit.list.wood.push({ geo: new THREE.CylinderGeometry(0.008, 0.008, w.length(), 4), color: white, at: [m.x, m.y, m.z], turn: [e.x, e.y, e.z] }) } }
    const mast = (x: number, z: number, y: number) => { kit.tube('wood', white, x, y + 1.6, z, 0.05, 3.2); kit.orb('lamps', 0xffffff, x, y + 3.28, z, 0.15); kit.round(x, y + 1.6, z, 0.07, 3.2, true) }
    for (const s of [-1, 1]) { mast(HEAD, s * (WIDE - 0.1), 0); flags(-0.3, 3.45, s * (WIDE + 0.1), HEAD, 3.1, s * (WIDE - 0.1), 16); for (const z of [6, 12, 17.8]) mast(NEAR - 0.1, s * z, DECK); flags(HEAD, 3.1, s * (WIDE - 0.1), NEAR - 0.1, DECK + 3.1, s * 6, 14); flags(NEAR - 0.1, DECK + 3.1, s * 6, NEAR - 0.1, DECK + 3.1, s * 12, 11); flags(NEAR - 0.1, DECK + 3.1, s * 12, NEAR - 0.1, DECK + 3.1, s * 17.8, 11) }
    // on the deck: two benches under umbrellas, a stand with life jackets, life rings
    for (const [z, c] of [[-13, 0xff5fa2], [13, 0x2456e6]] as const) { const x = NEAR - 1.1; kit.tube('wood', white, x, DECK + 1.25, z, 0.045, 2.5); for (let i = 0; i < 8; i++) kit.list.wood.push({ geo: new THREE.ConeGeometry(1.5, 0.55, 2, 1, true, i * Math.PI / 4, Math.PI / 4), color: i % 2 ? white : c, at: [x, DECK + 2.45, z] }, { geo: new THREE.CircleGeometry(1.5, 2, i * Math.PI / 4, Math.PI / 4).rotateX(Math.PI / 2), color: i % 2 ? white : c, at: [x, DECK + 2.18, z] }); for (const s of [-1, 1]) { kit.block('wood', c, x, DECK + 0.42, z + s * 1.05, 0.5, 0.08, 1.5); for (const o of [-0.55, 0.55]) kit.box('wood', white, x, DECK + 0.2, z + s * 1.05 + o, 0.4, 0.4, 0.08) } }
    for (const s of [-1, 1]) { const x = NEAR - 0.45, z = s * 4.2; kit.box('wood', pole, x, DECK + 1.5, z, 0.08, 0.08, 2.2); for (const o of [-1, 1]) kit.tube('wood', pole, x, DECK + 0.75, z + o, 0.05, 1.5); for (let i = 0; i < 5; i++) { kit.box('wood', gay[(i + 2) % 6], x, DECK + 1.1, z + (i - 2) * 0.4, 0.14, 0.62, 0.32); kit.box('wood', white, x - 0.075, DECK + 1.08, z + (i - 2) * 0.4, 0.01, 0.07, 0.32) } kit.solid(x, DECK + 0.75, z, 0.2, 1.5, 2.1)
        for (let i = 0; i < 8; i++) kit.list.wood.push({ geo: new THREE.TorusGeometry(0.3, 0.075, 8, 4, Math.PI / 4).rotateZ(i * Math.PI / 4).rotateY(Math.PI / 2), color: i % 2 ? white : 0xf4463a, at: [HEAD + 2.2, 0.75, s * (WIDE - 0.24)] }) }
    const words = paint(1024, 512, (c) => { c.fillStyle = '#f7f4ea'; c.fillRect(0, 0, 1024, 512); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#1d4fd0'; c.font = '800 150px "Barlow Condensed", system-ui'; c.fillText('BOAT CLUB', 512, 100, 960); c.fillStyle = '#e0392d'; c.font = '700 74px "Barlow Condensed", system-ui'; c.fillText('PEDAL BOATS  ·  MOTOR BOATS', 512, 205, 960) })
    const sign = new THREE.MeshStandardMaterial({ map: words, color: words ? 0xffffff : 0xf7f4ea, roughness: 0.6, emissive: words ? 0xffffff : 0, emissiveMap: words, emissiveIntensity: 0 }), lamps = new THREE.MeshStandardMaterial({ color: 0xfff6dd, emissive: 0xffe0a0, emissiveIntensity: 0.1 })
    for (const back of [false, true]) kit.root.add(new THREE.Mesh(poster(0, 0, 0.06, 3.9, 0.9, [0, 0, 1, 0.5]).rotateY(back ? -Math.PI / 2 : Math.PI / 2).translate(-0.3, 3, 0), sign)); kit.mesh('wood', painted); kit.mesh('lamps', lamps, false)
    const waters: Waters = { east: (z) => west(z) - 15, x0: -1010, z0: -880, z1: 410 }
    return {
        waters, fleet: BOATS.map(({ kind, colour, z }) => { const q = kit.at(FAR - (kind === 'pedalo' ? 1.95 : 3.1), 0, z); return { kind, colour, at: q.setY(SEA), yaw: -Math.PI / 2 } }),
        /** Somebody stands on it. */ inside: (p: { x: number; z: number }) => { const q = within(SPOT, p); return q.x < 1 && q.x > FAR - 0.5 && Math.abs(q.z) < (q.x < NEAR ? LONG + 0.5 : WIDE + 0.3) },
        /** Where one steps out of a boat that lies here; null when it is too far from the deck. */ ashore(p: { x: number; z: number }, half: number) { const q = within(SPOT, p), z = clamp(q.z, -LONG + 0.7, LONG - 0.7), x = FAR + 0.75; return Math.hypot(q.x - FAR, q.z - clamp(q.z, -LONG, LONG)) < half + 3.5 ? kit.at(x, DECK + 0.05, z) : null },
        night(k: number) { lamps.emissiveIntensity = 0.1 + k * 3; sign.emissiveIntensity = k * 0.8 },
    }
}
