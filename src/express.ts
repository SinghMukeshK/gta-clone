import * as THREE from 'three'
import { RAPIER, GROUP, STEP, clamp } from './physics.ts'
import { join, painted, type Piece } from './mesh.ts'
import { paint } from './props.ts'
import { Track, RAIL, DECK } from './rail.ts'
import { buildNorthLine } from './northline.ts'
import type { CityData } from './city.ts'
import type { Person } from './person.ts'
import { CHAIRS, FLOOR, SIT, cabDoor, carriage, display, eyeRoom, room, screens, type Style } from './carriage.ts'
import { glowing } from './villa.ts'

/** Two long-distance trains at Mumbai Central, on both sides of the same platform: the Rajdhani and the Vande Bharat. The player can drive them, north and back. */
const PITCH = 24, LONG = PITCH - 0.5, NOSE = 5.2, LOCO = 20.5, UP = new THREE.Vector3(0, 1, 0), BOTTOM = 0.55, TOP = 4.05, WIDE = 1.62
type V3 = [number, number, number]
export type Coach = { x: number; z: number; yaw: number; long: number }
type Part = { mesh: THREE.InstancedMesh; on: { k: number; ahead: number; back: boolean }[] }
const BRAKE = 2.2 // m/s²
/** Somebody inside the train: in which coach, where in it, and which way they look, all measured in the coach. */
export type Aboard = { k: number; x: number; z: number; yaw: number; /** the seat, -1 on their feet */ seat: number; walk: number }

const within = (x: number, z: number, r: number[]) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const ax = r[i] / 10, az = r[i + 1] / 10, bx = r[j] / 10, bz = r[j + 1] / 10; if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) on = !on } return on }

/** A train that can be driven. Its place is measured along its track, from the end at the station to the end of the train that is nearest to it. */
export class Express {
    s: number; speed = 0 /* m/s, northwards */; /** the cab that is used: 1 in the north, -1 at the station end */ cab: 1 | -1 = 1
    coaches: Coach[] = []; parts: Part[] = []; bodies: RAPIER.RigidBody[] = []; say = ''; /** what is drawn while the player is inside, instead of the outside */ inner: Part[] = []; board: { say(text: string): void } | null = null; private opened = false
    private turned = 0; private told = 0; private shown = NaN; private free = true
    readonly name: string; readonly colour: string; readonly top: number; readonly gain: number; readonly track: Track; readonly home: number; readonly long: number; readonly style: Style; /** the first and the last coach for passengers */ readonly cars: [number, number]; /** seconds it still waits before it drives on by itself */ wait = 0; private decks: number[][]; /** middle of each coach, from the end of the train, and its length */ private row: [number, number][]
    constructor(o: { name: string; colour: string; top: number; gain: number; track: Track; home: number; long: number; row: [number, number][]; decks: number[][]; style: Style; cars: [number, number] }) { this.style = o.style; this.cars = o.cars; this.name = o.name; this.colour = o.colour; this.top = o.top; this.gain = o.gain; this.track = o.track; this.home = this.s = o.home; this.long = o.long; this.row = o.row; this.decks = o.decks; this.lay() }
    /** As far as it can go. */
    get last() { return this.track.length - this.long - 25 }
    get away() { return Math.abs(this.s - this.home) > 0.5 }
    private lay() { this.coaches = this.row.map(([m, long]) => { const a = this.track.at(this.s + m - long * 0.34), b = this.track.at(this.s + m + long * 0.34); return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, yaw: Math.atan2(a.x - b.x, a.z - b.z), long } }) } // the front of a coach looks at the station
    /** The very front of the train, at the cab that is used. */
    tip() { const p = this.track.at(this.s + (this.cab > 0 ? this.long : 0)); return { x: p.x, z: p.z, yaw: p.yaw + (this.cab > 0 ? 0 : Math.PI) } }
    /** Puts the solid bodies where the train is, at once. */
    place() { this.lay(); this.coaches.forEach((c, i) => { const q = new THREE.Quaternion().setFromAxisAngle(UP, c.yaw); this.bodies[i].setTranslation({ x: c.x, y: RAIL, z: c.z }, true); this.bodies[i].setRotation(q, true) }) }
    goHome() { this.s = this.home; this.speed = 0; this.cab = 1; this.place() }

    /** One step at the controls. gas: 1 on, -1 brake; when it stands, a fresh -1 changes to the cab at the other end. */
    drive(gas: number) {
        const v = this.speed * this.cab, stands = Math.abs(v) < 0.05, left = this.cab > 0 ? this.last - this.s : this.s - this.home
        if (gas > -0.3 || !stands) this.free = gas > -0.3; this.turned -= STEP; this.told -= STEP
        let w = gas > 0 ? v + gas * this.gain * (1 - Math.max(0, v) / this.top * 0.55) * STEP : gas < -0.3 ? v - BRAKE * STEP : v - (0.04 + v * 0.004) * STEP
        if (stands && gas < -0.3 && this.free && this.turned <= 0) { this.free = false; this.turned = 0.6; this.cab = -this.cab as 1 | -1; this.speed = 0; this.say = 'You are in the cab at the other end now: W to go'; return }
        w = clamp(w, 0, Math.min(this.top, Math.sqrt(2 * BRAKE * Math.max(0, left)))) // it brakes by itself before the end of the line
        if (w < 0.02 && left < 0.15) { w = 0; if (gas > 0 && this.told <= 0) { this.say = this.cab > 0 ? 'The line ends here: press S to drive back' : 'This is the station: press S to drive out again'; this.told = 2.5 } }
        this.speed = w * this.cab; if (!w) return; this.s = clamp(this.s + this.speed * STEP, this.home, this.last); this.lay()
        this.coaches.forEach((c, i) => { this.bodies[i].setNextKinematicTranslation({ x: c.x, y: RAIL, z: c.z }); this.bodies[i].setNextKinematicRotation(new THREE.Quaternion().setFromAxisAngle(UP, c.yaw)) })
    }
    /** Whoever stands in front of it is thrown off the track. */
    hits(who: Person) {
        if (Math.abs(this.speed) < 1 || who.state !== 'up' || who.pos.y > DECK - 0.1) return false; const t = this.tip(), dx = who.pos.x - t.x, dz = who.pos.z - t.z, sin = Math.sin(t.yaw), cos = Math.cos(t.yaw), ahead = dx * sin + dz * cos, aside = dx * cos - dz * sin; if (ahead < -8 || ahead > 1 || Math.abs(aside) > 2) return false
        const v = Math.abs(this.speed), out = aside < 0 ? -1 : 1; who.knock(new THREE.Vector3(sin * v * 0.5 + cos * out * 7, 3.2 + v * 0.1, cos * v * 0.5 - sin * out * 7)); return true
    }
    /** How far this point is from its side; Infinity beyond its ends. */
    beside(p: { x: number; z: number }) { let best = Infinity; for (const c of this.coaches) { const dx = p.x - c.x, dz = p.z - c.z, s = Math.sin(c.yaw), k = Math.cos(c.yaw); if (Math.abs(dx * s + dz * k) < c.long / 2 + 0.5) best = Math.min(best, Math.abs(dx * k - dz * s) - WIDE) } return best }
    /** The coach beside this point. */
    coachAt(p: { x: number; z: number }) { let best = 0, least = Infinity; this.coaches.forEach((c, i) => { const d = Math.max(0, Math.abs((p.x - c.x) * Math.sin(c.yaw) + (p.z - c.z) * Math.cos(c.yaw)) - c.long / 2); if (d < least) { least = d; best = i } }); return best }
    /** Drives by itself, for passengers: out to the end of the line, a stop, and back to the station. */
    cruise() {
        if (Math.abs(this.speed) < 0.05 && this.wait > 0) { this.speed = 0; if ((this.wait -= STEP) <= 0 && (this.cab > 0 ? this.last - this.s : this.s - this.home) < 0.2) this.cab = -this.cab as 1 | -1; return }
        this.drive(1); if (!this.speed && this.wait <= 0) { this.wait = 14; this.say = this.cab > 0 ? 'The end of the line. The train goes back in a moment' : 'Mumbai Central. Walk to a door to get out' } else if (this.speed) this.say = ''
    }
    /** From a place inside a coach to the city, on its floor; and back. */
    out(k: number, x: number, z: number) { const c = this.coaches[k], s = Math.sin(c.yaw), o = Math.cos(c.yaw); return new THREE.Vector3(c.x + x * o + z * s, RAIL + FLOOR, c.z - x * s + z * o) }
    into(k: number, p: { x: number; z: number }) { const c = this.coaches[k], a = p.x - c.x, b = p.z - c.z, s = Math.sin(c.yaw), o = Math.cos(c.yaw); return { x: a * o - b * s, z: a * s + b * o } }
    eyes(z: number) { return eyeRoom(this.style, z) }
    /** In by the door that is closest to this point. */
    enter(p: { x: number; z: number }): Aboard { const k = clamp(this.coachAt(p), ...this.cars), q = this.into(k, p), side = q.x < 0 ? -1 : 1; return { k, x: side * 0.9, z: q.z < 0 ? -10.4 : 10.4, yaw: q.z < 0 ? 0 : Math.PI, seat: -1, walk: 0 } }
    /** From the cab through the door behind it. */
    behind(): Aboard { const north = this.cab > 0; return { k: this.cars[north ? 1 : 0], x: 0, z: north ? -10.2 : 10.2, yaw: north ? 0 : Math.PI, seat: -1, walk: 0 } }
    /** A step on foot inside: x and z along the coach, in metres. One slides along the seats, and goes through to the next coach. */
    stroll(a: Aboard, dx: number, dz: number) {
        const ends = [a.k === this.cars[1] ? -11 : -99, a.k === this.cars[0] ? 11 : 99]; let z = clamp(a.z + dz, ends[0], ends[1]); const [lo, hi] = room(this.style, z); if (a.x < lo - 0.02 || a.x > hi + 0.02) { z = a.z; a.x += Math.sign((lo + hi) / 2 - a.x) * Math.abs(dz) } // not in line with the way through yet
        const [l, h] = room(this.style, z); a.x = a.x + dx < l || a.x + dx > h ? clamp(a.x + dx, Math.min(l, a.x), Math.max(h, a.x)) : a.x + dx; a.z = z
        if (z > PITCH / 2) { a.k--; a.z -= PITCH } else if (z < -PITCH / 2) { a.k++; a.z += PITCH }
    }
    /** The door to the driver, when one stands at it: 1 in the north, -1 at the station end. */
    cabHere(a: Aboard): 0 | 1 | -1 { return a.seat >= 0 ? 0 : a.k === this.cars[1] && a.z < -10.1 ? 1 : a.k === this.cars[0] && a.z > 10.1 ? -1 : 0 }
    /** A free seat close by, rather one at the window. */
    chair(a: Aboard) { let best = -1, least = Infinity; CHAIRS[this.style].forEach((c, i) => { const far = Math.hypot(c.x - a.x, c.z - a.z), d = far - (Math.abs(c.x) > 1 ? 0.6 : 0); if (!c.taken && far < 1.25 && d < least) { least = d; best = i } }); return best }
    seat(i: number) { return { ...CHAIRS[this.style][i], y: RAIL + SIT } }
    /** Shows the inside instead of the outside, or the other way round. */
    open(on: boolean) { if (on === this.opened) return; this.opened = on; for (const p of this.parts) p.mesh.visible = !on; for (const p of this.inner) p.mesh.visible = on; this.shown = NaN }
    /** Where one can step out: a platform beside the coaches behind the cab, or beside this one. */
    door(k = -1) { const row = k >= 0 ? [this.coaches[k]] : this.cab > 0 ? [...this.coaches].reverse() : this.coaches; for (const c of row.slice(0, 2)) for (const along of [0, 6, -6]) for (const o of [3.9, -3.9, 4.8, -4.8]) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), x = c.x + k * o + s * along, z = c.z - s * o + k * along; if (this.decks.some((d) => within(x, z, d))) return new THREE.Vector3(x, DECK + 0.03, z) } return null }
    /** Draws it where it is now. */
    draw() {
        if (this.shown === this.s) return; this.shown = this.s; const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1)
        for (const { mesh, on } of this.opened ? this.inner : this.parts) { on.forEach(({ k, ahead, back }, i) => { const c = this.coaches[k]; mesh.setMatrixAt(i, m.compose(p.set(c.x + Math.sin(c.yaw) * ahead, RAIL, c.z + Math.cos(c.yaw) * ahead), q.setFromAxisAngle(UP, c.yaw + (back ? Math.PI : 0)), one)) }); mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere() }
    }
}
/** A cut through a train: where, half its width, and its height. */
type Cut = { z: number; w: number; low: number; top: number }

/** Around a cut, from the lower left over the roof to the lower right. The bands of colour follow these points. */
const SIDE = [[0.92, 0], [1, 0.12], [1, 0.3], [1, 0.42], [1, 0.7]], ARC = 6, AROUND = SIDE.length * 2 + ARC * 2 - 1
function around({ w, low, top }: Cut) {
    const h = top - low, half = SIDE.map(([x, y]) => [-x * w, low + y * h]); for (let i = 1; i <= ARC; i++) { const a = i / ARC * Math.PI / 2; half.push([-w * Math.pow(Math.cos(a), 0.6), low + h * (0.7 + 0.3 * Math.pow(Math.sin(a), 0.75))]) }
    half[half.length - 1][0] = 0; return [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y])]
}
/** The skin over a row of cuts, smooth, in the colours asked for. */
function skin(cuts: Cut[], colour: (along: number, band: number) => number): Piece[] {
    const pos: number[] = [], index: number[] = []; for (const c of cuts) for (const [x, y] of around(c)) pos.push(x, y, c.z)
    const quad = (i: number, k: number) => { const a = i * AROUND + k, b = a + 1, c = a + AROUND, d = c + 1; return [a, c, b, b, c, d] }; for (let i = 0; i + 1 < cuts.length; i++) for (let k = 0; k + 1 < AROUND; k++) index.push(...quad(i, k))
    const whole = new THREE.BufferGeometry(); whole.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); whole.setIndex(index); whole.computeVertexNormals(); const nor = whole.getAttribute('normal'), by = new Map<number, number[]>()
    for (let i = 0; i + 1 < cuts.length; i++) for (let k = 0; k + 1 < AROUND; k++) { const c = colour(i, Math.min(k, AROUND - 2 - k)); by.set(c, [...(by.get(c) || []), ...quad(i, k)]) }
    return [...by].map(([color, list]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((n) => pos.slice(n * 3, n * 3 + 3)), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(list.flatMap((n) => [nor.getX(n), nor.getY(n), nor.getZ(n)]), 3)); return { geo: g, color } })
}
/** The flat end of a cut. */
const lid = (c: Cut, color: number, back: boolean): Piece => ({ geo: new THREE.ShapeGeometry(new THREE.Shape(around(c).map(([x, y]) => new THREE.Vector2(x, y)))), color, at: [0, 0, c.z], turn: [0, back ? Math.PI : 0, 0] })
const unit = new THREE.BoxGeometry(1, 1, 1), put = (to: Piece[], color: number, at: V3, scale: V3, turn?: V3) => to.push({ geo: unit, color, at, scale, turn })
function wheels(body: Piece[], at: number[], axles: number[]) { const r = new THREE.CylinderGeometry(0.45, 0.45, 1.9, 14); for (const z of at) { put(body, 0x1b1c1e, [0, 0.45, z], [2.3, 0.5, axles.length * 1.5]); for (const o of axles) body.push({ geo: r, color: 0x55585a, at: [0, 0.45, z + o], turn: [0, 0, Math.PI / 2] }) } }

type Look = { side: number; band: number; skirt: number; roof: number; door: number; panes: number; glassy: boolean }
const RED: Look = { side: 0xb3202a, band: 0xd9d7d0, skirt: 0x8e1820, roof: 0x9ba0a3, door: 0xa51c26, panes: 9, glassy: false }, BLUE: Look = { side: 0xf4f6f8, band: 0x174a9c, skirt: 0x2a3440, roof: 0xe3e7ea, door: 0x174a9c, panes: 8, glassy: true }
/** A coach with closed doors and a row of wide windows. */
function coach(l: Look) {
    const body: Piece[] = [], panes: Piece[] = [], f = LONG / 2; body.push(...skin([-f, 0, f].map((z) => ({ z, w: WIDE, low: BOTTOM, top: TOP })), (_, k) => k === 0 ? l.skirt : k < 3 ? l.side : k === 3 ? l.band : k === 4 ? l.side : l.roof))
    for (const s of [-1, 1]) {
        body.push(lid({ z: s * f, w: WIDE, low: BOTTOM, top: TOP }, l.side, s < 0)); put(body, 0x24272a, [0, 2, s * (f + 0.14)], [1.4, 2.3, 0.34])
        for (const z of [-f + 1.35, f - 1.35]) { put(body, l.door, [s * 1.62, 2.15, z], [0.06, 2.3, 1]); put(panes, 0, [s * 1.645, 2.55, z], [0.05, 0.85, 0.5]); put(body, 0xd8dadb, [s * 1.67, 1.7, z + 0.62], [0.04, 1.2, 0.05]) }
        const room = LONG - 5.2, step = room / l.panes; for (let i = 0; i < l.panes; i++) put(panes, 0, [s * 1.615, 2.52, -room / 2 + (i + 0.5) * step], [0.05, l.glassy ? 0.84 : 0.72, step * (l.glassy ? 0.93 : 0.7)])
    }
    for (const z of [-6.5, 6.5]) put(body, 0x7f8588, [0, TOP + 0.02, z], [1.7, 0.24, 3.4]); put(body, 0x2c3033, [0, 0.55, 0], [2.5, 0.5, 8]); wheels(body, [-8.2, 8.2], [-1.3, 1.3]); return { body, panes }
}
/** The pointed end of the Vande Bharat, from the last coach on. */
function nose() {
    const cuts: Cut[] = []; for (let i = 0; i <= 14; i++) { const t = i / 14; cuts.push({ z: NOSE * 0.93 * t, w: WIDE * (1 - 0.4 * Math.pow(t, 2.3)), low: BOTTOM - 0.1 * t, top: TOP - 2.25 * Math.pow(t, 1.45) }) }
    const e = cuts[14]; cuts.push({ z: e.z + 0.22, w: e.w * 0.86, low: e.low + 0.02, top: e.top - 0.14 }, { z: e.z + 0.34, w: e.w * 0.55, low: e.low + 0.06, top: e.top - 0.34 }, { z: e.z + 0.37, w: 0.001, low: e.low + 0.1, top: e.top - 0.44 })
    const P = skin(cuts, (i, k) => k >= 6 && i >= 3 && i < 9 ? 0x10161d : k === 0 || i >= 15 && k < 3 ? 0x2a3440 : k === 3 && i < 12 || k === 2 && i >= 8 ? 0x174a9c : i >= 15 ? 0x174a9c : 0xf4f6f8), lamps: Piece[] = [], at = cuts[14]
    for (const s of [-1, 1]) put(lamps, 0xffffff, [s * 0.52, 1.2, at.z + 0.34], [0.36, 0.13, 0.12], [0, s * 0.3, 0]); put(P, 0x15181b, [0, 0.42, 1.6], [2.5, 0.4, 3.2]); return { body: P, lamps }
}
/** The electric engine in front of the Rajdhani: the same at both ends. */
function engine() {
    const white = 0xf1eee6, red = 0xc0212b, f = LOCO / 2, body: Piece[] = [], lamps: Piece[] = [], panes: Piece[] = []
    body.push(...skin([-f + 1.44, 0, f - 1.44].map((z) => ({ z, w: WIDE, low: 0.85, top: 3.85 })), (_, k) => k === 0 ? 0x3a3e42 : k === 2 ? red : k < 5 ? white : 0x8b9093))
    const side = new THREE.Shape(([[-1.52, 0.85], [0, 0.85], [0, 2.38], [-0.55, 3.45], [-1, 3.72], [-1.52, 3.8]] as const).map(([z, y]) => new THREE.Vector2(z, y))), cab = new THREE.ExtrudeGeometry(side, { depth: 3.14, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(1.57, 0, f)
    for (const s of [-1, 1]) {
        body.push({ geo: cab, color: white, turn: [0, s > 0 ? 0 : Math.PI, 0] }); put(body, red, [0, 1.93, s * (f - 0.73)], [3.2, 0.36, 1.5]); put(body, 0x8b9093, [0, 3.7, s * (f - 1.2)], [2.7, 0.16, 0.9], [s * 0.3, 0, 0]); put(body, 0x1c1f22, [0, 0.72, s * (f - 0.05)], [2.7, 0.5, 0.3]); put(body, 0x2a2d30, [0, 0.35, s * (f - 0.3)], [2.5, 0.45, 0.1], [s * 0.3, 0, 0])
        for (const x of [-0.68, 0.68]) { put(panes, 0, [x, 2.93, s * (f - 0.27)], [1.18, 0.78, 0.06], [-s * 0.464, 0, 0]); put(lamps, 0xffffff, [x * 1.5, 1.45, s * (f + 0.03)], [0.34, 0.2, 0.08]); body.push({ geo: new THREE.CylinderGeometry(0.24, 0.24, 0.3, 14), color: 0x2a2d30, at: [x * 1.25, 1, s * (f + 0.12)], turn: [Math.PI / 2, 0, 0] }) }
        put(lamps, 0xffffff, [0, 3.6, s * (f - 0.72)], [0.5, 0.22, 0.2]); put(body, 0xf2c41d, [0, 1.2, s * (f - 0.02)], [0.9, 0.22, 0.08])
        for (const z of [-5.2, -2.6, 0, 2.6, 5.2]) put(body, 0x4a4f53, [s * 1.6, 3, z], [0.08, 0.55, 1.7]); for (const z of [-f + 2.2, f - 2.2]) { put(body, 0xd9d5ca, [s * 1.61, 2.1, z], [0.05, 2.2, 0.85]); put(panes, 0, [s * 1.64, 2.75, z], [0.05, 0.6, 0.6]) }
        for (const x of [-0.5, 0.5]) { put(body, 0x3a3e42, [x, 4.1, s * 5.4], [0.06, 0.06, 2.6]); put(body, 0xa5402c, [x, 3.95, s * 6.4], [0.16, 0.3, 0.16]) } put(body, 0x3a3e42, [0, 4.18, s * 4.2], [1.8, 0.06, 0.3]) // folded: there is no wire over these tracks
    }
    put(body, 0x6f7578, [0, 3.95, 0], [1.9, 0.35, 5]); put(body, 0x2c3033, [0, 0.55, 0], [2.4, 0.55, 5]); wheels(body, [-5.8, 5.8], [-1.75, 0, 1.75]); return { body, panes, lamps }
}
const words = (text: string, ink: string) => new THREE.MeshStandardMaterial({ roughness: 0.55, transparent: true, depthWrite: false, map: paint(1024, 96, (c) => { c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 74px system-ui'; c.fillText(text, 512, 52, 1000) }) })

/** From the end at the station as far north as the tracks go: the way that bends least and never comes close to the local trains. */
function wayNorth(rails: number[][][], local: Track[], x: number, z: number) {
    const first = rails.map((_, i) => i).sort((a, b) => new Track(rails[a]).near(x, z).d - new Track(rails[b]).near(x, z).d)[0], r = rails[first], all: number[][][] = []
    const go = (path: number[][], seen: number[]) => {
        const e = path[path.length - 1], f = path[path.length - 2], h = Math.atan2(e[0] - f[0], e[1] - f[1]); let on = false
        rails.forEach((t, i) => { if (!seen.includes(i)) t.forEach((q, k) => { if (Math.hypot(q[0] - e[0], q[1] - e[1]) > 0.6) return; for (const s of [t.slice(k), t.slice(0, k + 1).reverse()]) { if (s.length < 2 || s[s.length - 1][1] > e[1] - 3) continue; const g = Math.atan2(s[1][0] - s[0][0], s[1][1] - s[0][1]) - h; if (Math.abs(Math.atan2(Math.sin(g), Math.cos(g))) > 0.2) continue; on = true; go([...path, ...s.slice(1)], [...seen, i]) } }) })
        if (!on) all.push(path)
    }
    go(r[0][1] > r[r.length - 1][1] ? r : [...r].reverse(), [first])
    return all.map((p) => new Track(p)).filter((t) => { for (let s = 0; s < t.length; s += 5) { const p = t.at(s); if (local.some((l) => l.near(p.x, p.z).d < 4)) return false } return true }).sort((a, b) => b.length - a.length)[0]
}

export function buildExpress(scene: THREE.Object3D, world: RAPIER.World, data: CityData) {
    const flat = (r: number[]) => { const o: number[][] = []; for (let i = 0; i < r.length; i += 2) o.push([r[i] / 10, r[i + 1] / 10]); return o }, rails = data.rails.map(flat), local = data.lines.map((l) => new Track(flat(l))), decks = data.platforms.filter((p) => p.n === 'Mumbai Central').map((p) => p.p)
    const east = wayNorth(rails, local, -964, -4014), west = wayNorth(rails, local, -983.4, -4014), row = (from: number) => Array.from({ length: 8 }, (_, k): [number, number] => [from + (k + 0.5) * PITCH, LONG])
    const raj = new Express({ name: 'Rajdhani Express', colour: '#c0212b', top: 130 / 3.6, gain: 0.95, track: east, home: 14, long: LOCO * 2 + 1 + 8 * PITCH, row: [[LOCO / 2, LOCO], ...row(LOCO + 0.5), [LOCO * 1.5 + 1 + 8 * PITCH, LOCO]], decks, style: 'berths', cars: [1, 8] }), vande = new Express({ name: 'Vande Bharat Express', colour: '#2f7be0', top: 160 / 3.6, gain: 1.35, track: west, home: 7, long: NOSE * 2 + 8 * PITCH, row: row(NOSE), decks, style: 'seats', cars: [0, 7] }), trains = [raj, vande]

    for (const t of trains) { t.coaches.forEach((c, i) => { const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()), solid = (d: RAPIER.ColliderDesc, y: number, ahead = 0) => world.createCollider(d.setTranslation(0, y, ahead).setFriction(0.4).setCollisionGroups(GROUP.world), body); solid(RAPIER.ColliderDesc.cuboid(WIDE + 0.03, 1.95, c.long / 2 + 0.2), 2.1); const end = t === vande ? i === 0 ? 1 : i === 7 ? -1 : 0 : 0; if (end) { solid(RAPIER.ColliderDesc.cuboid(1.3, 1.1, 2), 1.5, end * (LONG / 2 + 2)); solid(RAPIER.ColliderDesc.cuboid(0.9, 0.5, 0.6), 1, end * (LONG / 2 + NOSE - 0.6)) } t.bodies.push(body) }); t.place() }
    const glass = new THREE.MeshStandardMaterial({ color: 0x1d2831, roughness: 0.2, metalness: 0.35, emissive: 0xffe2a8, emissiveIntensity: 0 }), light = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3d6, emissiveIntensity: 0.25 }), names = [words('RAJDHANI EXPRESS', '#ffffff'), words('VANDE BHARAT EXPRESS', '#174a9c')], gloss = painted.clone(); gloss.roughness = 0.42
    const show = (t: Express, g: THREE.BufferGeometry, m: THREE.Material, on: Part['on']) => { const mesh = new THREE.InstancedMesh(g, m, on.length); mesh.castShadow = m === gloss; mesh.receiveShadow = true; scene.add(mesh); t.parts.push({ mesh, on }) }, all = (from: number, to: number): Part['on'] => Array.from({ length: to - from }, (_, i) => ({ k: from + i, ahead: 0, back: false }))
    const plate = new THREE.PlaneGeometry(7.4, 0.62), both = (y: number) => { const g = [-1, 1].map((s) => plate.clone().rotateY(s * Math.PI / 2).translate(s * 1.645, y, 0)), o = g[0].clone(); for (const k of ['position', 'normal', 'uv']) o.setAttribute(k, new THREE.Float32BufferAttribute([...g[0].getAttribute(k).array, ...g[1].getAttribute(k).array], k === 'uv' ? 2 : 3)); o.setIndex([0, 2, 1, 2, 3, 1, 4, 6, 5, 6, 7, 5]); return o }
    for (const [look, t, at, name] of [[RED, raj, all(1, 9), names[0]], [BLUE, vande, all(0, 8), names[1]]] as const) { const c = coach(look); show(t, join(c.body), gloss, at); show(t, join(c.panes), glass, at); show(t, both(1.55), name, at) }
    { const e = engine(), at = [...all(0, 1), ...all(9, 10)]; show(raj, join(e.body), gloss, at); show(raj, join(e.panes), glass, at); show(raj, join(e.lamps), light, at) }
    { const n = nose(), at = [{ k: 0, ahead: LONG / 2, back: false }, { k: 7, ahead: -LONG / 2, back: true }]; show(vande, join(n.body), gloss, at); show(vande, join(n.lamps), light, at) }
    // the inside, seen only by who is in there
    const warm = { value: 0.5 }, skin = glowing(warm), people = glowing({ value: 0.3 }), clear = new THREE.MeshStandardMaterial({ color: 0xbfd6e0, transparent: true, opacity: 0.16, roughness: 0.1, depthWrite: false }), bulbs = new THREE.MeshBasicMaterial({ color: 0xfffaf0 })
    for (const [t, l] of [[raj, RED], [vande, BLUE]] as const) {
        const put = (g: THREE.BufferGeometry, m: THREE.Material, on: Part['on']) => { const mesh = new THREE.InstancedMesh(g, m, on.length); mesh.visible = false; mesh.castShadow = m === skin; mesh.receiveShadow = m === skin || m === people; scene.add(mesh); t.inner.push({ mesh, on }) }, step = (LONG - 5.2) / l.panes, cars = all(t.cars[0], t.cars[1] + 1), sign = display()
        for (const { geo, kind } of carriage(t.style, l.panes, step * (l.glassy ? 0.93 : 0.7), l.glassy ? 0.84 : 0.72)) put(geo, { glow: skin, people, glass: clear, lamp: bulbs }[kind], cars)
        for (const g of screens(t.style)) put(g, sign.material, cars); put(cabDoor(1), skin, all(t.cars[0], t.cars[0] + 1)); put(cabDoor(-1), skin, all(t.cars[1], t.cars[1] + 1)); t.board = sign
    }
    for (const t of trains) t.draw()
    const north = buildNorthLine(scene, rails, west, Math.min(...data.boxes.map((b) => b[1])) / 10 - 8)
    return {
        trains,
        /** The train beside this point, close enough to get in, when it stands. */
        at(p: { x: number; z: number }) { const near = trains.filter((t) => !t.speed).map((t) => ({ t, d: t.beside(p) })).sort((a, b) => a.d - b.d)[0]; return near && near.d < 2.6 ? near.t : null },
        draw() { for (const t of trains) t.draw() },
        night(k: number) { warm.value = 0.5 + k * 0.15; glass.emissiveIntensity = k * 0.9; light.emissiveIntensity = 0.25 + k * 2.4; north.night(k) },
        /** For the map. */
        places() { return trains.map((t) => Object.assign(t.coaches.flatMap((c) => [c.x, c.z]), { colour: t.colour })) },
    }
}
