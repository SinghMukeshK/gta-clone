import * as THREE from 'three'
import { painted } from './mesh.ts'
import { buildBody, type Look, type Detail } from './body.ts'
import { RAPIER, GROUP, GRAVITY, STEP, Track, damp, turnTo } from './physics.ts'

export type { Look }
type Part = 'hips' | 'spine' | 'head' | 'armL' | 'armR' | 'foreL' | 'foreR' | 'legL' | 'legR' | 'shinL' | 'shinR'
type V3 = [number, number, number]
/** at: the joint, inside its parent. mid: middle of the part, from the joint. bend: a hinge with these limits; without it, a ball joint. */
const PARTS: Record<Part, { parent?: Part; at: V3; mid: V3; mass: number; bend?: [number, number] }> = {
    hips: { at: [0, 0.92, 0], mid: [0, 0.02, 0], mass: 12 },
    spine: { parent: 'hips', at: [0, 0.1, 0], mid: [0, 0.24, 0], mass: 24, bend: [-0.5, 1.1] },
    head: { parent: 'spine', at: [0, 0.52, 0], mid: [0, 0.14, 0], mass: 5, bend: [-0.7, 0.7] },
    armL: { parent: 'spine', at: [0.235, 0.42, 0], mid: [0, -0.14, 0], mass: 3 },
    armR: { parent: 'spine', at: [-0.235, 0.42, 0], mid: [0, -0.14, 0], mass: 3 },
    foreL: { parent: 'armL', at: [0, -0.28, 0], mid: [0, -0.15, 0], mass: 2, bend: [-2.3, 0] },
    foreR: { parent: 'armR', at: [0, -0.28, 0], mid: [0, -0.15, 0], mass: 2, bend: [-2.3, 0] },
    legL: { parent: 'hips', at: [0.1, -0.04, 0], mid: [0, -0.21, 0], mass: 8 },
    legR: { parent: 'hips', at: [-0.1, -0.04, 0], mid: [0, -0.21, 0], mass: 8 },
    shinL: { parent: 'legL', at: [0, -0.42, 0], mid: [0, -0.21, 0], mass: 5, bend: [0, 2.3] },
    shinR: { parent: 'legR', at: [0, -0.42, 0], mid: [0, -0.21, 0], mass: 5, bend: [0, 2.3] },
}
const NAMES = Object.keys(PARTS) as Part[]
const HALF = 0.55, RADIUS = 0.3, MIDDLE = HALF + RADIUS

/** The joints of a body. */
function skeleton() {
    const root = new THREE.Group(), joint = {} as Record<Part, THREE.Bone>
    for (const n of NAMES) { const j = joint[n] = new THREE.Bone(), p = PARTS[n]; j.position.set(...p.at); (p.parent ? joint[p.parent] : root).add(j) }
    return { root, joint }
}

const skins = new Map<string, THREE.BufferGeometry>()
const skin = (look: Look, detail: Detail) => { const key = detail + JSON.stringify(look); let g = skins.get(key); if (!g) skins.set(key, g = buildBody(look, NAMES, detail)); return g }
/** Somebody who only stands there, for a picture. */
export function standing(look: Look) { const { root, joint } = figure(look, 0); joint.armL.rotation.z = 0.09; joint.armR.rotation.z = -0.09; return root }
/** The whole body as one shape that bends with the joints: one thing to draw for each person. */
function figure(look: Look, detail: Detail) {
    const { root, joint } = skeleton(); root.updateMatrixWorld(true)
    const mesh = new THREE.SkinnedMesh(skin(look, detail), painted); mesh.castShadow = true; mesh.frustumCulled = false; root.add(mesh); mesh.bind(new THREE.Skeleton(NAMES.map((n) => joint[n]))); return { root, joint, mesh }
}
const NEAR = 13 // from here on people are drawn with fewer triangles

const seats = new Map<string, THREE.BufferGeometry>()
/** Somebody at the wheel: one still figure, with no physics of its own. */
export function seated(look: Look) {
    const lod = new THREE.LOD(); for (const detail of [1, 2] as const) {
        const key = detail + JSON.stringify(look); let g = seats.get(key)
        if (!g) {
            const { root, joint, mesh } = figure(look, detail), bend = (n: Part, x: number, y = 0) => joint[n].rotation.set(x, y, 0, 'YXZ')
            bend('spine', 0.08); for (const n of ['L', 'R'] as const) { bend(`leg${n}`, -1.45, n === 'L' ? 0.15 : -0.15); bend(`shin${n}`, 1.35); bend(`arm${n}`, -0.95); bend(`fore${n}`, -0.35) }
            root.updateMatrixWorld(true); mesh.skeleton.update(); seats.set(key, g = mesh.geometry.clone()); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); const p = g.getAttribute('position'), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { mesh.applyBoneTransform(i, v.fromBufferAttribute(p, i)); p.setXYZ(i, v.x, v.y, v.z) } g.computeVertexNormals(); mesh.skeleton.dispose()
        }
        lod.addLevel(new THREE.Mesh(g, painted), detail === 1 ? 0 : 9)
    }
    return lod
}

export class Person {
    root: THREE.Group; joint: Record<Part, THREE.Bone>; mesh: THREE.SkinnedMesh; name = ''
    world: RAPIER.World; isPlayer: boolean
    body: RAPIER.RigidBody; capsule: RAPIER.Collider; mover: RAPIER.KinematicCharacterController
    pos = new THREE.Vector3(); last = new THREE.Vector3() // feet
    vel = new THREE.Vector3(); yaw = 0; grounded = true
    astride = false // rides with the legs on both sides, as on a bike
    state: 'up' | 'down' | 'rising' | 'riding' = 'up'
    doing: '' | 'cook' | 'eat' | 'sit' | 'type' | 'fix' | 'pray' | 'train' | 'talk' | /** in a cabin; with the arms up; on a wooden horse */ 'ride' | 'cheer' | 'horse' = '' // what the hands do while standing, or on a chair
    strolling = false; /** how far the pedals have turned, on a cycle */ pedal: number | null = null // strolling: on foot inside a train, which carries this person; somebody else knows where
    lying = false // on a bed; the state is 'riding' then, as nobody bumps into who lies there
    depth = 0 // of the water around the feet
    sure = false // cheat code: jumps high, and always lands on the feet
    landing = 0 // speed of the last landing, for the camera
    private rag: Partial<Record<Part, Track>> | null = null
    private downFor = 0; private still = 0; private rising = 0; private stride = 0
    private beat = 0; private punching = 0; private fist: 'L' | 'R' = 'R'

    constructor(scene: THREE.Object3D, world: RAPIER.World, look: Look, at: THREE.Vector3, isPlayer = false) {
        this.world = world; this.isPlayer = isPlayer
        const { root, joint, mesh } = figure(look, isPlayer ? 0 : 2); this.look = look; if (!isPlayer) skin(look, 1); this.root = root; this.mesh = mesh; this.joint = joint; scene.add(root)
        for (const n of NAMES) joint[n].rotation.order = 'YXZ'
        this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y + MIDDLE, at.z))
        this.capsule = world.createCollider(RAPIER.ColliderDesc.capsule(HALF, RADIUS).setCollisionGroups(isPlayer ? GROUP.player : GROUP.npc), this.body)
        this.mover = world.createCharacterController(0.02)
        this.mover.enableAutostep(0.35, 0.15, true); this.mover.enableSnapToGround(0.3); this.mover.setMaxSlopeClimbAngle(0.87)
        this.mover.setApplyImpulsesToDynamicBodies(true); this.mover.setCharacterMass(isPlayer ? 70 : 20)
        this.place(at)
    }

    /** Other clothes. */
    wear(look: Look) { this.look = look; this.mesh.geometry = skin(look, this.isPlayer ? 0 : this.detail) }
    private look: Look; private detail: 1 | 2 = 2
    /** Close to the player people are drawn in full. */
    seen(far: number) { const d = far < (this.detail === 1 ? NEAR + 2 : NEAR) ? 1 : 2; if (d !== this.detail) { this.detail = d; this.mesh.geometry = skin(this.look, d) } }

    place(at: THREE.Vector3) {
        this.pos.copy(at); this.last.copy(at)
        this.body.setTranslation({ x: at.x, y: at.y + MIDDLE, z: at.z }, true); this.body.setNextKinematicTranslation({ x: at.x, y: at.y + MIDDLE, z: at.z })
    }

    /** Whether the water carries this person. */
    get swims() { return this.depth > 0.75 }
    /** surface: how high the water stands here; null on dry land. Water breaks a fall. */
    wade(surface: number | null) { this.depth = surface === null ? 0 : Math.max(0, surface - this.pos.y); if (this.depth > 0.2) this.vel.y = Math.max(this.vel.y, -2.5) }

    /** One step on foot. want: speed over the ground. */
    walk(want: THREE.Vector3, jump = false) {
        if (this.state !== 'up') return
        const grip = this.grounded ? 14 : 3
        this.vel.x = damp(this.vel.x, want.x, grip, STEP); this.vel.z = damp(this.vel.z, want.z, grip, STEP)
        this.vel.y = Math.max(this.vel.y - GRAVITY * 1.3 * STEP, -40)
        if (jump) { this.vel.y = this.sure ? 15 : 6.4; this.grounded = false }
        if (want.lengthSq() > 0.05 && this.punching <= 0) this.yaw = turnTo(this.yaw, Math.atan2(want.x, want.z), 13, STEP)
        const ask = { x: this.vel.x * STEP, y: this.vel.y * STEP, z: this.vel.z * STEP }
        this.mover.computeColliderMovement(this.capsule, ask, undefined, this.isPlayer ? GROUP.player : GROUP.npc)
        const got = this.mover.computedMovement(), falling = -this.vel.y, was = this.grounded
        this.grounded = this.mover.computedGrounded() && this.vel.y <= 0
        this.last.copy(this.pos); this.pos.add(got as THREE.Vector3)
        this.body.setNextKinematicTranslation({ x: this.pos.x, y: this.pos.y + MIDDLE, z: this.pos.z })
        if (this.grounded) {
            this.landing = was ? 0 : falling
            this.vel.y = -1
            if (!was && falling > 13 && !this.sure) this.knock(new THREE.Vector3(this.vel.x, -3, this.vel.z))
        } else if (got.y < ask.y * 0.5 && this.vel.y > 0) this.vel.y = 0 // head against something
    }

    /** Far from the player: goes along without feeling for walls and steps, which costs most. */
    glide(want: THREE.Vector3) {
        this.vel.x = want.x; this.vel.z = want.z; if (want.lengthSq() > 0.05) this.yaw = turnTo(this.yaw, Math.atan2(want.x, want.z), 8, STEP)
        this.last.copy(this.pos); this.pos.x += want.x * STEP; this.pos.z += want.z * STEP; this.body.setNextKinematicTranslation({ x: this.pos.x, y: this.pos.y + MIDDLE, z: this.pos.z }); this.grounded = true
    }

    /** Takes the person out of the game, until place() and back(). */
    stow() { if (this.rag) { for (const n of NAMES) this.world.removeRigidBody(this.rag[n]!.body); this.rag = null } this.state = 'up'; this.capsule.setEnabled(false); this.root.visible = false }
    back(at: THREE.Vector3) { this.capsule.setEnabled(true); this.root.visible = true; this.state = 'up'; this.vel.set(0, 0, 0); this.place(at) }

    punch() { if (this.state !== 'up' || this.punching > 0.1) return false; this.punching = 0.32; this.fist = this.fist === 'L' ? 'R' : 'L'; return true }
    /** True on the single step in which the fist lands. */
    fistLands() { return this.punching <= 0.22 && this.punching + STEP > 0.22 }

    /** Falls over: every part becomes a loose body that starts from the current pose. */
    knock(speed: THREE.Vector3, hit?: THREE.Vector3) {
        if (this.rag) return
        this.root.position.copy(this.state === 'riding' ? this.root.position : this.pos); this.root.updateMatrixWorld(true)
        const rag: Partial<Record<Part, Track>> = {}, p = new THREE.Vector3(), q = new THREE.Quaternion()
        for (const n of NAMES) {
            const part = PARTS[n], j = this.joint[n]; j.getWorldQuaternion(q); p.set(...part.mid); j.localToWorld(p)
            const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q)
                .setLinvel(speed.x, speed.y, speed.z).setAngularDamping(1.6).setLinearDamping(0.1).setCcdEnabled(n === 'hips' || n === 'spine'))
            const shape = n === 'hips' ? RAPIER.ColliderDesc.cuboid(0.16, 0.1, 0.11) : n === 'spine' ? RAPIER.ColliderDesc.cuboid(0.19, 0.23, 0.12)
                : n === 'head' ? RAPIER.ColliderDesc.ball(0.13) : n.startsWith('arm') ? RAPIER.ColliderDesc.capsule(0.09, 0.055)
                    : n.startsWith('fore') ? RAPIER.ColliderDesc.capsule(0.1, 0.05) : n.startsWith('leg') ? RAPIER.ColliderDesc.capsule(0.13, 0.08) : RAPIER.ColliderDesc.capsule(0.15, 0.065)
            this.world.createCollider(shape.setMass(part.mass).setFriction(0.8).setRestitution(0.1).setCollisionGroups(GROUP.rag), body)
            rag[n] = new Track(body)
            if (part.parent) {
                const up = PARTS[part.parent], a = { x: part.at[0] - up.mid[0], y: part.at[1] - up.mid[1], z: part.at[2] - up.mid[2] }, b = { x: -part.mid[0], y: -part.mid[1], z: -part.mid[2] }
                const above = rag[part.parent]!.body
                if (part.bend) (this.world.createImpulseJoint(RAPIER.JointData.revolute(a, b, { x: 1, y: 0, z: 0 }), above, body, true) as RAPIER.RevoluteImpulseJoint).setLimits(...part.bend)
                else this.world.createImpulseJoint(RAPIER.JointData.spherical(a, b), above, body, true)
            }
        }
        if (hit) { rag.spine!.body.applyImpulse(hit, true); rag.head!.body.applyImpulse(hit.clone().multiplyScalar(0.18), true) }
        this.rag = rag; this.state = 'down'; this.downFor = this.still = 0; this.punching = 0; this.capsule.setEnabled(false)
    }

    /** Where the person is now, also while lying down. */
    centre(out = new THREE.Vector3()) {
        if (this.rag) return out.copy(this.rag.hips!.body.translation() as THREE.Vector3)
        if (this.state === 'riding' && (this.lying || !this.doing)) return out.copy(this.root.position)
        return out.copy(this.pos).setY(this.pos.y + 0.9)
    }

    /** After the physics step. */
    after() {
        if (this.state === 'rising' && (this.rising -= STEP) <= 0) this.state = 'up'
        if (this.punching > 0) this.punching -= STEP
        if (!this.rag) return
        for (const n of NAMES) this.rag[n]!.save()
        this.downFor += STEP
        const v = this.rag.hips!.body.linvel()
        this.still = Math.hypot(v.x, v.y, v.z) < 0.6 ? this.still + STEP : 0
        if (this.downFor > 1.4 && this.still > 0.4 || this.downFor > 7) this.getUp()
    }

    private getUp() {
        const hips = this.centre()
        this.pose(1) // the lying pose stays on the model, and draw() moves it to standing from there
        const flat = new THREE.Vector3(0, 1, 0).applyQuaternion(this.joint.spine.getWorldQuaternion(new THREE.Quaternion()))
        const at = this.freeSpot(hips)
        this.rag && NAMES.forEach((n) => this.world.removeRigidBody(this.rag![n]!.body)); this.rag = null
        const p = new THREE.Vector3(), q = new THREE.Quaternion(); this.joint.hips.getWorldPosition(p); this.joint.hips.getWorldQuaternion(q)
        this.yaw = Math.atan2(flat.x, flat.z); this.place(at); this.vel.set(0, 0, 0); this.grounded = true
        this.root.position.copy(at); this.root.rotation.set(0, this.yaw, 0); this.root.updateMatrixWorld(true)
        this.joint.hips.position.copy(this.root.worldToLocal(p)); this.joint.hips.quaternion.copy(this.root.quaternion.clone().invert().multiply(q))
        this.capsule.setEnabled(true); this.state = 'rising'; this.rising = 0.9
    }

    /** The nearest place with room to stand. */
    freeSpot(near: THREE.Vector3) {
        const shape = new RAPIER.Capsule(HALF, RADIUS), none = { x: 0, y: 0, z: 0, w: 1 }
        for (const r of [0, 0.35, 0.7, 1.1, 1.6]) for (let i = 0; i < (r ? 8 : 1); i++) {
            const x = near.x + Math.cos(i * Math.PI / 4) * r, z = near.z + Math.sin(i * Math.PI / 4) * r
            const down = this.world.castRay(new RAPIER.Ray({ x, y: near.y + 0.4, z }, { x: 0, y: -1, z: 0 }), 30, true, undefined, GROUP.onlyWorld)
            const y = down ? near.y + 0.4 - down.timeOfImpact : 0
            if (!this.world.intersectionWithShape({ x, y: y + MIDDLE + 0.04, z }, none, shape, undefined, GROUP.onlyWorld)) return new THREE.Vector3(x, y + 0.02, z)
        }
        return new THREE.Vector3(near.x, 0.2, near.z)
    }

    ride() { this.state = 'riding'; this.capsule.setEnabled(false); this.vel.set(0, 0, 0) }
    stepOut(at: THREE.Vector3, yaw: number) { this.state = 'up'; this.capsule.setEnabled(true); this.place(at); this.yaw = yaw; this.grounded = true }

    /** Goes along a way that is known to be free, or stands there; somebody else knows where. */
    carry(at: THREE.Vector3, yaw: number, speed: number) { if (this.state !== 'up') { this.state = 'up'; this.lying = false; this.capsule.setEnabled(true) } this.last.copy(this.pos); this.pos.copy(at); this.yaw = yaw; this.vel.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed); this.grounded = true; this.body.setNextKinematicTranslation({ x: at.x, y: at.y + MIDDLE, z: at.z }) }
    /** On a chair, or in a bed: root is where the model stands, which is below the floor for somebody who sits. */
    rest(root: THREE.Vector3, turn: THREE.Quaternion, doing: Person['doing'], lying = false, floor = root) { this.ride(); this.lying = lying; this.doing = doing; this.root.position.copy(root); this.root.quaternion.copy(turn); this.pos.copy(floor); this.last.copy(floor) }
    /** Up from there. */
    stand(at: THREE.Vector3, yaw: number) { this.lying = false; this.doing = ''; this.stepOut(at, yaw) }

    /** Puts the model on the loose bodies. */
    private pose(a: number) {
        const p = new THREE.Vector3(), q = new THREE.Quaternion(), above = new THREE.Quaternion()
        this.root.updateMatrixWorld(true)
        for (const n of NAMES) {
            this.rag![n]!.read(a, p, q); const j = this.joint[n]
            if (n === 'hips') { p.sub(new THREE.Vector3(...PARTS.hips.mid).applyQuaternion(q)); j.position.copy(this.root.worldToLocal(p)) }
            j.parent!.getWorldQuaternion(above); j.quaternion.copy(above.invert().multiply(q)); j.updateMatrixWorld(true)
        }
    }

    draw(a: number, dt: number) {
        if (this.rag) return this.pose(a)
        const J = this.joint, riding = this.state === 'riding' && !this.strolling
        if (!riding && !this.strolling) { this.root.position.lerpVectors(this.last, this.pos, a); this.root.rotation.set(0, this.yaw, 0) }
        const speed = Math.hypot(this.vel.x, this.vel.z), run = Math.min(1, speed / 6.5), move = Math.min(1, speed / 2.5)
        this.stride += dt * (2.2 + speed * 1.55) * (speed > 0.15 ? 1 : 0)
        const s = Math.sin(this.stride), c = Math.cos(this.stride), swing = move * (0.5 + run * 0.5)
        const rate = this.state === 'rising' ? 5 : this.punching > 0 ? 38 : 20
        const to = (n: Part, x: number, y = 0, z = 0) => J[n].quaternion.slerp(Q.setFromEuler(E.set(x, y, z, 'YXZ')), 1 - Math.exp(-rate * dt))
        let high = 0.92 + Math.abs(c) * 0.05 * swing - 0.03 * swing
        if (this.lying) {
            high = 0.92; to('hips', 0); to('spine', 0.04); to('head', 0.22)
            for (const n of ['L', 'R'] as const) { const s = n === 'L' ? 1 : -1; to(`leg${n}`, 0, 0, s * 0.06); to(`shin${n}`, 0.04); to(`arm${n}`, -0.06, 0, s * 0.22); to(`fore${n}`, -0.25) }
        } else if (riding) {
            high = 0.92; const bike = this.astride; to('hips', bike ? 0.15 : 0); to('spine', bike ? 0.5 : 0.08); to('head', bike ? -0.45 : 0)
            if (this.doing === 'horse') { to('spine', 0.1); for (const n of ['L', 'R'] as const) { const s = n === 'L' ? 1 : -1; to(`leg${n}`, -0.95, 0, s * 0.42); to(`shin${n}`, 1.05); to(`arm${n}`, -1.15, -s * 0.18); to(`fore${n}`, -0.35) } }
            else if (this.doing === 'cheer') { this.beat += dt; const b = this.beat; for (const n of ['L', 'R'] as const) { const s = n === 'L' ? 1 : -1; to(`leg${n}`, -1.45, s * 0.1); to(`shin${n}`, 1.25); to(`arm${n}`, -2.85 + Math.sin(b * 6 + s) * 0.1, 0, s * (0.24 + Math.sin(b * 7) * 0.05)); to(`fore${n}`, -0.18) } }
            else if (bike) for (const n of ['L', 'R'] as const) { const s = n === 'L' ? 1 : -1; const p = this.pedal === null ? 0 : Math.sin(this.pedal + (s > 0 ? 0 : Math.PI)) * 0.32; to(`leg${n}`, -1.3 + p, s * (this.pedal === null ? 0.4 : 0.2)); to(`shin${n}`, 1.75 - p * 0.8); to(`arm${n}`, -1.35, s * 0.1); to(`fore${n}`, -0.3) } else
            for (const n of ['L', 'R'] as const) {
                const s = n === 'L' ? 1 : -1, d = this.doing; { const p = riding && this.pedal !== null ? Math.sin(this.pedal + (s > 0 ? 0 : Math.PI)) * 0.26 : 0; to(`leg${n}`, -1.45 + p, s * 0.15); to(`shin${n}`, this.pedal !== null && riding ? 1 - p * 0.8 : 1.35) } if (d && n === 'L') this.beat += dt; const b = this.beat
                if (d === 'type') { to(`arm${n}`, -0.62 + Math.sin(b * 17 + s) * 0.03, s * 0.1); to(`fore${n}`, -0.95 + Math.sin(b * 23 + s * 2) * 0.07) }
                else if (d === 'eat' && n === 'R') { const up = 0.5 - 0.5 * Math.cos(b * 2.6); to('armR', -0.62 - up * 0.3, 0.2 * up); to('foreR', -0.9 - up * 1.35) }
                else if (d) { to(`arm${n}`, -0.42, s * 0.05); to(`fore${n}`, -0.72, 0, -s * 0.25) } else { to(`arm${n}`, -0.95, s * 0.1); to(`fore${n}`, -0.35) }
            }
        } else if (this.swims) { // crawling along at the surface, or standing and paddling
            this.beat += dt; const b = this.beat, on = speed > 0.5, side = (n: 'L' | 'R') => n === 'L' ? 1 : -1; high = on ? this.depth - 0.1 : 0.92; to('hips', on ? 1.38 : 0.05, 0, on ? Math.sin(b * 4) * 0.16 : 0); to('spine', on ? 0.05 : 0.08); to('head', on ? -0.75 : 0)
            for (const n of ['L', 'R'] as const) { const s = side(n), a = b * 4 + (s > 0 ? Math.PI : 0); if (on) { to(`arm${n}`, -a, 0, s * 0.12); to(`fore${n}`, -0.35 - 0.4 * Math.max(0, Math.sin(a))); to(`leg${n}`, Math.sin(b * 11) * s * 0.28); to(`shin${n}`, 0.18 + Math.max(0, -Math.sin(b * 11) * s) * 0.35) } else { to(`arm${n}`, -0.5 + Math.sin(b * 3) * 0.25, 0, s * (0.95 + Math.cos(b * 3) * 0.2)); to(`fore${n}`, -0.5); to(`leg${n}`, -0.15 + Math.sin(b * 3 + s) * 0.2, 0, s * 0.1); to(`shin${n}`, 0.35) } }
        } else if (!this.grounded) {
            to('hips', 0.1); to('spine', 0.15); to('head', 0); to('legL', -0.9); to('shinL', 1.2); to('legR', 0.15); to('shinR', 0.7)
            to('armL', -0.5, 0, 0.9); to('armR', -0.5, 0, -0.9); to('foreL', -0.6); to('foreR', -0.6)
        } else {
            const hit = this.punching > 0.1 ? (this.fist === 'L' ? -1 : 1) : 0
            to('hips', 0, s * 0.12 * swing); to('spine', 0.05 + run * 0.2, -s * 0.2 * swing + hit * 0.55); to('head', -run * 0.12, -hit * 0.5)
            to('legL', -s * 0.95 * swing); to('legR', s * 0.95 * swing)
            to('shinL', 0.05 + Math.max(0, c) * 1.5 * swing); to('shinR', 0.05 + Math.max(0, -c) * 1.5 * swing)
            const guard = this.punching > 0
            for (const n of ['L', 'R'] as const) {
                const side = n === 'L' ? 1 : -1
                if (hit && this.fist === n) { to(`arm${n}`, -1.55, 0, 0); to(`fore${n}`, 0) }
                else if (guard) { to(`arm${n}`, -0.7, 0, side * 0.15); to(`fore${n}`, -1.9) }
                else if (this.doing === 'pray') { to(`arm${n}`, -0.62, -side * 0.32); to(`fore${n}`, -1.75, 0, -side * 0.25) }
                else if (this.doing === 'train') { if (n === 'L') this.beat += dt; const up = 0.5 - 0.5 * Math.cos(this.beat * 3 + side); to(`arm${n}`, -0.15, 0, side * 0.12); to(`fore${n}`, -0.35 - up * 1.8) }
                else if (this.doing === 'fix' || this.doing === 'talk') { if (n === 'R') { this.beat += dt; const b = this.beat, up = this.doing === 'fix' ? Math.max(0, Math.sin(b * 7)) : 0.5 + 0.5 * Math.sin(b * 3.2); to('armR', -0.85 - up * (this.doing === 'fix' ? 0.55 : 0.1)); to('foreR', -0.6 - up * 0.9) } else if (this.doing === 'fix') { to('armL', -0.95, -0.15); to('foreL', -0.7) } else { to('armL', 0, 0, 0.09); to('foreL', -0.2) } }
                else if (this.doing && n === 'R') { this.beat += dt; const b = this.beat; if (this.doing === 'cook') { to('armR', -0.95 + Math.sin(b * 5) * 0.06, 0.1 + Math.cos(b * 5) * 0.1); to('foreR', -0.75) } else { const up = 0.5 - 0.5 * Math.cos(b * 5.2); to('armR', -0.75 - up * 0.35, 0.25 * up); to('foreR', -0.8 - up * 1.75) } }
                else if (this.doing === 'cook') { to('armL', -0.75, -0.1); to('foreL', -0.9) }
                else { to(`arm${n}`, side * s * 0.8 * swing, 0, side * 0.09); to(`fore${n}`, -0.18 - run * 1.25) }
            }
        }
        const k = 1 - Math.exp(-rate * dt); J.hips.position.x += (0 - J.hips.position.x) * k; J.hips.position.z += (0 - J.hips.position.z) * k; J.hips.position.y += (high - J.hips.position.y) * k
    }
}
const Q = new THREE.Quaternion(), E = new THREE.Euler()
