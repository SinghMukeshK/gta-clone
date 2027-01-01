import * as THREE from 'three'
import { paint } from './props.ts'
import type { Vehicle } from './vehicle.ts'

/** Something that broke or bumped since the last picture. */
export type Burst = { what: 'crash' | 'glass' | 'wood' | 'post' | 'boom' | 'wall' | 'tree' | 'steam' | 'splash'; at: THREE.Vector3; way: THREE.Vector3; hard: number; colour?: number }
type Puff = { p: THREE.Vector3; v: THREE.Vector3; age: number; life: number; from: number; to: number; colour: number[]; dark: number; alpha: number; rise: number }
type Bit = { p: THREE.Vector3; v: THREE.Vector3; spin: THREE.Vector3; turn: THREE.Euler; size: THREE.Vector3; age: number; life: number }
const PUFFS = 420, BITS = 320, R = Math.random, some = (k: number) => (R() - 0.5) * 2 * k

/** What an aircraft leaves in a wall: a dark hole with cracks around it. */
const crater = () => paint(256, 256, (c) => {
    c.clearRect(0, 0, 256, 256); const ring = (r: number, rough: number, fill: string) => { c.fillStyle = fill; c.beginPath(); for (let i = 0; i < 34; i++) { const a = i / 34 * Math.PI * 2, d = r * (1 + (R() - 0.5) * rough); c.lineTo(128 + Math.cos(a) * d, 128 + Math.sin(a) * d) } c.closePath(); c.fill() }
    const soot = c.createRadialGradient(128, 128, 20, 128, 128, 126); soot.addColorStop(0, 'rgba(30,25,20,.75)'); soot.addColorStop(1, 'rgba(30,25,20,0)'); c.fillStyle = soot; c.fillRect(0, 0, 256, 256)
    c.strokeStyle = 'rgba(28,22,17,.85)'; for (let i = 0; i < 15; i++) { let a = i / 15 * 6.3 + R() * 0.3, x = 128, y = 128; c.lineWidth = 3.4 - R() * 2; c.beginPath(); c.moveTo(x, y); const far = 5 + R() * 5; for (let k = 0; k < far; k++) { a += some(0.45); x += Math.cos(a) * 12; y += Math.sin(a) * 12; c.lineTo(x, y) } c.stroke() }
    ring(62, 0.4, '#8d5a43'); ring(50, 0.45, '#5a4a3c'); ring(36, 0.5, '#15110e')
})

/** Soft round clouds: smoke, dust and flames. All of them are one thing to draw. */
class Cloud {
    list: Puff[] = []; points: THREE.Points; private data = { position: new Float32Array(PUFFS * 3), tint: new Float32Array(PUFFS * 4), size: new Float32Array(PUFFS) }; private geo = new THREE.BufferGeometry(); private u = { map: { value: null as THREE.Texture | null }, tall: { value: 700 }, light: { value: 1 } }
    constructor(scene: THREE.Object3D, glow: boolean) {
        this.u.map.value = paint(128, 128, (c) => { for (let i = 0; i < 26; i++) { const a = R() * 6.3, d = R() * 30, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, r = 14 + R() * 18, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,.3)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128) } })
        this.geo.setAttribute('position', new THREE.BufferAttribute(this.data.position, 3)); this.geo.setAttribute('tint', new THREE.BufferAttribute(this.data.tint, 4)); this.geo.setAttribute('size', new THREE.BufferAttribute(this.data.size, 1))
        this.points = new THREE.Points(this.geo, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
            vertexShader: 'attribute vec4 tint; attribute float size; uniform float tall; varying vec4 c; void main(){ c = tint; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = min(size * tall / max(0.5, -m.z), 480.0); }',
            fragmentShader: `uniform sampler2D map; uniform float light; varying vec4 c; void main(){ float a = texture2D(map, gl_PointCoord).a * c.a; if (a < 0.004) discard; gl_FragColor = vec4(c.rgb * ${glow ? '1.0' : 'light'}, a);
#include <colorspace_fragment>
            }` })); this.points.frustumCulled = false; this.points.renderOrder = glow ? 3 : 2; this.points.visible = false; scene.add(this.points)
    }
    add(p: Puff) { if (this.list.length >= PUFFS) this.list.shift(); this.list.push(p) }
    frame(dt: number, tall: number, light: number) {
        this.u.tall.value = tall; this.u.light.value = light; let n = 0; const { position, tint, size } = this.data
        this.list = this.list.filter((q) => (q.age += dt) < q.life)
        for (const q of this.list) {
            const t = q.age / q.life, slow = Math.exp(-1.6 * dt); q.v.multiplyScalar(slow); q.v.y += q.rise * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < 0.15) q.p.y = 0.15
            q.p.toArray(position, n * 3); const f = 1 - t * q.dark; tint[n * 4] = q.colour[0] * f; tint[n * 4 + 1] = q.colour[1] * f * (1 - t * q.dark * 0.6); tint[n * 4 + 2] = q.colour[2] * f * f; tint[n * 4 + 3] = q.alpha * Math.min(1, t * 8) * (1 - t) ** 1.3; size[n++] = q.from + (q.to - q.from) * Math.sqrt(t)
        }
        this.points.visible = n > 0; this.geo.setDrawRange(0, n); for (const k of ['position', 'tint', 'size']) this.geo.getAttribute(k).needsUpdate = true
    }
}

export class Effects {
    /** How much of it: less on slow devices. */
    amount = 1; private smoke: Cloud; private fire: Cloud; private bits: Bit[] = []; private mesh: THREE.InstancedMesh; private sparks: THREE.LineSegments; private lit: { p: THREE.Vector3; v: THREE.Vector3; age: number; life: number }[] = []; private due = 0
    private scars: THREE.Mesh[] = []; private nextScar = 0
    constructor(scene: THREE.Object3D) {
        const hole = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, map: crater() }), flat = new THREE.PlaneGeometry(1, 1); for (let i = 0; i < 12; i++) { const o = new THREE.Mesh(flat, hole); o.visible = false; o.receiveShadow = true; o.renderOrder = 1; scene.add(o); this.scars.push(o) }
        this.smoke = new Cloud(scene, false); this.fire = new Cloud(scene, true)
        this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.6 }), BITS); this.mesh.setColorAt(0, new THREE.Color(1, 1, 1)); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = false; scene.add(this.mesh)
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(200 * 6), 3)); this.sparks = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.sparks.frustumCulled = false; this.sparks.visible = false; scene.add(this.sparks)
    }
    private puff(at: THREE.Vector3, v: THREE.Vector3, life: number, from: number, to: number, colour: number[], alpha: number, rise = 0.6, dark = 0) { this.smoke.add({ p: at.clone(), v, age: 0, life, from, to, colour, alpha, rise, dark }) }
    private flame(at: THREE.Vector3, v: THREE.Vector3, life: number, from: number, to: number, alpha = 0.55) { this.fire.add({ p: at.clone(), v, age: 0, life, from, to, colour: [1, 0.5 + R() * 0.2, 0.14], alpha, rise: 3, dark: 0.75 }) }
    private bit(at: THREE.Vector3, v: THREE.Vector3, size: [number, number, number], colour: number, life = 3) { const i = this.bits.length; if (i >= BITS) return; this.bits.push({ p: at.clone(), v, spin: new THREE.Vector3(some(12), some(12), some(12)), turn: new THREE.Euler(R() * 6, R() * 6, R() * 6), size: new THREE.Vector3(...size), age: 0, life: life * (0.7 + R() * 0.6) }); (this.bits[i] as Bit & { c: THREE.Color }).c = new THREE.Color(colour) }
    private spark(at: THREE.Vector3, way: THREE.Vector3, n: number, fast: number) { for (let i = 0; i < n * this.amount && this.lit.length < 200; i++) this.lit.push({ p: at.clone(), v: way.clone().multiplyScalar(fast * R()).add(new THREE.Vector3(some(fast * 0.5), R() * fast * 0.6, some(fast * 0.5))), age: 0, life: 0.25 + R() * 0.45 }) }

    burst({ what, at, way, hard, colour = 0x888888 }: Burst) {
        const k = this.amount, n = (x: number) => Math.round(x * k), fly = (f: number, up: number) => new THREE.Vector3(way.x * f * R() + some(f * 0.6), up * R(), way.z * f * R() + some(f * 0.6))
        if (what === 'crash') {
            this.spark(at, way, Math.min(60, 8 + hard * 3), 5 + hard * 0.7); for (let i = 0; i < n(3 + hard * 0.7); i++) this.puff(at, fly(2.5, 1.5), 0.9 + R() * 0.8, 0.5, 2 + hard * 0.1, [0.62, 0.56, 0.48], 0.42)
            if (hard > 5) for (let i = 0; i < n(Math.min(16, hard)); i++) this.bit(at, fly(6, 6), [0.05 + R() * 0.3, 0.03, 0.05 + R() * 0.16], i % 3 ? colour : 0x1d1f22)
        } else if (what === 'glass') for (let i = 0; i < n(38); i++) this.bit(at.clone().add(new THREE.Vector3(some(0.6), some(0.25), some(0.6))), fly(5, 4), [0.03 + R() * 0.07, 0.01, 0.03 + R() * 0.07], i % 2 ? 0xcfe6ee : 0x8fb4c0, 2.4)
        else if (what === 'splash') for (let i = 0; i < n(6 + hard * 5); i++) this.bit(at.clone().add(new THREE.Vector3(some(0.35), 0, some(0.35))), new THREE.Vector3(some(1.2 + hard * 0.25), 0.8 + R() * hard * 0.6, some(1.2 + hard * 0.25)), [0.035, 0.035, 0.035], i % 2 ? 0xe9f8ff : 0xa9def2, 0.55)
        else if (what === 'steam') this.puff(at.clone().add(new THREE.Vector3(some(0.05), 0, some(0.05))), new THREE.Vector3(some(0.05), 0.25 + R() * 0.1, some(0.05)), 1 + R() * 0.5, 0.07, 0.3, [0.95, 0.95, 0.93], Math.min(0.3, hard), 0.12)
        else if (what === 'wall') { // broken plaster and brick, dust, and a mark that stays
            const o = this.scars[this.nextScar++ % this.scars.length], size = Math.min(6, 2 + hard * 0.16); o.position.copy(at).addScaledVector(way, 0.05); o.lookAt(at.clone().add(way)); o.rotateZ(R() * 6.3); o.scale.set(size, size, 1); o.visible = true
            const out = () => way.clone().multiplyScalar(1 + R() * 6).add(new THREE.Vector3(some(3.5), R() * 4, some(3.5))), from = () => at.clone().addScaledVector(way, 0.3).add(new THREE.Vector3(some(1), some(1), some(1)))
            for (let i = 0; i < n(Math.min(60, 14 + hard * 1.6)); i++) this.bit(from(), out(), [0.08 + R() * 0.4, 0.06 + R() * 0.2, 0.08 + R() * 0.3], [0xb9a888, 0x8f7f66, 0x9a4f36, 0x6e675c][i % 4], 7); for (let i = 0; i < n(Math.min(26, 8 + hard * 0.6)); i++) this.puff(from(), out().multiplyScalar(0.6), 1.8 + R() * 1.8, 1, 4 + hard * 0.08, [0.66, 0.6, 0.51], 0.55, 0.3); this.spark(at, way, 40, 9)
        }
        else if (what === 'tree') { for (let i = 0; i < n(46); i++) this.bit(at.clone().add(new THREE.Vector3(some(1.8), R() * 2.5, some(1.8))), new THREE.Vector3(some(4), R() * 4, some(4)), [0.1 + R() * 0.22, 0.02, 0.08 + R() * 0.16], [0x4f7d35, 0x3e6a2b, 0x6b4a2c][i % 3], 5); for (let i = 0; i < n(6); i++) this.puff(at, fly(2, 1.5), 1.2, 0.6, 2.4, [0.45, 0.5, 0.32], 0.35) }
        else if (what === 'wood') { for (let i = 0; i < n(22); i++) this.bit(at.clone().add(new THREE.Vector3(some(0.8), R() * 0.4, some(0.5))), fly(7, 7), [0.4 + R() * 0.8, 0.05, 0.1 + R() * 0.08], [0x9a6b3d, 0x7d5430, 0x2b7a78][i % 3], 5); for (let i = 0; i < n(6); i++) this.puff(at, fly(2, 1.5), 1.2, 0.6, 2.2, [0.6, 0.5, 0.38], 0.35) }
        else if (what === 'post') { this.spark(at.clone().setY(0.6), way, 26, 8); this.spark(at.clone().setY(6.5), way, 24, 5); for (let i = 0; i < n(5); i++) this.puff(at.clone().setY(0.3), fly(2, 1), 1, 0.4, 1.8, [0.6, 0.55, 0.48], 0.4); for (let i = 0; i < n(12); i++) this.bit(at.clone().setY(6.6), fly(3, 2), [0.05, 0.02, 0.07], 0xfff0c8, 2) }
        else {
            for (let i = 0; i < n(46); i++) this.flame(at.clone().add(new THREE.Vector3(some(1), R(), some(1))), new THREE.Vector3(some(7), 1 + R() * 7, some(7)), 0.5 + R() * 0.6, 1.4, 4.5, 0.75)
            for (let i = 0; i < n(34); i++) this.puff(at.clone().add(new THREE.Vector3(some(1.2), R() * 1.5, some(1.2))), new THREE.Vector3(some(5), 2 + R() * 6, some(5)), 2.5 + R() * 2.5, 1.6, 6.5, [0.11, 0.1, 0.1], 0.75, 1.2)
            this.spark(at, new THREE.Vector3(0, 1, 0), 110, 16); for (let i = 0; i < n(34); i++) this.bit(at, new THREE.Vector3(some(11), 4 + R() * 10, some(11)), [0.1 + R() * 0.5, 0.04, 0.1 + R() * 0.35], i % 2 ? 0x1a1a1b : colour, 4)
        }
    }

    /** cars: smoke, flames and tyre smoke come from these. tall: height of the picture in pixels for a view of one metre at one metre. */
    frame(dt: number, cars: Vehicle[], near: THREE.Vector3, tall: number, night: number) {
        if ((this.due += dt) > 0.045) {
            this.due = 0; for (const v of cars) {
                if (!v.parts.root.visible || v.harm < 0.35 && !v.sliding) continue; const p = v.body.translation(); if (Math.hypot(p.x - near.x, p.z - near.z) > 110) continue; const go = v.velocity().multiplyScalar(0.55)
                if (v.harm >= 0.35 && R() < this.amount) { const s = Math.min(1, (v.harm - 0.35) / 0.45), at = v.point(some(v.spec.half[0] * 0.5), v.spec.half[1] + 0.1, v.nose()), g = v.fire > 0 ? 0.1 : 0.5 - s * 0.32; if (R() < 0.35 + s * 0.6) this.puff(at, go.clone().add(new THREE.Vector3(some(0.4), 1.3 + R(), some(0.4))), 1.6 + s * 1.6, 0.45, 1.6 + s * 2, [g, g, g], 0.22 + s * 0.4, 0.9) }
                if (v.fire > 0) for (let i = 0; i < 1 + 2 * this.amount; i++) this.flame(v.point(some(v.spec.half[0] * 0.75), v.spec.half[1] * 0.8 + R() * 0.2, v.nose() - R() * 0.9), go.clone().add(new THREE.Vector3(some(0.5), 1 + R() * 1.6, some(0.5))), 0.35 + R() * 0.4, 0.9, 0.35)
                if (v.sliding && !(v.harm >= 0.35 && R() < 0.5)) for (const s of [-1, 1]) this.puff(v.point(s * v.spec.half[0] * 0.85, -v.rideHeight() + 0.3, -v.spec.half[2] * 0.62), new THREE.Vector3(some(0.6), 0.5, some(0.6)), 0.9, 0.4, 1.9, [0.8, 0.79, 0.77], 0.26 * this.amount)
            }
        }
        const light = 1 - night * 0.62; this.smoke.frame(dt, tall, light); this.fire.frame(dt, tall, 1)
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(); this.bits = this.bits.filter((b) => (b.age += dt) < b.life)
        this.bits.forEach((b, i) => {
            b.v.y -= 14 * dt; b.p.addScaledVector(b.v, dt); const floor = 0.16; if (b.p.y < floor && b.v.y < 0) { b.p.y = floor; b.v.y *= -0.32; b.v.x *= 0.55; b.v.z *= 0.55; b.spin.multiplyScalar(0.45); if (Math.abs(b.v.y) < 0.6) { b.v.set(0, 0, 0); b.spin.set(0, 0, 0); b.turn.x = b.turn.z = 0 } }
            b.turn.x += b.spin.x * dt; b.turn.y += b.spin.y * dt; b.turn.z += b.spin.z * dt; this.mesh.setMatrixAt(i, m.compose(b.p, q.setFromEuler(b.turn), s.copy(b.size).multiplyScalar(Math.min(1, (b.life - b.age) * 3)))); this.mesh.setColorAt(i, (b as Bit & { c: THREE.Color }).c)
        })
        this.mesh.count = this.bits.length; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
        this.lit = this.lit.filter((o) => (o.age += dt) < o.life); const line = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute; this.lit.forEach((o, i) => { o.v.y -= 11 * dt; o.p.addScaledVector(o.v, dt); if (o.p.y < 0.1) { o.p.y = 0.1; o.v.y = Math.abs(o.v.y) * 0.4 } line.setXYZ(i * 2, o.p.x, o.p.y, o.p.z); line.setXYZ(i * 2 + 1, o.p.x - o.v.x * 0.035, o.p.y - o.v.y * 0.035, o.p.z - o.v.z * 0.035) }); this.sparks.geometry.setDrawRange(0, this.lit.length * 2); this.sparks.visible = this.lit.length > 0; line.needsUpdate = true
    }
}
