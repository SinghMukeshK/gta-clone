import * as THREE from 'three'
import { STEP, clamp } from './physics.ts'
import type { Vehicle } from './vehicle.ts'
import type { Ways } from './ways.ts'

/** One way along one street, between two crossings. */
export type Edge = { p: THREE.Vector3[]; w: number; two: boolean; from: string; to: string; back?: Edge; out: Edge[] }
export type Net = { any: Edge[]; wide: Edge[] } // wide: streets a bus fits into
type Street = { p: THREE.Vector3[]; w: number; two: boolean; ok: boolean[] /* the piece before each point can be driven */ }

/** The streets as a net to drive on. Dead ends are left out, so that nobody has to turn round. */
export function buildNet(streets: Street[]): Net {
    const key = (p: THREE.Vector3) => `${p.x.toFixed(1)},${p.z.toFixed(1)}`, uses = new Map<string, number>()
    for (const s of streets) s.p.forEach((p) => uses.set(key(p), (uses.get(key(p)) || 0) + 1))
    const make = (least: number) => {
        let edges: Edge[] = []
        for (const s of streets) {
            if (s.w < least) continue
            for (let i = 0, from = 0; i < s.p.length; i++) {
                if (i === from || i < s.p.length - 1 && uses.get(key(s.p[i]))! < 2) continue
                const p = s.p.slice(from, i + 1), fine = s.ok.slice(from + 1, i + 1).every(Boolean); from = i; if (!fine) continue
                const a: Edge = { p, w: s.w, two: s.two, from: key(p[0]), to: key(p[p.length - 1]), out: [] }; edges.push(a)
                if (s.two) { const b: Edge = { p: p.slice().reverse(), w: s.w, two: true, from: a.to, to: a.from, back: a, out: [] }; a.back = b; edges.push(b) }
            }
        }
        for (let before = -1; before !== edges.length;) {
            before = edges.length; const at = new Map<string, Edge[]>(); for (const e of edges) at.set(e.from, [...(at.get(e.from) || []), e])
            for (const e of edges) e.out = (at.get(e.to) || []).filter((o) => o !== e.back && !tooSharp(e, o)); edges = edges.filter((e) => e.out.length)
        }
        return edges
    }
    return { any: make(5.8), wide: make(9) }
}
const dir = (a: THREE.Vector3, b: THREE.Vector3) => Math.atan2(b.x - a.x, b.z - a.z)
const swing = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
const leave = (e: Edge) => dir(e.p[e.p.length - 2], e.p[e.p.length - 1]), enter = (e: Edge) => dir(e.p[0], e.p[1])
const tooSharp = (e: Edge, o: Edge) => Math.abs(swing(leave(e), enter(o))) > 2.5

/** The line a vehicle keeps to on a street: on the left, as people drive here, but clear of what is parked. */
export function lane(e: Edge, choice: number) {
    const rows = Math.max(1, Math.floor(e.w / 3.2)), one = e.w / rows, k0 = Math.min(choice, rows - 1), off = e.two ? Math.max(1.2, e.w / 4 - 0.35) : e.w / 2 - one * (k0 + 0.5) - (k0 || rows === 1 ? 0 : 0.35), out: THREE.Vector3[] = []
    const side = (p: THREE.Vector3, d: number) => new THREE.Vector3(p.x + Math.cos(d) * off, 0, p.z - Math.sin(d) * off)
    for (let i = 1; i < e.p.length; i++) {
        const a = e.p[i - 1], b = e.p[i], len = a.distanceTo(b), d = dir(a, b), n = Math.max(1, Math.round(len / 4))
        for (let k = i === 1 ? 0 : 1; k <= n; k++) out.push(side(a.clone().lerp(b, k / n), k === n && i < e.p.length - 1 ? d + swing(d, dir(b, e.p[i + 1])) / 2 : d))
    }
    return out
}

export type Thing = { x: number; z: number; r: number; who: object; soft: boolean } // soft: a person or a cow
type Driver = { v: Vehicle; edge: Edge; way: THREE.Vector3[]; choice: number; cruise: number; blocked: number; shove: number; dazed: number; horn: number; back: number
    /** Police after somebody. on: whom, speed: how fast they go, seen: near and in sight. */
    chase?: { at: THREE.Vector3; seen: boolean; on: object; speed: number; reach: ReturnType<Ways['reach']> } }

export class Traffic {
    private boxes = new WeakMap<Edge, THREE.Box3>()
    drivers: Driver[] = []; net: Net; horn: (v: Vehicle) => void
    constructor(net: Net, horn: (v: Vehicle) => void) { this.net = net; this.horn = horn }

    /** Puts a vehicle on the road, somewhere between two distances from the player. */
    send(v: Vehicle, near: THREE.Vector3, from: number, to: number, things: Thing[]) {
        const flat = new THREE.Vector3(near.x, 0, near.z), close = (e: Edge) => { let b = this.boxes.get(e); if (!b) this.boxes.set(e, b = new THREE.Box3().setFromPoints(e.p)); return b.distanceToPoint(flat) < to + 12 }, edges = (v.kind === 'bus' && this.net.wide.length ? this.net.wide : this.net.any).filter(close); if (!edges.length) return false
        for (let n = 0; n < 250; n++) {
            const edge = edges[Math.floor(Math.random() * edges.length)], choice = v.kind === 'bus' ? 1 : Math.floor(Math.random() * 3), way = lane(edge, choice), i = Math.floor(Math.random() * (way.length - 1)), p = way[i]
            const d = Math.hypot(p.x - near.x, p.z - near.z); if (d < from || d > to || things.some((t) => t.who !== v && Math.hypot(t.x - p.x, t.z - p.z) < v.spec.half[2] + t.r + 5)) continue
            const yaw = dir(p, way[i + 1]); v.park(p, yaw); const speed = 5; v.body.setLinvel({ x: Math.sin(yaw) * speed, y: 0, z: Math.cos(yaw) * speed }, true)
            this.drop(v); this.drivers.push({ v, edge, way: way.slice(i + 1), choice, cruise: (v.kind === 'bus' ? 8 : 9) + Math.random() * 3, blocked: 0, shove: 0, dazed: 0, horn: 0, back: 0 }); return true
        }
        return false
    }
    /** Drives on from where the vehicle stands. */
    join(v: Vehicle, cruise: number) { this.drop(v); const d: Driver = { v, edge: this.net.any[0], way: [], choice: 0, cruise, blocked: 0, shove: 0, dazed: 0, horn: 0, back: 0 }; this.pickUp(d); this.drivers.push(d); return d }
    private pickUp(d: Driver) {
        const at = d.v.body.translation(), yaw = d.v.yaw(); let best = Infinity
        for (const e of this.net.any) for (let i = 1; i < e.p.length; i++) { const a = e.p[i - 1], b = e.p[i], vx = b.x - a.x, vz = b.z - a.z, t = clamp(((at.x - a.x) * vx + (at.z - a.z) * vz) / (vx * vx + vz * vz || 1), 0, 1), far = Math.hypot(at.x - a.x - vx * t, at.z - a.z - vz * t) + Math.abs(swing(yaw, Math.atan2(vx, vz))) * 6; if (far < best) { best = far; d.edge = e } }
        const way = lane(d.edge, d.choice); let k = 0, least = Infinity; way.forEach((p, i) => { const f = Math.hypot(p.x - at.x, p.z - at.z); if (f < least) { least = f; k = i } }); d.way = way.slice(Math.min(k + 1, way.length - 1))
    }
    drop(v: Vehicle) { this.drivers = this.drivers.filter((d) => d.v !== v) }
    drives(v: Vehicle) { return this.drivers.some((d) => d.v === v) }

    step(things: Thing[]) { for (const d of this.drivers) this.steer(d, things) }

    private steer(d: Driver, things: Thing[]) {
        const { v } = d, at = v.body.translation(), yaw = v.yaw(), [halfW, , halfL] = v.spec.half
        if (v.up() < 0.5) { v.drive(0, 0, false, 1); d.blocked += STEP; return }
        if (v.crash > 2.2) { d.dazed = 1.5 + Math.random() * 1.5; if (d.horn <= 0) { this.horn(v); d.horn = 2 } }
        if (d.chase) d.dazed = Math.min(d.dazed, 0.5)
        d.horn -= STEP; if (d.dazed > 0) { d.dazed -= STEP; v.drive(0, 0, false, 1); return }
        if (d.chase && this.hunt(d, yaw)) return
        // the road ahead: what is passed goes, new streets are added
        const fx = Math.sin(yaw), fz = Math.cos(yaw)
        while (d.way.length > 1 && ((d.way[0].x - at.x) * fx + (d.way[0].z - at.z) * fz < 0.5 || Math.hypot(d.way[0].x - at.x, d.way[0].z - at.z) < 2.5)) d.way.shift()
        while (d.way.length < (d.chase ? 7 : 16)) {
            const ways = d.edge.out, turn = leave(d.edge), odds = ways.map((o) => (1.6 - Math.min(1.4, Math.abs(swing(turn, enter(o))))) * Math.sqrt(o.w)); let r = Math.random() * odds.reduce((a, b) => a + b, 0), i = 0
            while (i < ways.length - 1 && (r -= odds[i]) > 0) i++
            if (d.chase) { const far = ways.map(d.chase.reach.far); i = far.indexOf(Math.min(...far)) }
            const next = ways[i], more = lane(next, d.choice), bent = Math.abs(swing(turn, enter(next))) > 0.35
            if (bent) { const cut = Math.max(3.5, next.w * 0.45, d.edge.w * 0.45); const end = d.edge.p[d.edge.p.length - 1], close = (p: THREE.Vector3) => Math.hypot(p.x - end.x, p.z - end.z) < cut; while (d.way.length > 1 && close(d.way[d.way.length - 1])) d.way.pop(); while (more.length > 2 && close(more[0])) more.shift() } else more.shift()
            d.way.push(...more); d.edge = next
        }
        // steer at a point some metres ahead, along the line
        const reach = 3.6 + halfL * 0.6 + Math.max(0, v.speed) * 0.45; let left = reach, goal = d.way[0], prev = new THREE.Vector3(at.x, 0, at.z)
        for (const p of d.way) { const len = p.distanceTo(prev); goal = p; if (len >= left) { goal = prev.clone().lerp(p, left / len); break } left -= len; prev = p }
        const gx = goal.x - at.x, gz = goal.z - at.z, dist = Math.hypot(gx, gz) || 1, off = swing(yaw, Math.atan2(gx, gz)), base = Math.abs(v.spec.wheels[0].z) + v.spec.wheels[2].z, want = Math.atan(2 * base * Math.sin(off) / dist)
        // slower before a bend, and behind whatever stands or drives on the line
        let far = 0, bend = 0, gap = Infinity, soft = false; prev = new THREE.Vector3(at.x, 0, at.z); const see = 7 + halfL + Math.max(0, v.speed) * 1.7
        for (const p of d.way) {
            const len = p.distanceTo(prev), h = Math.atan2(p.x - prev.x, p.z - prev.z); if (len > 0.5 && far < 13) bend = Math.max(bend, Math.abs(swing(yaw, h)))
            for (const t of things) { if (t.who === v || t.r < 0 || d.chase?.on === t.who) continue; const s = clamp(((t.x - prev.x) * (p.x - prev.x) + (t.z - prev.z) * (p.z - prev.z)) / (len * len || 1), 0, 1), dx = t.x - prev.x - (p.x - prev.x) * s, dz = t.z - prev.z - (p.z - prev.z) * s, here = far + len * s - t.r; if (Math.hypot(dx, dz) < halfW + t.r + 0.25 && here < gap && (t.x - at.x) * fx + (t.z - at.z) * fz > 0) { if (d.shove > 0 && !t.soft) continue; gap = here; soft = t.soft } }
            far += len; prev = p; if (far > see) break
        }
        const room = gap - halfL - 1.6, limit = Math.min((d.chase ? 18 : d.cruise) * clamp(1 - bend * 0.62, 0.3, 1), Math.max(0, room * 0.75))
        d.shove -= STEP; d.blocked = v.speed < 0.6 ? d.blocked + STEP : Math.max(0, d.blocked - STEP * 2)
        if (d.blocked > 1.5 && gap < Infinity && d.horn <= 0 && Math.random() < 0.012) { this.horn(v); d.horn = 3 + Math.random() * 5 }
        if (d.chase && d.blocked > 0.8 && !soft && d.shove < -1) d.shove = 2 // make way
        if (d.blocked > 5 && !soft && d.shove < -3) d.shove = 2.5 // two waiting for each other: one goes
        const over = v.speed - limit; if (d.chase && d.blocked > 2.2) d.back = 1.2
        if (limit < 0.25 || over > 0.8) v.drive(0, want / v.lock(), false, limit < 0.25 ? 1 : clamp(over * 0.25, 0.1, 1)); else v.drive(clamp(-over * 0.5, 0, 0.8), clamp(want / v.lock(), -1, 1), false)
    }

    /** The last stretch of a chase, off the lane and straight at them. True: this step is taken care of. */
    private hunt(d: Driver, yaw: number) {
        const { v } = d, c = d.chase!, at = v.body.translation()
        if (d.back > 0) { d.back -= STEP; d.blocked = 0; v.drive(-0.9, 0.7, false); if (d.back <= 0) this.pickUp(d); return true }
        if (!c.seen) { if (d.way.length === 0) this.pickUp(d); return false }
        d.way.length = 0; const x = c.at.x - at.x, z = c.at.z - at.z, far = Math.hypot(x, z), off = swing(yaw, Math.atan2(x, z)), turn = clamp(off * 1.6 / v.lock(), -1, 1)
        const limit = clamp(Math.max(0, c.speed) + (far - 7.5) * 0.8, 0, 22) * clamp(1.1 - Math.abs(off) * 0.6, 0.25, 1), over = v.speed - limit
        d.blocked = v.speed < 0.6 && limit > 2 ? d.blocked + STEP : 0; if (d.blocked > 1.2 || Math.abs(off) > 2 && far > 9 && v.speed < 2) { d.back = 1.1; d.blocked = 0 }
        if (limit < 0.4 || over > 1) v.drive(0, turn, false, limit < 0.4 ? 1 : clamp(over * 0.25, 0.1, 1)); else v.drive(clamp(-over * 0.5, 0, 1), turn, false)
        return true
    }
}
