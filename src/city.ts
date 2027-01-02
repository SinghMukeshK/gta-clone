import * as THREE from 'three'
import { RAPIER, GROUP, Track, clamp } from './physics.ts'
import { makeLoose, moveCart, paint, pick, rnd, speckle, std, type Prop } from './props.ts'
import type { Kind, Vehicle } from './vehicle.ts'
import { buildNet } from './traffic.ts'
import { Ways } from './ways.ts'
import type { Place, Route } from './game.ts'
import { Batch, WHITE, type Shape } from './mesh.ts'
import { Rail } from './rail.ts'
import { buildCentral } from './central.ts'
import { buildVilla, clearPlot, villaAt } from './villa.ts'
import { buildShowroom, clearShowroom } from './showroom.ts'
import { buildGate, clearGate } from './gate.ts'
import { AIRPORT, buildAirport, clearAirport, cutShore, onIsle } from './airport.ts'
import { PARK, buildPark, clearPark } from './park.ts'
import { GATEWAY, buildGateway, clearGateway, cutPier, onPier } from './gateway.ts'
import { STADIUM, buildStadium, clearStadium } from './stadium.ts'
import { ZOO, buildZoo, caged, clearZoo } from './zoo.ts'
import { CLUB, buildJetty, clearJetty, cutJetty } from './jetty.ts'
import { buildExpress } from './express.ts'
import { ahead, boards, build, corners, placeSigns, type Sign } from './signs.ts'

/** public/city.json, made by tools/build-city.ts. Numbers are tenths of a metre; a shape is its outline, then its holes. */
type Ring = number[]
export type Home = { p: Ring; f: number; s: number; c: string; /** a public building: no shops */ g?: 1; /** built on its own: only its outline is here */ own?: 1 }
export type Tile = { x: number; z: number; road: Shape[]; paved: Shape[]; green: Shape[]; dirt: Shape[]; ballast: Shape[]; homes: Home[]; things: number[][] }
export type Road = { p: Ring; w: number; n: string; k: string; two: number; j: number[] }
export type CityData = { /** the airport in the bay, for the map */ isle?: { land: Ring[]; runway: Ring }; /** the amusement park, for the map */ park?: Ring; /** the cricket stadium, for the map */ stadium?: { stands: Ring; field: Ring }; /** the zoo, for the map */ zoo?: { land: Ring; cells: Ring[] }; /** the grounds of the villa, for the map */ villa?: { lawn: Ring; paths: Ring[]; pool: Ring }; credit: string; tile: number; frame: number[]; /** the parts that were mapped */ boxes: number[][]; shore: Ring; /** 1: sand instead of a wall, for each piece of the shore */ beach: number[]; /** the two tracks of the local trains */ lines: Ring[]; platforms: { p: Ring; n: string }[]; /** x, z, direction of the road, its width, which track, both ways */ crossings: number[][]; /** the front of Mumbai Central */ central: number[]; rails: Ring[]; signals: number[][]; places: { name: string; x: number; z: number }[]; roads: Road[]; tiles: Tile[] }

const KERB = 0.14, FLOOR = 3.3, NEAR = 190, V2 = THREE.Vector2
const UP = new THREE.Vector3(0, 1, 0)
const around = (r: Ring) => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return Math.sign(a) || 1 }


/** Four bays by four floors of wall, for each kind of building; the building's own colour is laid over it. */
function facades() {
    const wall = (draw: (c: CanvasRenderingContext2D, x: number, y: number) => void) => paint(1024, 1024, (c) => { speckle(c, '#f1ede4', 9000, 0.09); for (let f = 0; f < 4; f++) for (let i = 0; i < 4; i++) draw(c, i * 256, f * 256); for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(50,38,26,${rnd() * 0.09})`; c.fillRect(rnd() * 1024, rnd() * 900, 6 + rnd() * 26, 60 + rnd() * 200) } }, [1, 1])
    const glass = () => pick(['#2b3942', '#35444b', '#222e36', '#4a5a5e', '#d9b878'])
    const bars = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, n: number, col: string) => { c.fillStyle = col; for (let i = 1; i < n; i++) c.fillRect(x + i * w / n - 1.5, y, 3, h) }
    return [
        wall((c, x, y) => { // old stone, arched windows
            c.fillStyle = 'rgba(70,50,30,.10)'; for (let k = 0; k < 8; k++) c.fillRect(x, y + k * 32, 256, 2)
            c.fillStyle = '#fff8e8'; c.fillRect(x, y + 236, 256, 14); c.fillStyle = 'rgba(40,28,16,.28)'; c.fillRect(x, y + 250, 256, 6)
            const arch = (g: number) => { c.beginPath(); c.moveTo(x + 78 - g, y + 206 + g / 2); c.lineTo(x + 78 - g, y + 92); c.arc(x + 128, y + 92, 50 + g, Math.PI, 0); c.lineTo(x + 178 + g, y + 206 + g / 2); c.fill() }
            c.fillStyle = '#fbf3e0'; arch(13); c.fillStyle = glass(); arch(0); c.fillStyle = '#6d4a2c'; c.fillRect(x + 125, y + 44, 6, 162); c.fillRect(x + 78, y + 100, 100, 6)
        }),
        wall((c, x, y) => { // art deco: long bands and curved ledges
            c.fillStyle = 'rgba(190,120,60,.35)'; c.fillRect(x, y + 214, 256, 8); c.fillRect(x, y + 228, 256, 4); c.fillStyle = '#fffaf0'; c.fillRect(x, y + 34, 256, 16); c.fillStyle = 'rgba(40,30,20,.3)'; c.fillRect(x, y + 50, 256, 9)
            c.fillStyle = glass(); c.fillRect(x + 18, y + 72, 220, 116); c.fillStyle = '#fbf6ea'; for (const k of [70, 126, 182]) c.fillRect(x + k, y + 72, 7, 116); c.fillRect(x + 18, y + 102, 220, 5)
        }),
        wall((c, x, y) => { // chawl: open galleries with wooden rails
            c.fillStyle = 'rgba(30,20,12,.62)'; c.fillRect(x, y + 38, 256, 190); c.fillStyle = '#5b4632'; c.fillRect(x + 34, y + 72, 66, 156); c.fillStyle = glass(); c.fillRect(x + 142, y + 84, 74, 74)
            c.fillStyle = '#e9dcc0'; c.fillRect(x, y + 30, 14, 200); c.fillRect(x, y + 226, 256, 20); c.fillStyle = '#7d5a39'; c.fillRect(x, y + 154, 256, 10); bars(c, x, y + 160, 256, 68, 13, '#8a6642')
            if (rnd() < 0.5) { c.fillStyle = pick(['#c0503c', '#3f7f9c', '#e4c25a', '#f3efe6', '#6b8f55']); c.fillRect(x + 104 + rnd() * 60, y + 160, 44, 52) }
        }),
        wall((c, x, y) => { // offices: glass between concrete
            c.fillStyle = pick(['#41586a', '#385062', '#4b6474', '#2f4557', '#d9b878']); c.fillRect(x + 8, y + 40, 240, 190); c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.moveTo(x + 8, y + 230); c.lineTo(x + 120, y + 40); c.lineTo(x + 190, y + 40); c.lineTo(x + 70, y + 230); c.fill()
            c.fillStyle = '#cfd4d4'; c.fillRect(x + 124, y + 40, 8, 190); c.fillRect(x + 8, y + 176, 240, 6)
        }),
        wall((c, x, y) => { // flats: grilles, ledges, coolers
            c.fillStyle = 'rgba(50,38,28,.25)'; c.fillRect(x, y + 246, 256, 8); c.fillStyle = '#fbf6ea'; c.fillRect(x + 58, y + 62, 140, 128); c.fillStyle = glass(); c.fillRect(x + 68, y + 72, 120, 108); bars(c, x + 68, y + 72, 120, 108, 8, 'rgba(235,232,220,.75)')
            c.fillStyle = '#ddd2bd'; c.fillRect(x + 46, y + 48, 164, 12); c.fillStyle = 'rgba(30,20,10,.3)'; c.fillRect(x + 46, y + 60, 164, 6)
            if (rnd() < 0.45) { c.fillStyle = '#e8e8e4'; c.fillRect(x + 100, y + 196, 62, 38); c.fillStyle = '#8c9090'; c.beginPath(); c.arc(x + 131, y + 215, 14, 0, 7); c.fill() }
        }),
    ]
}
const SIGNS = ['CHAI', 'GENERAL STORE', 'MEDICAL', 'TAILOR', 'MOBILE REPAIR', 'JUICE', 'HARDWARE', 'SWEETS', 'BOOKS', 'SAREES', 'VADA PAV', 'OPTICIAN', 'PRINTING', 'WATCHES', 'STATIONERY', 'UMBRELLAS']
const shops = () => paint(2048, 1024, (c) => {
    speckle(c, '#d8ccb4', 9000, 0.12)
    for (let i = 0; i < 16; i++) {
        const x = (i % 4) * 512, y = Math.floor(i / 4) * 256; c.fillStyle = pick(['#b3201c', '#1f4f8a', '#1d6b45', '#c98a08', '#6a2c70', '#22262b']); c.fillRect(x + 14, y + 26, 484, 58); c.fillStyle = '#fff6e2'; c.font = '800 44px system-ui'; c.textAlign = 'center'; c.fillText(SIGNS[i], x + 256, y + 70, 460)
        const open = rnd() < 0.5; c.fillStyle = open ? '#2a221c' : pick(['#5d6a72', '#50604f', '#6e5a48', '#3f5870']); c.fillRect(x + 34, y + 92, 444, 164)
        if (open) for (let k = 0; k < 34; k++) { c.fillStyle = pick(['#e0a63a', '#c8533c', '#5d8f6a', '#e8dcc0', '#4e7fa6']); c.fillRect(x + 44 + (k % 17) * 25, y + 112 + Math.floor(k / 17) * 58, 19, 34) } else { c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 3; for (let k = 100; k < 256; k += 11) { c.beginPath(); c.moveTo(x + 34, y + k); c.lineTo(x + 478, y + k); c.stroke() } }
        c.fillStyle = '#c7b897'; c.fillRect(x, y, 14, 256); c.fillRect(x + 498, y, 14, 256)
    }
}, [1, 1])

/** The parts of a picture that shine at night. */
function glow(map: THREE.Texture | null, on: (r: number, g: number, b: number, x: number, y: number) => boolean) {
    if (!map) return null
    const from = map.image as HTMLCanvasElement, w = from.width, h = from.height, im = from.getContext('2d')!.getImageData(0, 0, w, h), d = im.data
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) if (!on(d[i], d[i + 1], d[i + 2], x, y)) d[i] = d[i + 1] = d[i + 2] = 0
    return paint(w, h, (c) => c.putImageData(im, 0, 0), [1, 1])
}

type Lane = { p: THREE.Vector3[]; w: number; name: string; kind: string }
type Live = { bodies: RAPIER.RigidBody[]; posts: (RAPIER.Collider | null)[]; signs: (RAPIER.Collider | null)[] } // posts: what each street lamp is made of for bumping into

export function buildCity(data: CityData) {
    clearPlot(data); clearShowroom(data); clearGate(data); clearAirport(data); clearJetty(data); clearPark(data); clearGateway(data); clearStadium(data); clearZoo(data)
    return (scene: THREE.Object3D, world: RAPIER.World): Place & { data: CityData; /** the names at the corners, and what is drawn of them */ signs: Sign[]; signsOf: Map<Tile, { list: Sign[]; mesh: THREE.Mesh; whole: Float32Array }>; street(p: THREE.Vector3): string; /** the next street across this one */ next(p: THREE.Vector3, yaw: number): { name: string; far: number } | null; shoreFar(p: THREE.Vector3): number; night(k: number, hour?: number): void; sight(p: THREE.Vector3, far: number): void } => {
        const S = data.tile, [x0, z0, x1, z1] = data.frame.map((v) => v / 10)
        const whole = data.boxes.map((b) => b.map((v) => v / 10)), EDGES = whole.map(([a, b, c, d]) => ({ x0: a + 30, z0: b + 45, x1: c - 18, z1: d - 45 })) // the last houses stay out of reach, so the city has no visible end
        const allowed = (x: number, z: number, by = 0) => EDGES.some((e) => x > e.x0 + by && x < e.x1 - by && z > e.z0 + by && z < e.z1 - by)
        const still = world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
        const solid = (w: number, h: number, d: number, x: number, y: number, z: number, q = new THREE.Quaternion(), group = GROUP.world) => world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setRotation(q).setFriction(0.9).setCollisionGroups(group), still)
        const tex = (base: string, dark: number, more?: (c: CanvasRenderingContext2D) => void) => paint(512, 512, (c) => { speckle(c, base, 9000, dark); more?.(c) }, [1, 1])
        const tinted = (map: THREE.Texture | null, side: THREE.Side = THREE.FrontSide, roughness = 0.93) => new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness, side })
        const ground = {
            road: tinted(tex('#5d5a57', 0.13)), dirt: tinted(tex('#b98f63', 0.12)), green: tinted(tex('#7f9a4c', 0.14)),
            paved: tinted(tex('#b9ab95', 0.1, (c) => { c.strokeStyle = 'rgba(60,50,40,.3)'; c.lineWidth = 4; for (let i = 0; i <= 512; i += 128) { c.strokeRect(i, -9, 0, 530); c.strokeRect(-9, i, 530, 0) } })),
            ballast: tinted(tex('#7d746b', 0.4)),
        }
        const kerb = tinted(paint(64, 16, (c) => { c.fillStyle = '#e6bf2c'; c.fillRect(0, 0, 32, 16); c.fillStyle = '#292724'; c.fillRect(32, 0, 32, 16) }, [1, 1]), THREE.DoubleSide)
        const lit = (m: THREE.MeshStandardMaterial, on: (r: number, g: number, b: number, x: number, y: number) => boolean) => { m.emissiveMap = glow(m.map, on); m.emissive.set(m.emissiveMap ? 0xffffff : 0); m.emissiveIntensity = 0; return m }
        const walls = facades().map((m, i) => lit(tinted(m, THREE.DoubleSide, i === 3 ? 0.45 : 0.9), (r, g, b) => Math.abs(r - 217) + Math.abs(g - 184) + Math.abs(b - 120) < 40))
        const shop = lit(tinted(shops(), THREE.DoubleSide), (r, g, b, x, y) => { x %= 512; y %= 256; return y > 26 && y < 84 && x > 14 && x < 498 || y > 96 && x > 44 && x < 470 && Math.max(r, g, b) > 135 }), roof = tinted(tex('#b3a893', 0.16)), paintLine = tinted(null)

        // Lanes: for street names, walks and parking places
        const lanes: Lane[] = data.roads.map((r) => { const p: THREE.Vector3[] = []; for (let i = 0; i < r.p.length; i += 2) p.push(new THREE.Vector3(r.p[i] / 10, 0, r.p[i + 1] / 10)); return { p, w: r.w / 10, name: r.n, kind: r.k } })
        const seg = { lane: 0, i: 0, t: 0, d: Infinity, q: new THREE.Vector3() }
        const nearest = (at: THREE.Vector3, ok: (l: Lane) => boolean) => {
            seg.d = Infinity
            lanes.forEach((l, n) => { if (!ok(l)) return; for (let i = 1; i < l.p.length; i++) { const a = l.p[i - 1], b = l.p[i], vx = b.x - a.x, vz = b.z - a.z, t = clamp(((at.x - a.x) * vx + (at.z - a.z) * vz) / (vx * vx + vz * vz || 1), 0, 1), x = a.x + vx * t, z = a.z + vz * t, d = Math.hypot(at.x - x, at.z - z); if (d < seg.d) { seg.lane = n; seg.i = i; seg.t = t; seg.d = d; seg.q.set(x, 0, z) } } })
            return seg
        }

        // What is seen: all of it is built once; the browser skips the tiles out of view.
        const q = new THREE.Quaternion(), tileAt = new Map<string, Tile>()
        const trunkGeo = new THREE.CylinderGeometry(0.13, 0.2, 3.6, 7).translate(0, 1.8, 0), palmGeo = new THREE.CylinderGeometry(0.11, 0.19, 7, 7).translate(0, 3.5, 0), poleGeo = new THREE.CylinderGeometry(0.06, 0.1, 7, 7).translate(0, 3.5, 0), armGeo = new THREE.BoxGeometry(0.12, 0.09, 1.7).translate(0, 7, 0.75), lampGeo = new THREE.BoxGeometry(0.26, 0.07, 0.5).translate(0, 6.94, 1.5), tankGeo = new THREE.CylinderGeometry(0.8, 0.85, 1.6, 10).translate(0, 0.8, 0)
        const crown = (() => { const parts: number[] = []; for (const [x, y, z, r] of [[0, 4.6, 0, 1.7], [1.1, 4, 0.5, 1.2], [-1, 4.1, 0.7, 1.25], [0.2, 4, -1.2, 1.2]]) { const g = new THREE.IcosahedronGeometry(r, 1).scale(1, 0.78, 1).translate(x, y, z); parts.push(...g.getAttribute('position').array) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(parts, 3)); g.computeVertexNormals(); return g })()
        const fronds = (() => { const p: number[] = []; for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), at = (r: number, y: number, w: number) => [c * r - s * w, 7 + y, s * r + c * w]; const A = at(0, 0, 0), B = at(1.3, 0.55, 0.3), C = at(1.3, 0.55, -0.3), D = at(2.7, -0.5, 0); p.push(...A, ...B, ...C, ...B, ...D, ...C) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g })()
        const bark = std(0x6b4d33), leaf = std(0x5c7a38), palm = new THREE.MeshStandardMaterial({ color: 0x6b8a3c, side: THREE.DoubleSide, roughness: 0.9 }), iron = std(0x4d5254, null, 0.6), bulb = new THREE.MeshStandardMaterial({ color: 0xfff4d6, emissive: 0xffdf9a, emissiveIntensity: 0.4 }), black = std(0x1d1e20, null, 0.6)
        const poolGeo = new THREE.CircleGeometry(6.5, 20).rotateX(-Math.PI / 2).translate(0, 0.06, 1.8), pool = new THREE.MeshBasicMaterial({ color: 0xffc36b, transparent: true, opacity: 0, visible: false, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, map: paint(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#6a6a6a'); g.addColorStop(1, '#000000'); c.fillStyle = g; c.fillRect(0, 0, 128, 128) }) })
        const night = (k: number, hour = 11) => { rail.night(k); express.night(k); central.night(k); villa.night(k); showroom.night(k); gate.night(k); airport.night(k); jetty.night(k); park.night(k); gateway.night(k); stadium.night(k); zoo.night(k); central.time(hour); for (const m of walls) m.emissiveIntensity = k * 0.95; shop.emissiveIntensity = k * 0.8; named.emissiveIntensity = k * 0.5; bulb.emissiveIntensity = 0.1 + k * 3; pool.opacity = k * 0.95; pool.visible = k > 0.02 }
        const many = (g: THREE.BufferGeometry, m: THREE.Material, list: THREE.Matrix4[], cast = true, into: THREE.Object3D = scene) => { if (!list.length) return null; const o = new THREE.InstancedMesh(g, m, list.length); list.forEach((x, i) => o.setMatrixAt(i, x)); o.castShadow = cast; o.receiveShadow = true; o.computeBoundingSphere(); into.add(o); return o }
        const lampsOf = new Map<Tile, { meshes: THREE.InstancedMesh[]; at: THREE.Matrix4[] }>()
        const shown: { t: Tile; here: THREE.Group }[] = []
        for (const t of data.tiles) {
            tileAt.set(t.x + ',' + t.z, t); const here = new THREE.Group(); scene.add(here); shown.push({ t, here })
            const put = (b: Batch, m: THREE.Material, cast = false) => { if (b.pos.length) here.add(b.mesh(m, cast)) }
            for (const k of ['road', 'paved', 'green', 'dirt', 'ballast'] as const) { const b = new Batch(); for (const s of t[k]) b.flat(s, k === 'road' ? 0 : KERB, k === 'paved' ? 5 : 9, WHITE); put(b, ground[k]) }
            const edge = new Batch(); for (const s of t.road) for (const [a, b] of edges(s, t, S)) { const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / len, 0, (b[0] - a[0]) / len]; edge.quad([[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], KERB, b[1]], [a[0], KERB, a[1]]], n, [[0, 0], [len / 2, 0], [len / 2, 1], [0, 1]], WHITE) } put(edge, kerb)
            const w = walls.map(() => new Batch()), low = new Batch(), top = new Batch(), tanks: THREE.Matrix4[] = []
            for (const h of t.homes) {
                if (h.own) continue
                const colour = new THREE.Color('#' + h.c), high = h.f * FLOOR + KERB, sign = around(h.p), first = 3.7, seed = Math.abs(h.p[0] * 7 + h.p[1] * 13)
                top.flat([h.p], high, 8, colour.clone().lerp(WHITE, 0.25))
                for (let i = 0, j = h.p.length - 2; i < h.p.length; j = i, i += 2) {
                    const ax = h.p[j] / 10, az = h.p[j + 1] / 10, bx = h.p[i] / 10, bz = h.p[i + 1] / 10, len = Math.hypot(bx - ax, bz - az); if (len < 0.2) continue
                    const n = [sign * (bz - az) / len, 0, -sign * (bx - ax) / len], bays = Math.max(1, Math.round(len / 3.4)) / 4, off = (seed % 4) / 4
                    const face = (b: Batch, y0: number, y1: number, u0: number, u1: number, v0: number, v1: number) => { const P = [[ax, y0, az], [ax, y1, az], [bx, y1, bz], [bx, y0, bz]], L = sign > 0 ? u1 : u0, R = sign > 0 ? u0 : u1, T = [[L, v0], [L, v1], [R, v1], [R, v0]]; if (sign > 0) b.quad(P, n, T, colour); else b.quad([P[3], P[2], P[1], P[0]], n, [T[3], T[2], T[1], T[0]], colour) }
                    const shopping = !h.g && h.f > 1 && h.f < 9 && len > 4, y = shopping ? first : KERB
                    if (shopping) { const k = Math.max(1, Math.round(len / 5)) / 4, u = ((seed + i) % 4) / 4, v = ((seed >> 2) + i) % 4 / 4; face(low, KERB, first, u, u + k, v, v + 0.25) }
                    const floors = Math.max(1, h.f - (shopping ? 1 : 0)); face(w[h.s], y, high, off, off + bays, 0, floors / 4)
                    face(w[h.s], high, high + 0.8, off, off + bays, 0.96, 0.995) // the wall around the roof
                }
                if (h.f > 1 && h.f < 12) { const c = middle(h.p); if (within(c.x, c.y, h.p)) tanks.push(new THREE.Matrix4().makeTranslation(c.x, high, c.y)) }
            }
            w.forEach((b, i) => put(b, walls[i], true)); put(low, shop, true); put(top, roof, true); many(tankGeo, black, tanks, true, here)
            const by: THREE.Matrix4[][] = [[], [], []]
            for (const [x, z, kind, turn] of t.things) { const s = kind === 1 ? 1 : 0.85 + rnd() * 0.5; by[kind].push(new THREE.Matrix4().compose(new THREE.Vector3(x / 10, KERB, z / 10), q.setFromAxisAngle(UP, kind === 1 ? turn / 100 : rnd() * 6), new THREE.Vector3(s, s, s))) }
            many(trunkGeo, bark, by[0], true, here); many(crown, leaf, by[0], true, here); lampsOf.set(t, { at: by[1], meshes: [many(poleGeo, iron, by[1], true, here), many(armGeo, iron, by[1], false, here), many(lampGeo, bulb, by[1], false, here), many(poolGeo, pool, by[1], false, here)].filter((o) => !!o) }); many(palmGeo, bark, by[2], true, here); many(fronds, palm, by[2], true, here)
        }

        const onRoad = (x: number, z: number) => { const t = tileAt.get(Math.floor(x / S) + ',' + Math.floor(z / S)); return !!t && t.road.some((s) => within(x, z, s[0]) && !s.slice(1).some((h) => within(x, z, h))) }
        // The names of the streets, at the corners where they meet: one thing to draw for each tile
        const meet = corners(data), signs = placeSigns(data, meet, (x, z) => tileAt.get(Math.floor(x / S) + ',' + Math.floor(z / S)), within), { map: words, cell, plain } = boards(signs)
        const named = new THREE.MeshStandardMaterial({ map: words, vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, emissive: words ? 0xffffff : 0, emissiveMap: words, emissiveIntensity: 0 })
        const signsOf = new Map<Tile, { list: Sign[]; mesh: THREE.Mesh; whole: Float32Array }>()
        for (const { t, here } of shown) { const list = signs.filter((s) => Math.floor(s.x / S) === t.x && Math.floor(s.z / S) === t.z); if (!list.length) continue; const b = new Batch(); for (const s of list) build(b, s, cell, plain); const mesh = b.mesh(named, true); here.add(mesh); signsOf.set(t, { list, mesh, whole: new Float32Array(b.pos) }) }

        // Road paint
        {
            const parts = new Map<string, Batch>(), strip = (x: number, z: number, ux: number, uz: number, len: number, wide: number, y = 0.015) => {
                const k = Math.floor(x / S / 2) + ',' + Math.floor(z / S / 2); let b = parts.get(k); if (!b) parts.set(k, b = new Batch())
                const a = ux * len / 2, c = uz * len / 2, d = -uz * wide / 2, e = ux * wide / 2; b.quad([[x - a - d, y, z - c - e], [x - a + d, y, z - c + e], [x + a + d, y, z + c + e], [x + a - d, y, z + c - e]], [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], new THREE.Color(0.86, 0.84, 0.76))
            }
            data.roads.forEach((r, n) => {
                const l = lanes[n]; if (l.w < 7.4) return
                const rows = Math.round(l.w / 3.3), offs = r.two ? [0] : Array.from({ length: rows - 1 }, (_, i) => (i + 1 - rows / 2) * l.w / rows)
                let left = 3
                for (let i = 1; i < l.p.length; i++) {
                    const a = l.p[i - 1], b = l.p[i], len = a.distanceTo(b), ux = (b.x - a.x) / len, uz = (b.z - a.z) / len
                    for (; left < len; left += 6) { if (r.j[i - 1] && left < 9 || r.j[i] && len - left < 9) continue; for (const o of offs) strip(a.x + ux * left - uz * o, a.z + uz * left + ux * o, ux, uz, 2.4, 0.14) }
                    left -= len
                }
            })
            for (const [sx, sz] of data.signals) { const s = nearest(new THREE.Vector3(sx / 10, 0, sz / 10), (l) => l.w > 6); if (s.d > 4) continue; const l = lanes[s.lane], a = l.p[s.i - 1], b = l.p[s.i], len = a.distanceTo(b) || 1, ux = (b.x - a.x) / len, uz = (b.z - a.z) / len; for (let o = -l.w / 2 + 0.7; o < l.w / 2 - 0.3; o += 1.1) strip(s.q.x - uz * o, s.q.z + ux * o, ux, uz, 3, 0.5) }
            for (const b of parts.values()) scene.add(b.mesh(paintLine))
        }

        // Rails
        { const b = new Batch(), c = new THREE.Color(0.35, 0.32, 0.3), row = (ax: number, az: number, bx: number, bz: number, y: number) => { const len = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / len, nz = (bx - ax) / len; for (const s of [-0.84, 0.84]) { const e = (x: number, z: number, o: number) => [x + nx * o, y, z + nz * o]; b.quad([e(ax, az, s - 0.05), e(ax, az, s + 0.05), e(bx, bz, s + 0.05), e(bx, bz, s - 0.05)], [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], c) } }
            for (const r of data.rails) for (let i = 2; i < r.length; i += 2) { // level with the road where one crosses it
                const ax = r[i - 2] / 10, az = r[i - 1] / 10, dx = r[i] / 10 - ax, dz = r[i + 1] / 10 - az, n = Math.max(1, Math.round(Math.hypot(dx, dz) / 2.5)), y = (k: number) => onRoad(ax + dx * (k + 0.5) / n, az + dz * (k + 0.5) / n) ? 0.02 : KERB + 0.1
                for (let k = 0, from = 0, now = y(0); k < n; k++) { const next = k + 1 < n ? y(k + 1) : -1; if (next !== now) { row(ax + dx * from / n, az + dz * from / n, ax + dx * (k + 1) / n, az + dz * (k + 1) / n, now); from = k + 1; now = next } }
            }
            const m = b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide })); scene.add(m) }

        // The sea, its wall and the stones in front of it
        const shore: THREE.Vector2[] = []; for (let i = 0; i < data.shore.length; i += 2) shore.push(new V2(data.shore[i] / 10, data.shore[i + 1] / 10))
        const west = (z: number) => { let far = -Infinity; for (let i = 1; i < shore.length; i++) { const a = shore[i - 1], b = shore[i]; if (a.y > z !== b.y > z) far = Math.max(far, a.x + (b.x - a.x) * (z - a.y) / (b.y - a.y) - 1) } return far } // where the land begins
        const ripple = paint(256, 256, (c) => { const im = c.createImageData(256, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const w = (a: number, b: number, s: number) => Math.cos((x * a + y * b) / 256 * Math.PI * 2 + s), i = (y * 256 + x) * 4; im.data[i] = 128 + 18 * w(3, 5, 1) + 14 * w(-7, 4, 2) + 10 * w(11, 9, 0); im.data[i + 1] = 128 + 18 * w(5, -3, 4) + 14 * w(4, 8, 1) + 10 * w(-9, 12, 3); im.data[i + 2] = 255; im.data[i + 3] = 255 } c.putImageData(im, 0, 0) }, [190, 300])
        if (ripple) ripple.colorSpace = THREE.NoColorSpace
        const sea = new THREE.Mesh(new THREE.PlaneGeometry(2800, 4500), new THREE.MeshStandardMaterial({ color: 0x4f7f8c, roughness: 0.28, metalness: 0.25, normalMap: ripple })); sea.rotation.x = -Math.PI / 2; sea.position.set(-1700, -1.9, -450); sea.receiveShadow = true; scene.add(sea)
        sea.onBeforeRender = () => { if (ripple) { const t = performance.now() / 1000; ripple.offset.set(t * 0.012, t * 0.02) } }
        const stone = std(0xb7ac98), rocks: THREE.Matrix4[] = [], sand = new Batch(), parapet = new Batch(), grey = new THREE.Color(0.75, 0.7, 0.62)
        for (let i = 1; i < shore.length; i++) for (const [a, b] of cutShore(shore[i - 1], shore[i]).flatMap(cutJetty).flatMap(cutPier)) {
            const len = a.distanceTo(b); if (Math.max(a.y, b.y) < z0 - 80 || Math.min(a.y, b.y) > z1 + 80 || Math.max(a.x, b.x) < x0 - 700) continue
            const ux = (b.x - a.x) / len, uz = (b.y - a.y) / len, mx = (a.x + b.x) / 2, mz = (a.y + b.y) / 2, turn = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(ux, uz))
            if (data.beach[i - 1]) { // down into the water over sand
                solid(0.4, 40, len + 0.6, mx - uz * 0.4, 20, mz + ux * 0.4, turn); const at = (p: THREE.Vector2, o: number, y: number) => [p.x + uz * o, y, p.y - ux * o], A = new V2(a.x - ux * 5, a.y - uz * 5), B = new V2(b.x + ux * 5, b.y + uz * 5) // over the gaps at the bends
                for (const [o, y, O, Y] of [[-60, -0.02, -1, -0.02], [-1, KERB + 0.01, 5, -0.5], [5, -0.5, 17, -2.3]]) sand.quad([at(A, o, y), at(B, o, y), at(B, O, Y), at(A, O, Y)], [0, 1, 0], [[0, o / 9], [len / 9, o / 9], [len / 9, O / 9], [0, O / 9]], WHITE); continue
            }
            const more = len === shore[i - 1].distanceTo(shore[i]) ? 0.6 : 0; solid(0.8, 1.2, len + more, mx + uz * 0.4, 0, mz - ux * 0.4, turn); solid(0.4, 14, len + more, mx - uz * 0.4, 7, mz + ux * 0.4, turn)
            const e = (p: THREE.Vector2, o: number, y: number) => [p.x + uz * o, y, p.y - ux * o], T = [[0, 0], [0, 1], [len / 4, 1], [len / 4, 0]]
            parapet.quad([e(a, 0, 0.6), e(b, 0, 0.6), e(b, 0.8, 0.6), e(a, 0.8, 0.6)].reverse(), [0, 1, 0], T, grey); parapet.quad([e(a, 0.8, 0), e(a, 0.8, 0.6), e(b, 0.8, 0.6), e(b, 0.8, 0)], [uz, 0, -ux], T, grey); parapet.quad([e(a, 0, -2.6), e(a, 0, 0.6), e(b, 0, 0.6), e(b, 0, -2.6)], [-uz, 0, ux], T, grey)
            for (let d = 0; d < len; d += 0.9) { const o = 0.8 + rnd() * 6.5, s = 0.7 + rnd() * 0.7; rocks.push(new THREE.Matrix4().compose(new THREE.Vector3(a.x + ux * d - uz * o, -0.75 - o * 0.17 - rnd() * 0.3, a.y + uz * d + ux * o), q.set(rnd(), rnd(), rnd(), rnd()).normalize(), new THREE.Vector3(s, s, s * 1.3))) }
        }
        { const o = sand.mesh(new THREE.MeshStandardMaterial({ map: ground.dirt.map, side: THREE.DoubleSide, roughness: 0.95 })); scene.add(o) }
        const pm = parapet.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), true); scene.add(pm); many(new THREE.DodecahedronGeometry(0.85, 0), stone, rocks)

        // The edges: the road goes on, but not for the player
        // In pieces: on one huge box the physics is out by several centimetres.
        // The flat ground under everything. In the bay it ends at the shore, so that boats have room
        const bed = (x: number, z: number) => {
            const n = 14, d = S / n, from = (k: number) => { const a = z + k * d; if (a < -900 || a + d > 430) return x; return clamp(Math.min(west(a), west(a + d)), x, x + S) }, rows = Array.from({ length: n }, (_, k) => from(k))
            for (let k = 0; k < n;) { let e = k + 1; while (e < n && rows[e] === rows[k]) e++; const w = x + S - rows[k]; if (w > 0.01) solid(w, 1, (e - k) * d, x + S - w / 2, -0.5, z + (k + e) / 2 * d); k = e }
        }
        for (let x = Math.floor(x0 / S) - 1; x * S < x1 + S; x++) for (let z = Math.floor(z0 / S) - 1; z * S < z1 + S; z++) if (whole.some(([a, b, c, d]) => (x + 2) * S > a && (x - 1) * S < c && (z + 2) * S > b && (z - 1) * S < d)) bed(x * S, z * S)
        for (const e of EDGES) { // but not where another part of the map goes on
            const line = (from: number, to: number, at: number, along: 'x' | 'z') => {
                let parts = [[from, to]]; for (const o of EDGES) { const [lo, hi, a, b] = along === 'x' ? [o.z0, o.z1, o.x0, o.x1] : [o.x0, o.x1, o.z0, o.z1]; if (o !== e && at > lo && at < hi) parts = parts.flatMap(([p, q]) => [[p, Math.min(q, a)], [Math.max(p, b), q]].filter(([p, q]) => q > p)) }
                for (const [p, q] of parts) { const n = Math.ceil((q - p) / 100), l = (q - p) / n; for (let i = 0; i < n; i++) if (along === 'x') solid(l + 1, 60, 1, p + (i + 0.5) * l, 30, at); else solid(1, 60, l + 1, at, 30, p + (i + 0.5) * l) }
            }
            line(e.x0, e.x1, e.z0, 'x'); line(e.x0, e.x1, e.z1, 'x'); if (e !== EDGES[0]) line(e.z0, e.z1, e.x0, 'z') /* there is only the open bay: boats and aircraft turn back by themselves */; line(e.z0, e.z1, e.x1, 'z')
        }
        const haze = new THREE.MeshStandardMaterial({ color: 0xb9ab95, roughness: 1 }), beyond = (w: number, d: number, x: number, z: number) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), haze); o.rotation.x = -Math.PI / 2; o.position.set(x, -0.03, z); scene.add(o) }
        const westAt = (z: number) => { let x = shore[0].x; for (const p of shore) if (Math.abs(p.y - z) < 130) x = Math.max(x, p.x); return x }
        const ws = westAt(z1) + 6, [[, top, east], [bw, bn, be]] = whole, land = (a: number, b: number, c: number, d: number) => beyond(c - a, d - b, (a + c) / 2, (b + d) / 2), bay = Math.min(...shore.filter((p) => p.x < bw && p.x > bw - 500).map((p) => p.y)) // where the coast leaves the map in the north
        beyond(1500, 800, ws + 750, z1 + 400); land(east, top - 800, east + 800, z1); land(be, bn - 800, east, top); land(bw - 800, bn - 800, be, bn); land(bw - 800, bn, bw, bay)
        const stripes = std(0xffffff, paint(256, 64, (c) => { c.fillStyle = '#f5f1e6'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#c8321f'; for (let i = -1; i < 6; i++) { c.beginPath(); c.moveTo(i * 64, 64); c.lineTo(i * 64 + 32, 64); c.lineTo(i * 64 + 64, 0); c.lineTo(i * 64 + 32, 0); c.fill() } }), 0.7), board = new THREE.BoxGeometry(2.2, 0.35, 0.08), foot = new THREE.BoxGeometry(0.08, 1.1, 0.5)
        for (const l of lanes) for (let i = 1; i < l.p.length; i++) {
            const a = l.p[i - 1], b = l.p[i]; if (allowed(a.x, a.z) === allowed(b.x, b.z)) continue
            let lo = 0, hi = 1; for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; if (allowed(a.x + (b.x - a.x) * m, a.z + (b.z - a.z) * m) === allowed(a.x, a.z)) lo = m; else hi = m }
            const c = a.clone().lerp(b, lo), yaw = Math.atan2(b.x - a.x, b.z - a.z), g = new THREE.Group(); g.position.copy(c); g.rotation.y = yaw
            for (let o = -l.w / 2 + 1.2; o < l.w / 2; o += 2.5) for (const [y, geo] of [[0.95, board], [0.5, board]] as const) { const m = new THREE.Mesh(geo, stripes); m.position.set(o, y, 0); m.castShadow = true; g.add(m); if (y > 0.9) for (const s of [-0.9, 0.9]) { const f = new THREE.Mesh(foot, iron); f.position.set(o + s, 0.55, 0); g.add(f) } }
            scene.add(g)
        }
        landmarks(scene, solid, data); const rail = new Rail(scene, world, data, onRoad), express = buildExpress(scene, world, data), central = buildCentral(scene, world, data), villa = buildVilla(scene, world), showroom = buildShowroom(scene, world), gate = buildGate(scene, world), airport = buildAirport(scene, world), jetty = buildJetty(scene, world, (z) => west(z)), park = buildPark(scene, world), gateway = buildGateway(scene, world), stadium = buildStadium(scene, world), zoo = buildZoo(scene, world)

        // What can be bumped into: only the tiles around the player
        const live = new Map<string, Live>()
        const load = (t: Tile): Live => {
            const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed()), add = (d: RAPIER.ColliderDesc | null) => d && world.createCollider(d.setFriction(0.9).setCollisionGroups(GROUP.world), body)
            const b = new Batch(); for (const k of ['paved', 'green', 'dirt', 'ballast'] as const) for (const s of t[k]) b.flat(s, KERB, 9, WHITE)
            for (const s of t.road) for (const [p, r] of edges(s, t, S)) b.quad([[p[0], -0.1, p[1]], [r[0], -0.1, r[1]], [r[0], KERB, r[1]], [p[0], KERB, p[1]]], [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], WHITE)
            if (b.pos.length) add(RAPIER.ColliderDesc.trimesh(new Float32Array(b.pos), Uint32Array.from({ length: b.pos.length / 3 }, (_, i) => i), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES))
            for (const h of t.homes) {
                if (h.own) continue
                const y = h.f * FLOOR + KERB, prism = (r: number[][]) => add(RAPIER.ColliderDesc.convexHull(new Float32Array(r.flatMap(([x, z]) => [x, -0.5, z, x, y, z]))))
                const pts: number[][] = []; for (let i = 0; i < h.p.length; i += 2) pts.push([h.p[i] / 10, h.p[i + 1] / 10])
                if (convex(h.p)) prism(pts); else for (const f of THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new V2(x, z)), [])) prism(f.map((i) => pts[i]))
            }
            const posts: Live['posts'] = []; for (const [x, z, kind] of t.things) { const c = add(RAPIER.ColliderDesc.cylinder(2, kind === 1 ? 0.1 : 0.2).setTranslation(x / 10, 2, z / 10)); if (kind === 1) posts.push(c) }
            const signs = (signsOf.get(t)?.list || []).map((s) => add(RAPIER.ColliderDesc.cylinder(1.7, 0.08).setTranslation(s.x, 1.7, s.z)))
            return { bodies: [body], posts, signs }
        }
        const away = (t: Tile, p: THREE.Vector3) => Math.hypot(Math.max(t.x * S - p.x, 0, p.x - (t.x + 1) * S), Math.max(t.z * S - p.z, 0, p.z - (t.z + 1) * S))
        const update = (p: THREE.Vector3, all = false) => {
            for (const [k, l] of live) if (away(tileAt.get(k)!, p) > NEAR + 70) { l.bodies.forEach((b) => world.removeRigidBody(b)); mendLamps(tileAt.get(k)!, l); live.delete(k); if (!all) return }
            let best: Tile | null = null, least = NEAR
            const cx = Math.floor(p.x / S), cz = Math.floor(p.z / S)
            for (let x = cx - 2; x <= cx + 2; x++) for (let z = cz - 2; z <= cz + 2; z++) { const k = x + ',' + z, t = tileAt.get(k); if (!t || live.has(k)) continue; const d = away(t, p); if (all) { if (d < NEAR) live.set(k, load(t)) } else if (d < least) { least = d; best = t } }
            if (best) live.set(best.x + ',' + best.z, load(best)) // one a step, so that driving stays smooth
        }

        // Street lamps that have been driven over: the standing one goes, one of these falls
        const NONE = new THREE.Matrix4().makeScale(0, 0, 0), fallen = Array.from({ length: 8 }, () => {
            const o = new THREE.Group(); for (const [g, m] of [[poleGeo, iron], [armGeo, iron], [lampGeo, bulb]] as const) { const p = new THREE.Mesh(g, m); p.castShadow = true; o.add(p) } o.visible = false; scene.add(o)
            const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, -50, 0).setEnabled(false).setAngularDamping(0.4)); for (const [h, y, z, m] of [[3.5, 3.5, 0, 50], [0.1, 7, 0.9, 12]]) world.createCollider(RAPIER.ColliderDesc.cuboid(0.09, h, z ? 0.8 : 0.09).setTranslation(0, y, z).setMass(m).setFriction(0.9).setCollisionGroups(GROUP.debris), body)
            return { track: new Track(body), mesh: o as THREE.Object3D, home: new THREE.Vector3(0, -50, 0) }
        }); let nextFallen = 0
        /** The signs that lie about; each takes the shape of the one that was hit. */
        const flat = Array.from({ length: 4 }, () => {
            const mesh = new THREE.Mesh(new THREE.BufferGeometry(), named); mesh.castShadow = true; mesh.visible = false; scene.add(mesh)
            const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, -50, 0).setEnabled(false).setAngularDamping(0.5)); for (const [w, h, y, m] of [[0.06, 1.7, 1.7, 14], [0.7, 0.35, 2.9, 9]]) world.createCollider(RAPIER.ColliderDesc.cuboid(w, h, 0.06).setTranslation(0, y, 0).setMass(m).setFriction(0.9).setCollisionGroups(GROUP.debris), body)
            return { track: new Track(body), mesh: mesh as THREE.Object3D, home: new THREE.Vector3(0, -50, 0) }
        }); let nextFlat = 0
        const mendSigns = (t: Tile, l: Live) => { const o = signsOf.get(t); if (!o || l.signs.every(Boolean)) return; const a = o.mesh.geometry.getAttribute('position') as THREE.BufferAttribute; a.copyArray(o.whole); a.needsUpdate = true }
        const mendLamps = (t: Tile, l: Live) => { mendSigns(t, l); if (l.posts.every(Boolean)) return; const { meshes, at } = lampsOf.get(t)!; for (const o of meshes) { at.forEach((m, i) => o.setMatrixAt(i, m)); o.instanceMatrix.needsUpdate = true } }
        /** Breaks the lamps and signs this vehicle runs into; gives back where they stood. */
        const smash = (v: Vehicle) => {
            const s = v.velocity().setY(0), fast = s.length(), p = v.body.translation(), out: THREE.Vector3[] = []; if (fast < 7 || p.y > 6) return out; const long = v.spec.half[2] + 1
            for (let x = Math.floor((p.x - long) / S); x <= Math.floor((p.x + long) / S); x++) for (let z = Math.floor((p.z - long) / S); z <= Math.floor((p.z + long) / S); z++) {
                const l = live.get(x + ',' + z), t = tileAt.get(x + ',' + z); if (!l || !t) continue; const { meshes, at } = lampsOf.get(t)!
                l.posts.forEach((c, i) => {
                    const e = at[i].elements, X = e[12], Z = e[14]; if (!c || Math.abs(X - p.x) > long + 1 || Math.abs(Z - p.z) > long + 1 || v.gap({ x: X, y: p.y, z: Z }) > 0.18 + fast / 40 || (X - p.x) * s.x + (Z - p.z) * s.z < 0) return
                    world.removeCollider(c, false); l.posts[i] = null; for (const o of meshes) { o.setMatrixAt(i, NONE); o.instanceMatrix.needsUpdate = true }
                    const f = fallen[nextFallen++ % fallen.length], b = f.track.body, q = new THREE.Quaternion().setFromRotationMatrix(at[i]); b.setEnabled(true); b.setTranslation({ x: X, y: KERB + 0.1, z: Z }, true); b.setRotation(q, true); b.setLinvel({ x: s.x * 0.55, y: 2.2, z: s.z * 0.55 }, true); b.setAngvel({ x: -s.z / fast * 1.1, y: (Math.random() - 0.5) * 2, z: s.x / fast * 1.1 }, true); f.track.save(); f.track.save(); f.mesh.visible = true
                    out.push(new THREE.Vector3(X, KERB, Z))
                })
                const named = signsOf.get(t); if (named) l.signs.forEach((c, i) => {
                    const n = named.list[i], { x: X, z: Z } = n; if (!c || Math.abs(X - p.x) > long + 1 || Math.abs(Z - p.z) > long + 1 || v.gap({ x: X, y: p.y, z: Z }) > 0.18 + fast / 40 || (X - p.x) * s.x + (Z - p.z) * s.z < 0) return
                    world.removeCollider(c, false); l.signs[i] = null
                    const f = flat[nextFlat++ % flat.length], b = f.track.body, from = named.mesh.geometry, part = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'color']) { const a = from.getAttribute(k); part.setAttribute(k, new THREE.BufferAttribute((a.array as Float32Array).slice(n.from * a.itemSize, n.to * a.itemSize), a.itemSize)) }
                    part.translate(-X, -KERB, -Z); const m = f.mesh as THREE.Mesh; m.geometry.dispose(); m.geometry = part
                    const a = from.getAttribute('position') as THREE.BufferAttribute; for (let k = n.from; k < n.to; k++) a.setXYZ(k, X, -5, Z); a.needsUpdate = true // all in one point: nothing to see
                    b.setEnabled(true); b.setTranslation({ x: X, y: KERB + 0.1, z: Z }, true); b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); b.setLinvel({ x: s.x * 0.6, y: 2.4, z: s.z * 0.6 }, true); b.setAngvel({ x: -s.z / fast * 1.5, y: (Math.random() - 0.5) * 2, z: s.x / fast * 1.5 }, true); f.track.save(); f.track.save(); f.mesh.visible = true
                    out.push(new THREE.Vector3(X, KERB, Z))
                })
            }
            return out
        }

        /** Shows only the tiles that are not lost in the haze. */
        const sight = (p: THREE.Vector3, far: number) => { for (const o of shown) o.here.visible = away(o.t, p) < far }

        const usable = lanes.filter((l) => !l.kind.endsWith('link') && l.p.filter((p) => allowed(p.x, p.z, 12)).length > 1)
        const free = (p: THREE.Vector3, r: number, h = 1) => !world.intersectionWithShape({ x: p.x, y: KERB + 0.06 + h, z: p.z }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(h - r > 0 ? h - r : 0.01, r))
        const reach = new Map(usable.map((l) => [l, new THREE.Box2().setFromPoints(l.p.map((p) => new V2(p.x, p.z)))])), spotAt = new V2(), last = { x: NaN, z: NaN, to: 0, list: usable }
        /** The streets that come this close. */
        const close = (p: THREE.Vector3, to: number) => { if (Math.hypot(p.x - last.x, p.z - last.z) < 15 && last.to === to) return last.list; last.x = p.x; last.z = p.z; last.to = to; spotAt.set(p.x, p.z); return last.list = usable.filter((l) => reach.get(l)!.distanceToPoint(spotAt) < to + 15) }
        /** A random point on a street, this far away. */
        const somewhere = (near: THREE.Vector3, from: number, to: number, ok: (l: Lane) => boolean) => {
            const usable = close(near, to); if (!usable.length) return null
            for (let n = 0; n < 60; n++) { const l = usable[Math.floor(Math.random() * usable.length)]; if (!ok(l)) continue; const i = 1 + Math.floor(Math.random() * (l.p.length - 1)), t = Math.random(), p = l.p[i - 1].clone().lerp(l.p[i], t), d = p.distanceTo(near); if (d >= from && d <= to && allowed(p.x, p.z, 12)) return { lane: l, i, p } }
            // few streets are that near: look through them all
            const all: { lane: Lane; i: number; p: THREE.Vector3 }[] = []
            for (const l of usable) if (ok(l)) for (let i = 1; i < l.p.length; i++) { const len = l.p[i - 1].distanceTo(l.p[i]); for (let d = 4; d < len; d += 9) { const p = l.p[i - 1].clone().lerp(l.p[i], d / len), f = p.distanceTo(near); if (f >= from && f <= to && allowed(p.x, p.z, 12)) all.push({ lane: l, i, p }) } }
            return all.length ? all[Math.floor(Math.random() * all.length)] : null
        }
        const route = (near: THREE.Vector3, close: boolean): Route | null => {
            if (near.distanceTo(central.middle) < 110 && Math.random() < 0.55) for (let n = 0; n < 4; n++) { // in front of the station
                const points = central.walks[Math.floor(Math.random() * central.walks.length)].map((p) => p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.6, 0, (Math.random() - 0.5) * 1.6))), along = 0.05 + Math.random() * 0.9, f = along * (points.length - 1), i = Math.floor(f), at = points[i].clone().lerp(points[i + 1], f - i); if (at.distanceTo(near) > (close ? 6 : 25) && free(at, 0.35)) return { points, loop: false, along }
            }
            const sight = [{ at: park, by: 75 }, { at: gateway, by: 70 }, { at: stadium, by: 105 }, { at: zoo, by: 110 }].find((o) => near.distanceTo(o.at.middle) < o.by)?.at // in the amusement park, at the Gateway, at the stadium, in the zoo
            if (sight && Math.random() < 0.7) for (let n = 0; n < 4; n++) {
                const points = sight.walks[Math.floor(Math.random() * sight.walks.length)].map((p) => p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.6, 0, (Math.random() - 0.5) * 1.6))), along = 0.05 + Math.random() * 0.9, f = along * (points.length - 1), i = Math.floor(f), at = points[i].clone().lerp(points[i + 1], f - i); if (at.distanceTo(near) > (close ? 5 : 20) && free(at, 0.35)) return { points, loop: false, along }
            }
            for (let n = 0; n < 12; n++) {
                const s = somewhere(near, close ? 8 : 45, close ? 60 : 95, () => true); if (!s) return null
                const { lane } = s, side = Math.random() < 0.5 ? -1 : 1, off = lane.w / 2 + (lane.w <= 7 ? 0.45 : 2.2), points: THREE.Vector3[] = []; let along = 0
                lane.p.forEach((p, i) => { if (!allowed(p.x, p.z, 3)) return; const a = lane.p[Math.max(0, i - 1)], b = lane.p[Math.min(lane.p.length - 1, i + 1)], len = a.distanceTo(b) || 1; if (i === s.i) along = points.length; points.push(new THREE.Vector3(p.x - (b.z - a.z) / len * off * side, KERB + 0.02, p.z + (b.x - a.x) / len * off * side)) })
                if (points.length < 2) continue
                along = clamp(along - Math.random(), 0.02, points.length - 1.02); const i = Math.floor(along), at = points[i].clone().lerp(points[i + 1], along - i)
                if (at.distanceTo(near) < (close ? 6 : 35) || !free(at, 0.35)) continue
                return { points, loop: false, along: along / (points.length - 1) }
            }
            return null
        }
        /** At the kerb, half on the kerb so that others get past; on the left, as people drive here. */
        const given: THREE.Vector3[] = [] // the last places handed out: what goes there may not stand there yet
        const gates = [villaAt(0, 0, 31), villaAt(29, 0, -14.2), villaAt(-29.5, 0, 31), villaAt(-69, 0, -25), villaAt(30, 0, -56), showroom.ready.at, ...central.buses.map((b) => b.at)]
        const parking = (near: THREE.Vector3, from: number, to: number) => {
            for (const b of central.bays) { const d = b.at.distanceTo(near); if (d >= from && d <= to && !given.some((g) => g.distanceTo(b.at) < 8) && free(b.at, 0.9)) { given.push(b.at.clone()); return { at: b.at.clone(), yaw: b.yaw } } } // the taxis at the station
            for (let n = 0; n < 12; n++) {
                const s = somewhere(near, from, to, (l) => l.w >= 5.5 && l.w < 12); if (!s) return null
                const a = s.lane.p[s.i - 1], b = s.lane.p[s.i], len = a.distanceTo(b) || 1, ux = (b.x - a.x) / len, uz = (b.z - a.z) / len, o = s.lane.w / 2 - 0.15, at = new THREE.Vector3(s.p.x + uz * o, 0, s.p.z - ux * o)
                if (gates.some((g) => Math.hypot(at.x - g.x, at.z - g.z) < 8)) continue // the ways into the villa and out of the showroom stay open
                if (!given.some((g) => g.distanceTo(at) < 8) && free(at, 0.9) && free(at.clone().add(new THREE.Vector3(ux, 0, uz)), 0.8)) { given.push(at.clone()); if (given.length > 12) given.shift(); return { at, yaw: Math.atan2(ux, uz) } }
            }
            return null
        }

        // Start on the promenade of Marine Drive, with an auto at the kerb
        const from = shore.reduce((a, b) => Math.abs(b.y + 90) < Math.abs(a.y + 90) ? b : a), start = new THREE.Vector3(from.x + 3.2, KERB + 0.04, from.y)
        update(start, true); world.step()
        const drive = nearest(start, (l) => l.w > 8 && l.kind === 'primary'), a = lanes[drive.lane].p[drive.i - 1], b = lanes[drive.lane].p[drive.i], heading = Math.atan2(b.x - a.x, b.z - a.z), toKerb = start.clone().sub(drive.q).setY(0).normalize()
        const parked: { kind: Kind; at: THREE.Vector3; yaw: number }[] = [{ kind: 'taxi', at: drive.q.clone().addScaledVector(toKerb, lanes[drive.lane].w / 2 - 0.15), yaw: heading }]
        for (const kind of ['auto', 'taxi', 'car', 'auto'] as const) { const s = parking(start, 25, 130); if (s) parked.push({ kind, ...s }) }
        // The off-roader, close to where the game begins, but never in front of the taxi: its way out stays free
        for (let n = 0; n < 12; n++) { const s = parking(start, 12, 60); if (!s) continue; const d = s.at.clone().sub(parked[0].at); if (d.x * Math.sin(heading) + d.z * Math.cos(heading) > -6) continue; parked.push({ kind: 'suv', ...s }); break }
        const net = buildNet(data.roads.flatMap((r, n) => {
            const l = lanes[n]; if (r.k === 'service' || l.w < 5.8) return []
            const ok = l.p.map((b, i) => { if (!i) return allowed(b.x, b.z, 8); const a = l.p[i - 1], len = a.distanceTo(b) || 1, nx = -(b.z - a.z) / len * 2, nz = (b.x - a.x) / len * 2; if (!allowed(a.x, a.z, 8) || !allowed(b.x, b.z, 8)) return false; for (let d = 1; d < len; d += 3) { const x = a.x + (b.x - a.x) * d / len, z = a.z + (b.z - a.z) * d / len; if (!onRoad(x, z) || !onRoad(x + nx, z + nz) || !onRoad(x - nx, z - nz)) return false } return true })
            return [{ p: l.p, w: l.w, two: !!r.two, ok }]
        }))
        const props: Prop[] = [], { thela } = makeLoose(scene, world, props), carts = [0xf07f13, 0xc62828, 0xd9c22e, 0x7aa33a].map((c, i) => { const parts = thela(i * 6, -40, c), s = parking(start, 15 + i * 12, 70 + i * 20); if (s) moveCart(parts, s.at, s.yaw + Math.PI / 2); return parts })

        // Helicopter and plane on the promenade, next to the taxi stand; the plane has a clear run ahead of it
        const pads: NonNullable<Place['pads']> = ([['heli', 24], ['plane', 50]] as const).map(([kind, along]) => ({ kind, at: new THREE.Vector3(start.x + Math.sin(heading) * along + Math.cos(heading) * -8, KERB, start.z + Math.cos(heading) * along + Math.sin(heading) * 8), yaw: heading }))
        pads.push({ kind: 'jet', ...airport.stand }, ...airport.more)
        { const o = new THREE.Mesh(new THREE.CircleGeometry(3.6, 40).rotateX(-Math.PI / 2), std(0xffffff, paint(256, 256, (c) => { c.fillStyle = '#4d5a5e'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#f3efe4'; c.lineWidth = 12; c.beginPath(); c.arc(128, 128, 114, 0, 7); c.stroke(); c.fillStyle = '#f3efe4'; c.font = '800 150px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('H', 128, 136) }))); o.position.copy(pads[0].at).y = KERB + 0.02; o.rotation.y = heading + Math.PI; o.receiveShadow = true; scene.add(o) }

        const moveOn = (at: THREE.Vector3, left: Vehicle[]) => {
            const flat = (t: { x: number; z: number }) => Math.hypot(t.x - at.x, t.z - at.z)
            for (const c of left) if (flat(c.body.translation()) > 185) { const s = parking(at, 70, 140); if (s) c.park(s.at, s.yaw) }
            for (const c of carts) if (flat(c[0].track.p1) > 185) { const s = parking(at, 60, 140); if (s) moveCart(c, s.at, s.yaw + Math.PI / 2) }
        }
        // A house is kept with one tile, but may reach into the next ones
        const houses = data.tiles.flatMap((t) => t.homes).map(({ p }) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]) } return { p, a: a / 10, b: b / 10, c: c / 10, d: d / 10 } })
        const built = (x: number, z: number) => houses.some((h) => x > h.a && x < h.c && z > h.b && z < h.d && within(x, z, h.p))
        const isle = (x: number, z: number, by = 0) => onIsle(x, z, by) || onPier(x, z, by) // dry ground in the bay
        /** Room to stand, under the open sky: not in a house, on a roof, in the sea or past the edge. */
        const stands = (x: number, z: number) => {
            if (!allowed(x, z, 3) || x < west(z) + 2.5 && !isle(x, z, 1)) return null; if (built(x, z) || caged(x, z)) return null
            const hit = world.castRay(new RAPIER.Ray({ x, y: 150, z }, { x: 0, y: -1, z: 0 }), 160, true, undefined, GROUP.onlyWorld), y = hit ? 150 - hit.timeOfImpact : -1; if (y < -0.3 || y > 0.5) return null
            const p = new THREE.Vector3(x, y + 0.04, z); return free(p, 0.35) ? p : null
        }
        const landAt = (to: { x: number; z: number }) => {
            const { x, z } = to; if (!whole.some(([a, b, c, d]) => x > a && x < c && z > b && z < d) || x < west(z) - 40 && !isle(x, z)) return null
            update(new THREE.Vector3(x, 0, z), true); world.step(); const here = stands(x, z); if (here) return here
            // otherwise the nearest street: its near side first
            const near: { d: number; x: number; z: number; sx: number; sz: number }[] = []
            for (const l of usable) for (let i = 1; i < l.p.length; i++) { const a = l.p[i - 1], b = l.p[i], vx = b.x - a.x, vz = b.z - a.z, k = clamp(((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz || 1), 0, 1), qx = a.x + vx * k, qz = a.z + vz * k, d = Math.hypot(x - qx, z - qz), o = Math.min(1, (l.w / 2 + 1.2) / (d || 1)); if (d < 160) near.push({ d, x: qx, z: qz, sx: qx + (x - qx) * o, sz: qz + (z - qz) * o }) }
            near.sort((a, b) => a.d - b.d); for (const n of near.slice(0, 40)) { const p = stands(n.sx, n.sz) || stands(n.x, n.z); if (p) return p } return null
        }
        const shoreFar = (p: THREE.Vector3) => { let d = Infinity; for (let i = 1; i < shore.length; i++) { const a = shore[i - 1], b = shore[i], vx = b.x - a.x, vy = b.y - a.y, t = clamp(((p.x - a.x) * vx + (p.z - a.y) * vy) / (vx * vx + vy * vy), 0, 1); d = Math.min(d, Math.hypot(p.x - a.x - vx * t, p.z - a.y - vy * t)) } return d }
        const street = (p: THREE.Vector3) => { const room = villa.room(p); if (room) return `${villa.second(p) ? 'Garden House' : 'Golden Villa'}, ${room}`; if (villa.grounds(p)) return 'Golden Villa, garden'; if (showroom.inside(p)) return 'Marine Motors'; if (onIsle(p.x, p.z)) return AIRPORT; if (jetty.inside(p)) return CLUB; if (park.inside(p)) return PARK; if (gateway.inside(p)) return GATEWAY; if (stadium.inside(p)) return STADIUM; if (zoo.inside(p)) return ZOO; const s = nearest(p, (l) => !!l.name); return s.d < lanes[s.lane].w / 2 + 22 ? lanes[s.lane].name : '' }
        return { home: villa, showroom, gate, express, jetty, park, gateway, stadium, zoo, fleet: [...villa.fleet, ...central.buses, ...jetty.fleet], start, look: heading, parked, props, carts, crowd: 30, cows: 3, net, pads, area: { parts: EDGES.map((e, i) => ({ x0: i ? e.x0 + 28 : -950, x1: e.x1 - 28, z0: e.z0 + 28, z1: e.z1 - 28 })), west, isle }, land: landAt, built, ways: new Ways(net), named: data.places.map((p) => ({ name: p.name, at: new THREE.Vector3(p.x / 10, 0, p.z / 10) })), spot: parking, route, update, moveOn, smash, fallen: [...fallen, ...flat], rail, data, street, next: (p, yaw) => ahead(meet, street(p), p, yaw), signs, signsOf, shoreFar, night, sight }
    }
}

/** The sides of a road that have a kerb: not those where the map was cut into tiles. */
function edges(s: Shape, t: Tile, size: number) {
    const out: [number[], number[]][] = [], cut = (a: number, b: number, line: number) => Math.abs(a - line * size) < 0.11 && Math.abs(b - line * size) < 0.11
    for (const r of s) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const a = [r[j] / 10, r[j + 1] / 10], b = [r[i] / 10, r[i + 1] / 10]; if (a[0] === b[0] && a[1] === b[1] || cut(a[0], b[0], t.x) || cut(a[0], b[0], t.x + 1) || cut(a[1], b[1], t.z) || cut(a[1], b[1], t.z + 1)) continue; out.push([a, b]) }
    return out
}
const middle = (r: Ring) => { let x = 0, y = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1] } return new V2(x / r.length / 5, y / r.length / 5) }
const within = (x: number, z: number, r: Ring) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const ax = r[i] / 10, az = r[i + 1] / 10, bx = r[j] / 10, bz = r[j + 1] / 10; if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) on = !on } return on }
function convex(r: Ring) { const n = r.length / 2, s = around(r); for (let i = 0; i < n; i++) { const p = (k: number) => [r[(i + k) % n * 2], r[(i + k) % n * 2 + 1]], [a, b, c] = [p(0), p(1), p(2)]; if (((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) * s < -30) return false } return true }

/** Two buildings a box cannot stand for: the domes of CSMT and the Rajabai clock tower. Simple shapes for now. */
function landmarks(scene: THREE.Object3D, solid: (w: number, h: number, d: number, x: number, y: number, z: number) => unknown, data: CityData) {
    const stone = std(0xc9ae84), trim = std(0xe6d6b4), dark = std(0x6f7f78, null, 0.7)
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; scene.add(o); return o }
    const spot = (n: string) => { const p = data.places.find((q) => q.name === n); return p && { x: p.x / 10, z: p.z / 10 } }
    const clock = std(0xffffff, paint(128, 128, (c) => { c.fillStyle = '#fbf6e8'; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill(); c.strokeStyle = '#2a2320'; c.lineWidth = 5; c.stroke(); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.beginPath(); c.moveTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46); c.lineTo(64 + Math.cos(a) * 55, 64 + Math.sin(a) * 55); c.stroke() } c.lineWidth = 6; c.beginPath(); c.moveTo(64, 24); c.lineTo(64, 64); c.lineTo(92, 78); c.stroke() }))
    const dome = (x: number, y: number, z: number, r: number) => { add(new THREE.CylinderGeometry(r, r * 1.06, r * 1.1, 16), stone, x, y + r * 0.55, z); add(new THREE.CylinderGeometry(r * 1.14, r * 1.14, r * 0.14, 16), trim, x, y + r * 1.12, z); add(new THREE.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.35, 1), dark, x, y + r * 1.15, z); add(new THREE.ConeGeometry(r * 0.12, r * 0.9, 8), trim, x, y + r * 2.9, z) }
    const c = spot('CSMT')
    if (c) {
        const home = data.tiles.flatMap((t) => t.homes).find((h) => within(c.x, c.z, h.p)), y = 4 * FLOOR + KERB, used: number[][] = []
        if (home) {
            dome(c.x, y, c.z, 6.5)
            const inside = (x: number, z: number) => [-2, 2].every((o) => within(x + o, z, home.p) && within(x, z + o, home.p))
            for (let i = 0; i < home.p.length; i += 2) { // small ones on the corners of the front
                const x = home.p[i] / 10, z = home.p[i + 1] / 10; if (Math.hypot(x - c.x, z - c.z) > 85 || used.some((u) => Math.hypot(u[0] - x, u[1] - z) < 13)) continue
                const at = [[3, 3], [3, -3], [-3, 3], [-3, -3]].map(([ox, oz]) => [x + ox, z + oz]).find((p) => inside(p[0], p[1])); if (at) { used.push([x, z]); dome(at[0], y, at[1], 2) }
            }
        }
    }
    const r = spot('Rajabai Tower')
    if (r) {
        const { x, z } = r; solid(10, 60, 10, x, 30, z); add(new THREE.BoxGeometry(10, 42, 10), stone, x, 21, z); for (const y of [4, 14, 26, 41]) add(new THREE.BoxGeometry(10.8, 0.8, 10.8), trim, x, y, z)
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) { add(new THREE.CylinderGeometry(0.9, 1.1, 46, 8), trim, x + sx * 5, 23, z + sz * 5); add(new THREE.ConeGeometry(1.1, 5, 8), dark, x + sx * 5, 48.5, z + sz * 5) }
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, f = add(new THREE.CircleGeometry(2.9, 28), clock, x + Math.sin(a) * 5.45, 35, z + Math.cos(a) * 5.45); f.rotation.y = a }
        add(new THREE.CylinderGeometry(4, 4.6, 16, 8), stone, x, 50, z); add(new THREE.CylinderGeometry(4.6, 4.6, 0.8, 8), trim, x, 58, z); add(new THREE.ConeGeometry(4.2, 17, 8), dark, x, 66.5, z)
    }
}
