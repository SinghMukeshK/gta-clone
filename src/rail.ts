import * as THREE from 'three'
import { RAPIER, GROUP, STEP, clamp } from './physics.ts'
import { Batch, WHITE, join, painted, type Piece } from './mesh.ts'
import { paint } from './props.ts'
import type { CityData } from './city.ts'
import type { Game } from './game.ts'
import type { Person } from './person.ts'
import type { Thing } from './traffic.ts'

const COACHES = 8, PITCH = 20.4, LONG = COACHES * PITCH, TOP = 17, GAIN = 0.9, WAIT = 24, TICK = 0.1, GROUND = 0.14
export const RAIL = 0.24 // the top of the rails
export const DECK = 0.86 // how high a platform is
const UP = new THREE.Vector3(0, 1, 0), HINDI: Record<string, string> = { Churchgate: 'चर्चगेट', 'Marine Lines': 'मरीन लाइन्स', 'Charni Road': 'चर्नी रोड', 'Grant Road': 'ग्रांट रोड', 'Mumbai Central': 'मुंबई सेंट्रल' }
type Spot = { x: number; z: number; yaw: number }

/** A track, measured from where a train comes in. */
export class Track {
    x: number[] = []; z: number[] = []; s: number[] = []
    constructor(points: number[][]) { let s = 0; points.forEach(([x, z], i) => { if (i) { const d = Math.hypot(x - this.x[this.x.length - 1], z - this.z[this.z.length - 1]); if (d < 0.05) return; s += d } this.x.push(x); this.z.push(z); this.s.push(s) }) }
    get length() { return this.s[this.s.length - 1] }
    at(s: number): Spot {
        let lo = 0, hi = this.s.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.s[m] <= s) lo = m; else hi = m }
        const t = (s - this.s[lo]) / (this.s[hi] - this.s[lo]), dx = this.x[hi] - this.x[lo], dz = this.z[hi] - this.z[lo]; return { x: this.x[lo] + dx * t, z: this.z[lo] + dz * t, yaw: Math.atan2(dx, dz) }
    }
    /** How far along the track the nearest point to this is. */
    near(x: number, z: number) { let best = Infinity, at = 0; for (let i = 1; i < this.s.length; i++) { const vx = this.x[i] - this.x[i - 1], vz = this.z[i] - this.z[i - 1], t = clamp(((x - this.x[i - 1]) * vx + (z - this.z[i - 1]) * vz) / (vx * vx + vz * vz), 0, 1), d = Math.hypot(x - this.x[i - 1] - vx * t, z - this.z[i - 1] - vz * t); if (d < best) { best = d; at = this.s[i - 1] + (this.s[i] - this.s[i - 1]) * t } } return { s: at, d: best } }
}

const within = (x: number, z: number, r: number[]) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const ax = r[i] / 10, az = r[i + 1] / 10, bx = r[j] / 10, bz = r[j + 1] / 10; if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) on = !on } return on }

/** Where the front of a train is, every tenth of a second. halts: where it stops. */
function plan(from: number, to: number, halts: number[]) {
    const out = [from]; let s = from, v = 0; const stops = [...halts.filter((h) => h > from + 1).sort((a, b) => a - b)]
    while (s < to && out.length < 20000) {
        const stop = stops[0] ?? Infinity; v = Math.min(v + GAIN * TICK, TOP, Math.sqrt(2 * GAIN * Math.max(0, stop - s)) + 0.02); s += v * TICK; if (stop - s < 0.04) { s = stop; v = 0; stops.shift(); for (let t = 0; t < WAIT; t += TICK) out.push(s) } out.push(Math.min(s, to))
    }
    return out
}

export type Train = { /** the front */ s: number; speed: number; up: boolean }
type Gate = { x: number; z: number; yaw: number; from: number; to: number; arm: THREE.Object3D }
type Crossing = { x: number; z: number; shut: [number, number][]; gates: Gate[]; things: Thing[]; down: number; rung: number }

/** The local trains of the Western line, to a timetable: between Churchgate and the haze in the north. */
export class Rail {
    trains: Train[] = []; crossings: Crossing[] = []; time = 0; /** seconds between two trains */ every: number
    /** out: northwards, away from Churchgate. Both begin where a train comes in. */
    out: Track; back: Track; halts: { name: string; out: number; back: number }[] = []
    private tables: number[][]; private bodies: RAPIER.RigidBody[] = []; private live: boolean[] = []; private meshes: THREE.InstancedMesh[]; private glass: THREE.MeshStandardMaterial; private before: number[] = []
    private count: number

    constructor(scene: THREE.Object3D, world: RAPIER.World, data: CityData, onRoad: (x: number, z: number) => boolean) {
        const flat = (r: number[]) => { const o: number[][] = []; for (let i = 0; i < r.length; i += 2) o.push([r[i] / 10, r[i + 1] / 10]); return o }
        const [west, east] = data.lines.map(flat).sort((a, b) => a[0][0] - b[0][0]), e = new Track(east), w = new Track(west)
        // trains come in on the eastern track, and change over to the western one on their way out: people drive on the left here, trains too
        const first: number[][] = [], from = 325, over = 95; for (let s = 0; s < from + over; s += 5) { const a = e.at(s), k = w.near(a.x, a.z).s, b = w.at(k), t = clamp((s - from) / over, 0, 1), m = t * t * (3 - 2 * t); first.push([a.x + (b.x - a.x) * m, a.z + (b.z - a.z) * m]) }
        const joined = w.near(first[first.length - 1][0], first[first.length - 1][1]).s; this.out = new Track([...first, ...west.filter((_, i) => w.s[i] > joined + 3)]); this.back = new Track([...east].reverse())
        // where they stop: in the middle of the platform; at Mumbai Central at its southern end, in front of everybody
        for (const name of Object.keys(HINDI)) {
            if (name === 'Churchgate') continue; const decks = data.platforms.filter((p) => p.n === name).map((p) => p.p)
            const mid = (t: Track, up: boolean) => { let lo = Infinity, hi = -Infinity; for (let s = 0; s < t.length; s += 4) { const p = t.at(s), nx = Math.cos(p.yaw) * 2.9, nz = -Math.sin(p.yaw) * 2.9; if (decks.some((d) => within(p.x + nx, p.z + nz, d) || within(p.x - nx, p.z - nz, d))) { lo = Math.min(lo, s); hi = Math.max(hi, s) } } return name === 'Mumbai Central' ? up ? hi - 4 : lo + LONG + 4 : (lo + hi + LONG) / 2 }
            this.halts.push({ name, out: mid(this.out, false), back: mid(this.back, true) })
        }
        const a = plan(LONG + 4, this.out.length, this.halts.map((h) => h.out)), b = plan(0, this.back.length - 4, [...this.halts.map((h) => h.back), this.back.length - 4]); this.tables = [a, b]
        const round = (a.length + b.length) * TICK; this.count = Math.floor(round / 118); this.every = round / this.count
        for (let i = 0; i < this.count; i++) this.trains.push({ s: 0, speed: 0, up: false })

        // the coaches
        this.glass = new THREE.MeshStandardMaterial({ color: 0x2a3640, roughness: 0.25, metalness: 0.3, emissive: 0xffe2a8, emissiveIntensity: 0 })
        const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.count = 0; scene.add(o); return o }, all = this.count * COACHES, { body, panes, nose, reach } = coach()
        this.meshes = [many(body, painted, all), many(panes, this.glass, all), many(nose, painted, this.count * 2), many(reach, painted, this.count * 2)]
        for (let i = 0; i < all; i++) { const o = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -60, 0).setEnabled(false)); world.createCollider(RAPIER.ColliderDesc.cuboid(1.65, 1.95, PITCH / 2 - 0.1).setTranslation(0, 2.05, 0).setFriction(0.3).setCollisionGroups(GROUP.world), o); this.bodies.push(o); this.live.push(false); this.before.push(0) }
        this.gates(scene, data); this.wires(scene, world, data, onRoad); this.mouths(scene, data); stations(scene, world, data); this.move(0)
    }

    /** Barriers where a road goes over the line. Shut while a train is on its way. */
    private gates(scene: THREE.Object3D, data: CityData) {
        const red = new THREE.BoxGeometry(1, 0.1, 0.06), left = new Set(data.crossings.map((_, i) => i)), time = (table: number[], s: number) => { const i = table.findIndex((v) => v >= s); return (i < 0 ? table.length : i) * TICK }
        for (const i of left) {
            const [x, z, yaw] = data.crossings[i], same = [...left].filter((j) => { const c = data.crossings[j]; return Math.hypot(c[0] - x, c[1] - z) < 250 && Math.abs(Math.sin((c[2] - yaw) / 100)) < 0.15 && Math.abs((c[0] - x) * Math.cos(yaw / 100) - (c[1] - z) * Math.sin(yaw / 100)) < 30 }); for (const j of same) left.delete(j)
            const cs = same.map((j) => data.crossings[j]), cx = cs.reduce((s, c) => s + c[0], 0) / cs.length / 10, cz = cs.reduce((s, c) => s + c[1], 0) / cs.length / 10, h = yaw / 100, ux = Math.sin(h), uz = Math.cos(h), wide = Math.max(...cs.map((c) => c[3])) / 10, two = !!cs[0][5]
            const shut: [number, number][] = [], track = [this.out, this.back].map((t) => t.near(cx, cz)); track.forEach((n, k) => { const before = k ? this.tables[0].length * TICK : 0, a = (before + time(this.tables[k], n.s - 7) - 7) % this.every, b = time(this.tables[k], n.s + LONG + 7) - time(this.tables[k], n.s - 7) + 7.5; shut.push([(a + this.every) % this.every, b]) })
            const along = this.out.at(track[0].s).yaw, off = Math.max(...cs.map((c) => Math.abs((c[0] / 10 - cx) * ux + (c[1] / 10 - cz) * uz))) + Math.min(14, 3.4 / Math.max(0.3, Math.abs(Math.sin(along - h)))), c: Crossing = { x: cx, z: cz, shut, gates: [], things: [], down: 0, rung: 0 }
            for (const way of two ? [1, -1] : [1]) {
                const gx = cx - ux * off * way, gz = cz - uz * off * way, lx = Math.cos(h) * way, lz = -Math.sin(h) * way, from = two ? 0.3 : -wide / 2, to = wide / 2 + 0.5, post = new THREE.Group(); post.position.set(gx + lx * to, GROUND, gz + lz * to); post.rotation.y = Math.atan2(lz, -lx)
                const box = new THREE.Mesh(join([{ geo: new THREE.BoxGeometry(0.45, 1.15, 0.45), color: 0x3c4043, at: [0, 0.57, 0] }, { geo: new THREE.CylinderGeometry(0.06, 0.06, 2.9, 8), color: 0xe9e6df, at: [0.02, 1.45, 0.34] }, { geo: new THREE.CylinderGeometry(0.2, 0.2, 0.1, 14), color: 0xc8231c, at: [0.02, 2.6, 0.34], turn: [Math.PI / 2, 0, 0] }]), painted); box.castShadow = true; const len = to - from, n = Math.max(3, Math.round(len / 0.8)), arm = new THREE.Mesh(join(Array.from({ length: n }, (_, k) => ({ geo: red, color: k % 2 ? 0xf4f1ea : 0xc8231c, at: [-(k + 0.5) * len / n, 0, 0] as [number, number, number], scale: [len / n, 1, 1] as [number, number, number] }))), painted), pivot = new THREE.Group(); arm.castShadow = true
                post.rotation.y = Math.atan2(-lz, lx); pivot.position.y = 1.02; pivot.add(arm); post.add(box, pivot); scene.add(post); c.gates.push({ x: gx, z: gz, yaw: h, from, to, arm: pivot })
                for (let o = from + 0.4; o < to - 0.3; o += 1.1) c.things.push({ x: gx + lx * o, z: gz + lz * o, r: 0.5, who: c, soft: true })
            }
            this.crossings.push(c)
        }
    }

    private wires(scene: THREE.Object3D, world: RAPIER.World, data: CityData, onRoad: (x: number, z: number) => boolean) {
        const posts: THREE.Matrix4[] = [], line: number[] = [], still = world.createRigidBody(RAPIER.RigidBodyDesc.fixed()), north = Math.min(...data.boxes.map((b) => b[1])) / 10 - 350
        for (const [t, side] of [[this.out, 1], [this.back, 1]] as const) {
            let p: Spot | null = null
            for (let s = 0; s < t.length; s += 15) { const q = t.at(s); if (p && q.z > north) for (const [a, b] of [[5.55, 5.55], [6.5, 6.5]]) line.push(p.x, a, p.z, q.x, b, q.z); p = q }
            for (let s = t === this.out ? 440 : 10; s < t.length - (t === this.out ? 0 : 260); s += 42) { const q = t.at(s), x = q.x + Math.cos(q.yaw) * 3 * side, z = q.z - Math.sin(q.yaw) * 3 * side; if (q.z < north || onRoad(x, z) || onRoad(x + 1.5, z) || onRoad(x - 1.5, z) || data.platforms.some((d) => within(x, z, d.p))) continue; posts.push(new THREE.Matrix4().compose(new THREE.Vector3(x, GROUND, z), new THREE.Quaternion().setFromAxisAngle(UP, q.yaw), new THREE.Vector3(side, 1, 1))); world.createCollider(RAPIER.ColliderDesc.cylinder(3.4, 0.14).setTranslation(x, 3.5, z).setCollisionGroups(GROUP.world), still) }
        }
        const g = join([{ geo: new THREE.BoxGeometry(0.24, 7, 0.24), color: 0x8b9294, at: [0, 3.5, 0] }, { geo: new THREE.BoxGeometry(3.2, 0.09, 0.09), color: 0x8b9294, at: [-1.6, 6.4, 0] }, { geo: new THREE.BoxGeometry(2.9, 0.06, 0.06), color: 0x6d7476, at: [-1.45, 5.95, 0], turn: [0, 0, -0.27] }, { geo: new THREE.CylinderGeometry(0.1, 0.1, 0.35, 8), color: 0x7a3a22, at: [-2.9, 6.1, 0] }])
        const o = new THREE.InstancedMesh(g, painted, posts.length); posts.forEach((m, i) => o.setMatrixAt(i, m)); o.castShadow = true; o.computeBoundingSphere(); scene.add(o)
        const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(line, 3)); scene.add(new THREE.LineSegments(w, new THREE.LineBasicMaterial({ color: 0x3a3d3f })))
    }

    /** Where the line goes into the station building at Churchgate. */
    private mouths(scene: THREE.Object3D, data: CityData) {
        const P: Piece[] = [], box = new THREE.BoxGeometry(1, 1, 1), home = data.tiles.flatMap((t) => t.homes).find((h) => within(-150, 20, h.p)); if (!home) return
        for (const t of data.lines.map((l) => { const o: number[][] = []; for (let i = 0; i < l.length; i += 2) o.push([l[i] / 10, l[i + 1] / 10]); return new Track(o) })) for (let s = 150; s < 400; s += 0.5) { const p = t.at(s); if (within(p.x, p.z, home.p)) continue; const c = Math.cos(p.yaw), n = Math.sin(p.yaw), put = (color: number, x: number, y: number, z: number, w: number, h: number, d: number) => P.push({ geo: box, color, at: [p.x + c * x + n * z, y, p.z - n * x + c * z], scale: [w, h, d], turn: [0, p.yaw, 0] }); put(0x14161a, 0, 3.1, -0.1, 4.6, 6.1, 0.5); for (const o of [-1, 1]) put(0xd9c7a0, o * 2.5, 3.2, 0, 0.5, 6.4, 0.9); put(0xd9c7a0, 0, 6.5, 0, 5.5, 0.6, 0.9); break }
        scene.add(new THREE.Mesh(join(P), painted))
    }

    private move(dt: number) {
        this.time += dt; const round = this.every * this.count
        this.trains.forEach((t, i) => { const now = ((this.time + i * this.every) % round) / TICK, up = now >= this.tables[0].length, table = this.tables[+up], k = up ? now - this.tables[0].length : now, a = Math.min(table.length - 1, Math.floor(k)), b = Math.min(table.length - 1, a + 1); t.up = up; t.s = table[a] + (table[b] - table[a]) * (k - a); t.speed = (table[b] - table[a]) / TICK })
    }
    /** The middle of a coach, counted from the front. */
    private coach(t: Train, k: number) { const way = t.up ? this.back : this.out, s = t.s - (k + 0.5) * PITCH, a = way.at(s + 7), b = way.at(s - 7); return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, yaw: Math.atan2(a.x - b.x, a.z - b.z) } }

    step(game: Game) {
        this.move(STEP); const here = game.me.centre(), q = new THREE.Quaternion(), people = [...game.folk().map((w) => w.who), ...(game.driving ? [] : [game.me])]; this.near = null
        this.trains.forEach((t, i) => {
            for (let k = 0; k < COACHES; k++) {
                const p = this.coach(t, k), n = i * COACHES + (t.up ? k : COACHES - 1 - k), body = this.bodies[n], far = Math.hypot(p.x - here.x, p.z - here.z)
                if (!this.near || far < this.near.far) this.near = { x: p.x, z: p.z, far, speed: t.speed }
                if (far > 170) { if (this.live[n]) { this.live[n] = false; body.setEnabled(false) } continue }
                const yaw = Math.cos(p.yaw) < 0 ? p.yaw + Math.PI : p.yaw, at = { x: p.x, y: RAIL, z: p.z }; q.setFromAxisAngle(UP, yaw) // both ends are the same: it never has to turn round
                const old = body.translation(); if (!this.live[n] || Math.hypot(old.x - at.x, old.z - at.z) > 2) { this.live[n] = true; body.setEnabled(true); body.setTranslation(at, true); body.setRotation(q, true) } else { body.setNextKinematicTranslation(at); body.setNextKinematicRotation(q) }
                if (far < 120) for (const who of people) this.shove(game, who, p, t, k)
            }
            if (t.speed > 6 && this.near!.far < 260) { const way = t.up ? this.back : this.out, next = this.halts.find((h) => { const d = (t.up ? h.back : h.out) - t.s; return d > 150 && d < 150 + t.speed * STEP }); if (next || this.crossings.some((c) => c.down > 0.5 && Math.abs(Math.hypot(c.x - way.at(t.s).x, c.z - way.at(t.s).z) - 90) < t.speed * STEP / 2 && way.near(c.x, c.z).s > t.s)) { const p = way.at(t.s); game.noise('train', new THREE.Vector3(p.x, 3, p.z), 6) } }
        })
        const now = this.time % this.every
        for (const c of this.crossings) {
            const shut = c.shut.some(([a, long]) => (now - a + this.every) % this.every < long); c.down = clamp(c.down + (shut ? STEP : -STEP) / 1.6, 0, 1)
            if (shut && (c.rung -= STEP) < 0) { c.rung = 0.55; if (Math.hypot(c.x - here.x, c.z - here.z) < 90) game.noise('bell', new THREE.Vector3(c.x, 2, c.z), 1.2) }
        }
    }
    /** The coach that is closest to the player. */
    near: { x: number; z: number; far: number; speed: number } | null = null

    /** Somebody is in the way of a coach: off the track they go. */
    private shove(game: Game, who: Person, p: Spot, t: Train, k: number) {
        if (who.state !== 'up' || who.pos.y > 3.4) return; const dx = who.pos.x - p.x, dz = who.pos.z - p.z; if (dx * dx + dz * dz > 130) return
        const s = Math.sin(p.yaw), c = Math.cos(p.yaw), ahead = dx * s + dz * c, aside = dx * c - dz * s; if (Math.abs(aside) > 2 || Math.abs(ahead) > PITCH / 2 + (k ? 0 : 0.5) || who.pos.y > DECK - 0.1 && Math.abs(aside) > 1.75) return
        const out = aside < 0 ? -1 : 1
        if (t.speed > 1.5) { game.noise('thud', who.centre(), 1.3); who.knock(new THREE.Vector3(s * t.speed * 0.55 + c * out * 6.5, 3.2 + t.speed * 0.1, c * t.speed * 0.55 - s * out * 6.5)); if (who === game.me) game.shake = 1 }
        else if (t.speed > 0.02) { const push = (2.05 - Math.abs(aside)) * out; who.vel.x += c * push * 4; who.vel.z -= s * push * 4 }
    }

    /** What drivers have to wait for. */
    things() { return this.crossings.flatMap((c) => c.down > 0.15 ? c.things : []) }
    night(k: number) { this.glass.emissiveIntensity = k * 0.9 }

    /** For the map: where each train is, from its front to its end. */
    places() { return this.trains.map((t) => [0, 2, 4, COACHES - 1].flatMap((k) => { const p = this.coach(t, k); return [p.x, p.z] })) }

    draw(eye: THREE.Vector3) {
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), n = [0, 0, 0, 0], put = (i: number) => { this.meshes[i].setMatrixAt(n[i]++, m) }
        for (const t of this.trains) for (let k = 0; k < COACHES; k++) {
            const p = this.coach(t, k); if (Math.hypot(p.x - eye.x, p.z - eye.z) > 690) continue
            m.compose(v.set(p.x, RAIL, p.z), q.setFromAxisAngle(UP, p.yaw), one); put(0); put(1); if (k === 2 || k === 5) put(3); if (!k) put(2); if (k === COACHES - 1) { m.compose(v, q.setFromAxisAngle(UP, p.yaw + Math.PI), one); put(2) }
        }
        this.meshes.forEach((o, i) => { o.count = n[i]; o.visible = n[i] > 0; o.instanceMatrix.needsUpdate = true })
        for (const c of this.crossings) for (const g of c.gates) g.arm.rotation.z = -(1 - c.down) * 1.4
    }
}

/** One coach: white, with purple doors that are never shut. */
function coach() {
    const box = new THREE.BoxGeometry(1, 1, 1), white = 0xefeeea, purple = 0x6a2c8c, dark = 0x23262a, body: Piece[] = [], panes: Piece[] = [], put = (to: Piece[], color: number, at: [number, number, number], scale: [number, number, number], turn?: [number, number, number]) => to.push({ geo: box, color, at, scale, turn }), L = PITCH - 0.5
    put(body, dark, [0, 0.72, 0], [2.7, 0.5, L - 1.5]); for (const z of [-6.6, 6.6]) { put(body, 0x1b1c1e, [0, 0.42, z], [2.3, 0.5, 3.3]); for (const o of [-1.1, 1.1]) body.push({ geo: new THREE.CylinderGeometry(0.44, 0.44, 1.9, 12), color: 0x47494b, at: [0, 0.44, z + o], turn: [0, 0, Math.PI / 2] }) }
    put(body, white, [0, 2.3, 0], [3.28, 2.72, L]); body.push({ geo: new THREE.CylinderGeometry(1.64, 1.64, L, 14, 1, false, -Math.PI / 2, Math.PI), color: 0xcfd0ce, at: [0, 3.64, 0], scale: [1, 0.3, 1], turn: [-Math.PI / 2, 0, 0] }); body[body.length - 1].geo = body[body.length - 1].geo.clone().rotateX(-Math.PI / 2).scale(1, 0.28, 1); delete body[body.length - 1].turn; delete body[body.length - 1].scale
    for (const z of [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5]) put(body, 0xb9bbba, [0, 4.1, z], [0.9, 0.2, 1])
    for (const s of [-1, 1]) {
        put(body, purple, [s * 1.63, 1.2, 0], [0.06, 0.42, L]); put(body, purple, [s * 1.63, 3.5, 0], [0.06, 0.2, L])
        for (const z of [-6.4, 0, 6.4]) { put(body, purple, [s * 1.63, 2.25, z], [0.09, 2.35, 2.1]); put(body, 0x15171a, [s * 1.66, 2.2, z], [0.06, 2.1, 1.25]); put(body, 0xc9ccce, [s * 1.7, 2.2, z], [0.05, 2.1, 0.06]) }
        for (const z of [-3.2, 3.2]) for (const o of [-1.35, 0, 1.35]) put(panes, 0, [s * 1.63, 2.62, z + o], [0.07, 0.95, 1.1]); for (const z of [-8.7, 8.7]) put(panes, 0, [s * 1.63, 2.62, z], [0.07, 0.95, 1])
        for (const z of [-3.2, 3.2]) for (const y of [2.45, 2.8]) put(body, 0xd5d7d8, [s * 1.67, y, z], [0.03, 0.03, 3.9])
    }
    put(body, 0x55585b, [0, 2, L / 2 + 0.2], [1.3, 2.1, 0.5])
    const f = L / 2, nose: Piece[] = []; put(nose, white, [0, 2.3, f + 0.12], [3.2, 2.7, 0.3]); put(nose, 0x1d2a33, [0, 2.95, f + 0.28], [2.85, 0.95, 0.06]); put(nose, white, [0, 2.95, f + 0.3], [0.1, 0.95, 0.06]); put(nose, purple, [0, 1.75, f + 0.28], [3.2, 0.75, 0.06]); put(nose, 0xf4c52a, [0, 3.55, f + 0.28], [1.7, 0.24, 0.06]); put(nose, dark, [0, 0.75, f + 0.2], [2.9, 0.4, 0.4]); for (const x of [-1.15, 1.15]) put(nose, 0xfff7d8, [x, 1.4, f + 0.31], [0.34, 0.24, 0.06])
    const reach: Piece[] = [[0.55, -0.5], [0.55, 0.5]].flatMap(([x]) => [{ geo: box, color: 0x4a4d50, at: [x, 4.5, 0.35], scale: [0.05, 0.06, 1.3], turn: [0.75, 0, 0] }, { geo: box, color: 0x4a4d50, at: [x - 1.1, 4.5, 0.35], scale: [0.05, 0.06, 1.3], turn: [0.75, 0, 0] }] as Piece[]); reach.push({ geo: box, color: 0x4a4d50, at: [0, 5.0, 0.2], scale: [0.05, 0.06, 1.25], turn: [-0.85, 0, 0] }, { geo: box, color: 0x33363a, at: [0, 5.28, 0.5], scale: [1.9, 0.05, 0.3] }, { geo: box, color: 0x6b6e70, at: [0, 4.12, 0.3], scale: [1.6, 0.14, 1.9] })
    return { body: join(body), panes: join(panes), nose: join(nose), reach: join(reach) }
}

/** What people read on a platform. */
export const nameBoard = (name: string) => paint(1024, 256, (c) => { c.fillStyle = '#f2c41d'; c.fillRect(0, 0, 1024, 256); c.strokeStyle = '#17181a'; c.lineWidth = 10; c.strokeRect(12, 12, 1000, 232); c.fillStyle = '#17181a'; c.textAlign = 'center'; c.font = '800 104px "Kohinoor Devanagari","Nirmala UI","Noto Sans Devanagari",system-ui'; c.fillText(HINDI[name], 512, 112, 940); c.font = '800 84px system-ui'; c.fillText(name.toUpperCase(), 512, 214, 940) })

/** The bridge for people at Mumbai Central; the roofs leave room for it. */
export const BRIDGE = -3935

/** Platforms: raised, with ramps at their ends, striped roofs and name boards. */
function stations(scene: THREE.Object3D, world: RAPIER.World, data: CityData) {
    const still = world.createRigidBody(RAPIER.RigidBodyDesc.fixed()), solid = (d: RAPIER.ColliderDesc | null) => d && world.createCollider(d.setFriction(0.9).setCollisionGroups(GROUP.world), still)
    const top = new Batch(), side = new Batch(), roof = new Batch(), edge = new Batch(), iron: Piece[] = [], yellow = new THREE.Color(0xe9c22e), grey = new THREE.Color(0.8, 0.76, 0.7), boards = new Map<string, Batch>(), post = new THREE.CylinderGeometry(0.11, 0.13, 1, 8), flat = (b: Batch, p: number[][], n: number[], uv: number[][], c: THREE.Color) => { const [A, B, C] = p, u = B.map((v, i) => v - A[i]), w = C.map((v, i) => v - A[i]), out = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2]; if (out < 0) b.quad([...p].reverse(), n, [...uv].reverse(), c); else b.quad(p, n, uv, c) }, NO = [[0, 0], [0, 0], [0, 0], [0, 0]]
    for (const { p: ring, n: name } of data.platforms) {
        const pts: THREE.Vector2[] = []; for (let i = 0; i < ring.length; i += 2) pts.push(new THREE.Vector2(ring[i] / 10, ring[i + 1] / 10)); if (pts.every((q) => name === 'Churchgate' && q.y > -215)) continue
        top.flat([ring], DECK, 5, WHITE); const turn = THREE.ShapeUtils.isClockWise(pts) ? -1 : 1
        for (const f of THREE.ShapeUtils.triangulateShape(pts, [])) solid(RAPIER.ColliderDesc.convexHull(new Float32Array(f.flatMap((i) => [pts[i].x, -0.3, pts[i].y, pts[i].x, DECK, pts[i].y]))))
        pts.forEach((b, i) => { const a = pts[(i + pts.length - 1) % pts.length], len = a.distanceTo(b); if (len < 0.3) return; const nx = (b.y - a.y) / len * turn, nz = -(b.x - a.x) / len * turn, w = 0.35; flat(side, [[a.x, GROUND - 0.1, a.y], [b.x, GROUND - 0.1, b.y], [b.x, DECK, b.y], [a.x, DECK, a.y]], [nx, 0, nz], [[0, 0], [len / 3, 0], [len / 3, 0.3], [0, 0.3]], grey); if (len > 2.5) { const e = (q: THREE.Vector2, o: number) => [q.x - nx * o, DECK + 0.012, q.y - nz * o]; flat(edge, [e(a, 0.15), e(b, 0.15), e(b, 0.15 + w), e(a, 0.15 + w)], [0, 1, 0], NO, yellow) } })
        // across, every few metres: where the middle is, and how wide
        let A = pts[0], B = pts[1]; for (const a of pts) for (const b of pts) if (a.distanceTo(b) > A.distanceTo(B)) { A = a; B = b } const long = A.distanceTo(B), ax = (B.x - A.x) / long, az = (B.y - A.y) / long
        const cut = (t: number) => { const x = A.x + ax * t, z = A.y + az * t, hits: number[] = []; pts.forEach((b, i) => { const a = pts[(i + pts.length - 1) % pts.length], da = (a.x - x) * ax + (a.y - z) * az, db = (b.x - x) * ax + (b.y - z) * az; if (da > 0 !== db > 0) { const k = da / (da - db); hits.push((a.x + (b.x - a.x) * k - x) * -az + (a.y + (b.y - a.y) * k - z) * ax) } }); hits.sort((a, b) => a - b); if (hits.length < 2) return null; let g = 0; for (let i = 0; i + 1 < hits.length; i += 2) if (hits[i + 1] - hits[i] > hits[g + 1] - hits[g]) g = i; const o = (hits[g] + hits[g + 1]) / 2; return { x: x - az * o, z: z + ax * o, w: hits[g + 1] - hits[g] } }
        type Cut = NonNullable<ReturnType<typeof cut>>; const shown = (c: Cut) => !(name === 'Churchgate' && c.z > -222)
        for (const [t, s] of [[0.6, -1], [long - 0.6, 1]]) { // the ramps
            const e = cut(t), i = cut(t - s * 6); if (!e || !i || !shown(e)) continue; const d = Math.hypot(e.x - i.x, e.z - i.z), dx = (e.x - i.x) / d, dz = (e.z - i.z) / d, w = clamp(e.w, 2.2, 5) / 2, R = 3.6, P = (f: number, o: number, y: number) => [e.x + dx * f - dz * o, y, e.z + dz * f + dx * o], a = P(0.4, -w, DECK), b = P(0.4, w, DECK), c = P(R, w, GROUND), g = P(R, -w, GROUND); flat(top, [a, b, c, g], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], WHITE); for (const o of [-w, w]) flat(side, [P(0.4, o, DECK), P(0.4, o, GROUND - 0.1), P(R, o, GROUND - 0.1), P(R, o, GROUND)], [-dz * Math.sign(o), 0, dx * Math.sign(o)], NO, grey)
            solid(RAPIER.ColliderDesc.convexHull(new Float32Array([...P(-0.6, -w, DECK), ...P(-0.6, w, DECK), ...a, ...b, ...c, ...g, ...P(-0.6, -w, -0.3), ...P(-0.6, w, -0.3), ...P(R, w, -0.3), ...P(R, -w, -0.3)])))
        }
        if (!name) continue
        let was: Cut | null = null
        for (let t = 7; t < long - 5; t += 9) {
            const c = cut(t), good = c && c.w > 2.6 && shown(c) && !(name === 'Mumbai Central' && c.x < -1030 && c.z > BRIDGE - 17 && c.z < BRIDGE + 4) ? c : null
            if (good) { const rows = good.w > 7 ? [-1.7, 1.7] : [0]; for (const o of rows) { iron.push({ geo: post, color: 0x2f5f9e, at: [good.x - az * o, DECK + 1.95, good.z + ax * o], scale: [1, 3.9, 1] }); solid(RAPIER.ColliderDesc.cylinder(1.9, 0.14).setTranslation(good.x - az * o, DECK + 1.9, good.z + ax * o)) } }
            if (good && was) { const e = (q: Cut, o: number, y: number) => [q.x - az * o * q.w / 2, DECK + y, q.z + ax * o * q.w / 2], n = 9 / 2.4; for (const s of [-1, 1]) { const P = [e(was, s * 0.94, 3.75), e(was, 0, 4.3), e(good, 0, 4.3), e(good, s * 0.94, 3.75)], T = [[0, 0], [0, 1], [n, 1], [n, 0]]; flat(roof, P, [-az * s * 0.2, 0.98, ax * s * 0.2], T, WHITE); const F = [e(was, s * 0.94, 3.45), e(was, s * 0.94, 3.75), e(good, s * 0.94, 3.75), e(good, s * 0.94, 3.45)]; flat(roof, F, [-az * s, 0, ax * s], T, WHITE) } }
            was = good
        }
        let b = boards.get(name); if (!b) boards.set(name, b = new Batch())
        for (const t of [4.5, 7 + 9 * Math.round(long / 18) + 4.5, long - 4.5]) { const c = cut(t); if (!c || c.w < 1.1 || !shown(c)) continue; const w = clamp(c.w / 2 - 0.1, 1.1, 1.7), P = (o: number, y: number, f: number) => [c.x - az * o + ax * f, DECK + y, c.z + ax * o + az * f]
            for (const s of [-1, 1]) { flat(b, [P(-w * s, 2.2, 0.04 * s), P(w * s, 2.2, 0.04 * s), P(w * s, 2.2 + w / 2, 0.04 * s), P(-w * s, 2.2 + w / 2, 0.04 * s)], [ax * s, 0, az * s], [[1, 0], [0, 0], [0, 1], [1, 1]], WHITE); const q = P(s * w * 0.9, 1.3, 0); iron.push({ geo: post, color: 0x3c4043, at: [q[0], q[1], q[2]], scale: [0.6, 2.7, 0.6] }) } }
    }
    const stone = (c: string) => paint(256, 256, (g) => { g.fillStyle = c; g.fillRect(0, 0, 256, 256); g.strokeStyle = 'rgba(60,50,40,.28)'; g.lineWidth = 2; for (let i = 0; i <= 256; i += 64) { g.strokeRect(i, -4, 0, 264); g.strokeRect(-4, i, 264, 0) } }, [1, 1]), m = (map: THREE.Texture | null, side: THREE.Side = THREE.DoubleSide) => new THREE.MeshStandardMaterial({ map, vertexColors: true, side, roughness: 0.9 })
    const show = (b: Batch, mat: THREE.Material, cast = false) => { if (!b.pos.length) return; const o = b.mesh(mat, cast); scene.add(o) }
    show(top, m(stone('#c3b8a6'))); show(side, m(stone('#b8ad9c'))); show(edge, m(null)); show(roof, m(paint(128, 32, (g) => { g.fillStyle = '#f3f4f2'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#2f74b8'; g.fillRect(0, 0, 64, 32) }, [1, 1])), true)
    for (const [n, b] of boards) show(b, m(nameBoard(n))); if (iron.length) { const o = new THREE.Mesh(join(iron), painted); o.castShadow = true; scene.add(o) }
}
