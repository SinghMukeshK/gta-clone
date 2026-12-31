import * as THREE from 'three'
import { RAPIER, GROUP } from './physics.ts'
import { makeLoose, paint, pick, rnd, speckle, std, type Prop } from './props.ts'
import type { Place } from './game.ts'

/** Footpaths people walk on, as squares around the middle. */
export const PATHS = [28.4, 43]
export const START = new THREE.Vector3(2, 0.2, 24)
export const AUTO_AT = new THREE.Vector3(5, 0, 32.6)

export function buildBlock(scene: THREE.Object3D, world: RAPIER.World): Place {
    const props: Prop[] = [], fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
    const solid = (w: number, h: number, d: number, x: number, y: number, z: number, q = new THREE.Quaternion()) => world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setRotation(q).setFriction(0.9).setCollisionGroups(GROUP.world), fixed)
    const show = (geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x: number, y: number, z: number, cast = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; scene.add(o); return o }
    const block = (w: number, h: number, d: number, m: THREE.Material | THREE.Material[], x: number, y: number, z: number, cast = true) => { solid(w, h, d, x, y, z); return show(new THREE.BoxGeometry(w, h, d), m, x, y, z, cast) }

    // Road, with footpaths laid on it
    solid(130, 1, 130, 0, -0.5, 0)
    const road = show(new THREE.PlaneGeometry(130, 130), std(0xffffff, paint(512, 512, (c) => speckle(c, '#5b5854', 9000, 0.16), [16, 16])), 0, 0, 0, false); road.rotation.x = -Math.PI / 2
    const paving = (w: number, d: number) => std(0xffffff, paint(256, 256, (c) => { speckle(c, '#b3a58f', 2500, 0.14); c.strokeStyle = 'rgba(60,50,40,.4)'; c.lineWidth = 3; for (let i = 0; i <= 256; i += 64) { c.strokeRect(i, 0, 0, 256); c.strokeRect(0, i, 256, 0) } }, [w / 3, d / 3]))
    block(60, 0.14, 60, paving(60, 60), 0, 0.07, 0, false)
    const dirt = show(new THREE.PlaneGeometry(44, 27), std(0xffffff, paint(512, 512, (c) => speckle(c, '#b08d62', 9000, 0.13), [4, 3])), 0, 0.146, 11, false); dirt.rotation.x = -Math.PI / 2
    for (const [w, d, x, z] of [[130, 24, 0, 53], [130, 24, 0, -53], [24, 82, 53, 0], [24, 82, -53, 0]]) block(w, 0.14, d, paving(w, d), x, 0.07, z, false)
    const line = std(0xe9e2cf), kerbs = [std(0xe8c22c), std(0x26241f)]
    for (let i = -32; i <= 32; i += 5) for (const s of [-1, 1]) { show(new THREE.BoxGeometry(2.2, 0.012, 0.14), line, i, 0.006, s * 35.5, false); show(new THREE.BoxGeometry(0.14, 0.012, 2.2), line, s * 35.5, 0.006, i, false) }
    for (const s of [-1, 1]) for (let i = 0; i < 30; i++) { const p = -29 + i * 2; show(new THREE.BoxGeometry(2, 0.15, 0.14), kerbs[i % 2], p, 0.075, s * 30, false); show(new THREE.BoxGeometry(0.14, 0.15, 2), kerbs[i % 2], s * 30, 0.075, p, false) }

    // Buildings
    const colours = ['#c9836b', '#d9b36c', '#8fb0a4', '#c7bfae', '#b7757a', '#92a4bd', '#d8cba6']
    const signs = ['CHAI', 'GENERAL STORE', 'MEDICAL', 'TAILOR', 'MOBILE REPAIR', 'JUICE', 'HARDWARE', 'SWEETS']
    const facade = (w: number, floors: number, base: string) => paint(512, 128 * floors, (c) => {
        speckle(c, base, 900 * floors, 0.1)
        for (let f = 0; f < floors; f++) {
            const y = f * 128; c.fillStyle = 'rgba(60,45,35,.35)'; c.fillRect(0, y + 122, 512, 6)
            const n = Math.max(2, Math.round(w / 3)); for (let i = 0; i < n; i++) {
                const x = (i + 0.5) * 512 / n, ww = 512 / n * 0.42
                if (f === floors - 1) { c.fillStyle = pick(['#4b5660', '#5f4a3a', '#3f5148']); c.fillRect(x - ww * 0.85, y + 44, ww * 1.7, 78); c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 2; for (let k = 50; k < 120; k += 8) { c.beginPath(); c.moveTo(x - ww * 0.85, y + k); c.lineTo(x + ww * 0.85, y + k); c.stroke() } continue }
                c.fillStyle = '#efe6d2'; c.fillRect(x - ww / 2 - 5, y + 25, ww + 10, 66); c.fillStyle = pick(['#29363f', '#3c4a4e', '#e0b765', '#25303a']); c.fillRect(x - ww / 2, y + 30, ww, 56)
                c.strokeStyle = 'rgba(230,225,210,.55)'; c.lineWidth = 2; for (let k = 1; k < 5; k++) { c.beginPath(); c.moveTo(x - ww / 2 + k * ww / 5, y + 30); c.lineTo(x - ww / 2 + k * ww / 5, y + 86); c.stroke() }
                c.fillStyle = 'rgba(40,30,20,.13)'; c.fillRect(x - ww / 2 + rnd() * ww, y + 92, 5 + rnd() * 9, 30)
            }
        }
    })
    const tank = std(0x1c1d1f, null, 0.6)
    const building = (x: number, z: number, w: number, d: number, floors: number) => {
        const h = floors * 3.2, base = pick(colours), roof = std(0xa89c88), front = std(0xffffff, facade(w, floors, base)), side = std(0xffffff, facade(d, floors, base))
        block(w, h, d, [side, side, roof, roof, front, front], x, h / 2 + 0.14, z)
        const wall = std(new THREE.Color(base).multiplyScalar(0.85).getHex())
        for (const s of [-1, 1]) { show(new THREE.BoxGeometry(w + 0.1, 0.8, 0.15), wall, x, h + 0.5, z + s * d / 2); show(new THREE.BoxGeometry(0.15, 0.8, d + 0.1), wall, x + s * w / 2, h + 0.5, z) }
        show(new THREE.CylinderGeometry(0.75, 0.8, 1.5, 14), tank, x + w * 0.25 * (rnd() > 0.5 ? 1 : -1), h + 0.9, z + d * 0.2)
        const text = pick(signs), out = Math.abs(z) >= Math.abs(x) ? 'z' : 'x', to = (Math.max(Math.abs(x), Math.abs(z)) < 28 ? 1 : -1) * Math.sign(out === 'z' ? z || 1 : x || 1), bg = pick(['#b3201c', '#1f4f8a', '#1d6b45', '#e0a912'])
        const board = show(new THREE.BoxGeometry(4.6, 0.85, 0.12), std(0xffffff, paint(512, 96, (c) => { c.fillStyle = bg; c.fillRect(0, 0, 512, 96); c.fillStyle = '#fff6e2'; c.font = '800 56px system-ui'; c.textAlign = 'center'; c.fillText(text, 256, 68, 480) })), x, 3.1, z)
        if (out === 'z') board.position.z += to * (d / 2 + 0.08); else { board.position.x += to * (w / 2 + 0.08); board.rotation.y = Math.PI / 2 }
    }
    for (const [x, w, f] of [[-19, 13, 4], [-6, 10, 3], [6.5, 11, 5], [19.5, 12, 3]]) building(x, -20, w, 11, f)
    for (const s of [-1, 1]) { let p = -52; while (p < 46) { const w = 9 + Math.floor(rnd() * 6); building(p + w / 2, s * 52, w - 0.5, 13, 2 + Math.floor(rnd() * 4)); p += w } p = -42; while (p < 34) { const w = 9 + Math.floor(rnd() * 6); building(s * 52, p + w / 2, 13, w - 0.5, 2 + Math.floor(rnd() * 4)); p += w } }
    for (const [w, d, x, z] of [[130, 1, 0, 64], [130, 1, 0, -64], [1, 130, 64, 0], [1, 130, -64, 0]]) solid(w, 40, d, x, 20, z)

    // The open ground: a ramp, steps, trees
    const wood = std(0x9a6b3d), slope = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.3)
    solid(8, 0.3, 4.5, -9, 1.2, 9, slope); show(new THREE.BoxGeometry(8, 0.3, 4.5), wood, -9, 1.2, 9).quaternion.copy(slope)
    const stone = std(0xb9ab95); for (let i = 0; i < 9; i++) block(1, 0.35 * (i + 1), 4, stone, 12 + i, 0.14 + 0.175 * (i + 1), 0.5)
    block(5, 3.15, 4, stone, 23, 1.715, 0.5)
    const trunk = std(0x6b4a2f), leaf = [std(0x55713a), std(0x67803f), std(0x4a6636)]
    for (const [x, z] of [[-25.5, 25.5], [25.5, 25.5], [-25.5, 3], [25.5, 14], [-14, 25.8], [14, 25.8]]) {
        world.createCollider(RAPIER.ColliderDesc.cylinder(2, 0.2).setTranslation(x, 2, z).setCollisionGroups(GROUP.world), fixed); show(new THREE.CylinderGeometry(0.16, 0.24, 4, 8), trunk, x, 2, z)
        for (let i = 0; i < 7; i++) { const b = show(new THREE.IcosahedronGeometry(1 + rnd() * 0.7, 1), pick(leaf), x + (rnd() - 0.5) * 2.6, 4 + rnd() * 1.6, z + (rnd() - 0.5) * 2.6); b.scale.y = 0.75 }
    }
    const pole = std(0x4d5052, null, 0.6)
    for (const [x, z] of [[-29.5, -29.5], [29.5, -29.5], [-29.5, 29.5], [29.5, 29.5], [0, 29.5], [0, -29.5]]) { world.createCollider(RAPIER.ColliderDesc.cylinder(3, 0.1).setTranslation(x, 3, z).setCollisionGroups(GROUP.world), fixed); show(new THREE.CylinderGeometry(0.06, 0.09, 6, 8), pole, x, 3, z); show(new THREE.BoxGeometry(0.9, 0.1, 0.25), pole, x, 6, z) }

    // Loose things
    const { loose, thela } = makeLoose(scene, world, props)
    const crate = std(0xffffff, paint(128, 128, (c) => { speckle(c, '#b98a50', 500, 0.12); c.strokeStyle = '#7c5529'; c.lineWidth = 10; c.strokeRect(5, 5, 118, 118); c.lineWidth = 3; for (let i = 32; i < 128; i += 32) { c.beginPath(); c.moveTo(0, i); c.lineTo(128, i); c.stroke() } }))
    const crateGeo = new THREE.BoxGeometry(0.8, 0.8, 0.8)
    for (const [x, y] of [[0, 0], [0.85, 0], [1.7, 0], [0.42, 1], [1.28, 1], [0.85, 2]]) loose(new THREE.Mesh(crateGeo, crate), [RAPIER.ColliderDesc.cuboid(0.4, 0.4, 0.4)], 9, 5 + x, 0.55 + y * 0.81, 12)
    const drumGeo = new THREE.CylinderGeometry(0.29, 0.29, 0.88, 18)
    for (let i = 0; i < 5; i++) loose(new THREE.Mesh(drumGeo, std([0x2c5f96, 0xb0402b][i % 2], null, 0.5)), [RAPIER.ColliderDesc.cylinder(0.44, 0.29)], 14, -20 + i * 0.75, 0.6, 18 + (i % 2) * 0.6)
    const coneGeo = new THREE.ConeGeometry(0.17, 0.55, 14)
    for (let i = 0; i < 8; i++) loose(new THREE.Mesh(coneGeo, std(0xe8590c)), [RAPIER.ColliderDesc.cone(0.275, 0.17)], 1.5, 33 + (i % 2) * 5, 0.29, -18 + i * 5)
    thela(-8, 31.2, 0xf07f13); thela(14, 31.2, 0xc62828); thela(-31.4, 8, 0xd9c22e)
    const corner = (path: number, n: number) => { const i = ((n % 4) + 4) % 4; return new THREE.Vector3(i === 0 || i === 3 ? -path : path, 0.16, i < 2 ? path : -path) }
    let n = 0
    return { start: START, look: Math.PI, parked: [{ kind: 'auto', at: AUTO_AT, yaw: Math.PI / 2 }], props, carts: [], crowd: 12, cows: 0, spot: () => null, update() {}, moveOn() {}, route() { const i = n++, points = [0, 1, 2, 3].map((k) => corner(PATHS[i % 2], i + k)); return { points, loop: true, along: 0.1 + ((i * 37) % 100) / 125 } } }
}
