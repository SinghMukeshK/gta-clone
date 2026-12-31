import * as THREE from 'three'
import type { Edge, Net } from './traffic.ts'

/** A place to stop at the side of a street. kerb: where somebody waits. */
export type Stop = { name: string; road: THREE.Vector3; kerb: THREE.Vector3; yaw: number }
type Hop = { to: string; p: THREE.Vector3[]; len: number }
const long = (p: THREE.Vector3[]) => { let d = 0; for (let i = 1; i < p.length; i++) d += p[i].distanceTo(p[i - 1]); return d }

/** Finds the way through the streets: for the line on the map, and for the police. */
export class Ways {
    net: Net; private hops = new Map<string, Hop[]>(); private into = new Map<string, Edge[]>(); private len = new Map<Edge, number>(); private main = new Set<string>()
    private core: Edge[] // the streets that drivers can get to from anywhere
    constructor(net: Net) {
        this.net = net; const add = (from: string, h: Hop) => { const l = this.hops.get(from); if (l) l.push(h); else this.hops.set(from, [h]) }
        for (const e of net.any) { const len = long(e.p); this.len.set(e, len); this.into.set(e.to, [...(this.into.get(e.to) || []), e]); add(e.from, { to: e.to, p: e.p, len }); if (!e.two) add(e.to, { to: e.from, p: e.p.slice().reverse(), len }) }
        // the largest part that hangs together; a stop is never on an island
        const seen = new Set<string>(); for (const k of this.hops.keys()) { if (seen.has(k)) continue; const part = new Set([k]), todo = [k]; while (todo.length) for (const h of this.hops.get(todo.pop()!)!) if (!part.has(h.to)) { part.add(h.to); todo.push(h.to) } for (const n of part) seen.add(n); if (part.size > this.main.size) this.main = part }
        const on = (e: Edge) => { const got = new Set([e]); for (const g of got) for (const o of g.out) got.add(o); return [...got] }
        const once = on(net.any[0]); this.core = on(once[once.length - 1])
    }

    /** The nearest point on a street. */
    near(p: THREE.Vector3, edges = this.net.any, ok: (e: Edge) => boolean = () => true) {
        let best = Infinity, edge = edges[0], i = 1; const q = new THREE.Vector3()
        for (const e of edges) { if (!this.main.has(e.from) || !ok(e)) continue; for (let k = 1; k < e.p.length; k++) { const a = e.p[k - 1], b = e.p[k], vx = b.x - a.x, vz = b.z - a.z, t = Math.min(1, Math.max(0, ((p.x - a.x) * vx + (p.z - a.z) * vz) / (vx * vx + vz * vz || 1))), x = a.x + vx * t, z = a.z + vz * t, d = Math.hypot(p.x - x, p.z - z); if (d < best) { best = d; edge = e; i = k; q.set(x, 0, z) } } }
        return { edge, i, q, d: best }
    }

    stop(name: string, at: THREE.Vector3, wide = false): Stop {
        const { edge: e, i, q } = this.near(at, wide ? this.net.wide : this.net.any, (o) => o.w >= 6), a = e.p[i - 1], b = e.p[i], yaw = Math.atan2(b.x - a.x, b.z - a.z)
        for (const end of [e.p[0], e.p[e.p.length - 1]]) { const d = q.distanceTo(end); if (d < 12 && a.distanceTo(b) > 26) q.addScaledVector(b.clone().sub(a).normalize(), (end === e.p[0] ? 1 : -1) * (12 - d)) } // not on the crossing
        const left = (d: number) => new THREE.Vector3(q.x + Math.cos(yaw) * d, 0, q.z - Math.sin(yaw) * d)
        return { name, road: left(e.w / 2 - 1.4), kerb: left(e.w / 2 + 1.1).setY(0.16), yaw }
    }

    /** The shortest way along the streets, on foot or in a hurry: one-way signs do not count. */
    path(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
        const a = this.near(from), b = this.near(to); if (a.edge === b.edge || a.edge.back === b.edge) return [from, a.q, b.q, to]
        const start = (n: typeof a) => { const { edge: e, i, q } = n; return [{ key: e.from, p: [q, ...e.p.slice(0, i).reverse()] }, { key: e.to, p: [q, ...e.p.slice(i)] }].map((o) => ({ ...o, len: long(o.p) })) }
        const cost = new Map<string, number>(), came = new Map<string, { from: string; hop: Hop }>(), open = new Set<string>(), first = start(a), last = start(b); for (const f of first) { cost.set(f.key, Math.min(f.len, cost.get(f.key) ?? Infinity)); open.add(f.key) }
        this.spread(cost, open, (k, reach) => { for (const h of this.hops.get(k) || []) reach(h.to, h.len, () => came.set(h.to, { from: k, hop: h })) }, new Set(last.map((l) => l.key)))
        const end = last.reduce((x, y) => (cost.get(x.key) ?? Infinity) + x.len <= (cost.get(y.key) ?? Infinity) + y.len ? x : y); if (!cost.has(end.key)) return [from, to]
        const parts: THREE.Vector3[][] = [end.p.slice().reverse()]; let k = end.key; while (came.has(k)) { const c = came.get(k)!; parts.unshift(c.hop.p); k = c.from }
        parts.unshift(first.filter((f) => f.key === k).reduce((x, y) => x.len <= y.len ? x : y).p)
        const out = [from]; for (const p of parts) for (const q of p) if (out[out.length - 1].distanceToSquared(q) > 0.01) out.push(q); out.push(to); return out
    }
    length(from: THREE.Vector3, to: THREE.Vector3) { return long(this.path(from, to)) }

    /** For drivers: how far it is from each crossing to there, keeping to one-way streets. */
    reach(to: THREE.Vector3) {
        const { edge, i, q } = this.near(to, this.core), cost = new Map([[edge.from, long([...edge.p.slice(0, i), q])]]); if (edge.back) cost.set(edge.to, long([q, ...edge.p.slice(i)]))
        this.spread(cost, new Set(cost.keys()), (k, reach) => { for (const e of this.into.get(k) || []) reach(e.from, this.len.get(e)!) }); return { edge, far: (e: Edge) => e === edge || e === edge.back ? 0 : this.len.get(e)! + (cost.get(e.to) ?? 9e9) }
    }

    private spread(cost: Map<string, number>, open: Set<string>, next: (k: string, reach: (to: string, len: number, taken?: () => void) => void) => void, until?: Set<string>) {
        while (open.size) {
            let k = '', least = Infinity; for (const o of open) { const c = cost.get(o)!; if (c < least) { least = c; k = o } } open.delete(k); if (until?.delete(k) && !until.size) return
            next(k, (to, len, taken) => { if (least + len < (cost.get(to) ?? Infinity) - 1e-6) { cost.set(to, least + len); open.add(to); taken?.() } })
        }
    }
}
