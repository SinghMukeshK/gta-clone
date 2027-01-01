import * as THREE from 'three'
import type { Sky } from './sky.ts'
import type { Game } from './game.ts'

export type Level = 'light' | 'medium' | 'high'
const LEVELS: Record<Level, { pixels: number; far: number; shadow: number; people: number; drivers: number; plain: boolean }> = {
    high: { pixels: 1.75, far: 640, shadow: 2048, people: 30, drivers: 14, plain: false },
    medium: { pixels: 1.25, far: 420, shadow: 1024, people: 22, drivers: 11, plain: false },
    light: { pixels: 1, far: 260, shadow: 0, people: 13, drivers: 8, plain: true },
}

/** How much is drawn. On 'auto' it starts high and steps down while the pictures come too slowly. */
export class Quality {
    level: Level = 'high'; auto = true; far = 640
    private slow = 0; private wait = 2.5; private swaps = new Map<THREE.Material, THREE.MeshLambertMaterial>(); private seen = -1; private blobs: THREE.InstancedMesh
    private renderer: THREE.WebGLRenderer; private scene: THREE.Scene; private sky: Sky; private game: Game; private beams: THREE.Light; private haze: number
    constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, sky: Sky, game: Game, beams: THREE.Light) {
        this.renderer = renderer; this.scene = scene; this.sky = sky; this.game = game; this.beams = beams; this.haze = sky.fog.far
        const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64)
        this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }), 64); this.blobs.frustumCulled = false; this.blobs.visible = false; scene.add(this.blobs)
    }

    /** choice: a level, or 'auto'. */
    choose(choice: Level | 'auto') { this.auto = choice === 'auto'; this.wait = 2.5; this.slow = 0; this.set(choice === 'auto' ? 'high' : choice) }

    private set(level: Level) {
        this.level = level; const q = LEVELS[level], { sun, fog } = this.sky; this.renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixels)); this.renderer.setSize(innerWidth, innerHeight, false)
        this.far = Math.min(q.far, this.haze); fog.far = this.far; fog.near = Math.min(130, this.far * 0.35)
        sun.castShadow = q.shadow > 0; if (q.shadow && sun.shadow.mapSize.x !== q.shadow) { sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null }
        this.beams.visible = !q.plain; this.blobs.visible = q.plain; this.game.limit(q.people, q.drivers); this.seen = -1
    }

    /** Every picture; ms: how long the last one took. */
    frame(ms: number) {
        const plain = LEVELS[this.level].plain
        if (this.auto && this.level !== 'light' && (this.wait -= ms / 1000) < 0) { this.slow = ms > 27 ? this.slow + ms : Math.max(0, this.slow - ms * 1.5); if (this.slow > 1800) { this.slow = 0; this.wait = 2; this.set(this.level === 'high' ? 'medium' : 'light') } }
        if (this.scene.children.length !== this.seen) { this.seen = this.scene.children.length; this.swap(plain) }
        if (!plain) return
        for (const [a, b] of this.swaps) { const from = a as THREE.MeshStandardMaterial; b.emissiveIntensity = from.emissiveIntensity }
        // soft dark spots stand in for shadows
        let n = 0; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), put = (x: number, y: number, z: number, w: number, l: number, yaw: number) => { if (n < 64) this.blobs.setMatrixAt(n++, m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, yaw), new THREE.Vector3(w, 1, l))) }
        const { me, cars, driving, jobs } = this.game; for (const who of [...(driving ? [] : [me]), ...this.game.folk().map((w) => w.who), ...(jobs?.people() || [])]) if (who.root.visible) { const p = who.centre(); put(p.x, who.state === 'down' ? Math.max(0.03, p.y - 0.15) : who.pos.y + 0.03, p.z, 0.95, 0.95, 0) }
        for (const v of cars) { const p = v.parts.root.position; put(p.x, v.kind === 'heli' || v.kind === 'plane' ? 0.2 : p.y - v.rideHeight() + 0.17, p.z, v.spec.half[0] * 3, v.spec.half[2] * 2.7, v.yaw()) }
        this.blobs.count = n; this.blobs.instanceMatrix.needsUpdate = true
    }

    /** Simpler light on every surface, or the full one again. */
    private swap(plain: boolean) {
        this.scene.traverse((o) => {
            const mesh = o as THREE.Mesh; if (!mesh.isMesh || mesh === this.blobs || Array.isArray(mesh.material)) return
            if (!plain) { if (mesh.userData.full) { mesh.material = mesh.userData.full; delete mesh.userData.full } return }
            const from = mesh.material as THREE.MeshStandardMaterial; if (!from.isMeshStandardMaterial) return
            let to = this.swaps.get(from); if (!to) { to = new THREE.MeshLambertMaterial({ color: from.color, map: from.map, vertexColors: from.vertexColors, side: from.side, transparent: from.transparent, opacity: from.opacity, emissive: from.emissive, emissiveMap: from.emissiveMap, emissiveIntensity: from.emissiveIntensity }); if (from.userData.glow) { to.onBeforeCompile = from.onBeforeCompile; to.customProgramCacheKey = () => 'glowing, plain' } this.swaps.set(from, to) }
            mesh.userData.full = from; mesh.material = to
        })
    }
}
