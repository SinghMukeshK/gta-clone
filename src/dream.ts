import * as THREE from 'three'
import type { Piece } from './mesh.ts'
import { ball, both, box, rod, type Model } from './vehicle.ts'

/** The cars, the two-wheelers and the airliner that came with the Garden House. No maker's name or badge is on any of them. Front is +z. */
type V3 = [number, number, number]
type Side = [number, number][]
const AXLE = -0.16, BLACK = 0x15171a, CHROME = 0xc3c6c8

/** Flat faces, each turned to look away from this point. */
export function faces(quads: V3[][], from: V3, color: number): Piece {
    const pos: number[] = [], nor: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), o = new THREE.Vector3(...from), n = new THREE.Vector3()
    for (const q of quads) for (let i = 1; i + 1 < q.length; i++) {
        a.set(...q[0]); b.set(...q[i]); c.set(...q[i + 1]); n.copy(b).sub(a).cross(c.clone().sub(a)); if (n.lengthSq() < 1e-12) continue; n.normalize(); const out = n.dot(a.clone().add(b).add(c).divideScalar(3).sub(o)) > 0; if (!out) n.negate()
        for (const p of out ? [a, b, c] : [a, c, b]) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z) }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return { geo, color }
}

/** Where the body is along its length: [z, half its width, height of the shoulder, height of the middle]. */
type Cut = [number, number, number, number]
/** The sheet metal of a car, drawn over its cuts, with real arches over the wheels. edge: a sharp line along the shoulder instead of a round one. */
function shell(cuts: Cut[], axles: [number, number], r: number, sill: number, color: number, edge: boolean): Piece[] {
    const at = (z: number): Cut => { let i = 1; while (i < cuts.length - 1 && cuts[i][0] > z) i++; const a = cuts[i - 1], b = cuts[i], t = (a[0] - z) / (a[0] - b[0]), k = edge ? t : t * t * (3 - 2 * t); return [z, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k] }
    const first = cuts[0][0], last = cuts[cuts.length - 1][0], zs = new Set<number>(cuts.map((c) => c[0])); for (let i = 1; i < 26; i++) zs.add(first + (last - first) * i / 26); for (const a of axles) for (let i = 0; i <= 14; i++) zs.add(a + Math.cos(i * Math.PI / 14) * r)
    const list = [...zs].sort((a, b) => b - a), low = (z: number) => Math.max(sill, ...axles.map((a) => Math.abs(z - a) < r ? AXLE + Math.sqrt(r * r - (z - a) ** 2) : -9))
    const rows = list.map((z) => { const [, w, sh, deck] = at(z), l = low(z), m = Math.max(l + 0.01, Math.min(0.1, sh - 0.06)), s = Math.max(sh, m + 0.02), d = Math.max(deck, s + 0.005); return [[w * 0.955, l], [w, m], [w * 0.985, s], [w * 0.84, d], [w * 0.42, d + 0.025], [0, d + 0.032]].map(([x, y]) => [x, y, z] as V3) })
    const bands = rows[0].length - 1, normal = (i: number, k: number) => { const a = new THREE.Vector3(...rows[i][k]), b = new THREE.Vector3(...rows[i + 1][k]), c = new THREE.Vector3(...rows[i][k + 1]), d = new THREE.Vector3(...rows[i + 1][k + 1]); const n = d.sub(a).cross(c.sub(b)); if (n.x * 0.5 + n.y < 0 && k > 1 || k <= 1 && n.x < 0) n.negate(); return n.normalize() }
    const flat = Array.from({ length: rows.length - 1 }, (_, i) => Array.from({ length: bands }, (_, k) => normal(i, k))), soft = (i: number, k: number, corner: number) => { const n = new THREE.Vector3(); for (const a of [i - 1, i]) for (const b of !edge && corner > 1 || corner > 3 ? [corner - 1, corner] : [k]) if (flat[a]?.[b]) n.add(flat[a][b]); return n.normalize() }
    const pos: number[] = [], nor: number[] = []
    for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < bands; k++) for (const s of [1, -1]) {
        const c = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]], P = c.map(([a, b]) => rows[a][b]), N = c.map(([a, b]) => soft(a, k, b)), n = flat[i][k], e = new THREE.Vector3(...P[1]).sub(new THREE.Vector3(...P[0])).cross(new THREE.Vector3(...P[2]).sub(new THREE.Vector3(...P[0]))), right = e.dot(n) > 0
        for (const t of right === s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { pos.push(P[t][0] * s, P[t][1], P[t][2]); nor.push(N[t].x * s, N[t].y, N[t].z) }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    const end = (row: V3[], way: number) => faces([[...row, ...[...row].slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z] as V3)]], [0, 0.1, row[0][2] - way], color), long = first - last
    return [{ geo, color }, end(rows[0], 1), end(rows[rows.length - 1], -1), box(1.16, 0.34, long - 0.5, BLACK, 0, -0.06, (first + last) / 2)]
}

/** Roof, pillars and glass. line: windscreen below, its top, end of the roof, end of the rear window, as [z, height]; wide below and above. */
function cabin(line: Side, wb: number, wr: number, color: number, slats = false): { body: Piece[]; panes: Piece[] } {
    const [a, b, c, d] = line, mid: V3 = [0, 0.45, (a[0] + d[0]) / 2], p = (q: [number, number], x: number, o = 0): V3 => [x, q[1] + o, q[0]], body: Piece[] = [], panes: Piece[] = []
    const bar = (u: V3, v: V3, t: number, col = color) => { const from = new THREE.Vector3(...u), way = new THREE.Vector3(...v).sub(from), turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize())), m = from.addScaledVector(way, 0.5); body.push({ geo: new THREE.BoxGeometry(t, way.length() + t * 0.6, t), color: col, at: [m.x, m.y, m.z], turn: [turn.x, turn.y, turn.z] }) }
    const top = (x: number, lift: number, q: [number, number]): V3 => [x, q[1] + lift, q[0]], mids: [number, number] = [(b[0] + c[0]) / 2, Math.max(b[1], c[1]) + 0.012], strip = (x0: number, l0: number, x1: number, l1: number) => [[top(x0, l0, b), top(x1, l1, b), top(x1, l1, mids), top(x0, l0, mids)], [top(x0, l0, mids), top(x1, l1, mids), top(x1, l1, c), top(x0, l0, c)]]
    body.push(faces([...strip(-wr, 0, -wr * 0.6, 0.032), ...strip(-wr * 0.6, 0.032, wr * 0.6, 0.032), ...strip(wr * 0.6, 0.032, wr, 0)], mid, color), faces([[p(b, -wr), p(b, wr), p(c, wr), p(c, -wr)]], [0, 9, 0], 0x24262a))
    for (const s of [1, -1]) {
        bar(p(a, s * wb), p(b, s * wr), 0.055); bar(p(b, s * wr), p(c, s * wr), 0.05); bar(p(c, s * wr), p(d, s * wb), 0.07); const k = 0.18, door: [number, number] = [c[0] + 0.12, c[1]], foot: [number, number] = [c[0] + 0.05, a[1] + (d[1] - a[1]) * 0.6]; bar(p(door, s * wr), p(foot, s * wb), 0.06, BLACK)
        const rear: V3 = [s * (wr + (wb - wr) * (1 - k)), c[1] + (d[1] - c[1]) * (1 - k), c[0] + (d[0] - c[0]) * (1 - k)]; panes.push(faces([[p(a, s * wb), p(b, s * wr), p(c, s * wr), rear, p(d, s * wb)]], mid, 0xffffff))
    }
    panes.push(faces([[p(a, -wb), p(a, wb), p(b, wr), p(b, -wr)]], mid, 0xffffff))
    if (slats) { const n = 6; body.push(faces([[p(c, -wr, -0.03), p(c, wr, -0.03), p(d, wb, -0.03), p(d, -wb, -0.03)]], mid, BLACK)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, w = wr + (wb - wr) * t; box1(body, color, w * 1.9, 0.02, Math.abs(d[0] - c[0]) / n * 0.62, 0, c[1] + (d[1] - c[1]) * t + 0.01, c[0] + (d[0] - c[0]) * t, Math.atan2(c[1] - d[1], c[0] - d[0]) * 0.55) } } else panes.push(faces([[p(c, -wr), p(c, wr), p(d, wb), p(d, -wb)]], mid, 0xffffff))
    return { body, panes }
}
const box1 = (to: Piece[], color: number, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0) => { to.push(box(w, h, d, color, x, y, z, rx)) }
const seats = (z: number, y: number, color: number, dash: number): Piece[] => [...both((s) => [box(0.46, 0.5, 0.12, color, s * 0.36, y + 0.28, z - 0.28, -0.22), box(0.46, 0.12, 0.46, color, s * 0.36, y, z), box(0.26, 0.14, 0.08, color, s * 0.36, y + 0.57, z - 0.36, -0.2)]), box(1.26, 0.12, 0.24, BLACK, 0, dash, 0.5), box(0.16, 0.2, 0.9, BLACK, 0, y, z + 0.15)]
/** A flat shape on both sides of a car. */
const decal = (pts: Side, x: number, color: number): Piece[] => both((s) => [faces([pts.map(([z, y]) => [s * x, y, z] as V3)], [0, 0, 0], color)])
const plates = (front: number, back: number, y: number, yb: number): Piece[] => [box(0.46, 0.1, 0.02, 0xf2f2ee, 0, y, front), box(0.46, 0.11, 0.02, 0xf2f2ee, 0, yb, back)]
const mirrors = (x: number, y: number, z: number, color: number): Piece[] => both((s) => [box(0.17, 0.09, 0.11, color, s * x, y, z), box(0.14, 0.03, 0.04, BLACK, s * (x - 0.1), y - 0.05, z)])

/** The German coupé: a long bonnet, a proper boot, and two upright nostrils between round lamps. */
export function coupe(red = 0xc8141c): Model {
    const c = cabin([[0.86, 0.45], [0.08, 0.87], [-0.86, 0.86], [-1.62, 0.5]], 0.77, 0.57, red), f = 2.3, b = -2.27
    return {
        body: [...shell([[f, 0.78, 0.2, 0.25], [2.16, 0.88, 0.29, 0.34], [1.38, 0.955, 0.36, 0.43], [0.8, 0.93, 0.37, 0.46], [-0.6, 0.93, 0.39, 0.46], [-1.38, 0.965, 0.41, 0.48], [-2.05, 0.9, 0.42, 0.51], [b, 0.83, 0.37, 0.48]], [1.38, -1.38], 0.41, -0.2, red, false), ...c.body,
            ...both((s) => [box(0.25, 0.3, 0.05, CHROME, s * 0.15, 0.09, f + 0.005), box(0.21, 0.26, 0.06, BLACK, s * 0.15, 0.09, f + 0.01), ...[-0.06, 0, 0.06].map((o) => box(0.014, 0.25, 0.07, 0x6d7276, s * 0.15 + o, 0.09, f + 0.012)), box(0.34, 0.15, 0.1, BLACK, s * 0.59, 0.14, 2.265), box(0.3, 0.14, 0.08, BLACK, s * 0.62, -0.13, 2.22), box(0.05, 0.03, 0.9, red, s * 0.24, 0.452, 1.35, 0.085),
                box(0.36, 0.13, 0.05, 0x3a0d10, s * 0.58, 0.26, b - 0.005), box(0.08, 0.08, 0.1, CHROME, s * 0.34, -0.17, b - 0.02), box(0.08, 0.08, 0.1, CHROME, s * 0.46, -0.17, b - 0.02), box(0.012, 0.42, 0.014, BLACK, s * 0.94, 0.16, 0.72), box(0.012, 0.42, 0.014, BLACK, s * 0.945, 0.16, -0.62), box(0.03, 0.03, 0.18, CHROME, s * 0.945, 0.27, -0.45), box(0.02, 0.07, 0.22, BLACK, s * 0.95, 0.2, 0.88), box(0.06, 0.06, 1.9, BLACK, s * 0.92, -0.2, 0)]),
            box(1.1, 0.12, 0.06, BLACK, 0, -0.14, f - 0.02), box(1.6, 0.05, 0.16, BLACK, 0, -0.22, f - 0.08), box(1.3, 0.12, 0.08, BLACK, 0, -0.16, b), box(1.5, 0.025, 0.12, red, 0, 0.545, b + 0.07, 0.15), ...plates(f + 0.045, b - 0.03, -0.13, 0.1), ...mirrors(0.97, 0.5, 0.62, red)],
        dull: [...seats(-0.25, 0.1, 0xd9c7a8, 0.42), box(1.2, 0.3, 0.12, 0xd9c7a8, 0, 0.42, -1.05, -0.2)], panes: c.panes,
        lamps: [[0.52, 0.14, 2.325], [0.67, 0.14, 2.31], [-0.52, 0.14, 2.325], [-0.67, 0.14, 2.31]], lampSize: 0.06, tails: [0.46, 0.58, 0.7].flatMap((x) => [[x, 0.27, b - 0.035], [-x, 0.27, b - 0.035]] as V3[]), bar: [-0.36, 0.47, 0.32],
    }
}

/** The Italian wedge: very low and very wide, all corners, with a wing on its tail. */
export function wedge(green = 0x0d4a2a): Model {
    const c = cabin([[1, 0.34], [-0.04, 0.68], [-0.56, 0.69], [-1.78, 0.49]], 0.74, 0.5, green, true), f = 2.24, b = -2.18
    return {
        body: [...shell([[f, 0.72, -0.04, 0], [2, 0.92, 0.07, 0.11], [1.3, 0.98, 0.3, 0.32], [0.82, 0.93, 0.3, 0.37], [-0.2, 0.93, 0.35, 0.43], [-0.75, 0.97, 0.39, 0.46], [-1.32, 1.02, 0.44, 0.5], [-2, 0.99, 0.45, 0.5], [b, 0.92, 0.4, 0.46]], [1.3, -1.32], 0.43, -0.21, green, true), ...c.body,
            ...decal([[0.62, -0.1], [-0.55, 0.28], [-0.86, 0.3], [-0.74, -0.12]], 0.985, BLACK), ...decal([[0.45, 0.02], [-0.45, 0.31], [-0.5, 0.25], [0.3, -0.02]], 0.992, green),
            ...both((s) => [box(0.42, 0.13, 0.08, BLACK, s * 0.47, -0.125, f - 0.02, 0, s * 0.1), box(0.04, 0.13, 0.1, green, s * 0.47, -0.125, f - 0.015, 0, s * 0.6), box(0.34, 0.03, 0.2, BLACK, s * 0.66, 0.145, 1.92, 0.3), box(0.07, 0.22, 0.3, BLACK, s * 0.62, 0.6, -2), box(0.05, 0.2, 0.34, BLACK, s * 0.9, 0.79, -2.05), box(0.4, 0.14, 0.05, 0x2a0c0e, s * 0.6, 0.28, b - 0.005), box(0.1, 0.03, 2, BLACK, s * 0.95, -0.22, 0), box(0.02, 0.5, 0.014, BLACK, s * 0.93, 0.1, 0.72),
                { geo: new THREE.CylinderGeometry(0.085, 0.085, 0.12, 6), color: CHROME, at: [s * 0.13, 0.08, b - 0.03], turn: [Math.PI / 2, 0, 0] } as Piece, { geo: new THREE.CylinderGeometry(0.06, 0.06, 0.13, 6), color: BLACK, at: [s * 0.13, 0.08, b - 0.035], turn: [Math.PI / 2, 0, 0] } as Piece]),
            box(0.5, 0.1, 0.06, BLACK, 0, -0.12, f), box(1.46, 0.035, 0.22, BLACK, 0, -0.235, f - 0.06), box(1.86, 0.035, 0.36, green, 0, 0.74, -2.05, 0.13), box(1.6, 0.16, 0.1, BLACK, 0, -0.14, b), ...[-0.5, -0.25, 0, 0.25, 0.5].map((x) => box(0.02, 0.2, 0.26, BLACK, x, -0.16, b + 0.02)), box(1.3, 0.1, 0.05, BLACK, 0, 0.34, b - 0.01), ...plates(f + 0.02, b - 0.03, -0.14, -0.04), ...mirrors(0.99, 0.47, 0.5, BLACK)],
        dull: seats(-0.25, -0.02, 0x22252a, 0.32), panes: c.panes,
        lamps: [[0.6, 0.155, 1.99], [0.74, 0.17, 1.93], [-0.6, 0.155, 1.99], [-0.74, 0.17, 1.93]], lampSize: 0.045, tails: [0.46, 0.6, 0.74].flatMap((x, i) => [[x, 0.28 + (i % 2 ? 0.03 : -0.02), b - 0.035], [-x, 0.28 + (i % 2 ? 0.03 : -0.02), b - 0.035]] as V3[]), bar: [-0.36, 0.36, 0.3],
    }
}

/** The red one from Maranello's neighbourhood: round hips, a wide mouth, four round lamps behind. */
export function stallion(red = 0xe0100c): Model {
    const c = cabin([[0.94, 0.37], [-0.02, 0.73], [-0.52, 0.74], [-1.66, 0.49]], 0.75, 0.52, red), f = 2.22, b = -2.16
    return {
        body: [...shell([[f, 0.66, -0.02, 0.05], [2.05, 0.86, 0.09, 0.15], [1.3, 0.975, 0.34, 0.37], [0.8, 0.91, 0.31, 0.38], [0, 0.89, 0.3, 0.41], [-0.6, 0.925, 0.35, 0.44], [-1.3, 1.005, 0.44, 0.49], [-1.9, 0.94, 0.45, 0.52], [b, 0.84, 0.4, 0.49]], [1.3, -1.3], 0.42, -0.2, red, false), ...c.body,
            ...decal([[-0.28, 0.08], [-0.84, 0.3], [-0.84, 0.02], [-0.66, -0.06]], 0.97, BLACK), box(1.06, 0.15, 0.1, BLACK, 0, -0.1, f - 0.03), ...[-0.13, -0.09, -0.05].map((y) => box(1.02, 0.01, 0.12, 0x8d9296, 0, y, f - 0.02)), box(1.34, 0.035, 0.22, BLACK, 0, -0.225, f - 0.07), box(1.5, 0.15, 0.1, BLACK, 0, -0.15, b), box(1.24, 0.06, 0.04, BLACK, 0, 0.12, b - 0.01), box(1.66, 0.03, 0.14, red, 0, 0.56, b + 0.09, 0.22),
            box(0.56, 0.06, 0.6, 0x8d9296, 0, 0.5, -1.2, -0.2), ...both((s) => [box(0.24, 0.05, 0.56, 0xb3120f, s * 0.15, 0.545, -1.18, -0.2), box(0.1, 0.05, 0.42, BLACK, s * 0.72, 0.235, 1.84, 0.34), ...[0.45, 0.66].flatMap((x): Piece[] => [{ geo: new THREE.CylinderGeometry(0.1, 0.1, 0.05, 20), color: BLACK, at: [s * x, 0.29, b - 0.005], turn: [Math.PI / 2, 0, 0] }, { geo: new THREE.TorusGeometry(0.085, 0.022, 8, 20), color: 0xd01510, at: [s * x, 0.29, b - 0.035] }]), ...[0.27, 0.4].map((x): Piece => ({ geo: new THREE.CylinderGeometry(0.05, 0.05, 0.12, 14), color: CHROME, at: [s * x, -0.15, b - 0.04], turn: [Math.PI / 2, 0, 0] })), box(0.012, 0.44, 0.014, BLACK, s * 0.905, 0.12, 0.7), box(0.06, 0.05, 1.8, BLACK, s * 0.9, -0.21, 0)]),
            ...plates(f + 0.04, b - 0.04, -0.17, 0.02), ...mirrors(0.95, 0.47, 0.56, red)],
        dull: seats(-0.25, -0.01, 0xb98a5a, 0.34), panes: c.panes, lamps: [[0.72, 0.27, 1.9], [0.72, 0.21, 2.03], [-0.72, 0.27, 1.9], [-0.72, 0.21, 2.03]], lampSize: 0.045, tails: [[0.45, 0.29, b - 0.03], [0.66, 0.29, b - 0.03], [-0.45, 0.29, b - 0.03], [-0.66, 0.29, b - 0.03]], bar: [-0.36, 0.38, 0.3],
    }
}

/** The fastest thing from Alsace: an arched grille, a spine over its back, and a great C on each side. */
export function hyper(blue = 0x6fc3ee): Model {
    const navy = 0x152c52, c = cabin([[0.98, 0.44], [0, 0.755], [-0.5, 0.765], [-1.86, 0.52]], 0.77, 0.52, blue), f = 2.24, b = -2.2
    const big = (x: number): Piece => { const g = new THREE.TorusGeometry(0.4, 0.024, 8, 32, Math.PI * 1.25).rotateZ(-Math.PI * 0.625 + Math.PI); return { geo: g.scale(1.3, 0.72, 1).rotateY(-Math.PI / 2), color: CHROME, at: [x, 0.19, -0.12] } }
    return {
        body: [...shell([[f, 0.74, 0.12, 0.2], [2.08, 0.9, 0.2, 0.29], [1.32, 0.985, 0.37, 0.42], [0.8, 0.94, 0.36, 0.45], [0, 0.935, 0.38, 0.47], [-0.7, 0.965, 0.42, 0.5], [-1.32, 1.02, 0.45, 0.53], [-1.95, 0.95, 0.43, 0.5], [b, 0.84, 0.35, 0.43]], [1.32, -1.32], 0.43, -0.2, blue, false), ...c.body,
            ...decal([[-0.2, -0.08], [-0.56, 0.06], [-0.68, 0.2], [-0.56, 0.38], [-0.2, 0.42], [-0.86, 0.4], [-0.9, -0.1]], 0.975, navy), big(0.965), big(-0.965), box(0.05, 0.035, 1.4, navy, 0, 0.66, -1.18, -0.178), box(0.05, 0.035, 0.6, navy, 0, 0.79, -0.25), box(0.05, 0.03, 1, navy, 0, 0.462, 1.35, 0.055),
            { geo: new THREE.CylinderGeometry(0.2, 0.2, 0.06, 28), color: BLACK, at: [0, 0.07, f], turn: [Math.PI / 2, 0, 0], scale: [0.95, 1, 1.05] }, { geo: new THREE.TorusGeometry(0.2, 0.024, 8, 30, Math.PI * 1.5).rotateZ(-Math.PI / 4), color: CHROME, at: [0, 0.07, f + 0.03], scale: [0.95, 1.05, 1] }, ...[-0.1, -0.03, 0.04, 0.11].map((y) => box(0.34, 0.01, 0.07, 0x8d9296, 0, 0.07 + y, f)),
            ...both((s) => [box(0.4, 0.14, 0.08, BLACK, s * 0.5, -0.07, f - 0.025), box(0.4, 0.085, 0.16, BLACK, s * 0.58, 0.165, 2.165), box(0.012, 0.44, 0.014, navy, s * 0.945, 0.16, 0.74), box(0.06, 0.05, 1.8, navy, s * 0.93, -0.21, 0), box(0.34, 0.1, 0.05, BLACK, s * 0.5, 0.12, b - 0.005), box(0.16, 0.1, 0.1, CHROME, s * 0.1, -0.13, b - 0.03)]),
            box(1.46, 0.035, 0.2, navy, 0, -0.22, f - 0.07), box(1.66, 0.1, 0.05, BLACK, 0, 0.27, b - 0.005), box(1.5, 0.15, 0.1, navy, 0, -0.15, b), box(1.66, 0.03, 0.2, blue, 0, 0.53, b + 0.14, 0.18), ...plates(f + 0.045, b - 0.04, -0.17, 0.12), ...mirrors(0.99, 0.53, 0.58, blue)],
        dull: seats(-0.25, 0, 0x8a4b2a, 0.4), panes: c.panes, lamps: [0.46, 0.57, 0.68].flatMap((x) => [[x, 0.165, 2.25], [-x, 0.165, 2.25]] as V3[]), lampSize: 0.042, tails: Array.from({ length: 11 }, (_, i) => [-0.65 + i * 0.13, 0.27, b - 0.035] as V3), bar: [-0.36, 0.42, 0.3],
    }
}

/** A city scooter: a shield for the legs, a flat floor, a long seat. */
export function scooter(mint = 0x58b9a6): Model {
    const cream = 0xf2ead6, body = (pts: Side, w: number, color: number): Piece => ({ geo: new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: w - 0.06, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), color, at: [w / 2 - 0.03, 0, 0], turn: [0, -Math.PI / 2, 0] })
    return {
        body: [body([[-0.86, 0.16], [-0.8, 0.3], [-0.5, 0.35], [-0.06, 0.34], [0.02, 0.2], [-0.02, -0.1], [-0.34, -0.06], [-0.5, 0.06]], 0.36, mint), box(0.34, 0.05, 0.56, 0x2a2d31, 0, -0.13, 0.2), box(0.44, 0.5, 0.06, mint, 0, 0.14, 0.5, -0.24), box(0.34, 0.16, 0.05, cream, 0, 0.1, 0.545, -0.24), box(0.3, 0.14, 0.16, mint, 0, 0.5, 0.42), ball(1, [0, -0.06, 0.64], [0.1, 0.1, 0.25], mint), box(0.05, 0.3, 0.06, CHROME, 0, 0, 0.58, -0.24), box(0.16, 0.16, 0.3, 0x6d7276, 0, -0.12, -0.42), rod(0.035, 0.045, 0.5, CHROME, [-0.16, -0.12, -0.62], [-1.4, 0, 0]), box(0.2, 0.11, 0.015, 0xf2f2ee, 0, 0.06, -0.87, 0.2), ...both((s) => [box(0.02, 0.02, 0.26, CHROME, s * 0.12, 0.44, -0.84), box(0.012, 0.03, 0.62, cream, s * 0.19, 0.2, -0.38), box(0.015, 0.2, 0.015, BLACK, s * 0.2, 0.68, 0.38), ball(0.055, [s * 0.22, 0.79, 0.37], [1, 1, 0.3], BLACK)]), box(0.26, 0.02, 0.02, CHROME, 0, 0.44, -0.96)],
        dull: [box(0.3, 0.08, 0.72, 0x6a3a22, 0, 0.4, -0.38), box(0.26, 0.05, 0.2, 0x6a3a22, 0, 0.44, -0.66, 0.2)], panes: [box(0.3, 0.2, 0.012, 0xffffff, 0, 0.66, 0.5, -0.3)], lamps: [[0, 0.51, 0.51]], lampSize: 0.07, tails: [[0, 0.27, -0.88]], bar: [0, 0.56, 0.38],
    }
}

/** Chintu's own: small, orange, with a bell, a basket, streamers, and little wheels at the back so that it never falls over. */
export function cycle(orange = 0xff8a1f): Model {
    const teal = 0x19a0a8, tube = (a: [number, number], b: [number, number], r: number, color: number, x = 0): Piece => { const dz = b[0] - a[0], dy = b[1] - a[1]; return rod(r, r, Math.hypot(dz, dy), color, [x, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2], [Math.atan2(dz, dy), 0, 0]) }, crank: [number, number] = [-0.04, -0.06], post: [number, number] = [-0.14, 0.2], head: [number, number] = [0.3, 0.24], back: [number, number] = [-0.4, -0.06]
    return {
        body: [tube(crank, post, 0.02, orange), tube(crank, head, 0.022, orange), tube(post, head, 0.02, orange), tube(post, [-0.17, 0.29], 0.014, CHROME), ...both((s) => [tube(crank, back, 0.012, orange, s * 0.05), tube(post, back, 0.012, orange, s * 0.05), tube([0.31, 0.2], [0.4, -0.06], 0.013, orange, s * 0.05), box(0.02, 0.012, 0.16, teal, s * 0.07, 0.17, -0.3), tube(back, [-0.44, -0.18], 0.01, CHROME, s * 0.13), { geo: new THREE.CylinderGeometry(0.065, 0.065, 0.03, 16), color: 0x1b1d20, at: [s * 0.17, -0.2, -0.44], turn: [0, 0, Math.PI / 2] } as Piece]),
            { geo: new THREE.TorusGeometry(0.215, 0.02, 6, 18, Math.PI * 0.7).rotateZ(0.6).rotateY(-Math.PI / 2), color: teal, at: [0, -0.06, -0.4], scale: [2.4, 1, 1] }, { geo: new THREE.TorusGeometry(0.215, 0.02, 6, 18, Math.PI * 0.55).rotateZ(0.5).rotateY(-Math.PI / 2), color: teal, at: [0, -0.06, 0.4], scale: [2.4, 1, 1] }, box(0.012, 0.03, 0.34, BLACK, -0.045, -0.06, -0.22), box(0.03, 0.16, 0.02, CHROME, 0, 0.1, -0.62)],
        dull: [box(0.13, 0.045, 0.2, teal, 0, 0.315, -0.18), box(0.08, 0.04, 0.1, teal, 0, 0.315, -0.06), ...[0, 1, 2].map((i) => box(0.26, 0.012, 0.16, 0xe0b878, 0, 0.21 + i * 0.06, 0.48)), ...both((s) => [box(0.012, 0.15, 0.16, 0xe0b878, s * 0.13, 0.27, 0.48), box(0.26, 0.15, 0.012, 0xe0b878, 0, 0.27, 0.48 + s * 0.08)])], panes: [box(0.001, 0.001, 0.001, 0xffffff, 0, 0.2, 0)], lamps: [[0, 0.17, 0.45]], lampSize: 0.03, tails: [[0, 0.15, -0.64]], bar: [0, 0.42, 0.27],
        crank: { at: [0, -0.06, -0.04], pieces: [{ geo: new THREE.CylinderGeometry(0.06, 0.06, 0.012, 18), color: CHROME, at: [-0.05, 0, 0], turn: [0, 0, Math.PI / 2] }, ...both((s) => [box(0.014, 0.11, 0.02, CHROME, s * 0.07, s * 0.055, 0), box(0.08, 0.02, 0.06, BLACK, s * 0.115, s * 0.11, 0)])] },
    }
}

/** An airliner with two engines under swept wings, in the colours of an airline that exists only here. The middle of its cabin is at 0. */
export function jet(): Model {
    const white = 0xf5f6f8, navy = 0x1c3f7c, orange = 0xf08a24, grey = 0x9aa2aa, R = 1.88, WIN = 0x1b2530
    const line: Side = [[0.02, 15.6], [0.5, 15.35], [0.95, 14.85], [1.35, 14.05], [1.66, 13], [1.84, 11.6], [R, 10], [R, -6.5], [1.72, -9], [1.32, -11.8], [0.78, -14.4], [0.34, -16], [0.02, -16.2]], hull = new THREE.LatheGeometry(line.map(([r, z]) => new THREE.Vector2(r, z)).reverse(), 32).rotateX(Math.PI / 2)
    const plan = (pts: [number, number][], thick: number) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z))), { depth: thick, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1 }); return g.rotateX(Math.PI / 2) } // lies flat: x aside, z along
    const mirror = (g: THREE.BufferGeometry) => { const m = g.index ? g.toNonIndexed() : g.clone(); m.scale(-1, 1, 1); for (const k of ['position', 'normal']) { const a = m.getAttribute(k); for (let i = 0; i < a.count; i += 3) { const b = [a.getX(i), a.getY(i), a.getZ(i)]; a.setXYZ(i, a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)); a.setXYZ(i + 1, b[0], b[1], b[2]) } } return m }
    const wing = plan([[0.6, 3.6], [5.2, 0.6], [15.3, -4.6], [15.3, -6.1], [5.4, -3.9], [0.6, -4.1]], 0.3).rotateZ(0.085).translate(0, -0.95, 0), tail = plan([[0.3, -12.1], [5.4, -14.9], [5.4, -16.2], [0.3, -15.2]], 0.16).rotateZ(0.1).translate(0, 0.55, 0)
    const fin = new THREE.ExtrudeGeometry(new THREE.Shape(([[-9.6, 1.3], [-14.3, 6.9], [-16.1, 6.9], [-15.3, 0.9]] as Side).map(([z, y]) => new THREE.Vector2(z, y))), { depth: 0.2, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 }).rotateY(-Math.PI / 2).translate(0.1, 0, 0), band = new THREE.ExtrudeGeometry(new THREE.Shape(([[-12.2, 4.1], [-13.4, 5.6], [-16, 5.6], [-15.8, 4.1]] as Side).map(([z, y]) => new THREE.Vector2(z, y))), { depth: 0.34, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.17, 0, 0), E = 5.1
    /** A point on the skin of the nose: how far forward, and how many degrees up from the side. */
    const on = (s: number, z: number, up: number): V3 => { const i = line.findIndex((p) => p[1] <= z), [r0, z0] = line[i], [r1, z1] = line[i - 1], k = r0 + (r1 - r0) * (z - z0) / (z1 - z0) + 0.02, a = up * Math.PI / 180; return [s * Math.cos(a) * k, Math.sin(a) * k, z] }
    const rim = (y: number) => Math.sqrt(R * R - y * y)
    return {
        body: [{ geo: hull, color: white }, { geo: fin, color: navy }, { geo: band, color: orange }, ball(1, [0, -1.15, -0.6], [1.75, 1, 5.6], 0xd9dde2), box(0.3, 0.3, 0.9, grey, 0, 0.1, -16.2),
            ...[1, -1].flatMap((s): Piece[] => { const m = (g: THREE.BufferGeometry) => s > 0 ? g : mirror(g); return [{ geo: m(wing), color: 0xc9ced4 }, { geo: m(tail), color: 0xc9ced4 }, { geo: new THREE.BoxGeometry(0.1, 1.7, 1), color: navy, at: [s * 15.5, 1.1, -5.8], turn: [-0.45, 0, -s * 0.2] },
                { geo: new THREE.CylinderGeometry(1.02, 0.78, 3.4, 24, 1, true).rotateX(Math.PI / 2), color: navy, at: [s * E, -1.72, 2.1] }, { geo: new THREE.TorusGeometry(1, 0.1, 10, 28), color: CHROME, at: [s * E, -1.72, 3.8] }, { geo: new THREE.CircleGeometry(0.98, 24), color: 0x22262b, at: [s * E, -1.72, 3.05] }, { geo: new THREE.CylinderGeometry(0.66, 0.3, 1.5, 20).rotateX(Math.PI / 2), color: 0x555b62, at: [s * E, -1.72, 0.1] }, { geo: new THREE.BoxGeometry(0.22, 0.9, 3), color: 0xc9ced4, at: [s * E, -0.85, 1.1] },
                ...Array.from({ length: 30 }, (_, i) => i === 14 ? null : ({ geo: new THREE.BoxGeometry(0.04, 0.36, 0.24), color: WIN, at: [s * (rim(0.35) + 0.005), 0.35, 10 - i * 0.56], turn: [0, 0, s * 0.19] }) as Piece).filter((p): p is Piece => !!p), { geo: new THREE.BoxGeometry(0.04, 0.16, 20), color: navy, at: [s * (rim(-0.3) + 0.005), -0.3, 0.6], turn: [0, 0, -s * 0.16] }, { geo: new THREE.BoxGeometry(0.04, 0.07, 20), color: orange, at: [s * (rim(-0.5) + 0.005), -0.5, 0.6], turn: [0, 0, -s * 0.27] },
                ...[11.1, -7.6].flatMap((z) => { const r = z > 0 ? 1.86 : 1.8; return [-0.45, 0.45].map((o) => ({ geo: new THREE.BoxGeometry(0.03, 1.8, 0.04), color: grey, at: [s * (r * 0.995), 0.15, z + o] as V3 })) }), { geo: new THREE.BoxGeometry(0.22, 1.5, 0.3), color: grey, at: [s * 2.6, -1.85, -1.4] as V3 }] }),
            box(0.2, 1.3, 0.22, grey, 0, -2, 10.2), box(0.5, 0.1, 1.4, navy, 0, -1.72, 10.3)],
        dull: [...both((s) => [box(0.5, 0.6, 0.14, 0x2b3138, s * 0.5, 0.55, 12.55, -0.1), box(0.5, 0.12, 0.5, 0x2b3138, s * 0.5, 0.25, 12.8)]), // the front windows: dark, in a frame
            ...([[13.15, 14.2, 50, 86], [12.75, 13.65, 27, 46], [12.1, 12.65, 26, 42]] as const).flatMap(([z0, z1, a0, a1]) => both((s) => [faces(Array.from({ length: 9 }, (_, i) => { const u = i % 3, v = Math.floor(i / 3), at = (i: number, j: number) => on(s, z0 + (z1 - z0) * i / 3, a0 + (a1 - a0) * j / 3); return [at(u, v), at(u + 1, v), at(u + 1, v + 1), at(u, v + 1)] }), [0, 0, 10], WIN)]))],
        panes: [box(0.01, 0.01, 0.01, 0xffffff, 0, 0, 0)], lamps: [[0.16, -1.55, 10.35], [-0.16, -1.55, 10.35], [1.7, -0.9, 3.6], [-1.7, -0.9, 3.6]], lampSize: 0.12, tails: [[0, 6.95, -15.4], [15.6, 0.5, -5.2], [-15.6, 0.5, -5.2], [0, 1.95, 0]],
        rotors: [E, -E].map((x) => ({ at: [x, -1.72, 3.2] as V3, axis: 'z' as const, fast: 2, blades: [...Array.from({ length: 9 }, (_, i): Piece => ({ geo: new THREE.BoxGeometry(0.2, 1.84, 0.04), color: 0x6b737c, turn: [0, 0, i * Math.PI / 9] })), { geo: new THREE.ConeGeometry(0.24, 0.5, 16).rotateX(Math.PI / 2), color: 0x15171a, at: [0, 0, 0.2] } as Piece, box(0.24, 0.05, 0.1, 0xffffff, 0.08, 0.06, 0.28)] })),
    }
}
