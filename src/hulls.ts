import * as THREE from 'three'
import type { Piece } from './mesh.ts'
import { faces } from './dream.ts'
import { ball, both, box, rod, type Model } from './vehicle.ts'

/** The boats of the jetty at Marine Drive. Front is +z, and the water is at height 0: what is lower lies under it. */
type V3 = [number, number, number]
const BLACK = 0x17191c, WHITE = 0xf7f7f2, CHROME = 0xc3c6c8

/** A hull over its cuts: [z, half its width, height of the edge, depth of the keel]. inner: the walls of the cockpit from cut a to cut b, down to its floor. */
function hull(cuts: [number, number, number, number][], color: number, stripe: number, belly: number, inner?: { a: number; b: number; floor: number; color: number }): Piece[] {
    const row = ([z, w, y, k]: [number, number, number, number]): V3[] => [[w, y, z], [w * 0.985, y - 0.13, z], [w * 0.93, y - 0.27, z], [w * 0.8, -0.06, z], [0, -k, z]], band = (k: number): V3[][] => cuts.slice(1).flatMap((c, i) => { const p = row(cuts[i]), q = row(c); return [1, -1].map((s) => [p[k], q[k], q[k + 1], p[k + 1]].map(([x, y, z]) => [s * x, y, z] as V3)) })
    const last = row(cuts[cuts.length - 1]), mid: V3 = [0, 0, 0], out = [faces(band(0), mid, color), faces(band(1), mid, stripe), faces(band(2), mid, color), faces(band(3), [0, 1, 0], belly), faces([[...last, ...[...last].slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z] as V3)]], mid, color)]
    const lid = (i: number): V3[] => [cuts[i - 1], cuts[i]].flatMap(([z, w, y], n) => n ? [[-w, y, z], [w, y, z]] as V3[] : [[w, y, z], [-w, y, z]] as V3[]); for (let i = 1; i < cuts.length; i++) if (!inner || i <= inner.a || i > inner.b) out.push(faces([lid(i)], [0, -9, 0], color))
    if (inner) for (let i = inner.a + 1; i <= inner.b; i++) { const p = cuts[i - 1], q = cuts[i]; for (const s of [1, -1]) { out.push(faces([[[s * (p[1] - 0.09), p[2], p[0]], [s * (q[1] - 0.09), q[2], q[0]], [s * (q[1] - 0.12), inner.floor, q[0]], [s * (p[1] - 0.12), inner.floor, p[0]]]], [s * 9, 0, 0], inner.color), faces([[[s * p[1], p[2], p[0]], [s * q[1], q[2], q[0]], [s * (q[1] - 0.09), q[2], q[0]], [s * (p[1] - 0.09), p[2], p[0]]]], [0, -9, 0], WHITE)) } out.push(faces([[[p[1] - 0.1, inner.floor, p[0]], [q[1] - 0.1, inner.floor, q[0]], [-(q[1] - 0.1), inner.floor, q[0]], [-(p[1] - 0.1), inner.floor, p[0]]]], [0, -9, 0], inner.color)) }
    return out
}
const light = (color: number, k: number) => new THREE.Color(color).lerp(new THREE.Color(1, 1, 1), k).getHex()

/** A pedal boat with the neck of a swan, two seats and a striped roof. */
export function pedalo(color = 0xffc21a): Model {
    const pale = light(color, 0.55), orange = 0xf0701c, bend: [number, number, number][] = [[0.28, 1.12, 0.17], [0.52, 1.24, 0.155], [0.8, 1.27, 0.14], [1.08, 1.22, 0.13], [1.32, 1.17, 0.125], [1.53, 1.21, 0.13]] // y, z, thickness of the neck
    return {
        body: [...hull([[1.5, 0.12, 0.34, 0.12], [1.3, 0.48, 0.34, 0.22], [0.9, 0.74, 0.33, 0.26], [0.3, 0.84, 0.32, 0.28], [-0.9, 0.84, 0.34, 0.28], [-1.35, 0.66, 0.44, 0.2]], color, WHITE, pale, { a: 2, b: 4, floor: 0.12, color: pale }),
            ...bend.slice(1).map(([y, z, r], i) => { const [v, w, q] = bend[i], dy = y - v, dz = z - w; return rod(r, q, Math.hypot(dy, dz) + 0.05, color, [0, (y + v) / 2, (z + w) / 2], [Math.atan2(dz, dy), 0, 0]) }), ...bend.map(([y, z, r]) => ball(r, [0, y, z], [1, 1, 1], color)), ball(0.19, [0, 1.6, 1.28], [0.85, 0.88, 1.15], color), rod(0.008, 0.07, 0.3, orange, [0, 1.56, 1.6], [Math.PI / 2 + 0.16, 0, 0]),
            ...both((s) => [ball(0.032, [s * 0.145, 1.65, 1.38], [1, 1, 1], BLACK), ball(0.5, [s * 0.8, 0.44, -0.35], [0.2, 0.5, 1.45], pale), ball(0.36, [s * 0.85, 0.48, -0.55], [0.2, 0.42, 1.5], color), rod(0.022, 0.022, 1.42, WHITE, [s * 0.68, 1.02, -0.98], [0, 0, 0]), rod(0.022, 0.022, 1.42, WHITE, [s * 0.68, 1.02, 0.56], [0, 0, 0])]), ball(0.2, [0, 0.55, -1.34], [1, 1.1, 0.9], pale),
            ...Array.from({ length: 7 }, (_, i) => box(1.62 / 7, 0.05, 1.85, i % 2 ? WHITE : color, (i - 3) * 1.62 / 7, 1.75, -0.2)), ...Array.from({ length: 7 }, (_, i) => box(1.62 / 7, 0.13, 0.025, i % 2 ? color : WHITE, (i - 3) * 1.62 / 7, 1.69, 0.73))],
        dull: [...both((s) => [box(0.5, 0.1, 0.46, WHITE, s * 0.35, 0.34, -0.42), box(0.5, 0.5, 0.09, WHITE, s * 0.35, 0.6, -0.68, -0.2), box(0.3, 0.2, 0.4, pale, s * 0.35, 0.2, -0.42)]), box(0.05, 0.3, 0.05, CHROME, 0, 0.3, 0.1, -0.3)], panes: [box(0.001, 0.001, 0.001, 0xffffff, 0, 0.2, 0)], lamps: [[0, 0.4, 1.46]], lampSize: 0.03, tails: [[0, 0.47, -1.5]], bar: [0, 0.52, 0.02],
        crank: { at: [0, 0.3, 0.42], pieces: [{ geo: new THREE.CylinderGeometry(0.02, 0.02, 1.1, 8), color: CHROME, turn: [0, 0, Math.PI / 2] }, ...[-0.48, -0.22, 0.22, 0.48].flatMap((x, i) => { const s = i % 2 ? 1 : -1; return [box(0.02, 0.13, 0.03, CHROME, x, s * 0.065, 0), box(0.13, 0.025, 0.08, BLACK, x, s * 0.13, 0)] })] },
        rotors: [{ at: [0, 0.02, -1.38], axis: 'x', fast: 1, blades: [0, 1, 2, 3].map((i) => ({ geo: new THREE.BoxGeometry(0.7, 0.56, 0.03), color: i % 2 ? WHITE : orange, turn: [i * Math.PI / 4, 0, 0] as V3 })) }],
    }
}

/** An open motor boat: a pointed bow, a windscreen, four seats and an engine at the back. */
export function motorboat(color = 0xff5a1f): Model {
    const dark = new THREE.Color(color).multiplyScalar(0.35).getHex(), cream = 0xf3ead6
    return {
        body: [...hull([[2.75, 0.04, 0.78, 0.0], [2.35, 0.42, 0.74, 0.16], [1.75, 0.76, 0.68, 0.3], [1, 0.96, 0.63, 0.36], [0.55, 1, 0.61, 0.38], [-0.9, 1.02, 0.58, 0.38], [-2.1, 0.97, 0.57, 0.34], [-2.35, 0.95, 0.57, 0.32]], color, WHITE, dark, { a: 4, b: 6, floor: 0.14, color: cream }),
            box(0.1, 0.012, 1.5, WHITE, 0, 0.705, 1.62, 0.07), ...both((s) => [rod(0.016, 0.016, 1.5, CHROME, [s * 0.5, 0.92, 1.72], [Math.PI / 2 - 0.05, 0, s * 0.44]), ...[1.2, 1.75, 2.25].map((z) => rod(0.012, 0.012, 0.2, CHROME, [s * (0.73 - (z - 1.2) * 0.44), 0.83, z], [0, 0, 0])), rod(0.03, 0.03, 0.08, CHROME, [s * 0.75, 0.62, -2.2], [0, 0, 0]), rod(0.02, 0.02, 0.62, CHROME, [s * 0.78, 0.8, 0.42], [-0.42, 0, 0])]), rod(0.016, 0.016, 1.58, CHROME, [0, 1.08, 0.3], [0, 0, Math.PI / 2]),
            box(1.76, 0.34, 0.3, color, 0, 0.46, 0.5), box(0.5, 0.5, 0.42, BLACK, 0, 0.75, -2.55), box(0.52, 0.12, 0.44, color, 0, 0.98, -2.55), box(0.18, 0.9, 0.24, BLACK, 0, 0.12, -2.6)],
        dull: [...[[-0.42, -0.35], [0.42, -0.35]].flatMap(([x, z]) => [box(0.56, 0.12, 0.52, WHITE, x, 0.42, z), box(0.56, 0.52, 0.1, WHITE, x, 0.7, z - 0.29, -0.16), box(0.57, 0.1, 0.11, color, x, 0.92, z - 0.33, -0.16), box(0.3, 0.28, 0.36, cream, x, 0.26, z)]), box(1.6, 0.14, 0.52, WHITE, 0, 0.42, -1.55), box(1.6, 0.42, 0.1, WHITE, 0, 0.64, -1.84, -0.12), box(1.62, 0.09, 0.11, color, 0, 0.82, -1.87, -0.12), box(1.55, 0.26, 0.4, cream, 0, 0.26, -1.55), ...both((s) => [rod(0.075, 0.075, 0.34, [0xffffff, 0xffd23f][s > 0 ? 0 : 1], [s * 1.06, 0.34, 0.3], [0, 0, 0]), rod(0.075, 0.075, 0.34, 0xffffff, [s * 1.07, 0.34, -1.2], [0, 0, 0])])],
        panes: [faces([[[-0.82, 0.62, 0.62], [0.82, 0.62, 0.62], [0.76, 1.07, 0.32], [-0.76, 1.07, 0.32]]], [0, 0, 0], 0xffffff)], lamps: [[0.2, 0.62, 2.36], [-0.2, 0.62, 2.36]], lampSize: 0.05, tails: [[0.8, 0.47, -2.36], [-0.8, 0.47, -2.36]], bar: [-0.42, 0.72, 0.28], rotors: [],
    }
}
