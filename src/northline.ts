import * as THREE from 'three'
import { Batch, WHITE, join, painted } from './mesh.ts'
import { paint } from './props.ts'
import { Track } from './rail.ts'

/** What one sees from the express trains north of the mapped streets: the bed of the track, masts with wires, trees and simple blocks of flats. Only to look at. */
export function buildNorthLine(scene: THREE.Object3D, rails: number[][][], path: Track, from: number) {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const near = new Set<string>(), cell = (x: number, z: number) => `${Math.round(x / 6)},${Math.round(z / 6)}`
    for (const r of rails) for (let i = 1; i < r.length; i++) { const [ax, az] = r[i - 1], [bx, bz] = r[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 4); for (let k = 0; k <= n; k++) near.add(cell(ax + (bx - ax) * k / n, az + (bz - az) * k / n)) }
    /** Whether there is no track this close. */
    const clear = (x: number, z: number, by: number) => { for (let a = -by; a <= by; a += 6) for (let b = -by; b <= by; b += 6) if (near.has(cell(x + a, z + b))) return false; return true }

    // ground as far as one can see, and the stones under the track
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(3600, 2100).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb9ab95, roughness: 1 })); ground.position.set(-700, -0.05, from - 1050 - 20); scene.add(ground)
    const bed = new Batch(); rails.forEach((r, n) => { if (!r.some((p) => p[1] < from)) return; const t = new Track(r), y = n % 9 * 0.005 - 0.01; for (let s = 0; s < t.length; s += 10) { const a = t.at(s), b = t.at(Math.min(t.length, s + 10)); if (Math.min(a.z, b.z) > from) continue; const l = Math.min(10, t.length - s) / 4.6, e = (p: typeof a, o: number) => [p.x + Math.cos(p.yaw) * o, y, p.z - Math.sin(p.yaw) * o]; bed.quad([e(a, -2.3), e(b, -2.3), e(b, 2.3), e(a, 2.3)], [0, 1, 0], [[0, 0], [0, l], [1, l], [1, 0]], WHITE) } })
    scene.add(bed.mesh(new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true, map: paint(128, 128, (c) => { c.fillStyle = '#8b8073'; c.fillRect(0, 0, 128, 128); for (let i = 0; i < 900; i++) { const g = 90 + Math.random() * 80; c.fillStyle = `rgb(${g + 10},${g},${g - 12})`; c.fillRect(Math.random() * 128, Math.random() * 128, 3, 3) } c.fillStyle = '#5b534b'; for (let y = 0; y < 128; y += 16) c.fillRect(14, y, 100, 6) }, [1, 1]) })))

    // masts and wires
    const masts: THREE.Matrix4[] = [], wires: number[] = [], up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1); let last: { x: number; z: number } | null = null
    for (let s = 0; s < path.length; s += 15) { const p = path.at(s); if (p.z > from) continue; if (last) for (const y of [5.55, 6.5]) wires.push(last.x, y, last.z, p.x, y, p.z); last = p; if (Math.round(s / 15) % 3 === 0) masts.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x + Math.cos(p.yaw) * 2.7, 0, p.z - Math.sin(p.yaw) * 2.7), new THREE.Quaternion().setFromAxisAngle(up, p.yaw), one)) }
    const many = (g: THREE.BufferGeometry, m: THREE.Material, at: THREE.Matrix4[], cast = true) => { const o = new THREE.InstancedMesh(g, m, at.length); at.forEach((a, i) => o.setMatrixAt(i, a)); o.castShadow = cast; o.receiveShadow = true; o.computeBoundingSphere(); scene.add(o); return o }
    many(join([{ geo: new THREE.BoxGeometry(0.24, 7, 0.24), color: 0x8b9294, at: [0, 3.5, 0] }, { geo: new THREE.BoxGeometry(2.9, 0.09, 0.09), color: 0x8b9294, at: [-1.4, 6.5, 0] }]), painted, masts)
    const line = new THREE.BufferGeometry(); line.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); scene.add(new THREE.LineSegments(line, new THREE.LineBasicMaterial({ color: 0x3a3d3f })))

    // houses and trees on both sides, where no track is
    const lights = paint(256, 256, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (Math.random() < 0.45) { c.fillStyle = ['#ffd58a', '#fff0c8', '#ffc46b'][Math.floor(Math.random() * 3)]; c.fillRect(x * 32 + 7, y * 32 + 8, 18, 15) } }, [1, 1])
    const walls = new THREE.MeshStandardMaterial({ roughness: 0.9, emissive: 0xffffff, emissiveMap: lights, emissiveIntensity: 0, map: paint(256, 256, (c) => { c.fillStyle = '#e9e4d8'; c.fillRect(0, 0, 256, 256); for (let y = 0; y < 8; y++) { c.fillStyle = '#c9c0ae'; c.fillRect(0, y * 32, 256, 3); for (let x = 0; x < 8; x++) { c.fillStyle = '#3d4a52'; c.fillRect(x * 32 + 7, y * 32 + 8, 18, 15); c.fillStyle = '#8f8677'; c.fillRect(x * 32 + 5, y * 32 + 23, 22, 3) } } }, [1, 1]) })
    const sizes = [[17, 15, 12], [20, 24, 14], [16, 42, 16]].map(([w, h, d]) => { const g = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), uv = g.getAttribute('uv'), n = g.getAttribute('normal'); for (let i = 0; i < uv.count; i++) { if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, 0.01, 0.995); else uv.setXY(i, uv.getX(i) * (Math.abs(n.getX(i)) > 0.5 ? d : w) / 25, uv.getY(i) * h / 25) } return { g, at: [] as THREE.Matrix4[] } })
    const taken: { x: number; z: number }[] = [], trees: THREE.Matrix4[] = [], m = (x: number, z: number, yaw: number, k = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, -0.05, z), new THREE.Quaternion().setFromAxisAngle(up, yaw), one.clone().multiplyScalar(k))
    for (let s = 0; s < path.length; s += 13) for (const side of [-1, 1]) {
        const p = path.at(s), put = (o: number) => ({ x: p.x + Math.cos(p.yaw) * o * side, z: p.z - Math.sin(p.yaw) * o * side }); if (p.z > from - 30) continue
        let rows = 0; for (let o = 22 + rnd() * 8; o < 230 && rows < 3; o += 9) { const q = put(o); if (q.z > from - 30 || !clear(q.x, q.z, 18) || taken.some((t) => Math.hypot(t.x - q.x, t.z - q.z) < 27)) continue; taken.push(q); rows++; o += 16; sizes[[0, 0, 1, 1, 2][Math.floor(rnd() * 5)]].at.push(m(q.x, q.z, p.yaw + (rnd() < 0.5 ? 0 : Math.PI / 2))) }
        for (let o = 7 + rnd() * 5; o < 130; o += 9 + rnd() * 12) { const q = put(o); if (q.z < from - 10 && clear(q.x, q.z, 6) && !taken.some((t) => Math.hypot(t.x - q.x, t.z - q.z) < 14)) trees.push(m(q.x, q.z, rnd() * 6, 0.8 + rnd() * 0.5)) }
    }
    const tints = [0xf0dcc0, 0xe6cdb4, 0xd9e0dc, 0xf2e6c8, 0xe3bda2, 0xd5d3cb]; for (const { g, at } of sizes) { const o = many(g, walls, at); at.forEach((_, i) => o.setColorAt(i, new THREE.Color(tints[i * 7 % tints.length]))) }
    const crown = new THREE.IcosahedronGeometry(1, 1); many(join([{ geo: new THREE.CylinderGeometry(0.15, 0.22, 2.8, 7), color: 0x6b4d33, at: [0, 1.4, 0] }, { geo: crown, color: 0x5c7a38, at: [0, 3.9, 0], scale: [1.8, 1.5, 1.8] }, { geo: crown, color: 0x6d8b43, at: [0.9, 3.4, 0.5], scale: [1.2, 1, 1.2] }, { geo: crown, color: 0x527033, at: [-0.8, 3.5, -0.4], scale: [1.25, 1, 1.25] }]), painted, trees)
    return { houses: taken.length, night(k: number) { walls.emissiveIntensity = k * 0.8 } }
}
