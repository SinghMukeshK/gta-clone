import * as THREE from 'three'

type Star = { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; c: THREE.Color; size: number }
type Rocket = { p: THREE.Vector3; v: number; top: number; c: THREE.Color; kind: number }
const MOST = 3600, R = Math.random, COLOURS = [0xff4d4d, 0xffc53d, 0x4dff88, 0x4dc3ff, 0xd07bff, 0xff7bd0, 0xffffff, 0xff8a3d]

/** Fireworks over the city: rockets climb, burst, and rain down. */
export class Fireworks {
    left = 0 /* seconds to go */; private stars: Star[] = []; private rockets: Rocket[] = []; private next = 0
    private points: THREE.Points; private geo = new THREE.BufferGeometry(); private data = { position: new Float32Array(MOST * 3), tint: new Float32Array(MOST * 3), size: new Float32Array(MOST) }; private tall = { value: 700 }
    constructor(scene: THREE.Object3D) {
        this.geo.setAttribute('position', new THREE.BufferAttribute(this.data.position, 3)); this.geo.setAttribute('tint', new THREE.BufferAttribute(this.data.tint, 3)); this.geo.setAttribute('size', new THREE.BufferAttribute(this.data.size, 1))
        this.points = new THREE.Points(this.geo, new THREE.ShaderMaterial({ uniforms: { tall: this.tall }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
            vertexShader: 'attribute vec3 tint; attribute float size; uniform float tall; varying vec3 c; void main(){ c = tint; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = clamp(size * tall / max(1.0, -m.z), 1.5, 60.0); }',
            fragmentShader: 'varying vec3 c; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = max(0.0, 1.0 - d); gl_FragColor = vec4(c * (a * a + smoothstep(0.35, 0.0, d)), 1.0); }' }))
        this.points.frustumCulled = false; this.points.renderOrder = 4; this.points.visible = false; scene.add(this.points)
    }
    get busy() { return this.left > 0 || this.rockets.length > 0 || this.stars.length > 0 }
    start(seconds = 40) { this.left = seconds; this.next = 0 }
    stop() { this.left = 0; this.rockets.length = this.stars.length = 0; this.points.visible = false }

    /** yaw: where the player looks; they go up there. amount: fewer on slow devices. bang: told where one bursts. */
    frame(dt: number, near: THREE.Vector3, yaw: number, tall: number, amount: number, bang: (at: THREE.Vector3) => void) {
        if (!this.busy) { if (this.points.visible) this.points.visible = false; return } this.tall.value = tall
        if (this.left > 0) { this.left -= dt; if ((this.next -= dt) < 0) { this.next = this.left < 5 ? 0.16 : 0.35 + R() * 0.7; const a = yaw + (R() - 0.5) * 1.3, d = 110 + R() * 90; this.rockets.push({ p: new THREE.Vector3(near.x + Math.sin(a) * d, 4, near.z + Math.cos(a) * d), v: 48 + R() * 14, top: 52 + R() * 42, c: new THREE.Color(COLOURS[Math.floor(R() * COLOURS.length)]), kind: Math.floor(R() * 3) }) } }
        this.rockets = this.rockets.filter((r) => {
            r.p.y += r.v * dt; r.v -= 12 * dt; if (this.stars.length < MOST) this.stars.push({ x: r.p.x, y: r.p.y, z: r.p.z, vx: R() - 0.5, vy: -3, vz: R() - 0.5, age: 0, life: 0.5, c: new THREE.Color(0xffc27a), size: 1.4 })
            if (r.p.y < r.top && r.v > 6) return true
            const n = Math.round((r.kind === 1 ? 110 : 230) * amount), two = new THREE.Color(COLOURS[Math.floor(R() * COLOURS.length)]); for (let i = 0; i < n && this.stars.length < MOST; i++) { // ball, ring or a golden willow
                const u = r.kind === 1 ? (R() - 0.5) * 0.12 : R() * 2 - 1, a = R() * 6.283, k = Math.sqrt(1 - u * u), f = r.kind === 2 ? 14 + R() * 15 : 29 + R() * 6; this.stars.push({ x: r.p.x, y: r.p.y, z: r.p.z, vx: Math.cos(a) * k * f, vy: u * f + 3, vz: Math.sin(a) * k * f, age: 0, life: r.kind === 2 ? 2.4 + R() * 1.3 : 1.7 + R() * 1.1, c: r.kind === 2 ? new THREE.Color(0xffc24d) : i % 3 ? r.c : two, size: 2.3 })
            } bang(r.p); return false
        })
        const slow = Math.exp(-1.15 * dt); let n = 0; const { position, tint, size } = this.data
        this.stars = this.stars.filter((s) => (s.age += dt) < s.life)
        for (const s of this.stars) { s.vx *= slow; s.vy = s.vy * slow - 9 * dt; s.vz *= slow; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; const t = s.age / s.life, f = (1 - t) * (t > 0.6 ? 0.55 + R() * 0.6 : 1); position[n * 3] = s.x; position[n * 3 + 1] = s.y; position[n * 3 + 2] = s.z; tint[n * 3] = s.c.r * f; tint[n * 3 + 1] = s.c.g * f; tint[n * 3 + 2] = s.c.b * f; size[n++] = s.size }
        this.points.visible = n > 0; this.geo.setDrawRange(0, n); for (const k of ['position', 'tint', 'size']) this.geo.getAttribute(k).needsUpdate = true
    }
}
