import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** How somebody looks. trousers: for a saree, its cloth; shirt: its blouse. */
export type Look = {
    skin: number; shirt: number; trousers: number; hair: number; shoes?: number
    /** An open jacket with a woolly collar over the shirt. */
    jacket?: number; collar?: number
    saree?: boolean; /** the border of the saree */ trim?: number; /** a long shirt down to the knees */ kurta?: boolean; /** police */ uniform?: boolean; /** sleeves down to the wrist */ long?: boolean
    moustache?: boolean; /** 0: clean, 1: full */ beard?: number; /** a round cloth cap, or the cap of a uniform */ cap?: number; turban?: number; /** round the middle, 0 to 1 */ belly?: number
    /** a woman in shirt and trousers */ girl?: boolean; style?: 'curly' | 'long' | 'tail'; /** colour of the frame */ glasses?: number; /** a scarf round the neck with both ends in front */ dupatta?: number; bindi?: boolean; bangles?: boolean
    /** how much wider, or stronger, than usual; 1 is as usual */ face?: { wide: number; jaw: number; nose: number; brow: number }
}
/** 0: the player. 1: people close by. 2: people far off. */
export type Detail = 0 | 1 | 2
type V3 = [number, number, number]
type Weights = [string, number][]
type Spot = { p: V3; c: THREE.Color; w: Weights }

const { sin, cos, abs, exp, PI, min, max, sign, pow } = Math
const smooth = (a: number, b: number, x: number) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const bell = (x: number, wide: number) => exp(-(x * x) / (wide * wide))
/** A soft line through these points. */
const curve = (...pts: [number, number][]) => (x: number) => {
    if (x <= pts[0][0]) return pts[0][1]; const n = pts.length - 1; if (x >= pts[n][0]) return pts[n][1]
    let i = 0; while (x > pts[i + 1][0]) i++
    const slope = (k: number) => { const a = pts[max(0, k - 1)], b = pts[min(n, k + 1)]; return (b[1] - a[1]) / (b[0] - a[0]) }, [x0, y0] = pts[i], [x1, y1] = pts[i + 1], h = x1 - x0, t = (x - x0) / h, t2 = t * t, t3 = t2 * t
    return y0 * (2 * t3 - 3 * t2 + 1) + slope(i) * h * (t3 - 2 * t2 + t) + y1 * (3 * t2 - 2 * t3) + slope(i + 1) * h * (t3 - t2)
}
/** Round, or a little square with a larger k. */
const round = (a: number, k = 2) => [sign(sin(a)) * pow(abs(sin(a)), 2 / k), sign(cos(a)) * pow(abs(cos(a)), 2 / k)]
const blend = (a: string, b: string, k: number): Weights => k <= 0.001 ? [[a, 1]] : k >= 0.999 ? [[b, 1]] : [[a, 1 - k], [b, k]]

/** A body of natural build: every part is a smooth surface that bends with several joints at once. */
export function buildBody(o: Look, bones: string[], detail: Detail) {
    const all: THREE.BufferGeometry[] = [], less = [0.72, 0.42, 0.21][detail], fine = detail < 2, draped = !!o.saree, her = draped || !!o.girl, face = o.face || { wide: 1, jaw: 1, nose: 1, brow: 1 }, belly = o.belly || 0, shoes = o.shoes ?? 0x2a2320, black = new THREE.Color(0x15110f), vary = o.face || o.jacket === 0x5f2430 ? 0 : (o.skin * 7 + o.shirt * 3 + o.trousers) % 11 / 5 - 1, // no two faces quite alike
         col = (hex: number, k = 1) => new THREE.Color(hex).multiplyScalar(k)
    const finish = (g: THREE.BufferGeometry, spots: Spot[]) => {
        const n = spots.length, c = new Float32Array(n * 3), b = new Uint16Array(n * 4), w = new Float32Array(n * 4)
        spots.forEach((s, i) => { s.c.toArray(c, i * 3); s.w.forEach(([name, k], j) => { b[i * 4 + j] = bones.indexOf(name); w[i * 4 + j] = k }) })
        g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(b, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); all.push(g)
    }
    /** A net of nu by nv points. closed: goes all the way round. */
    const surf = (nu: number, nv: number, at: (u: number, v: number) => Spot, closed = true, flip = false) => {
        nu = max(6, Math.ceil(nu * less)); nv = max(3, Math.ceil(nv * less)); const across = closed ? nu : nu + 1, spots: Spot[] = [], index: number[] = []
        for (let j = 0; j <= nv; j++) for (let i = 0; i < across; i++) spots.push(at(i / nu, j / nv))
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * across + i, b = j * across + (i + 1) % across, c = a + across, d = b + across; if (flip) index.push(a, c, b, b, c, d); else index.push(a, b, c, b, d, c) }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(spots.flatMap((s) => s.p)), 3)); g.setIndex(index); g.computeVertexNormals(); finish(g, spots)
    }
    /** A simple shape that goes with one joint. */
    const thing = (geo: THREE.BufferGeometry, bone: string, c: THREE.Color, at: V3, scale: V3 = [1, 1, 1], turn: V3 = [0, 0, 0]) => {
        geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...scale))); geo.deleteAttribute('uv'); finish(geo, Array.from({ length: geo.getAttribute('position').count }, () => ({ p: at, c, w: [[bone, 1]] as Weights })))
    }
    const ball = (r: number, n = 14) => { n = [n, max(6, n * 0.6), 5][detail] | 0; return new THREE.SphereGeometry(r, n, max(4, Math.ceil(n * 0.7))) }, rod = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, [4, 2, 1][detail], [8, 6, 4][detail])
    /** A band of cloth along a line. out: which way its upper side looks. */
    const ribbon = (nu: number, nv: number, line: (t: number) => V3, out: (t: number) => V3, wide: (t: number) => number, thick: number, c: (t: number, across: number, up: number) => THREE.Color, w: (p: V3) => Weights, wave = (_t: number, _a: number) => 0) => surf(nu, nv, (u, v) => {
        const b = u * 2 * PI, P = new THREE.Vector3(...line(v)), T = new THREE.Vector3(...line(min(1, v + 0.01))).sub(new THREE.Vector3(...line(max(0, v - 0.01)))).normalize(), N = new THREE.Vector3(...out(v)).normalize(), S = new THREE.Vector3().crossVectors(N, T).normalize(), across = cos(b), up = sin(b)
        P.addScaledVector(S, across * wide(v) / 2).addScaledVector(N, up * thick / 2 + wave(v, across)); const p: V3 = [P.x, P.y, P.z]; return { p, c: c(v, across, up), w: w(p) }
    })
    /** Folds in cloth: how far out, and how light. */
    const fold = (a: number, y: number, s: number) => sin(a * 3 + y * 31 + s) * 0.5 + sin(a * 5 - y * 47 + s * 2.3) * 0.3 + sin(a * 2 + y * 83 + s * 1.7) * 0.2

    // Shirt, with a row of buttons and an open neck; for her a blouse, and the skin below it
    const trunk = (y: number) => blend('hips', 'spine', smooth(0.94, 1.14, y))
    const shirtW = her ? curve([0.93, 0.15], [1.03, 0.128], [1.1, 0.126], [1.2, 0.139], [1.32, 0.158], [1.4, 0.163], [1.445, 0.142], [1.475, 0.1], [1.5, 0.062]) : curve([0.93, 0.15], [1.05, 0.143], [1.2, 0.155], [1.32, 0.172], [1.4, 0.178], [1.445, 0.158], [1.475, 0.115], [1.5, 0.07]), shirtD = her ? curve([0.93, 0.115], [1.03, 0.1], [1.1, 0.1], [1.2, 0.112], [1.32, 0.118], [1.4, 0.096], [1.46, 0.072], [1.5, 0.056]) : curve([0.93, 0.104], [1.05, 0.102], [1.2, 0.114], [1.32, 0.124], [1.41, 0.102], [1.46, 0.08], [1.5, 0.062])
    surf(56, 44, (u, v) => {
        const a = u * 2 * PI, y = 0.93 + v * (0.555 - 0.05 * max(0, cos(a)) ** 5), [x, z] = round(a, 2.3), f = fold(a, y, 1) * 0.0025 * smooth(1.45, 1.1, y), front = max(0, cos(a)), chest = (her ? 0.028 * bell(abs(x) - 0.45, 0.42) * bell(y - 1.27, 0.065) : 0.007 * bell(abs(x) - 0.5, 0.3) * bell(y - 1.33, 0.06)) * front + belly * 0.045 * front * bell(y - 1.07, 0.13), under = draped ? y < 1.165 : her && y > 1.415 - 0.02 * front ** 3 && o.jacket === undefined
        const px = x * (shirtW(y) + f), hem = v > 0.975 || draped && abs(y - 1.17) < 0.008, placket = !her && front > 0.9 && abs(px) < 0.016 && y > 1.27, edge = placket && abs(abs(px) - 0.013) < 0.005
        return { p: [px, y, z * (shirtD(y) + f + chest) + 0.006], c: under ? col(o.skin, 0.9) : col(o.shirt, (edge || hem ? 0.8 : 1) * (0.93 + f * 22) * (o.jacket ? 0.72 + 0.28 * smooth(0.13, 0.05, abs(px)) : 1)), w: trunk(y) }
    })
    if (fine && o.jacket) for (const y of [1.3, 1.34, 1.38]) thing(ball(0.0055, 8), 'spine', col(o.shirt, 0.7), [0, y, 0.006 + shirtD(y) + 0.003], [1, 1, 0.5])
    // Neck
    surf(34, 26, (u, v) => { const a = u * 2 * PI, y = 1.4 + v * 0.2, [x, z] = round(a), r = o.girl ? curve([1.4, 0.168], [1.445, 0.148], [1.47, 0.112], [1.49, 0.076], [1.51, 0.059], [1.55, 0.05], [1.575, 0.046], [1.6, 0.035])(y) : curve([1.4, 0.135], [1.44, 0.112], [1.475, 0.078], [1.5, 0.066], [1.55, 0.057], [1.575, 0.052], [1.6, 0.04])(y) * (her ? 0.88 : 1), rz = o.girl ? curve([1.4, 0.105], [1.445, 0.086], [1.47, 0.073], [1.49, 0.061], [1.51, 0.055], [1.55, 0.05], [1.575, 0.044], [1.6, 0.032])(y) : curve([1.4, 0.088], [1.44, 0.074], [1.475, 0.064], [1.5, 0.061], [1.55, 0.056], [1.575, 0.05], [1.6, 0.036])(y) * (her ? 0.88 : 1), chords = 0.004 * bell(abs(abs(a > PI ? a - 2 * PI : a) - 0.5), 0.2) * smooth(1.62, 1.5, y), apple = (her ? 0 : 0.006) * bell(a > PI ? a - 2 * PI : a, 0.25) * bell(y - 1.545, 0.014); return { p: [x * (r + chords), y, z * (rz + chords + apple) - 0.004 - 0.01 * smooth(1.5, 1.58, y)], c: col(o.skin, 0.8 + 0.12 * smooth(1.6, 1.5, y)), w: blend('spine', 'head', smooth(1.5, 1.6, y)) } })

    // Trousers: seat, legs, belt
    const seatW = curve([0.8, 0.075], [0.83, 0.135], [0.88, 0.165], [0.94, 0.16], [0.985, 0.152]), seatD = curve([0.8, 0.05], [0.83, 0.09], [0.88, 0.118], [0.94, 0.112], [0.985, 0.106])
    if (!draped) surf(44, 14, (u, v) => { const a = u * 2 * PI, y = 0.8 + v * 0.185, [x, z] = round(a, 2.2), f = fold(a, y, 4) * 0.002, belt = y > 0.955; return { p: [x * (seatW(y) + f + (belt ? 0.004 : 0)), y, z * (seatD(y) + f + (belt ? 0.004 : 0)) - (cos(a) < 0 ? 0.008 : 0)], c: belt ? col(o.uniform ? 0x5a2f1a : 0x20242a) : col(o.trousers, 0.9 + f * 40 - 0.25 * bell(x, 0.05) * smooth(0.9, 0.8, y)), w: [['hips', 1]] } })
    if (!draped && fine) thing(new THREE.BoxGeometry(0.042, 0.028, 0.008), 'hips', col(o.uniform ? 0xb9963f : 0x9a9a96), [0, 0.971, o.uniform ? 0.135 : 0.113])
    const legW = curve([0.055, 0.05], [0.09, 0.05], [0.2, 0.054], [0.33, 0.063], [0.45, 0.062], [0.52, 0.066], [0.68, 0.079], [0.82, 0.086], [0.93, 0.072]), legD = curve([0.055, 0.058], [0.09, 0.056], [0.2, 0.06], [0.33, 0.072], [0.45, 0.066], [0.52, 0.072], [0.68, 0.09], [0.82, 0.102], [0.93, 0.095]), legZ = curve([0.055, -0.012], [0.33, -0.012], [0.47, 0.006], [0.65, 0.006], [0.93, 0])
    for (const s of [1, -1]) {
        const n = s > 0 ? 'L' : 'R'
        if (!draped) surf(30, 72, (u, v) => {
            const a = u * 2 * PI, y = 0.055 + v * 0.875, [x, z] = round(a), knee = bell(y - 0.46, 0.05) * (0.4 + max(0, -cos(a))), low = smooth(0.24, 0.07, y), f = fold(a, y, s * 2 + 5) * 0.0018 + sin(y * 150 + sin(a * 2 + s) * 1.6) * 0.0035 * low + sin(y * 120 + cos(a) * 2) * 0.0026 * knee, seam = bell(abs(sin(a)) - 1, 0.012)
            return { p: [s * 0.094 + x * (legW(y) + f) * (sin(a) * s < 0 && y > 0.8 ? 0.94 : 1), y, z * (legD(y) + f) + legZ(y)], c: col(o.trousers, (0.95 + f * 42) * (1 - 0.1 * seam) * (sin(a) * s < 0 ? 1 - 0.22 * abs(sin(a)) * smooth(0.5, 0.85, y) : 1)), w: y > 0.6 ? blend(`leg${n}`, 'hips', smooth(0.82, 0.96, y) * 0.8) : blend(`shin${n}`, `leg${n}`, smooth(0.4, 0.52, y)) }
        })
        // Shoes: from heel to toe, with a white sole
        const wide = curve([0, 0.024], [0.06, 0.034], [0.3, 0.036], [0.62, 0.047], [0.85, 0.042], [0.95, 0.029], [0.985, 0.016], [1, 0]), high = curve([0, 0.02], [0.03, 0.075], [0.08, 0.094], [0.28, 0.1], [0.45, 0.083], [0.7, 0.058], [0.9, 0.044], [1, 0.022])
        surf(30, 34, (u, v) => { const a = u * 2 * PI, [x, up] = round(a, 2.5), h = high(v), y = 0.014 + max(0, h - 0.014) * (0.5 + up * 0.5), tongue = up > 0.55 && v > 0.22 && v < 0.62; return { p: [s * 0.097 + x * wide(v) + s * 0.006 * smooth(0.4, 1, v), y, -0.083 + v * 0.275], c: col(shoes, (tongue ? 0.72 : 1) * (0.86 + 0.2 * up)), w: [[`shin${n}`, 1]] } }, true, true)
        surf(30, 34, (u, v) => { const a = u * 2 * PI, [x, up] = round(a, 5); return { p: [s * 0.097 + x * (wide(v) + 0.0045) * smooth(0, 0.04, v) + s * 0.006 * smooth(0.4, 1, v), max(0.001, 0.0115 + up * 0.0115 + 0.008 * smooth(0.85, 1, v) * (up + 1) * 0.5), -0.088 + v * 0.287], c: o.jacket ? col(0xf0eeea, up < -0.9 ? 0.4 : 1) : col(shoes, 0.5), w: [[`shin${n}`, 1]] } }, true, true)
        thing(ball(0.014, 10), `shin${n}`, o.jacket ? col(0xf0eeea) : col(shoes, 0.5), [s * 0.103, 0.0125, 0.187], [1, 0.8, 0.8])
        if (fine && o.jacket) for (let i = 0; i < 5; i++) { const v = 0.3 + i * 0.066; thing(new THREE.CapsuleGeometry(0.0028, 0.034, 2, 5), `shin${n}`, col(0xd9b8b4), [s * 0.099, high(v) + 0.001, -0.083 + v * 0.275], [1, 1, 1], [0, i % 2 ? 0.3 : -0.3, PI / 2]) }

        // Bare arms, and sleeves
        const near = her ? 0.026 : 0, cloth = o.jacket ?? o.shirt, full = !!(o.jacket || o.long || o.kurta), start = full ? 0.905 : draped ? 1.27 : 1.215, slack = o.jacket ? 0 : full ? 0.007 : 0.004
        if (!full) surf(22, 34, (u, v) => { const a = u * 2 * PI, y = 0.9 + v * 0.42, [x, z] = round(a), r = curve([0.9, 0.025], [0.96, 0.028], [1.07, 0.039], [1.14, 0.041], [1.2, 0.04], [1.32, 0.047])(y) * (her ? 0.86 : 1); return { p: [s * (curve([0.9, 0.25], [1.16, 0.244], [1.32, 0.232])(y) - near) + x * r, y, z * r * 1.08 + (y < 1.16 ? (1.16 - y) * 0.05 : 0)], c: col(o.skin, 0.96 - 0.12 * bell(y - 1.16, 0.02) * max(0, -cos(a))), w: blend(`fore${n}`, `arm${n}`, smooth(1.1, 1.23, y)) } })
        const thick = curve([0.905, 0.034], [0.945, 0.037], [0.96, 0.047], [1.05, 0.052], [1.16, 0.056], [1.3, 0.061], [1.37, 0.059], [1.42, 0.048], [1.462, 0.02]), out = curve([0.905, 0.25], [1.16, 0.244], [1.3, 0.234], [1.37, 0.219], [1.42, 0.199], [1.462, 0.16])
        surf(30, 64, (u, v) => {
            const a = u * 2 * PI, y = start + v * (1.468 - start), [x, z] = round(a), cuff = full ? y < 0.95 : y < start + 0.014, f = cuff && o.jacket ? sin(a * 26) * 0.0008 : fold(a, y, s + 8) * 0.0028 + sin(y * 95 + sin(a + s) * 2.2) * 0.0042 * (bell(y - 1.17, 0.09) + 0.8 * bell(y - 0.99, 0.05)), flare = o.jacket ? thick(y) : full ? max(thick(y) - slack, y < 1 ? 0.037 : 0) : (thick(y) - slack) * (her ? 0.84 : 1), r = flare + f * (o.jacket ? 1 : 0.55)
            return { p: [s * (out(y) - near) + x * r, y - (o.jacket ? 0 : 0.014 * smooth(1.3, 1.42, y)), z * r * 1.06 + (y < 1.16 ? (1.16 - y) * 0.05 : 0)], c: col(cloth, cuff ? o.jacket ? 0.52 : 0.82 : (0.94 + f * 42) * (x * s < 0 ? 1 - 0.3 * abs(x) * smooth(1, 1.35, y) : 1)), w: y > 1.3 ? blend(`arm${n}`, 'spine', smooth(1.39, 1.485, y - x * s * 0.02) * 0.85) : blend(`fore${n}`, `arm${n}`, smooth(1.1, 1.23, y)) }
        })
        // Hands, a little curled, thumbs forward
        if ((draped || o.bangles) && fine) for (const [i, c] of [0xd8a531, 0xb3202c, 0xd8a531].entries()) thing(new THREE.TorusGeometry(0.0265, 0.0028, 5, 16), `fore${n}`, col(c), [s * (0.25 - near), (full ? 0.902 : 0.935) + i * 0.009, 0.012], full ? [1.2, 1.2, 1] : [1, 1, 1], [PI / 2, 0, 0])
        const hz = 0.014, hx = 0.25 - near, skin = col(o.skin, 0.98)
        surf(20, 14, (u, v) => { const a = u * 2 * PI, y = 0.795 + v * 0.122, [x, z] = round(a, 2.4), w = curve([0.795, 0.012], [0.803, 0.034], [0.835, 0.041], [0.87, 0.039], [0.9, 0.027], [0.917, 0.026])(y), d = curve([0.795, 0.006], [0.812, 0.0105], [0.84, 0.0135], [0.88, 0.017], [0.917, 0.02])(y); return { p: [s * hx + x * d, y, hz + z * w], c: skin, w: [[`fore${n}`, 1]] } })
        if (!fine) thing(ball(0.03), `fore${n}`, skin, [s * (hx - 0.004), 0.775, hz], [0.4, 1.5, 1.2])
        else for (const [i, [z, l]] of ([[0.027, 0.036], [0.009, 0.042], [-0.009, 0.038], [-0.026, 0.027]] as const).entries()) { thing(rod(0.0092, l), `fore${n}`, skin, [s * (hx - 0.002), 0.8 - l * 0.35, hz + z], [1, 1, 1], [0, 0, -s * 0.12]); thing(rod(0.0082, l * 0.72), `fore${n}`, skin, [s * (hx - 0.012 - i * 0.001), 0.775 - l * 0.95, hz + z * 0.95], [1, 1, 1], [0, 0, -s * 0.42]) }
        thing(rod(0.0108, 0.05), `fore${n}`, skin, [s * (hx - 0.01), 0.842, hz + 0.046], [1, 1, 1], [-0.5, 0, -s * 0.2])
    }

    dress()

    // Jacket: open at the front, with an edge that turns inwards
    const coatW = curve([0.845, 0.196], [0.885, 0.194], [0.92, 0.206], [1.02, 0.194], [1.2, 0.194], [1.34, 0.203], [1.41, 0.2], [1.45, 0.176], [1.485, 0.125], [1.515, 0.08]), coatD = curve([0.845, 0.139], [0.885, 0.141], [0.92, 0.154], [1.02, 0.143], [1.2, 0.143], [1.33, 0.15], [1.41, 0.128], [1.465, 0.1], [1.515, 0.078])
    if (o.jacket !== undefined) { const jacket = o.jacket, collar = o.collar ?? 0xa9aeaa; surf(92, 66, (u, v) => {
        const y = 0.845 + v * 0.67, open = curve([0.845, 0.5], [1, 0.42], [1.2, 0.4], [1.38, 0.42], [1.5, 0.7])(y), turned = min(u, 1 - u) < 0.07 ? 1 - min(u, 1 - u) / 0.07 : 0, k = min(1, max(0, (u - 0.07) / 0.86)), a = (u < 0.5 ? open + turned * 0.12 : 2 * PI - open - turned * 0.12) * (turned ? 1 : 0) + (turned ? 0 : open + k * (2 * PI - 2 * open))
        const [x, z] = round(a, 2.25), band = y < 0.885, side = u < 0.5 ? 1 : -1, f = (band ? sin(a * 60) * 0.001 : fold(a, y, 2) * 0.0045 + sin(y * 70 + a * 2) * 0.003 * smooth(1.1, 0.92, y)) * (turned ? 0.3 : 1), inner = turned ? 0.022 * smooth(0, 0.45, turned) : 0, edge = !turned && min(k, 1 - k) < 0.012
        return { p: [x * (coatW(y) + f - inner), y, z * (coatD(y) + f - inner) + 0.004], c: turned > 0.1 ? col(jacket, 0.42) : edge ? col(jacket, 1.5) : col(jacket, (band ? 0.55 : 0.95 + f * 34) * (side && abs(x) > 0.93 && y > 1.05 && y < 1.4 ? 0.72 : 1)), w: trunk(y) }
    }, false)
    if (fine) for (const y of [0.96, 1.07, 1.18]) for (const s of [1, -1]) { const a = 0.5; thing(ball(0.0085, 10), y < 1 ? 'hips' : 'spine', col(jacket, 0.45), [s * sin(a) * (coatW(y) + 0.012), y, cos(a) * coatD(y) * 1.05 + 0.006], [1, 1, 0.5]) }
    if (fine) for (const s of [1, -1]) thing(new THREE.CapsuleGeometry(0.004, 0.11, 3, 6), 'spine', col(jacket, 0.42), [s * 0.142, 1.06, 0.108], [1, 1, 1], [0.05, 0, -s * 0.35]) // pockets
    // Woolly collar: lies round the neck and falls to two points on the chest
    surf(72, 18, (u, v) => {
        const t = u * 2 - 1, s = t < 0 ? -1 : 1, k = abs(t), a = PI * (1 - k), fall = smooth(0.52, 1, k), wide = (0.046 + 0.03 * bell(k - 0.8, 0.17)) * (1 - 0.72 * smooth(0.9, 1, k)), b = v * 2 * PI, across = cos(b), up = sin(b), wool = sin(u * 151 + v * 40) * sin(v * 47 + u * 33) * 0.0018
        const cx = s * (sin(a) * 0.09 * (1 - fall) + fall * (0.074 + 0.03 * sin(k * PI))), cz = cos(a) * 0.082 * (1 - fall) + fall * (0.1 + 0.036 * smooth(0.6, 1, k)) - 0.004, cy = 1.532 - fall * 0.155 * smooth(0.5, 1.02, k) - 0.004 * k
        const ox = s * (sin(a) * (1 - fall) + fall * 0.86), oz = cos(a) * (1 - fall) + fall * 0.3, drop = 0.72 - 0.25 * fall
        return { p: [cx + ox * across * wide * 0.75 + ox * up * 0.006, cy - across * wide * drop + up * (0.013 + wool) + 0.006, cz + oz * across * wide * 0.75 + (oz * 0.5 + fall * 0.6) * up * 0.013 + wool], c: col(collar, 0.88 + wool * 70 + 0.12 * up), w: [['spine', 1]] }
    }, false, true) }

    // Head: outlines from the front, the side and the back, then the face on top of that
    const W = her ? curve([1.584, 0.014], [1.594, 0.031], [1.61, 0.044], [1.632, 0.054], [1.66, 0.062], [1.7, 0.068], [1.74, 0.071], [1.77, 0.067], [1.8, 0.049], [1.815, 0.027], [1.821, 0]) : curve([1.584, 0.018], [1.594, 0.04], [1.61, 0.053], [1.632, 0.0605 + belly * 0.006], [1.66, 0.066 + belly * 0.004], [1.7, 0.0705], [1.74, 0.073], [1.77, 0.069], [1.8, 0.05], [1.815, 0.027], [1.821, 0]), F = curve([1.584, 0.052], [1.59, 0.072], [1.602, 0.082], [1.628, 0.084], [1.655, 0.087], [1.7, 0.089], [1.722, 0.094], [1.75, 0.093], [1.78, 0.079], [1.805, 0.05], [1.821, 0]), B = curve([1.584, 0.0], [1.61, 0.04], [1.65, 0.074], [1.7, 0.094], [1.75, 0.097], [1.79, 0.077], [1.81, 0.044], [1.821, 0])
    const skull = (a: number, y: number): V3 => { const [x, z] = round(a, 2.15); return [x * W(y) * (1 + vary * 0.035) * face.wide * (1 + (face.jaw - 1) * smooth(1.69, 1.63, y)), y, z * (z > 0 ? F(y) : B(y)) - 0.002] }
    const dark = col(o.hair), lip = col(o.skin).lerp(new THREE.Color(her ? 0xa02f3a : 0x9a4644), o.girl ? 0.75 : her ? 0.55 : detail ? 0.36 : 0.6), beard = her ? 0 : (o.beard ?? 0.15) * 0.8, tashes = o.moustache ? 0.9 : beard, less1 = 1 / less
    surf([116, 64, 30][detail] * less1, [94, 56, 28][detail] * less1, (u, v) => {
        const t = u * 2 - 1, a = PI * (0.52 * t + 0.48 * t * t * t), y = 1.584 + (1 - cos(PI * v)) / 2 * 0.237 * 0.35 + v * 0.237 * 0.65, p = skull(a, y), [x] = p, m = abs(x), front = smooth(0.25, 0.75, cos(a))
        const tip = smooth(1.716, 1.664, y) * smooth(1.6465, 1.661, y), nose = (her ? 0.84 : 1) * (1 + vary * 0.14) * (0.5 + face.nose / 2) * tip * (0.0235 * bell(x, (0.0068 + 0.0036 * tip) * face.nose) + 0.0065 * bell(m - 0.0105, 0.005) * bell(y - 1.66, 0.0065)) + 0.0045 * bell(x, 0.008) * bell(y - 1.708, 0.012)
        const eye = bell(m - 0.031, 0.0155) * bell(y - 1.699, 0.0095), shut = 1.6288 + 0.0015 * bell(m - 0.006, 0.006) - 0.05 * m * m, slim = 1 - 0.62 * smooth(0.004, 0.024, m), mouth = smooth(0.0255, 0.0175, m), lips = mouth * (0.0036 * bell(y - shut - 0.0047 * slim, 0.0042 * slim) + 0.0048 * bell(y - shut - -0.0056 * slim, 0.0052 * slim) - 0.0018 * bell(y - shut, 0.0016))
        p[2] += front * (nose - 0.0105 * eye + 0.0035 * bell(m - 0.03, 0.02) * bell(y - 1.721, 0.007) * (her ? 0 : 1) + lips * (her ? 1.15 : 1) - 0.003 * bell(y - 1.612, 0.005) * bell(x, 0.02) + 0.004 * bell(x, 0.016) * bell(y - 1.598, 0.008) - 0.003 * bell(m - 0.043, 0.012) * bell(y - 1.642, 0.014) - 0.002 * bell(x, 0.004) * bell(y - 1.645, 0.006)); p[0] += sign(x) * front * 0.003 * bell(m - 0.055, 0.015) * bell(y - 1.68, 0.012)
        const c = col(o.skin, 1 - 0.3 * front * eye - 0.18 * smooth(1.602, 1.586, y)); c.lerp(new THREE.Color(0xb5654a), 0.1 * front * bell(m - 0.045, 0.018) * bell(y - 1.668, 0.016))
        const jaw = smooth(1.656, 1.634, y - 0.035 * smooth(0.045, 0.07, m)), tash = bell(m - 0.012, 0.018) * bell(y - 1.6435, 0.0055), clear = mouth * bell(y - 1.628, 0.0082) * front, grain = 0.85 + 0.15 * sin(x * 2900) * sin(y * 3100); c.lerp(dark, grain * max(beard * jaw * (1 - 0.5 * front * bell(y - 1.65, 0.008)), tashes * tash * front) * (1 - clear)); if (o.moustache) p[2] += 0.004 * tash * front * (1 - clear)
        c.lerp(lip, front * mouth * 0.9 * max(bell(y - shut - 0.0044 * slim, 0.0038 * slim), bell(y - shut + 0.0055 * slim, 0.0046 * slim))); c.lerp(black, 0.6 * front * mouth * bell(y - shut, 0.0013)); c.lerp(black, 0.5 * front * tip * bell(m - 0.0065, 0.003) * bell(y - 1.6545, 0.003))
        const brow = front * smooth(0.012, 0.017, m) * smooth(0.054, 0.044, m) * bell(y - (1.7185 + 0.005 * bell(m - 0.038, 0.012)), (her ? 0.0027 : 0.0042) * face.brow); c.lerp(dark, 0.92 * brow); p[2] += 0.002 * brow
        return { p, c, w: [['head', 1]] }
    }, true)
    for (const s of [1, -1]) {
        const ex = s * 0.031, ey = 1.6985, ez = 0.0672
        thing(ball(0.0118, 16), 'head', col(0xc4bab0), [ex, ey, ez], o.girl ? [1.2, 0.84, 1] : [1.15, 0.74, 1]); thing(ball(0.0054, 12), 'head', col(0x3a2214), [ex, ey, ez + 0.0083], o.girl ? [1.3, 1.3, 0.68] : [1.12, 1.12, 0.68]); if (fine) thing(ball(0.0026, 8), 'head', col(0x060505), [ex, ey, ez + 0.0113], [1, 1, 0.5])
        // eyelids
        if (fine) thing(new THREE.SphereGeometry(0.0128, 16, 8, 0, 2 * PI, 0, PI * 0.3), 'head', (her ? col(0x1b1412) : col(o.skin, 0.62)), [ex, ey, ez], o.girl ? [1.24, 0.9, 1.03] : [1.19, 0.8, 1.03], [o.girl ? 0.2 : 0.36, 0, 0]); if (fine) thing(new THREE.SphereGeometry(0.0126, 16, 8, 0, 2 * PI, PI * 0.66, PI * 0.34), 'head', col(o.skin, 0.82), [ex, ey, ez], [1.18, 0.78, 1.02], [-0.16, 0, 0])
        surf(18, 12, (u, v) => { const a = u * 2 * PI, h = v * PI, rim = smooth(0.4, 0.85, sin(h)); return { p: [s * (0.0725 * face.wide + 0.0075 * cos(h) * 1 + 0.006 * rim * (0.6 - 0.5 * cos(a))), 1.69 + sin(a) * sin(h) * 0.031 * (sin(a) < 0 ? 0.85 : 1), -0.004 + cos(a) * sin(h) * 0.0165 - sin(a) * sin(h) * 0.005], c: col(o.skin, cos(h) > 0.75 ? 0.62 : 0.92), w: [['head', 1]] } }, true, s > 0)
    }
    if (o.moustache) for (const s of [1, -1]) thing(rod(0.0042, 0.019), 'head', col(o.hair), [s * 0.0125, 1.6425, 0.0915], [1, 1, 0.8], [0, s * 0.3, s * (PI / 2 - 0.22)])
    // Hair: short at the sides, longer on top and combed back
    surf(90, 34, (u, v) => {
        const a = (u * 2 - 1) * PI, b = abs(a), from = her ? curve([0, 1.768], [0.4, 1.764], [0.8, 1.742], [1.1, 1.715], [1.35, 1.69], [1.7, 1.665], [2.2, 1.635], [PI, 1.61])(b) : curve([0, 1.772], [0.45, 1.772], [0.8, 1.757], [1.12, 1.738], [1.3, 1.7], [1.52, 1.688], [1.72, 1.712], [2, 1.68], [2.4, 1.632], [PI, 1.622])(b), hat = o.cap !== undefined || o.turban !== undefined, y = from + (1.821 - from) * v ** 0.8, p = skull(a, y), up = smooth(1.735, 1.8, y), begin = smooth(0, 0.14, v), strand = sin(p[0] * 520 + sin(p[2] * 60) * 1.2) * 0.6 + sin(p[0] * 250 + 1) * 0.4
        const curls = o.style === 'curly' ? begin * (0.006 + 0.016 * smooth(1.72, 1.79, y) + 0.007 * sin(p[0] * 150 + 1) * sin(y * 160) * cos(p[2] * 150)) : 0, lift = curls + begin * (hat ? 0.0035 - 0.004 * smooth(1.73, 1.76, y) : 0.0035 + 0.0045 * smooth(1.68, 1.74, y)) + begin * ( (hat ? 0 : her ? up * (0.006 - 0.005 * bell(p[0], 0.004)) : up * (0.012 + 0.013 * smooth(-0.06, 0.06, p[2])))) + strand * 0.0014 * begin * (0.4 + up), d = new THREE.Vector3(p[0], p[1] - 1.715, p[2]).normalize()
        return { p: [p[0] + d.x * lift, p[1] + d.y * lift, p[2] + d.z * lift - up * 0.004], c: col(o.hair, 0.95 + strand * 0.28).lerp(col(o.skin), 0.3 * (1 - begin)), w: [['head', 1]] }
    }, true)
    hats()
    // a shorter neck: the head sits a little lower than its outlines say
    const g = mergeGeometries(all), p = g.getAttribute('position'), k = g.getAttribute('skinIndex'), w = g.getAttribute('skinWeight'), head = bones.indexOf('head')
    for (let i = 0; i < p.count; i++) for (let j = 0; j < 2; j++) if (k.getComponent(i, j) === head) p.setY(i, p.getY(i) - (o.jacket === undefined ? 0.036 : 0.022) * w.getComponent(i, j))
    return g

    /** What is worn over shirt and trousers. */
    function dress() {
        const legs = (x: number, y: number): Weights => { // cloth that hangs over both legs
            const h = smooth(0.62, 0.92, y), l = smooth(-0.09, 0.09, x), shin = smooth(0.52, 0.36, y) * (1 - h); return [['hips', h], ['legL', l * (1 - h - shin)], ['legR', (1 - l) * (1 - h - shin)], [x > 0 ? 'shinL' : 'shinR', shin]]
        }
        const turn = (a: number) => a > PI ? a - 2 * PI : a
        if (draped) {
            const trim = o.trim ?? 0xd8a531, wide = curve([0.035, 0.2], [0.1, 0.19], [0.45, 0.168], [0.7, 0.18], [0.86, 0.186], [0.95, 0.167], [1.04, 0.14]), deep = curve([0.035, 0.185], [0.1, 0.172], [0.45, 0.145], [0.7, 0.148], [0.86, 0.15], [0.95, 0.136], [1.04, 0.119])
            surf(64, 52, (u, v) => { const a = u * 2 * PI, y = 0.035 + v * 1.005, [x, z] = round(a), t = turn(a), pleat = bell(t - 0.1, 0.42) * sin(t * 34) * 0.009 * smooth(1.04, 0.8, y), f = fold(a, y * 0.4, 3) * 0.004 + pleat; return { p: [x * (wide(y) + f), y, z * (deep(y) + f) + 0.002], c: y < 0.1 ? col(trim, 0.95 + pleat * 20) : col(o.trousers, 0.9 + f * 24), w: legs(x, y) } })
            const px = curve([0, -0.14], [0.2, -0.085], [0.45, 0.02], [0.62, 0.105], [0.7, 0.122], [0.78, 0.118], [1, 0.1]), py = curve([0, 0.98], [0.2, 1.1], [0.45, 1.29], [0.62, 1.435], [0.7, 1.468], [0.77, 1.42], [0.86, 1.2], [1, 0.72]), pz = curve([0, 0.075], [0.12, 0.112], [0.25, 0.128], [0.42, 0.156], [0.55, 0.118], [0.64, 0.06], [0.7, 0.0], [0.77, -0.085], [0.86, -0.137], [1, -0.18])
            ribbon(26, 70, (t) => [px(t), py(t), pz(t)], (t) => [t < 0.3 ? -0.5 + t : 0.25 * smooth(0.4, 0.7, t), 0.08 + 1.2 * bell(t - 0.7, 0.09), t < 0.7 ? 1 - smooth(0.6, 0.72, t) * 0.8 : -smooth(0.68, 0.8, t)], (t) => 0.2 - 0.09 * bell(t - 0.68, 0.16) + 0.04 * smooth(0.8, 1, t), 0.009, (t, across, up) => abs(across) > 0.86 || t > 0.95 ? col(trim, 0.95) : col(o.trousers, 0.92 + 0.12 * sin(across * 15) + 0.05 * up), ([, y]) => trunk(y), (t, across) => sin(across * 15) * 0.0035 * smooth(0, 0.3, t))
            if (fine) thing(new THREE.TorusGeometry(0.066, 0.0026, 5, 28), 'spine', col(0xd8a531), [0, 1.468, 0.02], [1, 1.1, 1], [PI / 2 - 0.55, 0, 0])
        } else if (o.jacket === undefined && !o.uniform) {
            // A shirt over the trousers, or a kurta down to the knees
            const foot = o.kurta ? 0.5 : her ? 0.875 : 0.855, trim = o.girl ? o.trim : undefined, wide = her ? curve([0.5, 0.212], [0.7, 0.2], [0.86, 0.186], [0.95, 0.172], [1.06, 0.149], [1.2, 0.153], [1.33, 0.17], [1.4, 0.175], [1.445, 0.156], [1.477, 0.113], [1.503, 0.068]) : curve([0.5, 0.205], [0.7, 0.198], [0.86, 0.193], [0.95, 0.18], [1.06, 0.168], [1.2, 0.172], [1.33, 0.188], [1.4, 0.193], [1.445, 0.173], [1.477, 0.125], [1.503, 0.076]), deep = her ? curve([0.5, 0.152], [0.7, 0.146], [0.86, 0.137], [0.95, 0.127], [1.06, 0.114], [1.2, 0.121], [1.33, 0.127], [1.41, 0.107], [1.46, 0.082], [1.503, 0.064]) : curve([0.5, 0.15], [0.7, 0.146], [0.86, 0.139], [0.95, 0.13], [1.06, 0.124], [1.2, 0.128], [1.33, 0.137], [1.41, 0.115], [1.46, 0.09], [1.503, 0.071])
            surf(60, o.kurta ? 72 : 54, (u, v) => {
                const a = u * 2 * PI, front = max(0, cos(a)), y = foot + v * (1.5 - (her ? 0.085 : 0.045) * front ** (her ? 4 : 7) - foot), [x, z] = round(a, 2.25), slit = o.kurta ? smooth(0.82, 0.5, y) * bell(abs(sin(a)) - 1, 0.06) * 0.02 : 0, f = fold(a, y, 6) * 0.004 + sin(y * 60 + a * 2) * 0.0018 * smooth(1.15, 0.95, y) - slit, px = x * (wide(y) + f + belly * 0.02 * bell(y - 1.05, 0.15)), bust = her ? 0.026 * front * bell(abs(x) - 0.45, 0.42) * bell(y - 1.27, 0.07) : 0, placket = !her && abs(px) < 0.017 && front > 0.8 && (!o.kurta || y > 1.2), border = trim !== undefined && (y < foot + 0.045 || v > 0.965), line = placket && abs(abs(px) - 0.014) < 0.006 || y < foot + 0.012
                return { p: [px, y, z * (deep(y) + f) + front * belly * 0.055 * bell(y - 1.07, 0.14) + bust + 0.004 - (her ? 0.02 * max(0, -cos(a)) * bell(y - 0.89, 0.13) : 0)], c: border ? col(trim!, 0.94 + f * 34) : col(o.shirt, (line ? 0.8 : 0.94 + f * 34) * (abs(sin(a)) > 0.93 && y > 1.05 && y < 1.4 ? 0.8 : 1)), w: y < 0.86 ? legs(x * wide(y), y + 0.02) : trunk(y) }
            })
            if (fine && !her) for (let i = 0; i < (o.kurta ? 3 : 6); i++) { const y = 1.4 - i * (o.kurta ? 0.06 : 0.085); thing(ball(0.0055, 8), 'spine', col(o.shirt, o.kurta ? 1.2 : 0.55), [0, y, deep(y) + 0.006 + belly * 0.055 * bell(y - 1.07, 0.14)], [1, 1, 0.5]) }
            if (o.dupatta !== undefined) { const k = (t: number) => abs(t * 2 - 1), cloth = o.dupatta; ribbon(22, 70, (t) => { const q = k(t), s = t < 0.5 ? -1 : 1; return [s * curve([0, 0], [0.18, 0.066], [0.36, 0.098], [0.55, 0.1], [0.8, 0.096], [1, 0.1])(q), curve([0, 1.474], [0.18, 1.486], [0.34, 1.487], [0.45, 1.43], [0.6, 1.3], [1, 0.93])(q), curve([0, -0.092], [0.18, -0.066], [0.34, 0.006], [0.45, 0.103], [0.6, 0.152], [0.75, 0.145], [1, 0.145])(q)] }, (t) => { const q = k(t), s = t < 0.5 ? -1 : 1; return [s * 0.25 * bell(q - 0.3, 0.2), 1.1 * bell(q - 0.3, 0.15) + 0.25 * (1 - smooth(0.1, 0.3, q)), smooth(0.28, 0.45, q) * 1.6 - 1 + smooth(0, 0.3, q) * 0.3] }, (t) => 0.055 + 0.035 * smooth(0.5, 1, k(t)), 0.007, (t, across, up) => k(t) > 0.95 ? col(o.shirt, 0.95) : col(cloth, 0.92 + 0.12 * sin(across * 11) + 0.05 * up), ([, y]) => trunk(y), (t, across) => sin(across * 11) * 0.0025) }
            if (fine && !her && !o.kurta) thing(new THREE.BoxGeometry(0.066, 0.075, 0.004), 'spine', col(o.shirt, 0.86), [0.085, 1.27, 0.121], [1, 1, 1], [-0.06, 0.32, 0])
        }
        if (o.uniform) {
            surf(44, 5, (u, v) => { const a = u * 2 * PI, y = 0.948 + v * 0.044, [x, z] = round(a, 2.2), r = v < 0.05 || v > 0.95 ? 0.01 : 0.017; return { p: [x * (seatW(0.97) + r), y, z * (seatD(0.97) + r) + (cos(a) < 0 ? -0.006 : 0.004)], c: col(0x5a2f1a), w: [['hips', 1]] } })
            for (const s of [1, -1]) { thing(new THREE.BoxGeometry(0.075, 0.008, 0.036), 'spine', col(o.shirt, 0.62), [s * 0.147, 1.452, 0], [1, 1, 1], [0, 0, -s * 0.42]); if (!fine) continue; thing(new THREE.BoxGeometry(0.066, 0.07, 0.006), 'spine', col(o.shirt, 0.86), [s * 0.08, 1.255, 0.126], [1, 1, 1], [-0.05, s * 0.3, 0]); thing(new THREE.BoxGeometry(0.068, 0.02, 0.009), 'spine', col(o.shirt, 0.72), [s * 0.08, 1.288, 0.128], [1, 1, 1], [-0.05, s * 0.3, 0]); thing(ball(0.005, 8), 'spine', col(0xc9a24a), [s * 0.165, 1.452, 0.0]) }
            if (fine) { thing(new THREE.BoxGeometry(0.052, 0.013, 0.005), 'spine', col(0x15171c), [-0.08, 1.315, 0.13], [1, 1, 1], [-0.1, -0.3, 0]); for (let i = 0; i < 5; i++) { const y = 1.4 - i * 0.075; thing(ball(0.005, 8), 'spine', col(0xc9a24a), [0, y, 0.006 + shirtD(y) + 0.003], [1, 1, 0.5]) } }
        }
        // Collar: stands at the back, two points at the front
        if (!her && o.jacket === undefined) { const stand = !!o.kurta, k = (t: number) => abs(t * 2 - 1), rad = 0.073; ribbon(12, 48, (t) => { const a = PI * (1 - k(t)) + 0.24 * k(t), s = t < 0.5 ? -1 : 1; return [s * sin(a) * rad, 1.5 - (stand ? 0.018 : 0.04) * smooth(0.45, 1, k(t)), cos(a) * (rad + 0.012 * smooth(0.6, 1, k(t))) + 0.002] }, (t) => { const a = PI * (1 - k(t)) + 0.24 * k(t), s = t < 0.5 ? -1 : 1; return [s * sin(a), stand ? 0.05 : 0.75, cos(a)] }, (t) => stand ? 0.028 : 0.036 + 0.016 * smooth(0.75, 0.97, k(t)), 0.006, () => col(o.shirt, 0.96), () => [['spine', 1]]) }
    }

    /** Long hair or a ponytail, glasses, earrings and a red dot. */
    function more() {
        const tube = (nu: number, nv: number, at: (t: number) => V3, wide: (t: number) => number, deep: (t: number) => number) => surf(nu, nv, (u, v) => { const a = u * 2 * PI, [x, z] = round(a), [cx, y, cz] = at(v), shine = sin(a * 9 + v * 3) * 0.5 + sin(a * 17) * 0.3; return { p: [cx + x * (wide(v) + shine * 0.0015), y, cz + z * (deep(v) + shine * 0.0015)], c: col(o.hair, 1 + shine * 0.25), w: blend('spine', 'head', smooth(1.4, 1.62, y)) } })
        if (o.style === 'long') tube(44, 40, (t) => { const y = 1.3 + t * 0.49; return [0, y, curve([1.3, -0.146], [1.4, -0.142], [1.5, -0.112], [1.58, -0.072], [1.68, -0.046], [1.79, -0.03])(y)] }, (t) => curve([1.3, 0.004], [1.325, 0.05], [1.4, 0.08], [1.5, 0.089], [1.6, 0.085], [1.7, 0.084], [1.76, 0.07], [1.79, 0.03])(1.3 + t * 0.49), (t) => curve([1.3, 0.003], [1.34, 0.014], [1.45, 0.024], [1.55, 0.042], [1.65, 0.058], [1.74, 0.066], [1.79, 0.03])(1.3 + t * 0.49))
        if (o.style === 'tail') { tube(26, 40, (t) => [0.006 * sin(t * 5), 1.765 - t * 0.37, curve([0, -0.098], [0.12, -0.134], [0.3, -0.158], [0.7, -0.156], [1, -0.143])(t)], (t) => curve([0, 0.014], [0.1, 0.021], [0.35, 0.034], [0.7, 0.03], [0.95, 0.012], [1, 0.002])(t), (t) => curve([0, 0.012], [0.1, 0.018], [0.35, 0.026], [0.7, 0.022], [0.95, 0.01], [1, 0.002])(t)); thing(new THREE.TorusGeometry(0.018, 0.006, 6, 16), 'head', col(o.shirt), [0, 1.757, -0.112], [1, 1, 1], [0.5, 0, 0]) }
        if (o.girl && fine) for (const s of [1, -1]) o.style === 'tail' ? thing(new THREE.TorusGeometry(0.011, 0.0016, 6, 18), 'head', col(0xe0b040), [s * 0.0795 * face.wide, 1.648, 0], [1, 1, 1], [0, PI / 2, 0]) : thing(ball(0.006, 8), 'head', col(0xe0b040), [s * 0.0795 * face.wide, 1.655, 0.002])
        if (o.bindi) thing(ball(0.0042, 10), 'head', col(0xa3121c), [0, 1.727, 0.0935], [1, 1, 0.4])
        if (o.glasses !== undefined && fine) { const c = col(o.glasses); for (const s of [1, -1]) { thing(new THREE.TorusGeometry(0.0195, 0.0018, 6, 26), 'head', c, [s * 0.031, 1.6965, 0.0965], [1.1, 0.88, 1], [0, s * 0.16, 0]); thing(rod(0.0016, 0.088), 'head', c, [s * 0.066 * (0.5 + face.wide / 2), 1.703, 0.05], [1, 1, 1], [PI / 2, 0, -s * 0.0] ) } thing(rod(0.0016, 0.012), 'head', c, [0, 1.7, 0.101], [1, 1, 1], [0, 0, PI / 2]) }
    }

    /** Knot of hair, red dot and earrings; caps and turban. */
    function hats() {
        const on = (u: number, y: number, more: number): V3 => { const [x, z] = round(u * 2 * PI, 2); return [x * (0.0755 * (1 + max(0, vary) * 0.04) + more), y, z * (0.096 + more) - 0.004] }
        if (!draped) more()
        if (draped) { thing(ball(0.042, 16), 'head', col(o.hair), [0, 1.67, -0.118], [1.12, 1, 0.8]); thing(ball(0.0046, 10), 'head', col(0xa3121c), [0, 1.727, 0.0935], [1, 1, 0.4]); if (fine) for (const s of [1, -1]) thing(ball(0.006, 8), 'head', col(0xe0b040), [s * 0.079, 1.655, 0.0]) }
        if (o.turban !== undefined) {
            const c = o.turban
            surf(56, 34, (u, v) => { const a = u * 2 * PI, h = v * 1.32, roll = sin(v * 30 + sin(a + 0.6) * 5) * 0.006 * (1 - v), fat = 0.02 + 0.03 * sin(min(1, h) * PI) + roll, y = 1.738 + 0.1 * sin(min(1, h) * PI / 2) + (h > 1 ? 0.012 * (h - 1) / 0.32 : 0) + 0.012 * cos(a), k = h > 1 ? max(0, 1 - (h - 1) / 0.32) : 1 - 0.32 * smooth(0.45, 1, h), p = on(u, y, fat); return { p: [p[0] * k, y, p[2] * k], c: col(c, 0.92 + roll * 34), w: [['head', 1]] } })
            if (fine) { thing(ball(0.011, 12), 'head', col(0xe0b040), [0, 1.8, 0.131], [1, 1.3, 0.6]); thing(ball(0.005, 8), 'head', col(0xa3121c), [0, 1.8, 0.138]); thing(new THREE.ConeGeometry(0.013, 0.07, 8), 'head', col(0xf2e6c4), [0, 1.846, 0.118], [1, 1, 0.5], [-0.2, 0, 0]) }
            ribbon(12, 24, (t) => [0.02 + t * 0.03, 1.76 - t * 0.34, -0.122 - 0.03 * sin(t * PI) - t * 0.02], () => [0, 0.05, -1], (t) => 0.05 + t * 0.035, 0.008, (t) => col(c, t > 0.92 ? 1.3 : 0.9), ([, y]) => blend('spine', 'head', smooth(1.45, 1.65, y)))
        } else if (o.cap !== undefined && o.uniform) {
            const c = o.cap // band, wide top, peak
            surf(48, 30, (u, v) => { const a = u * 2 * PI, y = v < 0.3 ? 1.752 + v / 0.3 * 0.03 : v < 0.62 ? 1.782 + (v - 0.3) / 0.32 * 0.034 : 1.816 + (v - 0.62) * 0.022, more = v < 0.3 ? 0.007 : 0.007 + 0.029 * smooth(0.3, 0.58, v), k = v < 0.64 ? 1 : max(0, 1 - (v - 0.64) / 0.36), p = on(u, y + 0.014 * max(0, cos(a)) * smooth(0.3, 0.6, v), more); return { p: [p[0] * k, p[1], p[2] * k], c: v < 0.3 ? col(0x14161c) : col(c, 0.95), w: [['head', 1]] } })
            surf(26, 10, (u, v) => { const a = (u * 2 - 1) * 1.12, inner = on(a / 2 / PI, 1.757, 0.006), out = 0.047 * v * pow(max(0, cos(a * 1.2)), 0.6); return { p: [inner[0] * (1 + out * 2.2), 1.757 - out * 0.42 - 0.012 * abs(sin(a)) * v, inner[2] + out], c: col(0x0e0f12), w: [['head', 1]] } }, false, true)
            surf(26, 10, (u, v) => { const a = (u * 2 - 1) * 1.12, inner = on(a / 2 / PI, 1.757, 0.006), out = 0.047 * v * pow(max(0, cos(a * 1.2)), 0.6); return { p: [inner[0] * (1 + out * 2.2), 1.754 - out * 0.42 - 0.012 * abs(sin(a)) * v, inner[2] + out], c: col(0x0e0f12, 0.6), w: [['head', 1]] } }, false)
            if (fine) thing(ball(0.011, 10), 'head', col(0xc9a24a), [0, 1.793, 0.118], [1, 1.15, 0.4])
        } else if (o.cap !== undefined) surf(44, 20, (u, v) => { const y = v < 0.7 ? 1.752 + v / 0.7 * 0.072 : 1.824 + (v - 0.7) * 0.02, k = v < 0.72 ? 1 - 0.06 * v : max(0, 0.957 * (1 - (v - 0.72) / 0.28)), p = on(u, y, 0.008); return { p: [p[0] * k, y, p[2] * k], c: col(o.cap!, 0.95 - 0.12 * bell(v - 0.12, 0.03)), w: [['head', 1]] } })
    }
}
