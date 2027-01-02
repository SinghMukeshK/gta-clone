import * as THREE from 'three'
import type { RAPIER } from './physics.ts'
import type { CityData } from './city.ts'
import { join, painted, type Piece } from './mesh.ts'
import { paint } from './props.ts'
import { Kit, outline, place, poster, within, type Spot } from './kit.ts'

/** The Gateway of India on a stone pier in the bay. The real one stands just south of what was mapped. +z looks to the city, -z to the sea. In metres. */
export const GATEWAY = 'Gateway of India', SPOT: Spot = { x: -553, z: -420, yaw: Math.PI / 2 }
const KERB = 0.14, WIDE = 36, SEA = -28, LAND = 50, STAIR = 7 // half the width of the pier, its ends, half the width of the steps to the water
const MID = -4, W = 17, D = 8.5, C = 8.4, LOW = 14, HIGH = 18.6, B = 0.5 // the building: where its middle is, half its width and depth, half the width of the tall part, heights, and the floor
type V3 = [number, number, number]

/** Solid ground on the pier. by: this far inside it. */
export const onPier = (x: number, z: number, by = 0) => { const p = within(SPOT, { x, z }); return Math.abs(p.x) < WIDE - by && p.z > SEA + by && p.z < LAND }
/** The pieces of a stretch of the sea wall that stay when the pier joins the promenade. */
export function cutPier([a, b]: [THREE.Vector2, THREE.Vector2]): [THREE.Vector2, THREE.Vector2][] {
    const z0 = SPOT.z - WIDE, z1 = SPOT.z + WIDE, down = a.y < b.y, lo = Math.min(a.y, b.y), hi = Math.max(a.y, b.y); if (Math.abs((a.x + b.x) / 2 - SPOT.x) > 110 || hi <= z0 || lo >= z1) return [[a, b]]
    const at = (z: number) => a.clone().lerp(b, (z - a.y) / (b.y - a.y)), out: [THREE.Vector2, THREE.Vector2][] = []; if (lo < z0) out.push(down ? [a, at(z0)] : [at(z0), b]); if (hi > z1) out.push(down ? [at(z1), b] : [a, at(z1)]); return out
}
/** Nothing stands in the way in; the Gateway is on the map. Doing it twice changes nothing. */
export function clearGateway(data: CityData) {
    if (data.places.some((p) => p.name === GATEWAY)) return; for (const t of data.tiles) t.things = t.things.filter(([x, z]) => { const p = within(SPOT, { x: x / 10, z: z / 10 }); return !(Math.abs(p.x) < 14 && p.z > SEA && p.z < LAND + 8 || Math.abs(p.x) < WIDE + 1 && p.z < 38) })
    data.isle?.land.push(outline(SPOT, [[-WIDE, SEA], [WIDE, SEA], [WIDE, LAND - 8], [-WIDE, LAND - 8]])); const [x, z] = outline(SPOT, [[0, 24]]); data.places.push({ name: GATEWAY, x, z })
}
export const gatewayAt = (x: number, y: number, z: number) => { const p = place(SPOT, x, z); return new THREE.Vector3(p.x, KERB + y, p.z) }

/** Yellow basalt: courses of cut blocks, each a little different, dark streaks where the rain runs down. */
function basalt() {
    const m = painted.clone(); m.roughness = 0.95; m.emissive.set(0xffb060); m.emissiveIntensity = 0
    m.customProgramCacheKey = () => 'basalt'; m.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vWay;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vWay = normal;')
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vAt; varying vec3 vWay;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`).replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 w = abs(vWay); float u = w.x > w.z ? vAt.z : vAt.x; vec2 q = w.y > .7 ? vAt.xz : vec2(u, vAt.y); float row = floor(q.y / .55), c = q.x / 1.15 + mod(row, 2.) * .5;
float far = clamp(1. - length(vViewPosition) / 130., 0., 1.); vec2 j = vec2(min(fract(c), 1. - fract(c)) * 1.15, min(fract(q.y / .55), 1. - fract(q.y / .55)) * .55);
float line = 1. - smoothstep(.012, .035, min(j.x, j.y)); diffuseColor.rgb *= .9 + .2 * h2(vec2(floor(c), row)); diffuseColor.rgb *= 1. - line * .34 * far; diffuseColor.rgb *= .88 + .24 * n2(q * 2.3);
float wet = n2(vec2(u * 1.7, vAt.y * .16)) * smoothstep(3., 19., vAt.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085, .07, .055), clamp(wet * .95 - .12, 0., .62) * step(w.y, .7)); }`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb * (1.25 - clamp(vAt.y / 30., 0., .8));')
    }
    return m
}

/** An arch with a point: from the left foot over the top to the right foot. */
function arch(s: THREE.Path, x: number, w: number, foot: number, spring: number, top: number) { s.lineTo(x - w, foot); s.lineTo(x - w, spring); s.bezierCurveTo(x - w, spring + (top - spring) * 0.62, x - w * 0.42, top - (top - spring) * 0.16, x, top); s.bezierCurveTo(x + w * 0.42, top - (top - spring) * 0.16, x + w, spring + (top - spring) * 0.62, x + w, spring); s.lineTo(x + w, foot) }

export function buildGateway(scene: THREE.Object3D, world: RAPIER.World) {
    const kit = new Kit(scene, world, SPOT, KERB, ['stone', 'plain', 'lamps', 'leaf']), sand = 0xcbb594, pale = 0xdac7a6, dark = 0xb09a7a, deck = 0xc9bda4, put = (geo: THREE.BufferGeometry, color: number, at: V3, turn: V3 = [0, 0, 0]) => kit.list.stone.push({ geo, color, at, turn })
    // the pier, in pieces, with the steps down to the water
    for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++) kit.solid((i - 0.5) * WIDE, -1.6, SEA + (k + 0.5) * (LAND - SEA) / 2, WIDE, 3.2, (LAND - SEA) / 2); kit.box('plain', deck, 0, -1.6, (SEA + 40.5) / 2, WIDE * 2, 3.2, 40.5 - SEA)
    for (let i = 0; i < 6; i++) kit.block('plain', i % 2 ? 0xb8ab90 : 0xc2b59b, 0, -1.7 - i * 0.11, SEA - 0.45 - i * 0.6, STAIR * 2, 3 - i * 0.22, 0.9); kit.veil(0, 1, SEA - 4, STAIR * 2, 5, 0.1)
    for (const s of [-1, 1]) { kit.block('plain', 0xb3a78f, s * (STAIR + 0.3), -0.9, SEA - 1.9, 0.6, 2.9, 3.9); kit.veil(s * STAIR, 1.5, SEA - 2, 0.1, 5, 4) }
    for (let x = -WIDE + 3; x < WIDE; x += 6) for (let z = 15; z < 38; z += 6) kit.box('plain', (x + z) % 4 ? 0xbfae8c : 0xa9977a, x, 0.008, z, 5.7, 0.014, 5.7); for (let z = SEA + 2; z < 40; z += 4) kit.box('plain', 0xd9cdb2, 0, 0.018, z, 7, 0.014, 3.8)
    // a wall with posts all around, open to the promenade and to the steps
    const wall = (x0: number, z0: number, x1: number, z1: number) => { const long = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(long / 3)), flat = z0 === z1, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, [w, d] = flat ? [long, 0.3] : [0.3, long]; kit.box('plain', 0xcdbf9f, mx, 0.15, mz, w, 0.3, d); kit.box('plain', 0xdccfb0, mx, 0.95, mz, flat ? w : 0.42, 0.14, flat ? 0.42 : d); kit.solid(mx, 0.5, mz, w, 1, d); kit.veil(mx, 1.6, mz, w, 3.2, d); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; kit.box('plain', 0xdccfb0, x, 0.55, z, 0.46, 1.1, 0.46); kit.orb('plain', 0xdccfb0, x, 1.2, z, 0.17); if (i < n) for (let k = 1; k < 7; k++) kit.tube('plain', 0xcdbf9f, x + (x1 - x0) / n * k / 7, 0.6, z + (z1 - z0) / n * k / 7, 0.07, 0.6) } }
    const e = 0.25; wall(-WIDE + e, SEA + e, -STAIR - 0.3, SEA + e); wall(STAIR + 0.3, SEA + e, WIDE - e, SEA + e); for (const s of [-1, 1]) wall(s * (WIDE - e), SEA, s * (WIDE - e), 39.6)

    // the building: a low step, walls with openings, and what stands out from them
    const Z = MID; for (let i = 0; i < 2; i++) kit.block('stone', dark, 0, 0.125 + i * 0.25, Z, W * 2 + 4.4 - i * 1.6, 0.25, D * 2 + 4.4 - i * 1.6)
    const DOOR = { x: 12.7, w: 1.75, spring: 4.1, top: 5.7 }, BIG = { w: 4.1, spring: 6.3, top: 11.4 }, lattice = (w: number, base: number, spring: number, top: number, at: (x: number, y: number) => V3, turn: number) => { for (let y = base + 0.3; y < top; y += 0.52) { const k = y > spring ? Math.sqrt(Math.max(0, 1 - ((y - spring) / (top - spring)) ** 2)) : 1; kit.list.stone.push({ geo: new THREE.BoxGeometry(w * 2 * k, 0.13, 0.3), color: pale, at: at(0, y), turn: [0, turn, 0] }) } for (let x = -w + 0.26; x < w; x += 0.52) { const t = spring + (top - spring) * Math.sqrt(Math.max(0, 1 - (x / w) ** 2)); kit.list.stone.push({ geo: new THREE.BoxGeometry(0.13, t - base, 0.3), color: pale, at: at(x, (t + base) / 2), turn: [0, turn, 0] }) } }
    const hole = (x: number) => { const p = new THREE.Path(); p.moveTo(x + 1.9, 6.9); p.lineTo(x - 1.9, 6.9); arch(p, x, 1.9, 6.9, 8.3, 10.3); return p }
    /** A band of stone around an arch, standing out from the wall. */
    const rim = (x: number, w: number, spring: number, top: number, band: number) => { const s = new THREE.Shape(); s.moveTo(x - w - band, 0); arch(s, x, w + band, 0, spring, top + band * 1.15); s.lineTo(x + w, 0); const p = new THREE.Path(); p.moveTo(x - w, 0); arch(p, x, w, 0, spring, top); for (const q of p.getPoints(10).reverse()) s.lineTo(q.x, q.y); return s }
    const face = new THREE.Shape(); face.moveTo(-W, 0); for (const [x, o] of [[-DOOR.x, DOOR], [0, BIG], [DOOR.x, DOOR]] as const) arch(face, x, o.w, 0, o.spring, o.top); for (const [x, y] of [[W, 0], [W, LOW], [C, LOW], [C, HIGH], [-C, HIGH], [-C, LOW], [-W, LOW]]) face.lineTo(x, y); face.holes.push(hole(-DOOR.x), hole(DOOR.x))
    const thick = 2, solid = (s: THREE.Shape, depth: number) => new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 })
    for (const s of [-1, 1]) {
        const z = Z + s * (D - thick / 2); put(solid(face, thick), sand, [0, B, z - thick / 2]); const out = Z + s * D
        for (const [a, b] of [[-W, -DOOR.x - DOOR.w], [-DOOR.x + DOOR.w, -BIG.w], [BIG.w, DOOR.x - DOOR.w], [DOOR.x + DOOR.w, W]]) kit.solid((a + b) / 2, B + LOW / 2, z, b - a, LOW, thick); for (const x of [-DOOR.x, DOOR.x]) kit.solid(x, B + (LOW + 5) / 2, z, DOOR.w * 2, LOW - 5, thick); kit.solid(0, B + (HIGH + 10) / 2, z, C * 2, HIGH - 10, thick)
        const front = (g: THREE.BufferGeometry, c: number, deep: number) => put(g, c, [0, B, s > 0 ? out : out - deep]); front(solid(rim(0, BIG.w, BIG.spring, BIG.top, 0.55), 0.3), pale, 0.3); front(solid(rim(0, BIG.w + 0.75, BIG.spring, BIG.top + 0.7, 0.22), 0.16), dark, 0.16)
        for (const x of [-DOOR.x, DOOR.x]) { front(solid(rim(x, 2.55, 7.6, 11, 0.4), 0.34), pale, 0.34); front(solid(rim(x, DOOR.w, DOOR.spring, DOOR.top, 0.28), 0.2), pale, 0.2); lattice(1.9, 6.9, 8.3, 10.3, (a, y) => [x + a, B + y, z], 0); kit.box('stone', dark, x, B + 6.45, out + s * 0.12, 5, 0.3, 0.5) }
        // the writing above the arch, as on the real one
        kit.box('stone', pale, 0, B + 14.9, out + s * 0.12, 10.6, 2.9, 0.3); kit.box('stone', dark, 0, B + 14.9, out + s * 0.2, 10, 2.4, 0.3)
    }
    { // the two ends, and the cross walls inside
        const DD = 1.8, end = new THREE.Shape(); end.moveTo(-D + thick, 0); arch(end, 0, DD, 0, 4.4, 6.2); end.lineTo(D - thick, 0); end.lineTo(D - thick, LOW); end.lineTo(-D + thick, LOW); end.holes.push(hole(0)); const inner = new THREE.Shape(); inner.moveTo(-D + thick, 0); arch(inner, 0, 3.3, 0, 5.6, 9); inner.lineTo(D - thick, 0); inner.lineTo(D - thick, LOW); inner.lineTo(-D + thick, LOW)
        for (const s of [-1, 1]) {
            put(solid(end, thick), sand, [s * (W - thick / 2) - thick / 2, B, Z], [0, Math.PI / 2, 0]); put(solid(inner, 1.2), pale, [s * 7.6 - 0.6, B, Z], [0, Math.PI / 2, 0]); const x = s * (W - thick / 2), deep = D - thick
            for (const o of [-1, 1]) { kit.solid(x, B + LOW / 2, Z + o * (deep + DD) / 2, thick, LOW, deep - DD); kit.solid(s * 7.6, B + LOW / 2, Z + o * (deep + 3.3) / 2, 1.2, LOW, deep - 3.3) } kit.solid(x, B + (LOW + 5.4) / 2, Z, thick, LOW - 5.4, DD * 2); kit.solid(s * 7.6, B + (LOW + 8) / 2, Z, 1.2, LOW - 8, 6.6)
            const turned = (g: THREE.BufferGeometry, c: number, deepness: number) => put(g, c, [s * W - (s > 0 ? 0 : deepness), B, Z], [0, Math.PI / 2, 0]); turned(solid(rim(0, 2.7, 7.8, 11.1, 0.42), 0.34), pale, 0.34); turned(solid(rim(0, DD, 4.4, 6.2, 0.3), 0.2), pale, 0.2); lattice(1.9, 6.9, 8.3, 10.3, (a, y) => [x, B + y, Z + a], Math.PI / 2); kit.box('stone', dark, s * (W + 0.12), B + 6.5, Z, 0.5, 0.3, 5.2)
        }
    }
    // roofs, and the low dome that hardly shows above the edge
    for (const s of [-1, 1]) kit.block('stone', dark, s * (W + C) / 2, B + LOW - 0.35, Z, W - C, 0.7, D * 2 - thick * 2 + 0.4); kit.block('stone', dark, 0, B + HIGH - 0.5, Z, C * 2, 0.8, D * 2 - thick * 2 + 0.4); for (const s of [-1, 1]) kit.block('stone', sand, s * (C - 0.6), B + (LOW + HIGH) / 2, Z, 1.2, HIGH - LOW, D * 2 - thick * 2); put(new THREE.SphereGeometry(5.6, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.34, 1), dark, [0, B + HIGH - 0.1, Z])
    // ledges on all four sides, with brackets under the wide one
    const ledge = (y: number, h: number, o: number, c: number, w = W, lo = 0) => { for (const s of [-1, 1]) { if (lo) for (const k of [-1, 1]) kit.box('stone', c, k * (w + lo) / 2, B + y, Z + s * (D + o / 2), w - lo, h, o); else kit.box('stone', c, 0, B + y, Z + s * (D + o / 2), w * 2 + o * 2, h, o); kit.box('stone', c, s * (w + o / 2), B + y, Z, o, h, D * 2 + o * 2) } }
    ledge(0.5, 1, 0.45, dark, W, BIG.w + 0.9); ledge(1.1, 0.22, 0.55, pale, W, BIG.w + 0.9); ledge(12.25, 0.24, 1.35, dark); ledge(12.5, 0.26, 1, pale); ledge(13.9, 0.3, 0.45, dark); ledge(17, 0.22, 0.5, pale, C); ledge(HIGH, 0.34, 0.7, dark, C)
    const bracket = (x: number, z: number, t: number) => { for (const [k, y] of [[0.5, 11.95], [0.34, 11.65], [0.2, 11.35]]) kit.list.stone.push({ geo: new THREE.BoxGeometry(0.26, 0.3, k * 2), color: pale, at: [x + Math.sin(t) * k, B + y, z + Math.cos(t) * k], turn: [0, t, 0] }) }; for (let x = -W + 0.5; x < W; x += 1) for (const s of [-1, 1]) bracket(x, Z + s * D, s > 0 ? 0 : Math.PI); for (let z = -D + 0.5; z < D; z += 1) for (const s of [-1, 1]) bracket(s * W, Z + z, s * Math.PI / 2)
    const teeth = (x0: number, x1: number, z: number, y: number) => { for (let x = x0 + 0.45; x < x1; x += 0.9) { kit.box('stone', sand, x, B + y + 0.35, z, 0.62, 0.7, 0.4); kit.list.stone.push({ geo: new THREE.ConeGeometry(0.42, 0.32, 4).rotateY(Math.PI / 4).scale(1, 1, 0.66), color: pale, at: [x, B + y + 0.85, z] }) } }
    for (const s of [-1, 1]) { const z = Z + s * (D - 0.2); for (const k of [-1, 1]) { const [a, b] = k < 0 ? [-W, -C] : [C, W]; kit.box('stone', sand, (a + b) / 2, B + LOW + 0.3, z, b - a, 0.6, 0.4); teeth(a, b, z, LOW + 0.5) } teeth(-C + 1.6, C - 1.6, z, HIGH + 0.15); kit.box('stone', sand, s * (W - 0.2), B + LOW + 0.6, Z, 0.4, 1.2, D * 2); kit.box('stone', sand, s * (C - 0.2), B + HIGH + 0.45, Z, 0.4, 0.9, D * 2 - 2) }
    // four round towers beside the great arch, each with a little pavilion and a ribbed dome
    for (const s of [-1, 1]) for (const o of [-1, 1]) {
        const x = s * 6.5, z = Z + o * (D + 0.35), r = 1.55, ring = (y: number, k: number, h: number, c = pale) => put(new THREE.CylinderGeometry(r + k, r + k, h, 24), c, [x, B + y, z]); put(new THREE.CylinderGeometry(r, r, HIGH, 24), sand, [x, B + HIGH / 2, z]); kit.round(x, B + 13, z, r, 26); put(new THREE.CylinderGeometry(r + 0.15, r + 0.75, 2.2, 24), dark, [x, B + 1.1, z]); kit.round(x, B + 1.1, z, r + 0.55, 2.2)
        for (const [y, k, h] of [[2.3, 0.28, 0.3], [5.4, 0.1, 0.18], [8.6, 0.1, 0.18], [11.2, 0.22, 0.24], [12.35, 0.75, 0.5], [13.9, 0.3, 0.3], [16.2, 0.14, 0.2], [HIGH, 0.6, 0.45], [HIGH + 0.4, 0.3, 0.4]]) ring(y, k, h, h > 0.28 ? dark : pale)
        const y = HIGH + 0.6; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; put(new THREE.CylinderGeometry(0.19, 0.23, 2.5, 8), pale, [x + Math.cos(a) * 1.12, B + y + 1.25, z + Math.sin(a) * 1.12]); put(new THREE.BoxGeometry(0.95, 0.5, 0.2).translate(0, 0, 1.12).rotateY(i * Math.PI / 4), sand, [x, B + y + 2.3, z]); put(new THREE.BoxGeometry(0.95, 0.55, 0.16).translate(0, 0, 1.12).rotateY(i * Math.PI / 4), sand, [x, B + y + 0.28, z]) } put(new THREE.CylinderGeometry(0.62, 0.62, 2.5, 12), dark, [x, B + y + 1.25, z])
        ring(y + 2.62, 0.3, 0.22, dark); ring(y + 2.84, -0.05, 0.3); const dome = new THREE.LatheGeometry([[1.32, 0], [1.44, 0.35], [1.38, 0.8], [1.12, 1.3], [0.74, 1.75], [0.38, 2.1], [0.16, 2.35], [0, 2.5]].map(([a, b]) => new THREE.Vector2(a, b)), 24); put(dome, sand, [x, B + y + 2.95, z]); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; for (const [q, h, l, t] of [[1.42, 0.5, 1, 0.02], [1.22, 1.25, 0.75, 0.55], [0.78, 1.82, 0.7, 0.8]]) put(new THREE.BoxGeometry(0.13, l, 0.13).rotateX(-t).translate(0, h, q).rotateY(a), pale, [x, B + y + 2.95, z]) }
        put(new THREE.SphereGeometry(0.2, 10, 8), pale, [x, B + y + 5.5, z]); put(new THREE.ConeGeometry(0.11, 0.9, 8), dark, [x, B + y + 6.05, z])
    }
    kit.tube('plain', 0xd8d8d4, 0, B + HIGH + 5, Z, 0.07, 9); // the pole on the roof
    { const cloth = new THREE.PlaneGeometry(2.7, 1.8, 10, 3).translate(1.35, 0, 0), flat = (cloth.getAttribute('position').array as Float32Array).slice(), flag = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8, map: paint(384, 256, (c) => { for (const [i, k] of ['#ff9933', '#ffffff', '#138808'].entries()) { c.fillStyle = k; c.fillRect(0, i * 256 / 3, 384, 86) } c.strokeStyle = '#000080'; c.lineWidth = 4; c.beginPath(); c.arc(192, 128, 36, 0, 7); c.stroke(); c.lineWidth = 1.6; for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; c.beginPath(); c.moveTo(192, 128); c.lineTo(192 + Math.cos(a) * 36, 128 + Math.sin(a) * 36); c.stroke() } }) })); flag.position.set(0.06, B + HIGH + 8.4, Z); kit.root.add(flag)
        flag.onBeforeRender = () => { const p = cloth.getAttribute('position') as THREE.BufferAttribute, t = performance.now() / 1000; for (let i = 0; i < p.count; i++) { const x = flat[i * 3]; p.setZ(i, Math.sin(x * 2.4 - t * 5) * 0.1 * x); p.setY(i, flat[i * 3 + 1] - x * x * 0.012) } p.needsUpdate = true } }

    // the garden on the city side: lawns behind clipped hedges, round bushes, white lamps
    for (const s of [-1, 1]) {
        const x = s * 13.5, z = 14, w = 15, d = 7; kit.box('leaf', 0x7fa845, x, 0.05, z, w, 0.1, d); for (const k of [-1, 1]) { kit.box('leaf', 0x3f6b2c, x, 0.32, z + k * d / 2, w + 0.5, 0.64, 0.55); kit.box('leaf', 0x3f6b2c, x + k * w / 2, 0.32, z, 0.55, 0.64, d); for (const o of [-1, 1]) kit.list.leaf.push({ geo: new THREE.SphereGeometry(0.85, 14, 10), color: 0x86a83a, at: [x + k * w / 2, 0.72, z + o * d / 2], scale: [1, 0.95, 1] }) } kit.solid(x, 0.4, z, w + 0.6, 0.8, d + 0.6)
        for (let i = 0; i < 22; i++) kit.orb('leaf', [0xe2483a, 0xf2b81f, 0xf27ab0][i % 3], x - 6.6 + (i % 11) * 1.32, 0.2, z + (i < 11 ? -2.6 : 2.6), 0.14)
        for (const [a, b] of [[22, 9], [22, -18], [9, 22], [24, 27], [9, 34], [30, -4]]) { const lx = s * a; kit.tube('plain', 0xf2f2ee, lx, 2.9, b, 0.08, 5.8); kit.tube('plain', 0xf2f2ee, lx, 0.35, b, 0.24, 0.7); kit.box('plain', 0x2a2d31, lx, 5.9, b, 1.1, 0.1, 0.16); for (const o of [-0.45, 0.45]) { kit.box('plain', 0x2a2d31, lx + o, 6.2, b, 0.34, 0.1, 0.34); kit.orb('lamps', 0xffffff, lx + o, 6.02, b, 0.19) } kit.round(lx, 2.9, b, 0.14, 5.8, true) }
        for (const b of [2, -10]) { const bx = s * 27; kit.block('plain', 0xb79a6c, bx, 0.44, b, 0.6, 0.14, 2.4); for (const o of [-0.9, 0.9]) kit.box('plain', 0x8f7a55, bx, 0.2, b + o, 0.5, 0.4, 0.22) }
    }
    { const x = 5.6, z = 22.5; kit.block('plain', 0xefe6d0, x, 0.75, z, 2.6, 1.5, 0.35); kit.box('plain', 0xb0443a, x, 1.56, z, 2.8, 0.14, 0.5) } // the board with the story

    const words = paint(1024, 512, (c) => { c.fillStyle = '#b08d58'; c.fillRect(0, 0, 1024, 256); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#3a2b18'; c.font = '600 41px Georgia, serif'; for (const [i, t] of ['ERECTED TO COMMEMORATE THE LANDING IN INDIA OF', 'THEIR IMPERIAL MAJESTIES KING GEORGE V AND', 'QUEEN MARY ON THE SECOND OF DECEMBER MCMXI'].entries()) c.fillText(t, 512, 64 + i * 64, 980)
        c.fillStyle = '#f7f0dd'; c.fillRect(0, 256, 1024, 256); c.save(); c.scale(2, 1); c.fillStyle = '#9a2f24'; c.font = '800 78px "Barlow Condensed", system-ui'; c.fillText('GATEWAY OF INDIA', 256, 308, 480); c.fillStyle = '#3a2f22'; c.font = '600 36px "Barlow Condensed", system-ui'; for (const [i, t] of ['Built 1913 to 1924 · Architect: George Wittet', 'Yellow basalt, 26 metres high', 'Please do not chase the pigeons'].entries()) c.fillText(t, 256, 374 + i * 46, 470); c.restore() })
    const sign = new THREE.MeshStandardMaterial({ map: words, color: words ? 0xffffff : 0xb08d58, roughness: 0.8 }), lamps = new THREE.MeshStandardMaterial({ color: 0xfff6dd, emissive: 0xffe0a0, emissiveIntensity: 0.1 }), stone = basalt()
    for (const s of [-1, 1]) kit.root.add(new THREE.Mesh(poster(0, B + 14.9, Z + s * (D + 0.37), 9.6, 2.1, [0, 0, 1, 0.5], s < 0), sign)); kit.root.add(new THREE.Mesh(poster(5.6, 0.8, 22.69, 2.4, 1.2, [0, 0.5, 1, 1]), sign))
    kit.mesh('stone', stone); kit.mesh('plain', painted); kit.mesh('lamps', lamps, false); kit.mesh('leaf', painted)

    // pigeons
    const N = 46, body: Piece[] = [], b = (geo: THREE.BufferGeometry, color: number, at: V3, turn: V3 = [0, 0, 0]) => body.push({ geo, color, at, turn }); b(new THREE.SphereGeometry(0.1, 8, 6).scale(0.8, 0.8, 1.5), 0x8b909c, [0, 0.13, 0]); b(new THREE.SphereGeometry(0.055, 7, 5), 0x4d5a63, [0, 0.25, 0.13]); b(new THREE.ConeGeometry(0.016, 0.05, 5).rotateX(Math.PI / 2), 0x3a3330, [0, 0.245, 0.2]); b(new THREE.BoxGeometry(0.09, 0.015, 0.14), 0x4a4e58, [0, 0.13, -0.19]); b(new THREE.BoxGeometry(0.05, 0.08, 0.02), 0xc0563f, [0, 0.03, 0.02])
    const birds = new THREE.InstancedMesh(join(body), painted, N), wings = new THREE.InstancedMesh(join([{ geo: new THREE.BoxGeometry(0.26, 0.012, 0.15).translate(0.13, 0, 0), color: 0x9da2ad }, { geo: new THREE.BoxGeometry(0.1, 0.014, 0.1).translate(0.28, 0, -0.02), color: 0x4a4e58 }]), painted, N * 2); birds.frustumCulled = wings.frustumCulled = false; birds.castShadow = true; kit.root.add(birds, wings)
    const perch = () => { const s = Math.random() < 0.5 ? -1 : 1; return Math.random() < 0.72 ? new THREE.Vector3(s * (1 + Math.random() * 20), 0, 20 + Math.random() * 15) : new THREE.Vector3(s * (20 + Math.random() * 12), 0, -22 + Math.random() * 30) }, flock = Array.from({ length: N }, () => { const at = perch(); return { at, from: at.clone(), to: at.clone(), t: 1, long: 1, high: 0, yaw: Math.random() * 7, beat: Math.random() * 9, wait: Math.random() * 5 } }), m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1), near = new THREE.Vector3()
    return {
        middle: kit.at(0, 0, 0), at: (x: number, y: number, z: number) => kit.at(x, y, z), inside: (p: { x: number; z: number }) => { const q = within(SPOT, p); return Math.abs(q.x) < WIDE && q.z > SEA - 5 && q.z < 40 }, walks: [[[0, 48], [0, 12], [0, 8], [0, -16], [0, -24]], [[4, 46], [20, 30], [31, 20], [31, -20], [12, -23]], [[-4, 46], [-20, 30], [-31, 20], [-31, -20], [-12, -23]], [[-24, 33], [24, 33]]].map((w) => w.map(([x, z]) => kit.at(x, 0.05, z))),
        /** How many of the pigeons are in the air. */ get flying() { return flock.filter((f) => f.t < 1).length },
        /** They walk about, and fly up when somebody comes close. Returns whether some just did. */
        step(dt: number, who: THREE.Vector3) {
            const p = within(SPOT, who); near.set(p.x, who.y - KERB, p.z); let up = false
            for (const f of flock) {
                if (f.t < 1) { f.t = Math.min(1, f.t + dt / f.long); f.at.lerpVectors(f.from, f.to, f.t); f.at.y = Math.sin(f.t * Math.PI) * f.high; f.yaw = Math.atan2(f.to.x - f.from.x, f.to.z - f.from.z); f.beat += dt * 42; continue }
                if (near.y < 3 && f.at.distanceTo(near) < 3.6) { do f.to.copy(perch()); while (f.to.distanceTo(near) < 9); f.from.copy(f.at); f.t = 0; f.high = 5 + Math.random() * 6; f.long = Math.max(2.5, f.from.distanceTo(f.to) / 8); up = true; continue }
                if ((f.wait -= dt) < 0) { f.wait = 0.6 + Math.random() * 4; f.yaw += (Math.random() - 0.5) * 2.4 } if (f.wait < 0.7) { const x = f.at.x + Math.sin(f.yaw) * dt * 0.5, z = f.at.z + Math.cos(f.yaw) * dt * 0.5; if (Math.abs(x) < 32 && (z > 19 && z < 37 || z < 9 && z > -25 && Math.abs(x) > 20)) { f.at.x = x; f.at.z = z } else f.yaw += 2 }
            }
            return up
        },
        draw() { flock.forEach((f, i) => { const fly = f.t < 1; q.setFromAxisAngle(UP, f.yaw); birds.setMatrixAt(i, m.compose(f.at, q, one)); for (const s of [0, 1]) { const a = fly ? Math.sin(f.beat) * 0.9 : -1.35; q2.copy(q); if (s) q2.multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI)); q2.multiply(new THREE.Quaternion().setFromAxisAngle(FWD, a)); wings.setMatrixAt(i * 2 + s, m.compose(near.copy(f.at).setY(f.at.y + 0.17), q2, one)) } }); birds.instanceMatrix.needsUpdate = wings.instanceMatrix.needsUpdate = true },
        night(k: number) { lamps.emissiveIntensity = 0.1 + k * 3; stone.emissiveIntensity = k * 1.1 },
    }
}
export type Gateway = ReturnType<typeof buildGateway>
