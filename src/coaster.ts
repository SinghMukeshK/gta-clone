import * as THREE from 'three'
import type { Kit } from './kit.ts'
import { STEP, clamp } from './physics.ts'
import { join, painted, type Piece } from './mesh.ts'

type V3 = [number, number, number]
/** A place to sit that moves: where the seat is, and which way it looks and leans. */
export type Frame = { at: THREE.Vector3; turn: THREE.Quaternion }
const G = 9.8, BIT = 0.25, CARS = 5, EACH = 2.25, FLOOR = 1 // BIT: metres between two stored points of the track; EACH: from one car to the next; FLOOR: how high the rails are in the station
/** Where the platform is, from left to right. */
export const PLATFORM = { x: 13, z0: -8.9, z1: -4.2, high: 0.75 }

/** The way of the track, as points with the direction that is up for those who sit in the cars. In metres, in the directions of the park. */
function way() {
    const p: V3[] = [], u: V3[] = [], add = (at: V3, up: V3 = [0, 1, 0]) => { p.push(at); u.push(up) }
    /** A bend around (cx, cz), from one angle to the other in quarter turns. lean: how far it is banked. */
    const bend = (cx: number, cz: number, r: number, a: number, b: number, high: (t: number) => number, lean: number, n = 6) => { for (let i = 0; i <= n; i++) { const t = i / n, w = (a + (b - a) * t) * Math.PI / 2, k = lean * Math.sin(Math.PI * clamp(t, 0.12, 0.88)); add([cx + Math.cos(w) * r, high(t), cz + Math.sin(w) * r], [-Math.cos(w) * k, 1, -Math.sin(w) * k]) } }
    for (const x of [-16, -8, 0, 8, 16, 22]) add([x, FLOOR, -10]) // the station
    bend(28, -19, 9, 1, 0, () => FLOOR + 0.1, 0.2, 4); add([37, 1.1, -31.5]); bend(28, -44, 9, 0, -1, () => 1.2, 0.2, 4)
    for (const [x, y] of [[22, 2.2], [16, 5.4], [8, 10], [0, 14.6], [-8, 19.2], [-15, 23.2], [-20, 25.6]]) add([x, y, -53]) // up the chain
    bend(-25, -47.5, 5.5, -1, -3, (t) => 26.2 - t * 0.5, 0.35); for (const [x, y] of [[-20, 24.4], [-15.5, 20.6], [-11, 14.6], [-6.5, 8.2], [-2, 3.9], [2.5, 2.1]]) add([x, y, -42]) // the big drop
    for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI * 2; add([8 + Math.sin(a) * 6.4, 2 + 6.6 * (1 - Math.cos(a)), -42 + 3.6 * i / 12], [-Math.sin(a), Math.cos(a), 0]) } // the loop
    for (const [x, y] of [[13.5, 2.3], [18, 4.3], [22, 7.3]]) add([x, y, -38.4]); bend(26, -31, 7.4, -1, 1, (t) => 9.6 + Math.sin(t * Math.PI) * 1.2, 0.95)
    for (const [x, y] of [[21, 6.6], [16.5, 3.4], [12, 2.6], [7.5, 4.4], [3.5, 6.9], [0, 7.7], [-3.5, 6.9], [-7.5, 4.3], [-12, 2.4], [-16.5, 3], [-21, 4.9]]) add([x, y, -23.6]) // two hills
    bend(-27, -16.8, 6.8, -1, -3, (t) => 5.6 - t * 4, 0.8); add([-21.5, FLOOR + 0.1, -10]); return { p, u }
}

/** The whole track, measured: a point, its direction and its up for every quarter of a metre. */
export class Rails {
    at: THREE.Vector3[] = []; on: THREE.Vector3[] = []; up: THREE.Vector3[] = []; length = 0
    constructor() {
        const { p, u } = way(), n = p.length, c = new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(...v)), true, 'centripetal'), ups = u.map((v) => new THREE.Vector3(...v).normalize()), fine = n * 60, a = new THREE.Vector3(), b = c.getPoint(0), far = [0]
        for (let i = 1; i <= fine; i++) { c.getPoint(i / fine % 1, a); far.push(far[i - 1] + a.distanceTo(b)); b.copy(a) } const count = Math.round(far[fine] / BIT); this.length = count * BIT; const k = far[fine] / count
        for (let i = 0, j = 0; i < count; i++) { while (far[j + 1] < i * k) j++; const t = (j + (i * k - far[j]) / (far[j + 1] - far[j])) / fine, on = c.getTangent(t).normalize(), f = t * n, m = Math.floor(f), s = f - m, e = s * s * (3 - 2 * s), up = ups[m % n].clone().lerp(ups[(m + 1) % n], e); up.addScaledVector(on, -up.dot(on)).normalize(); this.at.push(c.getPoint(t)); this.on.push(on); this.up.push(up) }
        for (let r = 0; r < 6; r++) { const was = this.up.map((v) => v.clone()); this.up.forEach((v, i) => { v.add(was[(i + 1) % count]).add(was[(i + count - 1) % count]); v.addScaledVector(this.on[i], -v.dot(this.on[i])).normalize() }) } // no jerks from one bank to the next
    }
    /** The direction and place at this distance along the track. */
    frame(s: number, out: Frame & { up: THREE.Vector3 }) {
        const n = this.at.length, f = ((s % this.length) + this.length) % this.length / BIT, i = Math.floor(f) % n, j = (i + 1) % n, t = f - Math.floor(f); out.at.lerpVectors(this.at[i], this.at[j], t); const z = Z.lerpVectors(this.on[i], this.on[j], t).normalize(), y = out.up.lerpVectors(this.up[i], this.up[j], t); y.addScaledVector(z, -y.dot(z)).normalize(); out.turn.setFromRotationMatrix(M.makeBasis(X.crossVectors(y, z), y, z)); return out
    }
    /** How far along the track the point nearest to this is. */
    near(x: number, y: number, z: number) { let best = Infinity, at = 0; this.at.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; at = i } }); return at * BIT }
}
const X = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0)

/** Somebody who only enjoys the ride: on a seat at this height. cheer: with the arms up. */
export function guest(x: number, y: number, z: number, n: number, cheer = false): Piece[] {
    const skin = [0xa8734c, 0x8a5a3c, 0xb98562, 0x7d5233][n % 4], shirt = [0xd6336c, 0x1f7fc9, 0xf2b705, 0x2b9a4b, 0xf0793a, 0x7a3f8f, 0xf4f1e8][n % 7], legs = [0x27324a, 0x5b5346, 0x2f2a28][n % 3], out: Piece[] = [], put = (geo: THREE.BufferGeometry, color: number, at: V3, turn: V3 = [0, 0, 0]) => out.push({ geo, color, at: [x + at[0], y + at[1], z + at[2]], turn })
    put(new THREE.CapsuleGeometry(0.17, 0.3, 3, 10).scale(1.1, 1, 0.75), shirt, [0, 0.34, 0]); put(new THREE.SphereGeometry(0.115, 12, 9).scale(0.92, 1.12, 1), skin, [0, 0.82, 0.02]); put(new THREE.SphereGeometry(0.125, 12, 8, 0, Math.PI * 2, 0, n % 2 ? 1.9 : 1.45).scale(0.95, 1.1, 1.05).rotateX(-0.35), 0x17120f, [0, 0.835, 0.005])
    for (const s of [-1, 1]) { put(new THREE.CapsuleGeometry(0.075, 0.34, 2, 8).rotateX(Math.PI / 2), legs, [s * 0.1, 0.07, 0.24]); if (cheer) { put(new THREE.CapsuleGeometry(0.036, 0.4, 2, 7), skin, [s * 0.28, 0.86, 0.06], [0.12, 0, -s * 0.22]); put(new THREE.SphereGeometry(0.055, 8, 6).scale(1, 1.3, 0.6), skin, [s * 0.335, 1.12, 0.09]); put(new THREE.CapsuleGeometry(0.065, 0.12, 2, 7), shirt, [s * 0.23, 0.6, 0.04], [0.1, 0, -s * 0.3]) } else put(new THREE.CapsuleGeometry(0.05, 0.36, 2, 7), shirt, [s * 0.2, 0.36, 0.17], [-0.95, 0, s * 0.1]) }
    return out
}

/** The roller coaster: a chain pulls the train up, and then only its own weight drives it. */
export class Coaster {
    rails = new Rails(); speed = 0; private s = 0; private was = 0; wait = 6; private cars: THREE.Mesh[]; private lift: [number, number]; private brake: number; private f = { at: new THREE.Vector3(), turn: new THREE.Quaternion(), up: new THREE.Vector3() }
    /** How long it stands in the station, and how long one round took so far. */
    static STAY = 10; out = 0; laps = 0; seat: Frame = { at: new THREE.Vector3(), turn: new THREE.Quaternion() }; /** the best of the last round: how fast, in m/s */ top = 0
    constructor(kit: Kit<'body' | 'bulbs' | 'glow'>) {
        const r = this.rails; this.lift = [r.near(24, 1.6, -53), r.near(-22, 26, -52.6)]; this.brake = r.near(-27, 3.6, -23.6); this.s = this.was = this.home; this.build(kit)
        const body = (i: number): Piece[] => {
            const c = [0xe0262d, 0xf2b705, 0x1f7fc9, 0x2b9a4b, 0xd6336c][i], dark = 0x22252b, out: Piece[] = [], b = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, t = 0) => out.push({ geo: new THREE.BoxGeometry(w, h, d), color, at: [x, y, z], turn: [t, 0, 0] })
            b(1.34, 0.14, 1.9, dark, 0, 0.24, 0); for (const s of [-1, 1]) { b(0.1, 0.5, 1.9, c, s * 0.68, 0.5, 0); b(0.11, 0.06, 1.92, 0xfff3c4, s * 0.685, 0.62, 0); for (const z of [-0.6, 0.6]) out.push({ geo: new THREE.CylinderGeometry(0.15, 0.15, 0.12, 14).rotateZ(Math.PI / 2), color: 0x2b2e33, at: [s * 0.5, 0.15, z] }) }
            b(1.3, 0.78, 0.13, c, 0, 0.72, -0.86, -0.12); b(1.16, 0.62, 0.1, dark, 0, 0.8, -0.74, -0.12); b(1.2, 0.16, 0.6, dark, 0, 0.47, -0.42); b(1.3, 0.34, 0.1, c, 0, 0.5, 0.88)
            if (!i) { out.push({ geo: new THREE.SphereGeometry(0.72, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(0.95, 0.5, 1), color: c, at: [0, 0.5, 0.9] }); for (const s of [-1, 1]) out.push({ geo: new THREE.SphereGeometry(0.1, 10, 8), color: 0xfffbe8, at: [s * 0.34, 0.58, 1.42] }); out.push({ geo: new THREE.ConeGeometry(0.1, 0.5, 8).rotateX(0.9), color: 0xf2b705, at: [0, 0.95, 1.15] }) }
            for (const s of [-1, 1]) { b(0.05, 0.42, 0.05, 0xf2b705, s * 0.33, 0.78, 0.16, 0.5); out.push({ geo: new THREE.CylinderGeometry(0.035, 0.035, 0.5, 8).rotateZ(Math.PI / 2), color: 0xf2b705, at: [s * 0.33, 0.93, 0.03] }); if (i || s < 0) out.push(...guest(s * 0.33, 0.55, -0.36, i * 2 + (s > 0 ? 1 : 0), (i + s) % 3 !== 0)) }
            return out
        }
        this.cars = Array.from({ length: CARS }, (_, i) => { const m = new THREE.Mesh(join(body(i)), painted); m.castShadow = true; kit.root.add(m); return m }); this.draw(1)
    }
    /** Where the front car stands in the station. */
    private get home() { return 16 + CARS * EACH / 2 - 1.1 }
    get docked() { return this.wait > 0 }
    /** Seconds until it is back. */
    get left() { return this.docked ? 0 : Math.max(2, Math.ceil(46 - this.out)) }
    /** A moment until the doors are shut. */
    board() { this.wait = 2.5 }
    /** rider: the player sits in it. hold: somebody is about to get in. Gives back what is to be heard. */
    step(rider: boolean, hold: boolean): 'ratchet' | 'scream' | 'bell' | 'in' | '' {
        this.was = this.s
        if (this.wait > 0) { this.speed = 0; if (hold && !rider) { this.wait = Math.max(this.wait, 1.5); return '' } if ((this.wait -= STEP) > 0) return ''; this.wait = 0; this.out = this.top = 0; return 'bell' }
        const r = this.rails, L = r.length, at = this.s % L, goal = this.home, n = r.at.length; this.out += STEP; let fall = 0; for (let i = 0; i < CARS; i++) fall -= r.on[Math.floor((((at - i * EACH) % L + L) % L) / BIT) % n].y / CARS
        const before = this.speed, mid = at - CARS * EACH / 2; let v = this.speed; const home = at > this.brake ? L - at + goal : at < goal ? goal - at : 0
        if (home && this.out > 15) { v += (G * fall - 0.3) * STEP; v = Math.min(Math.max(v, 2.2), Math.sqrt(2 * 4.6 * home) + 0.15); if (v * STEP >= home - 0.03) { this.s += home; this.s %= L; this.was = this.s; this.speed = 0; this.wait = Coaster.STAY; this.laps++; return 'in' } } // the brakes
        else if (at < this.lift[1] + 3 && mid < this.lift[1]) v += clamp((at < this.lift[0] ? 7.5 : 5) - v, -4 * STEP, 3.5 * STEP) // wheels, then the chain
        else v = Math.max(3, v + (G * fall - 0.0011 * v * v - 0.12) * STEP)
        this.speed = v; this.top = Math.max(this.top, v); this.s += v * STEP; const chain = at > this.lift[0] && mid < this.lift[1]
        if (chain && Math.floor(this.out / 0.42) !== Math.floor((this.out - STEP) / 0.42)) return 'ratchet'; return before < 11 && v >= 11 ? 'scream' : ''
    }
    /** a: how far between the last two steps. */
    draw(a: number) {
        const s = this.was + (this.s - this.was) * a, f = this.f; this.cars.forEach((m, i) => { this.rails.frame(s - i * EACH, f); m.position.copy(f.at); m.quaternion.copy(f.turn) })
        const c = this.cars[0]; this.seat.turn.copy(c.quaternion); this.seat.at.set(0.33, 0.55, -0.36).applyQuaternion(c.quaternion).add(c.position)
    }
    /** Whether the moving train is at this point. */
    hits(p: THREE.Vector3) { return this.speed > 2 && this.cars.some((c) => Math.hypot(c.position.x - p.x, c.position.z - p.z) < 1.15 && Math.abs(c.position.y + 0.5 - p.y) < 1.3) }

    /** Rails, sleepers and what holds them up. */
    private build(kit: Kit<'body' | 'bulbs' | 'glow'>) {
        const r = this.rails, n = r.at.length, red = 0xe0262d, blue = 0x1f5fb8, white = 0xf7f4ea, jump = 3, rows = Math.floor(n / jump), side = r.at.map((_, i) => new THREE.Vector3().crossVectors(r.up[i], r.on[i]))
        const sweep = (x: number, y: number, thick: number, sides: number, color: number) => {
            const pos: number[] = [], nor: number[] = [], ix: number[] = [], m = new THREE.Vector3(); for (let k = 0; k < rows; k++) { const i = k * jump; for (let j = 0; j < sides; j++) { const a = j / sides * Math.PI * 2; m.set(0, 0, 0).addScaledVector(side[i], Math.cos(a)).addScaledVector(r.up[i], Math.sin(a)); nor.push(m.x, m.y, m.z); m.multiplyScalar(thick).add(r.at[i]).addScaledVector(side[i], x).addScaledVector(r.up[i], y); pos.push(m.x, m.y, m.z); const q = (k + 1) % rows * sides, o = k * sides, e = (j + 1) % sides; ix.push(o + j, o + e, q + j, o + e, q + e, q + j) } }
            const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix); kit.list.body.push({ geo: g, color })
        }
        for (const s of [-1, 1]) sweep(s * 0.5, 0, 0.065, 6, red); sweep(0, -0.5, 0.17, 7, red)
        for (let i = 0; i < n; i += 5) { const at = r.at[i], t = new THREE.Euler().setFromRotationMatrix(M.makeBasis(side[i], r.up[i], r.on[i])); for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(0.08, 0.66, 0.09).rotateZ(s * 0.75).translate(s * 0.25, -0.24, 0); kit.list.body.push({ geo: g, color: white, at: [at.x, at.y, at.z], turn: [t.x, t.y, t.z] }) } if (i % 20 === 0) for (const s of [-1, 1]) kit.list.bulbs.push({ geo: BULB, color: [0xffd23f, 0xff5fa2, 0x49c8ff][i / 20 % 3], at: [at.x + side[i].x * s * 0.62 - r.up[i].x * 0.1, at.y + side[i].y * s * 0.62 - r.up[i].y * 0.1, at.z + side[i].z * s * 0.62 - r.up[i].z * 0.1] }) }
        // posts: two legs where there is room for them, otherwise one
        const leg = (a: THREE.Vector3, b: THREE.Vector3, thick: number) => { const d = b.clone().sub(a), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize())), m = a.clone().lerp(b, 0.5); kit.list.body.push({ geo: new THREE.CylinderGeometry(thick, thick * 1.25, d.length(), 9), color: blue, at: [m.x, m.y, m.z], turn: [e.x, e.y, e.z] }) }
        const clear = (a: THREE.Vector3, b: THREE.Vector3, own: number) => { const d = b.clone().sub(a), l = d.length(); d.divideScalar(l); for (let i = 0; i < n; i += 3) { const gap = Math.min(Math.abs(i - own), n - Math.abs(i - own)) * BIT; if (gap < 5) continue; const p = r.at[i], t = clamp((p.x - a.x) * d.x + (p.y - a.y) * d.y + (p.z - a.z) * d.z, 0, l); if (Math.hypot(a.x + d.x * t - p.x, a.y + d.y * t - p.y, a.z + d.z * t - p.z) < 1.9) return false } return true }
        for (let i = 12; i < n; i += 24) {
            const at = r.at[i], up = r.up[i]; if (at.y < 1.5 || up.y < 0.3 || Math.abs(at.x - 8) < 8 && at.z < -37 && at.z > -43 && at.y > 2.6) continue
            const head = at.clone().addScaledVector(up, -0.62), flat = new THREE.Vector3(side[i].x, 0, side[i].z).normalize(), wide = 0.5 + at.y * 0.11, feet = [-1, 1].map((s) => new THREE.Vector3(head.x + flat.x * wide * s, 0, head.z + flat.z * wide * s)), single = new THREE.Vector3(head.x, 0, head.z)
            if (at.y > 5 && feet.every((f) => clear(f, head, i))) { for (const f of feet) { leg(f, head, 0.13); kit.round(f.x, 0.9, f.z, 0.25, 1.8, true) } for (let y = 4; y < head.y - 1.5; y += 4.5) { const k = y / head.y; leg(feet[0].clone().lerp(head, k), feet[1].clone().lerp(head, k), 0.06) } }
            else if (clear(single, head, i)) { leg(single, head, 0.16); kit.round(single.x, 1, single.z, 0.25, 2, true) }
        }
        { const a = [-45.2, -35].map((z) => new THREE.Vector3(8, 0, z)), b = a.map((v) => v.clone().setY(16.1)); leg(a[0], b[0], 0.2); leg(a[1], b[1], 0.2); leg(b[0], b[1], 0.17); leg(new THREE.Vector3(8, 16.1, -40.2), new THREE.Vector3(8, 15.6, -40.2), 0.12); for (const v of a) { leg(v.clone().setX(4.4), v.clone().setY(9), 0.12); leg(v.clone().setX(11.6), v.clone().setY(9), 0.12) } } // the frame that holds the loop
        // flyers bump into the rails
        const pos: number[] = [], ix: number[] = []; for (let k = 0, i = 0; i < n; i += 6, k++) { for (const s of [-0.6, 0.6]) pos.push(r.at[i].x + side[i].x * s, r.at[i].y + side[i].y * s - r.up[i].y * 0.2, r.at[i].z + side[i].z * s); const a = k * 2, b = (i + 6 < n ? k + 1 : 0) * 2; ix.push(a, a + 1, b, a + 1, b + 1, b) } kit.net(new Float32Array(pos), new Uint32Array(ix))
    }
}
export const BULB = new THREE.OctahedronGeometry(0.085)
