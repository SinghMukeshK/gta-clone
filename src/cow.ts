import * as THREE from 'three'
import { RAPIER, GROUP, STEP, Track, turnTo } from './physics.ts'
import { join, painted, type Piece } from './mesh.ts'

type V3 = [number, number, number]
function model(hide: number) {
    const root = new THREE.Group(), pill = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 5, 12), dark = 0x3a2c24, p = (geo: THREE.BufferGeometry, color: number, at: V3, scale: V3 = [1, 1, 1], turn: V3 = [0, 0, 0]): Piece => ({ geo, color, at, scale, turn })
    const mesh = (parts: Piece[], at: V3) => { const o = new THREE.Mesh(join(parts), painted); o.position.set(...at); o.castShadow = o.receiveShadow = true; root.add(o); return o }
    mesh([p(pill(0.34, 0.85), hide, [0, 1.02, 0], [1, 1, 1.12], [Math.PI / 2, 0, 0]), p(new THREE.SphereGeometry(0.2, 12, 9), hide, [0, 1.4, 0.45], [0.8, 0.9, 1.1]), p(new THREE.SphereGeometry(0.13, 10, 8), 0xd9a79a, [0, 0.72, -0.35]), p(pill(0.02, 0.7), hide, [0, 0.9, -0.84], [1, 1, 1], [0.12, 0, 0]), p(new THREE.SphereGeometry(0.05, 8, 6), dark, [0, 0.5, -0.9])], [0, 0, 0])
    const head = mesh([p(pill(0.15, 0.35), hide, [0, 0.02, 0.1], [1, 1, 1.3], [0.9, 0, 0]), p(pill(0.12, 0.2), hide, [0, 0.12, 0.42], [1, 1, 1], [1.9, 0, 0]), p(new THREE.SphereGeometry(0.1, 10, 8), 0x8d6f62, [0, 0.03, 0.6], [1.05, 0.85, 0.8]), p(pill(0.1, 0.28), hide, [0, -0.18, 0.06], [0.5, 1.2, 1]),
        ...[1, -1].flatMap((s) => [p(new THREE.ConeGeometry(0.035, 0.26, 8), 0xe6dcc4, [s * 0.1, 0.33, 0.27], [1, 1, 1], [-0.2, 0, -s * 0.35]), p(new THREE.SphereGeometry(0.08, 8, 6), hide, [s * 0.2, 0.17, 0.24], [1.3, 0.5, 0.7]), p(new THREE.SphereGeometry(0.022, 8, 6), 0x111111, [s * 0.115, 0.17, 0.42])]), p(new THREE.TorusGeometry(0.17, 0.018, 6, 20), 0xe58a1f, [0, -0.02, 0.05], [1, 1, 1], [0.7, 0, 0])], [0, 1.12, 0.68])
    const legs = ([[0.2, 0.52], [-0.2, 0.52], [0.2, -0.52], [-0.2, -0.52]] as const).map(([x, z]) => mesh([p(pill(0.075, 0.55), hide, [0, -0.36, 0]), p(new THREE.CylinderGeometry(0.075, 0.085, 0.1, 10), dark, [0, -0.72, 0])], [x, 0.78, z]))
    return { root, head, legs }
}

/** A cow does as she likes. Nobody hurts her: autos stop dead, and whoever hits her regrets it. */
export class Cow {
    body: RAPIER.RigidBody; track: Track; parts: ReturnType<typeof model>
    cross = 0; yaw: number
    private walk = 0; private left = 3; private stride = 0; private aim: number; private nod = 0
    constructor(scene: THREE.Object3D, world: RAPIER.World, at: THREE.Vector3, yaw: number, hide: number) {
        this.parts = model(hide); scene.add(this.parts.root); this.yaw = this.aim = yaw
        this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y + 0.1, at.z).enabledRotations(false, true, false).setLinearDamping(0.8).setAngularDamping(4))
        const add = (d: RAPIER.ColliderDesc, m: number) => world.createCollider(d.setMass(m).setFriction(0.3).setCollisionGroups(GROUP.prop), this.body)
        for (const z of [-0.55, 0.55]) add(RAPIER.ColliderDesc.ball(0.3).setTranslation(0, 0.3, z), 500); add(RAPIER.ColliderDesc.cuboid(0.32, 0.42, 0.85).setTranslation(0, 0.95, 0), 1600)
        this.track = new Track(this.body)
    }
    place(at: THREE.Vector3, yaw: number) { this.body.setTranslation({ x: at.x, y: at.y + 0.1, z: at.z }, true); this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.yaw = this.aim = yaw; this.cross = 0; this.track.save(); this.track.save() }
    pos() { return new THREE.Vector3().copy(this.body.translation() as THREE.Vector3) }

    /** Returns true in the step in which she butts the player. */
    step(player: THREE.Vector3) {
        const p = this.pos(); let butt = false; this.left -= STEP
        if (this.cross > 0) {
            this.cross -= STEP; const d = player.clone().sub(p).setY(0); this.aim = Math.atan2(d.x, d.z); this.walk = d.length() > 1.6 ? 4.2 : 0
            if (d.length() < 1.9 && this.cross < 3.5) { butt = true; this.cross = 0; this.nod = 1; this.walk = 0; this.left = 3 }
        } else if (this.left < 0) { this.left = 4 + Math.random() * 9; this.walk = Math.random() < 0.45 ? 0.55 : 0; if (this.walk) this.aim = this.yaw + (Math.random() - 0.5) * 2.4 }
        this.yaw = turnTo(this.yaw, this.aim, this.cross > 0 ? 6 : 1.2, STEP); this.body.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw), true)
        const v = this.body.linvel(), to = { x: Math.sin(this.yaw) * this.walk, z: Math.cos(this.yaw) * this.walk }, k = Math.hypot(v.x - to.x, v.z - to.z) > 5 ? 0.02 : 0.12
        this.body.setLinvel({ x: v.x + (to.x - v.x) * k, y: v.y, z: v.z + (to.z - v.z) * k }, true); return butt
    }
    draw(a: number, dt: number) {
        this.track.read(a, this.parts.root.position, this.parts.root.quaternion); const v = this.body.linvel(), s = Math.min(4.5, Math.hypot(v.x, v.z)); this.stride += dt * s * 3.2; this.nod = Math.max(0, this.nod - dt * 2.5)
        this.parts.legs.forEach((l, i) => { l.rotation.x = Math.sin(this.stride + (i === 0 || i === 3 ? 0 : Math.PI)) * Math.min(0.5, s * 0.35) })
        this.parts.head.rotation.x = Math.sin(performance.now() / 900 + this.yaw) * 0.07 + Math.sin(this.nod * Math.PI) * 0.8
    }
}
