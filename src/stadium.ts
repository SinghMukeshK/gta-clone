import * as THREE from 'three'
import type { RAPIER } from './physics.ts'
import type { CityData } from './city.ts'
import { join, painted, type Piece } from './mesh.ts'
import { paint } from './props.ts'
import { Kit, outline, place, poster, within, type Spot } from './kit.ts'

/** Wankhede Stadium where it really stands: two tiers around an oval field, roofs, floodlights, a crowd, and a match that goes on. Seen from above x is east and z is south. In metres. */
export const STADIUM = 'Wankhede Stadium', SPOT: Spot = { x: -318, z: -492, yaw: 0 }
const KERB = 0.14, AX = 49, AZ = 59, N = 80, TAU = Math.PI * 2, GATES = [24, 40, 56], OUT = 28.2, EAVE = 4.3 // half the field; pieces around; the pieces with a way through; how deep the stands are; under the upper tier
type V3 = [number, number, number]
/** s: metres behind the edge of the field; i: how many pieces around, from the east over the south. */
const ring = (i: number, s: number, y = 0): V3 => { const a = (i - 0.5) / N * TAU; return [(AX + s) * Math.cos(a), y, (AZ + s) * Math.sin(a)] }
/** How far out somebody is: below 0 on the field, above OUT outside. */
const depth = (x: number, z: number) => { const a = Math.atan2(z / (AZ + 14), x / (AX + 14)); return Math.hypot(x, z) - Math.hypot(AX * Math.cos(a), AZ * Math.sin(a)) }
export const inStadium = (p: { x: number; z: number }) => { const q = within(SPOT, p); return (q.x / (AX + OUT)) ** 2 + (q.z / (AZ + OUT)) ** 2 < 1 }
export const stadiumAt = (x: number, y: number, z: number) => { const p = place(SPOT, x, z); return new THREE.Vector3(p.x, KERB + y, p.z) }
/** The middle of a gate, s metres behind the edge of the field. */
export const gateAt = (n: number, s: number) => { const a = ring(GATES[n] + 0.5, s); return { x: a[0], z: a[2] } }

/** The plain block that stood here goes, and so do trees in the way. Doing it twice changes nothing. */
export function clearStadium(data: CityData) {
    if (data.stadium) return
    for (const t of data.tiles) { t.homes = t.homes.filter(({ p }) => { let x = 0, z = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1] } const q = within(SPOT, { x: x / p.length / 5, z: z / p.length / 5 }); return Math.hypot(q.x, q.z) > 45 }); t.things = t.things.filter(([x, z]) => { const q = within(SPOT, { x: x / 10, z: z / 10 }); return (q.x / (AX + OUT + 3)) ** 2 + (q.z / (AZ + OUT + 3)) ** 2 > 1 }) }
    const oval = (s: number) => outline(SPOT, Array.from({ length: 40 }, (_, i) => { const p = ring(i * 2, s); return [p[0], p[2]] })); data.stadium = { stands: oval(OUT), field: oval(0) }
    const g = gateAt(0, OUT + 4), at = data.places.find((p) => p.name === STADIUM); if (at) { const p = place(SPOT, g.x, g.z); at.x = Math.round(p.x * 10); at.z = Math.round(p.z * 10) }
}

/** Flat pieces by colour, as one shape for each. */
class Skin {
    private by = new Map<number, number[]>()
    quad(c: number, a: V3, b: V3, d: V3, e: V3) { let l = this.by.get(c); if (!l) this.by.set(c, l = []); l.push(...a, ...b, ...d, ...a, ...d, ...e) }
    /** Seen from both sides. */ both(c: number, a: V3, b: V3, d: V3, e: V3) { this.quad(c, a, b, d, e); this.quad(c, e, d, b, a) }
    pieces(): Piece[] { return [...this.by].map(([color, p]) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.computeVertexNormals(); return { geo, color } }) }
}
const UP = new THREE.Vector3(0, 1, 0)
/** Paint that shines in its own colours at night. open: what is right in front of the eye is left out, so that one can see from the stands. */
function own(open = false) { const m = painted.clone(); m.emissive.set(0xffffff); m.emissiveIntensity = 0; m.customProgramCacheKey = () => open ? 'own-open' : 'own'; m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb;'); if (open) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif (length(vViewPosition) < 4.6) discard;') }; return m }
/** A player in whites or colours, standing and looking along +z. legs: false when they are drawn on their own. */
function player(shirt: number, trousers: number, cap: number, legs = true): Piece[] {
    const out: Piece[] = [], p = (geo: THREE.BufferGeometry, color: number, at: V3, turn: V3 = [0, 0, 0]) => out.push({ geo, color, at, turn }); p(new THREE.CapsuleGeometry(0.19, 0.38, 4, 10).scale(1.1, 1, 0.75), shirt, [0, 1.18, 0]); p(new THREE.SphereGeometry(0.12, 10, 8).scale(0.92, 1.12, 1), 0x9a6a45, [0, 1.66, 0.01]); p(new THREE.SphereGeometry(0.135, 10, 6, 0, TAU, 0, 1.5), cap, [0, 1.68, 0]); p(new THREE.BoxGeometry(0.17, 0.02, 0.13), cap, [0, 1.69, 0.15])
    for (const s of [-1, 1]) { p(new THREE.CapsuleGeometry(0.055, 0.42, 3, 7), shirt, [s * 0.27, 1.13, 0.03], [0.1, 0, s * 0.16]); p(new THREE.SphereGeometry(0.055, 7, 5), 0x9a6a45, [s * 0.32, 0.87, 0.06]); if (legs) { p(new THREE.CapsuleGeometry(0.085, 0.62, 3, 8), trousers, [s * 0.11, 0.46, 0], [0, 0, s * 0.05]); p(new THREE.BoxGeometry(0.11, 0.08, 0.26), 0xf4f4f0, [s * 0.13, 0.04, 0.04]) } }
    return out
}

export function buildStadium(scene: THREE.Object3D, world: RAPIER.World) {
    const kit = new Kit(scene, world, SPOT, KERB, ['body', 'lamps', 'steel', 'seats', 'roof']), skin = new Skin(), chairs = new Skin(), cloths = new Skin(), grey = 0xbfc1c2, riser = 0x8f9396, cream = 0xece7da, blue = 0x1f4fa3, signs: THREE.BufferGeometry[] = []
    const beam = (k: 'body' | 'steel', color: number, a: V3, b: V3, r: number) => { const p = new THREE.Vector3(...a), v = new THREE.Vector3(...b).sub(p), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, v.clone().normalize())), m = p.addScaledVector(v, 0.5); kit.list[k].push({ geo: new THREE.CylinderGeometry(r, r, v.length(), 6), color, at: [m.x, m.y, m.z], turn: [e.x, e.y, e.z] }) }
    const block = (i: number, profile: [number, number][], j = i + 1) => kit.hull([i, j].flatMap((k) => profile.flatMap(([s, y]) => ring(k, s, y)))), mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

    // the stands: rows of steps with seats on them
    const LOWER = { rows: 14, s: 2, y: 0, run: 12 / 14, rise: 5.4 / 14 }, UPPER = { rows: 13, s: 16, y: 6.6, run: 11 / 13, rise: 6.8 / 13 }, seats: { at: V3; a: number }[] = [], tint = (i: number, up: boolean) => { const k = Math.floor(i / 5) % 4; return up ? [blue, 0x2f6fc4, blue, 0xe87722][k] : [0x2f6fc4, blue, 0xe87722, blue][k] }
    for (let i = 0; i < N; i++) {
        const gate = GATES.includes(i), aisle = i % 10 === 5
        for (const [t, up] of [[LOWER, false], [UPPER, true]] as const) { if (gate && !up) continue
            for (let r = 0; r < t.rows; r++) {
                const s0 = t.s + r * t.run, s1 = s0 + t.run, y = t.y + (r + 0.5) * t.rise, low = r ? y - t.rise : t.y; skin.quad(riser, ring(i, s0, low), ring(i, s0, y), ring(i + 1, s0, y), ring(i + 1, s0, low)); skin.quad(grey, ring(i, s0, y), ring(i, s1, y), ring(i + 1, s1, y), ring(i + 1, s0, y))
                const from = aisle ? 0.34 : 0.02, at = (k: number, s: number, h: number) => mix(ring(i, s, y + h), ring(i + 1, s, y + h), k), c = tint(i, up), b = s1 - 0.1; chairs.quad(c, at(from, b - 0.42, 0.3), at(from, b, 0.3), at(0.98, b, 0.3), at(0.98, b - 0.42, 0.3)); chairs.both(c, at(from, b, 0.28), at(from, b + 0.05, 0.72), at(0.98, b + 0.05, 0.72), at(0.98, b, 0.28))
                for (let k = 0; k < 6; k++) { const u = from + (k + 0.5) * (0.98 - from) / 6; if (Math.random() < (up ? 0.5 : 0.68)) { const p = at(u, b - 0.2, 0.3), a = (i - 0.5 + u) / N * TAU; seats.push({ at: p, a: Math.atan2(-Math.cos(a), -Math.sin(a)) }) } }
            } }
        // the way around between the tiers, the wall behind it, and steps up at every aisle
        skin.quad(grey, ring(i, 14, 5.4), ring(i, 16, 5.4), ring(i + 1, 16, 5.4), ring(i + 1, 14, 5.4)); if (aisle) { for (let k = 0; k < 4; k++) { const s = 14.2 + k * 0.45, y = 5.4 + (k + 1) * 0.3; skin.quad(0xe2c23a, ring(i, s, y - 0.3), ring(i, s, y), ring(i + 1, s, y), ring(i + 1, s, y - 0.3)); skin.quad(grey, ring(i, s, y), ring(i, s + 0.45, y), ring(i + 1, s + 0.45, y), ring(i + 1, s, y)) } block(i, [[14.1, 5.4], [16.05, 6.65], [16.05, 5.3]]) } else skin.quad(cream, ring(i, 16, 5.4), ring(i, 16, 6.9), ring(i + 1, 16, 6.9), ring(i + 1, 16, 5.4))
        skin.quad(grey, ring(i, 27, 13.4), ring(i, OUT, 13.4), ring(i + 1, OUT, 13.4), ring(i + 1, 27, 13.4)); skin.quad(cream, ring(i, OUT, 13.4), ring(i, OUT, 14.9), ring(i + 1, OUT, 14.9), ring(i + 1, OUT, 13.4)); block(i, [[OUT, 12], [OUT, 17.5], [OUT + 0.3, 17.5], [OUT + 0.3, 12]])
        if (gate) {
            block(i, [[14, EAVE], [14, 5.4], [16.1, 5.4], [16.1, EAVE]]); block(i, [[16, EAVE], [16, 6.6], [27, 13.4], [OUT, 13.4], [OUT, EAVE]]); skin.quad(0x8c8f90, ring(i, 14, EAVE), ring(i + 1, 14, EAVE), ring(i + 1, OUT, EAVE), ring(i, OUT, EAVE)); skin.quad(blue, ring(i, 14, EAVE), ring(i, 14, 5.4), ring(i + 1, 14, 5.4), ring(i + 1, 14, EAVE))
            for (const k of [i, i + 1]) { skin.both(cream, ring(k, 14, 0), ring(k, OUT, 0), ring(k, OUT, EAVE), ring(k, 14, EAVE)); for (let r = 0; r < LOWER.rows; r++) { const s = LOWER.s + r * LOWER.run, y = (r + 0.5) * LOWER.rise; skin.both(cream, ring(k, s, 0), ring(k, s + LOWER.run, 0), ring(k, s + LOWER.run, y + 0.5), ring(k, s, y + 0.5)) } }
            skin.quad(0xd8cfba, ring(i, -0.4, 0.03), ring(i, OUT + 7, 0.03), ring(i + 1, OUT + 7, 0.03), ring(i + 1, -0.4, 0.03)); for (const u of [0.18, 0.5, 0.82]) { const p = mix(ring(i, OUT + 1, 0), ring(i + 1, OUT + 1, 0), u); kit.tube('body', 0xe87722, p[0], 0.5, p[2], 0.12, 1); kit.round(p[0], 0.5, p[2], 0.14, 1) } // no cars
        } else { block(i, [[2, -0.1], [14, 5.4], [16.1, 5.4], [16.1, -0.1]]); block(i, [[16, 0], [16, 6.6], [27, 13.4], [OUT, 13.4], [OUT, 0]]); skin.quad(0xcfd2d4, ring(i, 0.5, 0.02), ring(i, 2, 0.02), ring(i + 1, 2, 0.02), ring(i + 1, 0.5, 0.02)) }

        // from outside: concrete ribs, three floors of openings, a blue band
        const wall = (c: number, y0: number, y1: number, s: number, a = 0, b = 1) => { const p = (k: number, y: number) => mix(ring(i, s, y), ring(i + 1, s, y), k); skin.quad(c, p(a, y0), p(a, y1), p(b, y1), p(b, y0)) }; wall(cream, gate ? EAVE : 0, 13.3, OUT + 0.3); wall(blue, 13.3, 15, OUT + 0.34); wall(0xe87722, 12.9, 13.3, OUT + 0.36); for (const [y0, y1] of gate ? [[6.4, 9], [10.2, 12.2]] : [[1, 4], [6.4, 9], [10.2, 12.2]]) wall(0x2f3d4a, y0, y1, OUT + 0.38, 0.14, 0.86); wall(0xd5cfbf, 5.2, 5.7, OUT + 0.55)
        { const p = ring(i, OUT + 0.55), a = (i - 0.5) / N * TAU; kit.list.body.push({ geo: new THREE.BoxGeometry(0.9, 15.4, 0.55).rotateY(-a), color: 0xdad4c4, at: [p[0], 7.7, p[2]] }); beam('steel', 0xf4f5f5, ring(i, 27.4, 13.4), ring(i, 27.4, 18.2), 0.13) }
        // the field's edge: coloured boards, open at the gates
        if (!gate) { const c = [0xf4f4ee, 0xe87722, blue, 0x2a9a57][i % 4]; skin.both(c, ring(i, 0.35, 0.05), ring(i, 0.5, 0.85), ring(i + 1, 0.5, 0.85), ring(i + 1, 0.35, 0.05)); block(i, [[0.3, 0], [0.3, 0.85], [0.55, 0.85], [0.55, 0]]) }
        // the roof: white cloth on steel, open above the large screen
        if (i > 3 && i < N - 3) { const y = (s: number, k: number) => 20.4 - (s - 11) * 0.13 + (k % 2 ? 0.75 : 0), q = (s: number, k: number) => ring(k, s, y(s, k)); cloths.both(i % 2 ? 0xf7f8f8 : 0xe9eef2, q(11, i), q(29.5, i), q(29.5, i + 1), q(11, i + 1)); kit.hull([i, i + 1].flatMap((k) => [11, 29.5].flatMap((s) => { const a = q(s, k); return [...a, a[0], a[1] - 0.2, a[2]] }))); beam('steel', 0xd3d8dc, ring(i, 11, y(11, i) - 0.12), ring(i, 29.5, y(29.5, i) - 0.12), 0.12); beam('steel', 0xd3d8dc, ring(i, 27.4, 18.2), ring(i, 19, 19.2 + (i % 2 ? 0.75 : 0)), 0.08); if (i % 2) { beam('steel', 0xf4f5f5, ring(i, 28.6, 18), ring(i, 29.5, 25.5), 0.17); beam('steel', 0xb9c0c6, ring(i, 29.5, 25.4), ring(i, 13, 21), 0.045); beam('steel', 0xb9c0c6, ring(i, 29.5, 25.4), ring(i, OUT + 0.6, 15), 0.045) } }
    }
    // white screens behind the bowler's arm
    for (const s of [-1, 1]) { kit.box('body', 0xfafaf7, 0, 3.6, s * (AZ + 2.4), 11, 5.6, 0.25); for (const x of [-5, 5]) kit.box('body', 0x8f9396, x, 1.6, s * (AZ + 2.6), 0.2, 3.2, 0.2); kit.solid(0, 3.6, s * (AZ + 2.4), 11, 5.6, 0.3) }
    // floodlights: four masts outside
    for (const a of [0.7, Math.PI - 0.7, Math.PI + 0.7, -0.7]) {
        const x = (AX + OUT + 5) * Math.cos(a), z = (AZ + OUT + 5) * Math.sin(a), face = Math.atan2(-x, -z), cos = Math.cos(face), sin = Math.sin(face), H = 43; for (const [o, p] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) beam('steel', 0xe3e6e8, [x + o * 1.3, 0, z + p * 1.3], [x + o * 0.55, H, z + p * 0.55], 0.15); for (let y = 2; y < H; y += 4) { const w = 1.3 - y / H * 0.75; for (const [o, p, u, v] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) { beam('steel', 0xd3d8dc, [x + o * w, y, z + p * w], [x + u * w, Math.min(H, y + 4), z + v * w], 0.07); beam('steel', 0xd3d8dc, [x + o * w, y, z + p * w], [x + u * w, y, z + v * w], 0.06) } }
        kit.round(x, H / 2, z, 1.3, H); const on = (u: number, v: number, w: number): V3 => [x + u * cos + w * sin, H + 2.6 + v - w * 0.35, z - u * sin + w * cos]; kit.list.body.push({ geo: new THREE.BoxGeometry(8.6, 6.2, 0.35).rotateX(0.35).rotateY(face), color: 0x59636c, at: on(0, 0, 0.5) }); for (let i = 0; i < 7; i++) for (let k = 0; k < 5; k++) { const v = (k - 2) * 1.14; kit.list.lamps.push({ geo: new THREE.CylinderGeometry(0.46, 0.46, 0.14, 10).rotateX(Math.PI / 2 + 0.35).rotateY(face), color: 0xffffff, at: on((i - 3) * 1.18, v * 0.94, 0.78 + v * 0.34 * -1) }) }
    }
    // names over the gates and on the western front
    for (const [n, i] of GATES.entries()) { const p = ring(i + 0.5, OUT + 1), a = i / N * TAU, t = Math.atan2(Math.cos(a) / (AX + OUT), Math.sin(a) / (AZ + OUT)); kit.list.body.push({ geo: new THREE.BoxGeometry(9, 1.7, 0.3).rotateY(t), color: 0x14284f, at: [p[0], 5.6, p[2]] }); signs.push(poster(0, 0, 0.2, 8.8, 1.5, [0, 0.25 + n * 0.125, 1, 0.375 + n * 0.125]).rotateY(t).translate(p[0], 5.6, p[2])); const o = ring(i + 0.5, OUT + 1.5); kit.list.body.push({ geo: new THREE.BoxGeometry(25, 2.9, 0.3).rotateY(t), color: 0x14284f, at: [o[0], 17, o[2]] }); signs.push(poster(0, 0, 0.2, 24.6, 2.7, [0, 0, 1, 0.25]).rotateY(t).translate(o[0], 17, o[2])) }

    // the field: grass mown in stripes, the boundary, the pitch with its creases and stumps
    const grass = paint(1024, 1024, (c) => { for (let i = 0; i < 22; i++) { c.fillStyle = i % 2 ? '#5f9a35' : '#6fad40'; c.fillRect(0, i * 1024 / 22, 1024, 1024 / 22 + 1) } c.globalAlpha = 0.1; c.fillStyle = '#9ed060'; for (let i = 0; i < 22; i += 2) c.fillRect(i * 1024 / 22, 0, 1024 / 22, 1024); c.globalAlpha = 1; c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.setLineDash([12, 12]); c.beginPath(); c.ellipse(512, 512, 512 * 27 / AX, 512 * 33 / AZ, 0, 0, 7); c.stroke(); c.setLineDash([]); c.lineWidth = 7; c.beginPath(); c.ellipse(512, 512, 512 * (AX - 3) / AX, 512 * (AZ - 3) / AZ, 0, 0, 7); c.stroke(); c.fillStyle = '#c7a873'; c.fillRect(512 - 512 * 1.7 / AX, 512 - 512 * 11.5 / AZ, 1024 * 1.7 / AX, 1024 * 11.5 / AZ) }, [1, 1])
    const turf = new THREE.MeshStandardMaterial({ map: grass, color: grass ? 0xffffff : 0x67a33b, roughness: 1, emissive: grass ? 0xffffff : 0x223311, emissiveMap: grass, emissiveIntensity: 0 }), lawn = new THREE.Mesh(new THREE.CircleGeometry(1, 80).rotateX(-Math.PI / 2).scale(AX + 0.5, 1, AZ + 0.5).translate(0, 0.035, 0), turf); lawn.receiveShadow = true; kit.root.add(lawn)
    for (const s of [-1, 1]) { for (const [z, w] of [[10, 2.64], [8.8, 3.3]]) kit.box('body', 0xffffff, 0, 0.05, s * z, w, 0.01, 0.06); for (const x of [-1.32, 1.32]) kit.box('body', 0xffffff, x, 0.05, s * 9.9, 0.06, 0.01, 2.3); for (const x of [-0.11, 0, 0.11]) kit.tube('body', 0xf2d98a, x, 0.4, s * 10, 0.022, 0.72); kit.box('body', 0xf2d98a, 0, 0.775, s * 10, 0.25, 0.025, 0.03) }

    // the large screen in the east
    const SCREEN = { x: AX + 20.5, y: 16.4, w: 20, h: 8.4 }; kit.block('body', 0x1c2127, SCREEN.x + 0.3, SCREEN.y, 0, 0.5, SCREEN.h + 0.7, SCREEN.w + 0.7); for (const z of [-7, 7]) { beam('steel', 0x59636c, [SCREEN.x + 0.6, 8.5, z], [SCREEN.x + 0.6, SCREEN.y, z], 0.3); beam('steel', 0x59636c, [SCREEN.x + 5, 12.6, z], [SCREEN.x + 0.6, SCREEN.y + 2, z], 0.16) }
    let board: CanvasRenderingContext2D | null = null; const shown = paint(1024, 430, (c) => { board = c }, [1, 1]), screen = new THREE.MeshBasicMaterial({ map: shown, color: shown ? 0xffffff : 0x10203a }); kit.root.add(new THREE.Mesh(poster(0, 0, 0, SCREEN.w, SCREEN.h, [0, 0, 1, 1]).rotateY(-Math.PI / 2).translate(SCREEN.x, SCREEN.y, 0), screen))
    const score = { runs: 84, out: 2, balls: 57, last: ['1', '4', '0', '2', '6', '1'], note: 'MUMBAI MASTERS v DELHI DARINGS' }
    const show = () => { if (!board || !shown) return; const c = board; c.fillStyle = '#0d1b38'; c.fillRect(0, 0, 1024, 430); c.fillStyle = '#e87722'; c.fillRect(0, 0, 1024, 74); c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = '#ffffff'; const f = (t: string, x: number, y: number, px: number, k = '#ffffff', wide = 960) => { c.font = `800 ${px}px "Barlow Condensed", system-ui`; c.fillStyle = k; c.fillText(t, x, y, wide) }; f('MUMBAI MASTERS  v  DELHI DARINGS', 512, 40, 56); f(`${score.runs}/${score.out}`, 300, 180, 190, '#ffd23f', 560); f(`OVERS ${Math.floor(score.balls / 6)}.${score.balls % 6}`, 760, 180, 92, '#ffffff', 460); f(score.note, 512, 300, 66, '#9fd0ff'); score.last.slice(-8).forEach((t, i) => { const x = 232 + i * 80; c.fillStyle = t === 'W' ? '#d3262e' : t === '4' ? '#1f8fd6' : t === '6' ? '#8a4bd0' : '#33456b'; c.beginPath(); c.arc(x, 378, 32, 0, 7); c.fill(); f(t, x, 381, 46) }); shown.needsUpdate = true }; show()

    // who plays: moving ones on their own, the umpires as part of the rest
    const people = own(); const make = (p: Piece[]) => { const o = new THREE.Mesh(join(p), people); o.castShadow = true; kit.root.add(o); return o }, A = 0x1b57c4, E = 0xd6352f
    const fielders = ([[-20, 14], [22, 10], [-26, -12], [25, -16], [-38, 26], [40, 20], [8, 46], [-34, -34], [30, -42], [4, -15.5]] as const).map(([x, z]) => { const o = make(player(E, E, 0x8c1b18)); o.position.set(x, 0.04, z); return { o, home: new THREE.Vector3(x, 0.04, z) } }), leg = (): Piece[] => [{ geo: new THREE.CapsuleGeometry(0.085, 0.62, 3, 8), color: E, at: [0, -0.38, 0] }, { geo: new THREE.BoxGeometry(0.11, 0.08, 0.26), color: 0xf4f4f0, at: [0, -0.8, 0.04] }]
    const bowler = make(player(E, E, 0x8c1b18, false)), legs = [-1, 1].map((s) => { const o = new THREE.Mesh(join(leg()), people); o.position.set(s * 0.11, 0.84, 0); bowler.add(o); return o }), arm = new THREE.Mesh(join([{ geo: new THREE.CapsuleGeometry(0.06, 0.5, 3, 7), color: E, at: [0, 0.3, 0] }, { geo: new THREE.SphereGeometry(0.06, 7, 5), color: 0x9a6a45, at: [0, 0.63, 0] }]), people); arm.position.set(0.24, 1.42, 0); bowler.add(arm)
    const pads = (): Piece[] => [-1, 1].map((s) => ({ geo: new THREE.BoxGeometry(0.17, 0.62, 0.12), color: 0xf7f7f2, at: [s * 0.12, 0.38, 0.08] as V3 })), bats = [0, 1].map(() => make([...player(A, A, 0x10357e), ...pads()])), bat = new THREE.Mesh(join([{ geo: new THREE.BoxGeometry(0.11, 0.56, 0.05), color: 0xe7c98d, at: [0, -0.62, 0] }, { geo: new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6), color: 0x22262b, at: [0, -0.18, 0] }]), people); bat.position.set(0.28, 1.02, 0.18); bats[0].add(bat)
    for (const [x, z, t] of [[0.2, 13.5, Math.PI], [-16, -9, Math.PI / 2]] as const) { const o = make(player(0xf7f5ee, 0x22262b, 0xf7f5ee)); o.position.set(x, 0.04, z); o.rotation.y = t }
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.25 })); kit.root.add(ball)

    // the crowd, in six parts so that a cheer runs through it
    const fan: Piece[] = [{ geo: new THREE.BoxGeometry(0.4, 0.56, 0.24), color: 0xffffff, at: [0, 0.3, 0] }, { geo: new THREE.BoxGeometry(0.34, 0.14, 0.42), color: 0x55595f, at: [0, 0.08, 0.2] }], head: Piece[] = [{ geo: new THREE.BoxGeometry(0.19, 0.24, 0.2), color: 0x9a6a45, at: [0, 0.72, 0] }, { geo: new THREE.BoxGeometry(0.21, 0.1, 0.22), color: 0x17120f, at: [0, 0.84, -0.01] }], cloth = [A, A, A, 0x3f7fe0, 0xf5f5f0, 0xffc21a, 0xe87722, E, 0x2fae5a].map((k) => new THREE.Color(k))
    const crowd = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), fans = own(true); kit.root.add(crowd); { const a = join(fan), b = join(head); for (let k = 0; k < 6; k++) { const mine = seats.filter((_, i) => i % 6 === k), part = new THREE.Group(); for (const g of [a, b]) { const o = new THREE.InstancedMesh(g, fans, mine.length); mine.forEach((s, i) => { o.setMatrixAt(i, m.compose(v.set(...s.at), q.setFromAxisAngle(UP, s.a), one)); if (g === a) o.setColorAt(i, cloth[Math.floor(Math.random() * cloth.length)]) }); part.add(o) } crowd.add(part) } }

    const words = paint(1024, 1024, (c) => { c.fillStyle = '#14284f'; c.fillRect(0, 0, 1024, 1024); c.textAlign = 'center'; c.textBaseline = 'middle'; const f = (t: string, y: number, px: number, k = '#ffffff') => { c.font = `800 ${px}px "Barlow Condensed", system-ui`; c.fillStyle = k; c.fillText(t, 512, y, 980) }; c.save(); c.scale(0.5, 1); c.font = '800 200px "Barlow Condensed", system-ui'; c.fillStyle = '#ffffff'; c.fillText('WANKHEDE STADIUM', 1024, 138, 1900); c.restore(); for (const [i, t] of ['GATE 1  ·  WELCOME', 'GATE 2  ·  MARINE DRIVE', 'GATE 3  ·  MARINE LINES'].entries()) f(t, 325 + i * 128, 92, '#ffd23f') })
    const sign = new THREE.MeshStandardMaterial({ map: words, color: words ? 0xffffff : 0x14284f, roughness: 0.6, emissive: words ? 0xffffff : 0, emissiveMap: words, emissiveIntensity: 0 }), lamps = new THREE.MeshStandardMaterial({ color: 0xfbfdff, emissive: 0xf2f6ff, emissiveIntensity: 0.15 }), body = own()
    kit.list.body.push(...skin.pieces()); kit.list.seats.push(...chairs.pieces()); kit.list.roof.push(...cloths.pieces()); const roof = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, emissive: 0xffffff, emissiveIntensity: 0.3 }), chair = own(true); kit.mesh('body', body); kit.mesh('seats', chair, false); kit.mesh('roof', roof); kit.mesh('steel', painted); kit.mesh('lamps', lamps, false); for (const g of signs) kit.root.add(new THREE.Mesh(g, sign))

    // The match, one ball after another
    type Shot = { runs: number; out: boolean; dir: number; far: number; time: number; high: number; who: number }
    const HIT = 3.72, NEXT = 11, RUN = [0.9, 32]; let t = 0, cheer = 0, shot: Shot, told = false, struck = false, swap = 0; const end = new THREE.Vector3(), land = new THREE.Vector3(), from = new THREE.Vector3(0, 0.8, -8.9)
    const plan = (): Shot => { const r = Math.random(), out = r > 0.94, runs = out ? 0 : r < 0.28 ? 0 : r < 0.56 ? 1 : r < 0.68 ? 2 : r < 0.84 ? 4 : 6, dir = Math.random() * TAU, rim = 1 / Math.hypot(Math.cos(dir) / AX, Math.sin(dir) / AZ), far = runs === 6 ? rim * 1.16 : runs === 4 ? rim : runs ? 18 + Math.random() * 14 : 8 + Math.random() * 8; end.set(Math.cos(dir) * far, runs === 6 ? 4.5 : 0.12, Math.sin(dir) * far); if (out) end.set(0, 0.1, -10.4); let who = 0, best = 1e9; fielders.forEach((f, i) => { const d = f.home.distanceTo(end); if (d < best) { best = d; who = i } }); return { runs, out, dir, far, time: runs === 6 ? 2.9 : runs === 4 ? 2.6 : out ? 0.2 : 2, high: runs === 6 ? 19 : 0, who } }; shot = plan()
    const mate = (a: number) => a < 0 ? 0 : a > 1 ? 1 : a
    return {
        middle: kit.at(0, 0, 0), at: (x: number, y: number, z: number) => kit.at(x, y, z), inside: inStadium, score, gates: GATES.map((_, n) => { const g = gateAt(n, OUT + 3); return kit.at(g.x, 0.05, g.z) }), depth: (p: { x: number; z: number }) => { const q = within(SPOT, p); return depth(q.x, q.z) },
        get cheering() { return cheer },
        walks: GATES.map((_, n) => [OUT + 8, OUT, 12, 3].map((s) => { const g = gateAt(n, s); return kit.at(g.x, 0.05, g.z) })),
        /** One step of the match. Returns what there is to hear. */
        step(dt: number): '' | 'bat' | 'cheer' | 'roar' | 'groan' {
            t += dt; cheer = Math.max(0, cheer - dt); if (!struck && t > HIT) { struck = true; return 'bat' }
            if (!told && t > HIT + shot.time) {
                told = true; const s = shot; score.balls++; score.runs += s.runs; if (s.out) score.out++; score.last.push(s.out ? 'W' : String(s.runs)); if (score.last.length > 8) score.last.shift(); if (s.runs % 2) swap = 1 - swap; score.note = s.out ? 'OUT! BOWLED HIM!' : s.runs === 6 ? 'SIX! INTO THE CROWD!' : s.runs === 4 ? 'FOUR RUNS!' : s.runs ? `${s.runs} RUN${s.runs > 1 ? 'S' : ''}` : 'NO RUN'; if (score.out >= 10 || score.balls >= 120) { Object.assign(score, { runs: 0, out: 0, balls: 0, last: [], note: 'NEW INNINGS' }) } show()
                if (s.out) { cheer = 1.6; return 'groan' } if (s.runs === 6) { cheer = 5; return 'roar' } if (s.runs === 4) { cheer = 3.4; return 'cheer' }
            }
            if (t > NEXT) { t = 0; told = struck = false; shot = plan() } return ''
        },
        draw(far: number) {
            crowd.visible = far < 330; const near = far < 260; for (const o of [bowler, ball, ...bats, ...fielders.map((f) => f.o)]) o.visible = near; if (cheer > 0 || crowd.children[0].position.y) crowd.children.forEach((c, k) => { c.position.y = cheer > 0 ? Math.max(0, Math.sin(cheer * 11 + k * 1.05)) * 0.34 * Math.min(1, cheer) : 0 }); if (!near) return
            // the bowler runs in, bowls, and walks back
            const k = mate(t / 3), back = mate((t - 6) / 4.6), run = t < 3, z = run ? RUN[1] + (8.9 - RUN[1]) * k : t < 6 ? 8.9 - Math.min(1, t - 3) * 2.2 : 6.7 + (RUN[1] - 6.7) * back; bowler.position.set(RUN[0] + (t > 3 && t < 9 ? Math.min(1, (t - 3) * 0.6) * 1.2 * (1 - mate((t - 8) / 1)) : 0), 0.04, z); bowler.rotation.y = t < 6 || back >= 1 ? Math.PI : 0; const go = run ? 0.95 : t < 6 || back >= 1 ? 0 : 0.45; legs.forEach((l, i) => { l.rotation.x = Math.sin((run ? t * 13 : t * 7) + i * Math.PI) * go }); arm.rotation.x = t > 2.55 && t < 3.3 ? Math.PI + (t - 2.95) * 9 : Math.PI + 0.1
            // the batsmen: the one on strike swings, both run
            const sw = mate((t - HIT + 0.16) / 0.3); bat.rotation.x = t < HIT - 0.16 ? 0.5 : t < HIT + 1.4 ? 0.5 - sw * 2.5 : 0.1; const trips = shot.runs < 3 ? shot.runs : 0, r = mate((t - HIT - 0.35) / (trips * 1.5 || 1)) * trips, leg = r % 2 > 1 ? 2 - r % 2 : r % 2, over = t > 9 && trips % 2 ? 1 - mate((t - 9) / 1.6) : 1, p = trips ? (r >= trips ? trips % 2 : leg) * over : 0; bats[0].position.set(-0.55, 0.04, -8.9 + p * 17.8); bats[1].position.set(1.5, 0.04, 8.9 - p * 17.8); bats[0].rotation.y = trips && r > 0 && r < trips ? (Math.floor(r) % 2 ? Math.PI : 0) : 0.9; bats[1].rotation.y = trips && r > 0 && r < trips ? (Math.floor(r) % 2 ? 0 : Math.PI) : Math.PI
            // the ball
            if (t < 3) ball.position.copy(bowler.position).add(v.set(0.2, 1.1, -0.1)); else if (t < 3.45) { const a = (t - 3) / 0.45; ball.position.set(0.9 - a * 0.9, 2.2 - a * a * 2.1, 8.6 - a * 13) } else if (t < HIT) { const a = (t - 3.45) / (HIT - 3.45); ball.position.set(-0.1 * a, 0.1 + Math.sin(a * 1.9) * 0.75, -4.4 - a * 4.5) } else if (t < HIT + shot.time) { const a = (t - HIT) / shot.time, e = shot.high ? a : 1 - (1 - a) ** 1.7; ball.position.lerpVectors(from, land.copy(end), e); ball.position.y = shot.high ? from.y + (end.y - from.y) * a + Math.sin(a * Math.PI) * shot.high : 0.12 + Math.abs(Math.sin(a * 11)) * 0.5 * (1 - a) } else ball.position.copy(end)
            // the nearest fielder goes for it, the others look
            fielders.forEach((f, i) => { const o = f.o; if (i === shot.who && !shot.out && t > HIT) { const a = mate((t - HIT - 0.25) / 2), b = mate((t - 7) / 3), e = Math.hypot(end.x / (AX - 1.5), end.z / (AZ - 1.5)), w = a * (1 - b); o.position.set(f.home.x + (end.x / Math.max(1, e) - f.home.x) * w, 0.04 + (a < 1 || b > 0 && b < 1 ? Math.abs(Math.sin(t * 11)) * 0.08 : 0), f.home.z + (end.z / Math.max(1, e) - f.home.z) * w); o.rotation.y = b > 0 && b < 1 ? Math.atan2(f.home.x - end.x, f.home.z - end.z) : a < 1 ? Math.atan2(end.x - f.home.x, end.z - f.home.z) : Math.atan2(-o.position.x, -o.position.z) } else { o.position.copy(f.home); o.rotation.y = Math.atan2(-f.home.x, -9 - f.home.z) } })
        },
        night(k: number) { lamps.emissiveIntensity = 0.15 + k * 4; sign.emissiveIntensity = k * 0.8; turf.emissiveIntensity = k * 0.42; body.emissiveIntensity = k * 0.3; chair.emissiveIntensity = k * 0.3; roof.emissiveIntensity = 0.3 - k * 0.1; people.emissiveIntensity = k * 0.7; fans.emissiveIntensity = k * 0.4 },
    }
}
export type Stadium = ReturnType<typeof buildStadium>
