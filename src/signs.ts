import * as THREE from 'three'
import type { CityData, Home, Tile } from './city.ts'
import { paint } from './props.ts'
import { Batch } from './mesh.ts'

/** Where streets with different names meet. ways: for each name, the direction of the street there. */
export type Corner = { x: number; z: number; ways: { name: string; yaw: number }[] }
/** A post with a board for each street; y of the boards from the top down. */
export type Sign = { x: number; z: number; corner: Corner; from: number; to: number }

const LONG = 2.8, TALL = 0.7, HIGH = 3.45, KERB = 0.14, MOST = 3
const COLS = 8, CELL = [256, 64]
/** How far apart two streets point, without regard to which end is which: 0 to a quarter turn. */
const apart = (a: number, b: number) => { const d = Math.abs(a - b) % Math.PI; return Math.min(d, Math.PI - d) }
/** "Patthe Bapurao Marg (Falkland Road)": today's name, and the one in brackets that people know it by. */
export const both = (name: string) => { const m = /^(.*?)\s*\((.+)\)$/.exec(name); return m ? [m[1], m[2]] : [name, ''] }

export function corners(data: CityData): Corner[] {
    const at = new Map<string, Corner>()
    for (const r of data.roads) if (r.n) for (let i = 0; i < r.p.length; i += 2) {
        if (!r.j[i / 2]) continue; const k = r.p[i] + ',' + r.p[i + 1], a = Math.max(0, i - 2), b = Math.min(r.p.length - 2, i + 2)
        let c = at.get(k); if (!c) at.set(k, c = { x: r.p[i] / 10, z: r.p[i + 1] / 10, ways: [] })
        if (!c.ways.some((w) => w.name === r.n)) c.ways.push({ name: r.n, yaw: Math.atan2(r.p[b] - r.p[a], r.p[b + 1] - r.p[a + 1]) })
    }
    return [...at.values()].filter((c) => c.ways.length > 1)
}

/** Finds a free spot for a post at each corner; where the houses leave none, there is no sign. */
export function placeSigns(data: CityData, all: Corner[], tileAt: (x: number, z: number) => Tile | undefined, within: (x: number, z: number, ring: number[]) => boolean): Sign[] {
    const near = new Map<string, { h: Home; b: number[] }[]>(), G = 30 // the houses by where they stand
    for (const t of data.tiles) for (const h of t.homes) {
        const b = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < h.p.length; i += 2) { b[0] = Math.min(b[0], h.p[i] / 10); b[1] = Math.min(b[1], h.p[i + 1] / 10); b[2] = Math.max(b[2], h.p[i] / 10); b[3] = Math.max(b[3], h.p[i + 1] / 10) }
        for (let x = Math.floor(b[0] / G); x <= Math.floor(b[2] / G); x++) for (let z = Math.floor(b[1] / G); z <= Math.floor(b[3] / G); z++) { const k = x + ',' + z, l = near.get(k), o = { h, b }; if (l) l.push(o); else near.set(k, [o]) }
    }
    const on = (x: number, z: number, kinds: ('road' | 'paved' | 'green' | 'dirt')[]) => { const t = tileAt(x, z); return !!t && kinds.some((k) => t[k].some((s) => within(x, z, s[0]) && !s.slice(1).some((h) => within(x, z, h)))) }
    const house = (x: number, z: number) => (near.get(Math.floor(x / G) + ',' + Math.floor(z / G)) || []).some(({ h, b }) => x > b[0] && x < b[2] && z > b[1] && z < b[3] && within(x, z, h.p))
    const ring = [0, 1, 2, 3, 4, 5].map((i) => [Math.sin(i * Math.PI / 3), Math.cos(i * Math.PI / 3)]), out: Sign[] = [], done = new Map<string, Corner[]>()
    for (const c of all) {
        if (!c.ways.some((w) => apart(w.yaw, c.ways[0].yaw) > 0.45)) continue // one street that goes on under another name
        const k = c.ways.map((w) => w.name).sort().join('|'), before = done.get(k) || []; if (before.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 45)) continue // both halves of a wide road
        let best: { x: number; z: number } | null = null, least = Infinity
        for (let d = 3.5; d < 17 && d < least; d += 0.75) for (let i = 0; i < 24; i++) {
            const x = c.x + Math.sin(i * Math.PI / 12) * d, z = c.z + Math.cos(i * Math.PI / 12) * d
            if (!on(x, z, ['paved', 'green', 'dirt']) || house(x, z) || ring.some(([a, b]) => on(x + a * 0.5, z + b * 0.5, ['road']) || house(x + a * 0.45, z + b * 0.45))) continue
            if ((tileAt(x, z)?.things || []).some(([a, b]) => Math.hypot(a / 10 - x, b / 10 - z) < 1.3)) continue
            let bad = d; for (const w of c.ways.slice(0, MOST)) for (const s of [-1, 1]) { const ex = x + Math.sin(w.yaw) * s * LONG / 2, ez = z + Math.cos(w.yaw) * s * LONG / 2; if (house(ex, ez)) bad = Infinity; else if (on(ex, ez, ['road'])) bad += 2 }
            if (bad < least) { least = bad; best = { x, z } }
        }
        if (best) { out.push({ ...best, corner: c, from: 0, to: 0 }); done.set(k, [...before, c]) }
    }
    return out
}

/** The picture with every name that is on a sign, and where each one is on it. */
export function boards(signs: Sign[]) {
    const names = [...new Set(signs.flatMap((s) => s.corner.ways.slice(0, MOST).map((w) => w.name)))], rows = Math.ceil((names.length + 1) / COLS), [W, H] = CELL
    const map = paint(COLS * W, rows * H, (c) => {
        c.fillStyle = '#ffffff'; c.fillRect(0, 0, COLS * W, rows * H); c.textAlign = 'center'; c.textBaseline = 'middle' // the first cell stays white: the posts
        names.forEach((name, n) => {
            const i = n + 1, x = (i % COLS) * W, y = Math.floor(i / COLS) * H, [now, old] = both(name); c.fillStyle = '#0f3d78'; c.fillRect(x, y, W, H); c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.strokeRect(x + 4, y + 4, W - 8, H - 8); c.fillStyle = '#ffffff'
            const room = W - 20, px = old ? 25 : 31; c.font = `800 ${px}px system-ui`
            const words = now.split(' '), two = c.measureText(now).width > room * 1.18 && words.length > 1
            if (two) { // broken where the halves are the most alike
                let cut = 1, least = Infinity; for (let k = 1; k < words.length; k++) { const w = Math.max(c.measureText(words.slice(0, k).join(' ')).width, c.measureText(words.slice(k).join(' ')).width); if (w < least) { least = w; cut = k } }
                const s = old ? 17 : 22; c.font = `800 ${s}px system-ui`; const top = old ? 15 : 21, step = old ? 17 : 23; c.fillText(words.slice(0, cut).join(' '), x + W / 2, y + top, room); c.fillText(words.slice(cut).join(' '), x + W / 2, y + top + step, room)
            } else c.fillText(now, x + W / 2, y + (old ? 23 : H / 2 + 1), room)
            if (old) { c.font = '700 14px system-ui'; c.fillText(old, x + W / 2, y + 50, room) }
        })
    }, [1, 1])
    const cell = new Map(names.map((n, k) => { const i = k + 1, u = i % COLS, v = Math.floor(i / COLS); return [n, [u / COLS, 1 - (v + 1) / rows, (u + 1) / COLS, 1 - v / rows]] }))
    return { map, cell, plain: [0.5 / COLS, 1 - 0.5 / rows] }
}

const IRON = new THREE.Color(0x565c5f), CLEAN = new THREE.Color(1, 1, 1)
/** Adds the post and its boards; the sign remembers which corners of the batch are its own. */
export function build(b: Batch, s: Sign, cell: Map<string, number[]>, plain: number[]) {
    s.from = b.pos.length / 3
    const P = [plain, plain, plain, plain], r = 0.045
    for (const [nx, nz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const at = (o: number, y: number) => [s.x + nx * r + nz * o * r, y, s.z + nz * r - nx * o * r]; b.quad([at(-1, KERB), at(1, KERB), at(1, HIGH), at(-1, HIGH)], [nx, 0, nz], P, IRON) }
    s.corner.ways.slice(0, MOST).forEach((w, i) => {
        const y = HIGH - 0.05 - i * (TALL + 0.06), [u0, v0, u1, v1] = cell.get(w.name)!
        for (const side of [1, -1]) { // one face for each way of coming up to it; the words run to the reader's right
            const n = [Math.cos(w.yaw) * side, 0, -Math.sin(w.yaw) * side], R = [n[2], 0, -n[0]], at = (o: number, Y: number) => [s.x + R[0] * o * LONG / 2 + n[0] * 0.06, Y, s.z + R[2] * o * LONG / 2 + n[2] * 0.06]
            b.quad([at(-1, y - TALL), at(1, y - TALL), at(1, y), at(-1, y)], n, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], CLEAN)
        }
    })
    s.to = b.pos.length / 3
}

/** The next street that crosses this one, ahead of somebody going that way. */
export function ahead(all: Corner[], on: string, p: { x: number; z: number }, yaw: number) {
    if (!on) return null; let best: { name: string; far: number } | null = null; const s = Math.sin(yaw), c = Math.cos(yaw)
    for (const o of all) { const dx = o.x - p.x, dz = o.z - p.z, far = Math.hypot(dx, dz); if (far < 12 || far > 160 || best && far >= best.far || dx * s + dz * c < far * 0.93 || !o.ways.some((w) => w.name === on)) continue; best = { name: both(o.ways.find((w) => w.name !== on)!.name)[0], far } }
    return best
}

/** Each street as one long line for the map, the main roads first, then the longest; tenths of a metre. */
export function streets(data: CityData) {
    const big = new Set(data.roads.filter((r) => /^(primary|secondary)$/.test(r.k)).map((r) => r.n)), by = new Map<string, number[][]>(); for (const r of data.roads) if (r.n && r.k !== 'service') { const l = by.get(r.n); if (l) l.push(r.p); else by.set(r.n, [r.p]) }
    const len = (p: number[]) => { let d = 0; for (let i = 2; i < p.length; i += 2) d += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return d }
    return [...by].map(([name, parts]) => {
        const left = parts.slice().sort((a, b) => len(b) - len(a)); let best: number[] = []
        while (left.length) {
            let line = left.shift()!.slice(); const turn = (p: number[]) => { const o: number[] = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o }
            for (let more = true; more;) {
                more = false
                for (const back of [false, true]) { if (back) line = turn(line); const n = line.length, ex = line[n - 2], ez = line[n - 1], dx = ex - line[n - 4], dz = ez - line[n - 3], d = Math.hypot(dx, dz) || 1; let pick = -1, flip = false, straight = 0.5
                    left.forEach((p, i) => { for (const f of [false, true]) { const q = f ? turn(p) : p; if (q[0] !== ex || q[1] !== ez) continue; const qx = q[2] - q[0], qz = q[3] - q[1], go = (qx * dx + qz * dz) / d / (Math.hypot(qx, qz) || 1); if (go > straight) { straight = go; pick = i; flip = f } } })
                    if (pick >= 0) { const [p] = left.splice(pick, 1); line.push(...(flip ? turn(p) : p).slice(2)); more = true } }
            }
            if (len(line) > len(best)) best = line
        }
        return { name: both(name)[0], line: best, len: len(best), main: big.has(name) }
    }).sort((a, b) => +b.main - +a.main || b.len - a.len)
}
