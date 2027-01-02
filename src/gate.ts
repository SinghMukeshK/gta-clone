import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { RAPIER } from './physics.ts'
import type { CityData } from './city.ts'
import { painted } from './mesh.ts'
import { paint } from './props.ts'
import { Kit, place, poster, within, type Spot } from './kit.ts'

/** The gate of the city, far from the villa: where Marine Drive begins, at the southern end of the bay. +z looks south, to whoever arrives, with the sea on the left. */
export const GATE = 'Mumbai Gate', SPOT: Spot = { x: -671.51, z: 442.25, yaw: -0.477 }
const KERB = 0.14, HALF = 12.63, POST = HALF + 4.55, WIDE = 3.2, HIGH = 13.2, LOW = 9.9 // from the middle to the kerb, to the middle of a pillar; a pillar; under the beam
const kerbAt = (s: number, z: number) => s * HALF + (s > 0 ? z * 0.035 : 0) // the two sides of the road are not quite parallel

/** Nothing stands where the pillars go, and no palm on the divider hides the sign; the gate is on the map. Doing it twice changes nothing. */
export function clearGate(data: CityData) {
    if (data.places.some((p) => p.name === GATE)) return
    for (const t of data.tiles) t.things = t.things.filter(([x, z]) => { const p = within(SPOT, { x: x / 10, z: z / 10 }); return !(Math.abs(p.x) < 20 && Math.abs(p.z) < 4 || Math.abs(p.x) < 7 && p.z > -42 && p.z < 52) })
    const road = place(SPOT, -HALF + 4.95, 0); data.places.push({ name: GATE, x: Math.round(road.x * 10), z: Math.round(road.z * 10) })
}

// Where each picture is on the sheet: left, top, right, bottom
const S = 1024, part = (x: number, y: number, w: number, h: number) => [x / S, y / S, (x + w) / S, (y + h) / S]
const SIGN = part(0, 0, 1024, 272), BYE = part(0, 272, 1024, 272), BOARD = part(0, 544, 640, 272), PANEL = part(0, 816, 512, 104), PLATE = part(640, 544, 192, 208), CREST = part(832, 544, 192, 208), FLOWER = part(640, 752, 192, 208)
function sheet() {
    return paint(S, S, (c) => {
        const gold = '#d9ae4a', cream = '#fbf4e0'; c.fillStyle = '#16191f'; c.fillRect(0, 0, S, S); c.textAlign = 'center'; c.textBaseline = 'middle'
        const frame = (x: number, y: number, w: number, h: number, k: number) => { c.strokeStyle = gold; c.lineWidth = k; c.strokeRect(x + k, y + k, w - k * 2, h - k * 2); c.lineWidth = k / 4; c.strokeRect(x + k * 2.2, y + k * 2.2, w - k * 4.4, h - k * 4.4); c.fillStyle = gold; for (const [a, b] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { c.beginPath(); c.arc(a + Math.sign(x + w / 2 - a) * k * 2.6, b + Math.sign(y + h / 2 - b) * k * 2.6, k * 1.3, 0, 7); c.fill() } }
        const text = (t: string, x: number, y: number, size: number, wide: number, colour = cream) => { c.fillStyle = colour; c.font = `800 ${size}px "Barlow Condensed", system-ui`; c.fillText(t, x, y, wide) }
        frame(0, 0, 1024, 272, 12); text('WELCOME TO MUMBAI', 512, 96, 124, 900); text('CITY OF DREAMS', 512, 176, 56, 700, '#f0cd78'); text('AAMCHI MUMBAI', 512, 224, 36, 600)
        frame(0, 272, 1024, 272, 12); text('PHIR MILENGE!', 512, 368, 124, 900); text('THANK YOU FOR VISITING MUMBAI', 512, 448, 54, 800, '#f0cd78'); text('DRIVE SAFELY', 512, 496, 36, 600)
        frame(0, 544, 640, 272, 10); text('WELCOME TO', 320, 626, 70, 520); text('MUMBAI', 320, 720, 124, 540)
        frame(0, 816, 512, 104, 6); text('MUMBAI CITY', 256, 870, 66, 440)
        frame(640, 544, 192, 208, 6); text('MUMBAI', 736, 626, 52, 150); text('CITY', 736, 678, 52, 150)
        // a crest of its own: an arch, a ship on the waves, a train, a star
        c.fillStyle = '#e8dcc0'; c.fillRect(832, 544, 192, 208); c.save(); c.translate(928, 640); const shield = () => { c.beginPath(); c.moveTo(-62, -70); c.lineTo(62, -70); c.lineTo(62, 10); c.quadraticCurveTo(58, 62, 0, 88); c.quadraticCurveTo(-58, 62, -62, 10); c.closePath() }; shield(); c.fillStyle = gold; c.fill(); c.scale(0.91, 0.92); shield(); c.save(); c.clip()
        for (const [x, y, k] of [[-62, -72, '#b3261e'], [0, -72, '#1f4f9a'], [-62, 4, '#1f4f9a'], [0, 4, '#b3261e']] as const) { c.fillStyle = k; c.fillRect(x, y, 62, 90) } c.fillStyle = gold; c.fillRect(-3, -72, 6, 170); c.fillRect(-62, 1, 124, 6); c.fillStyle = cream
        c.beginPath(); c.moveTo(-52, -8); c.lineTo(-52, -52); c.lineTo(-12, -52); c.lineTo(-12, -8); c.lineTo(-22, -8); c.lineTo(-22, -26); c.arc(-32, -26, 10, 0, Math.PI, true); c.lineTo(-42, -8); c.fill(); c.beginPath(); c.moveTo(12, -18); c.lineTo(50, -18); c.lineTo(42, -6); c.lineTo(20, -6); c.fill(); c.beginPath(); c.moveTo(32, -22); c.lineTo(32, -58); c.lineTo(48, -24); c.fill(); c.fillRect(-46, 20, 34, 26); c.fillRect(-42, 50, 8, 8); c.fillRect(-24, 50, 8, 8)
        c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 7 : 17; c.lineTo(26 + Math.cos(a) * r, 36 + Math.sin(a) * r) } c.fill(); c.restore(); c.restore()
        frame(640, 752, 192, 208, 6); c.save(); c.translate(736, 856); c.fillStyle = gold; for (let k = 0; k < 3; k++) for (let i = 0; i < 12; i++) { c.save(); c.rotate(i * Math.PI / 6 + k * 0.26); c.beginPath(); c.ellipse(0, -50 + k * 15, 9 - k, 18 - k * 2, 0, 0, 7); c.globalAlpha = 1 - k * 0.2; c.fill(); c.restore() } c.restore()
    })
}

export function buildGate(scene: THREE.Object3D, world: RAPIER.World) {
    const kit = new Kit(scene, world, SPOT, KERB, ['stone', 'gold', 'lamps']), stone = 0xf1ece0, shade = 0xdcd4c2, dark = 0x16191f, pictures: THREE.BufferGeometry[] = [], show = (...a: Parameters<typeof poster>) => { pictures.push(poster(...a)) }
    const star = (x: number, y: number, z: number, r: number, back = 1) => { const s = new THREE.Shape(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 + Math.PI / 2, k = i % 2 ? r * 0.36 : i % 4 ? r * 0.68 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k) } kit.list.gold.push({ geo: new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }), color: 0, at: [x, y, z - (back < 0 ? 0.06 : 0)] }) }
    for (const s of [-1, 1]) {
        const x = s * POST, band = (y: number, h: number, o: number) => kit.box('gold', 0, x, y, 0, WIDE + o * 2, h, WIDE + o * 2)
        kit.block('stone', stone, x, HIGH / 2, 0, WIDE, HIGH, WIDE); kit.block('stone', shade, x, 0.75, 0, WIDE + 0.5, 1.5, WIDE + 0.5); kit.box('stone', stone, x, HIGH + 0.35, 0, WIDE + 0.7, 0.9, WIDE + 0.7); kit.box('stone', shade, x, HIGH + 1.05, 0, WIDE - 0.2, 0.6, WIDE - 0.2)
        for (const [y, h, o] of [[1.55, 0.2, 0.32], [4.3, 0.16, 0.1], [7.2, 0.16, 0.1], [9.9, 0.18, 0.12], [HIGH - 0.15, 0.2, 0.2], [HIGH + 0.85, 0.16, 0.42], [0.1, 0.2, 0.3]]) band(y, h, o)
        kit.list.gold.push({ geo: new THREE.SphereGeometry(1.35, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), color: 0, at: [x, HIGH + 1.35, 0], scale: [1, 0.85, 1] }, { geo: new THREE.ConeGeometry(0.1, 1.5, 8), color: 0, at: [x, HIGH + 3.1, 0] }); kit.orb('gold', 0, x, HIGH + 2.5, 0, 0.17)
        for (const side of [1, -1]) {
            const z = side * (WIDE / 2 + 0.06), back = side < 0; for (const [y, w, h, p] of [[2.95, 2, 2.17, FLOWER], [5.75, 2.1, 2.27, PLATE], [8.55, 2, 2.17, CREST]] as const) { kit.box('gold', 0, x, y, side * (WIDE / 2 + 0.02), w + 0.24, h + 0.24, 0.06); show(x, y, z + side * 0.01, w, h, p, back) }
            kit.box('gold', 0, x, 11.5, side * (WIDE / 2 + 0.01), 2.1, 2.1, 0.05); kit.box('stone', stone, x, 11.5, side * (WIDE / 2 + 0.03), 1.9, 1.9, 0.05); star(x, 11.5, z + side * 0.01, 0.8, side)
        }
        // a banner on the outer side of each pillar
        kit.tube('gold', 0, x + s * 2.9, 5.75, 0, 0.05, 11.5); kit.box('gold', 0, x + s * 2.2, 10.9, 0, 1.5, 0.07, 0.07); for (const [i, c] of [0xe8872e, 0xf7f4ea, 0x2c7a3f].entries()) kit.box('stone', c, x + s * 2.25, 10.55 - i * 0.5, 0, 1.15, 0.5, 0.04)
    }
    // the beam, and the large sign on it
    const inner = (POST - WIDE / 2) * 2, mid = (LOW + HIGH) / 2; kit.block('stone', stone, 0, mid + 0.2, 0, inner, HIGH - LOW - 0.4, 2.3); for (const [y, h, d] of [[LOW + 0.45, 0.22, 2.5], [HIGH - 0.1, 0.22, 2.55], [HIGH + 0.25, 0.3, 2.8]]) kit.box('gold', 0, 0, y, 0, inner, h, d); kit.box('stone', shade, 0, HIGH + 0.08, 0, inner, 0.2, 2.6)
    for (let i = 0; i < 56; i++) for (const s of [-1, 1]) kit.box('stone', shade, -inner / 2 + 0.3 + i * (inner - 0.6) / 55, HIGH - 0.4, s * 1.2, 0.24, 0.26, 0.12)
    for (const s of [-1, 1]) { kit.box('gold', 0, 0, mid + 0.1, s * 1.28, 15.2, 4.05, 0.18); show(0, mid + 0.1, s * 1.39, 14.9, 3.96, s > 0 ? SIGN : BYE, s < 0); for (const a of [-1, 1]) for (const o of [9.2, 11, 12.8]) star(a * o, mid + 0.1, s * 1.16, o === 11 ? 0.62 : 0.42, s) } kit.solid(0, mid + 0.1, 0, 15.2, 4.05, 2.8)
    // the flag on top: three colours and the wheel, moving in the wind
    const mast = HIGH + 0.4, cloth = new THREE.PlaneGeometry(3.9, 2.6, 14, 4).translate(1.95, 0, 0), flat = (cloth.getAttribute('position').array as Float32Array).slice(); kit.tube('gold', 0, 0, mast + 3.3, 0, 0.07, 6.6); kit.orb('gold', 0, 0, mast + 6.7, 0, 0.14)
    const flag = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8, map: paint(384, 256, (c) => { for (const [i, k] of ['#ff9933', '#ffffff', '#138808'].entries()) { c.fillStyle = k; c.fillRect(0, i * 256 / 3, 384, 86) } c.strokeStyle = '#000080'; c.lineWidth = 4; c.beginPath(); c.arc(192, 128, 36, 0, 7); c.stroke(); c.lineWidth = 1.6; for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; c.beginPath(); c.moveTo(192, 128); c.lineTo(192 + Math.cos(a) * 36, 128 + Math.sin(a) * 36); c.stroke() } }) })); flag.position.set(0.06, mast + 5.2, 0); flag.castShadow = true; kit.root.add(flag)
    flag.onBeforeRender = () => { const p = cloth.getAttribute('position') as THREE.BufferAttribute, t = performance.now() / 1000; for (let i = 0; i < p.count; i++) { const x = flat[i * 3]; p.setZ(i, Math.sin(x * 2.1 - t * 5) * 0.11 * x); p.setY(i, flat[i * 3 + 1] - x * x * 0.012 + Math.sin(x * 1.4 - t * 4) * 0.02 * x) } p.needsUpdate = true }

    // railings along both pavements, with the name of the city, and two large boards on the promenade
    const rail = (s: number, z0: number, z1: number) => {
        const n = Math.round((z1 - z0) / 3.1), step = (z1 - z0) / n; for (let i = 0; i <= n; i++) { const z = z0 + i * step, x = kerbAt(s, z) + s * 0.55; kit.box('stone', stone, x, 0.55, z, 0.46, 1.1, 0.46); kit.box('gold', 0, x, 1.15, z, 0.56, 0.12, 0.56) }
        for (let i = 0; i < n; i++) { const a = z0 + i * step, z = a + step / 2, x = kerbAt(s, z) + s * 0.55, l = step - 0.5; kit.box('gold', 0, x, 0.98, z, 0.12, 0.1, l); kit.box('stone', stone, x, 0.14, z, 0.34, 0.28, l); if (i % 2) for (let k = 0; k < 9; k++) kit.box('gold', 0, x, 0.6, z - l / 2 + (k + 0.5) * l / 9, 0.05, 0.7, 0.05); else { kit.box('stone', dark, x, 0.62, z, 0.14, 0.66, l); for (const o of [-1, 1]) show(x + o * 0.085, 0.62, z, l - 0.1, 0.56, PANEL, false, o * Math.PI / 2) } }
        const zm = (z0 + z1) / 2; kit.solid(kerbAt(s, zm) + s * 0.55, 0.55, zm, 0.34, 1.1, z1 - z0, s > 0 ? 0.035 : 0)
    }
    rail(-1, 2.6, 21.2); rail(1, 2.6, 15); rail(-1, -15, -2.6); rail(1, -7.4, -2.6)
    for (const z of [-7, 25]) { const x = -24.5; for (const s of [-2.6, 2.6]) { kit.tube('stone', 0x3a3d42, x + s, 2.2, z, 0.16, 4.4); kit.round(x + s, 2.2, z, 0.2, 4.4) } kit.box('stone', dark, x, 5.9, z, 8.3, 3.6, 0.24); kit.solid(x, 5.9, z, 8.3, 3.6, 0.3); for (const s of [1, -1]) show(x, 5.9, z + s * 0.14, 8.1, 3.44, BOARD, s < 0) }
    for (const s of [-1, 1]) for (const z of [3, -3]) kit.box('lamps', 0xffffff, s * (POST - 2.3), 0.12, z, 0.5, 0.2, 0.3)

    const words = sheet(), signs = new THREE.MeshStandardMaterial({ map: words, color: words ? 0xffffff : 0x16191f, roughness: 0.55, emissive: words ? 0xffffff : 0, emissiveMap: words, emissiveIntensity: 0 }), lamps = new THREE.MeshStandardMaterial({ color: 0xfff6dd, emissive: 0xffe0a0, emissiveIntensity: 0.1 })
    const walls = painted.clone(); walls.emissive.set(0xffc98a); kit.mesh('stone', walls); kit.mesh('gold', new THREE.MeshStandardMaterial({ color: 0xd4a72f, roughness: 0.34, metalness: 0.4 })); kit.mesh('lamps', lamps, false); const all = new THREE.Mesh(mergeGeometries(pictures), signs); kit.root.add(all); walls.emissiveIntensity = 0
    return {
        night(k: number) { signs.emissiveIntensity = k * 0.75; lamps.emissiveIntensity = 0.1 + k * 3; walls.emissiveIntensity = k * 0.16 },
        /** Which side of the gate this is, for somebody under it or close to it on the road: 1 outside, -1 in the city, 0 elsewhere. */
        side(p: THREE.Vector3) { const q = within(SPOT, p); return Math.abs(q.x) < POST && Math.abs(q.z) < 9 && p.y < LOW ? q.z > 0 ? 1 : -1 : 0 },
    }
}
