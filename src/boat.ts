import * as THREE from 'three'
import { RAPIER, STEP, clamp, damp } from './physics.ts'
import { Vehicle } from './vehicle.ts'

/** How high the sea is, and where boats may go: how far east (away from the stones), and the ends of the bay. */
export const SEA = -1.9
export type Waters = { east(z: number): number; x0: number; z0: number; z1: number }
const UP = new THREE.Vector3(0, 1, 0)
const foam = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, vertexColors: true, depthWrite: false, side: THREE.DoubleSide })

/** A boat: it floats, rocks on the waves, and glides on for a while. With nobody in it, it stays at its rope. */
export class Boat extends Vehicle {
    /** at the end of the bay, held back */ edge = false
    private clock = Math.random() * 20; private waters: Waters; private rope: { x: number; z: number; yaw: number }; private wake: THREE.Mesh
    constructor(scene: THREE.Object3D, world: RAPIER.World, kind: 'pedalo' | 'motorboat', at: THREE.Vector3, yaw: number, colour: number, waters: Waters) {
        super(scene, world, kind, at, yaw, colour); this.waters = waters; this.rope = { x: at.x, z: at.z, yaw }; this.body.setGravityScale(0, true)
        // foam behind it: three trails that spread out and fade away
        const [w, , l] = this.spec.half, g = new THREE.BufferGeometry(), pos: number[] = [], col: number[] = [], trail = (x0: number, x1: number, wide: number) => { const n = 6, at = (t: number, e: number): number[] => [x0 + (x1 - x0) * t + e * wide * (0.35 + t), 0, -l * (0.8 + t * 3.2)], put = (t: number, e: number) => { pos.push(...at(t, e)); col.push(1, 1, 1, (e ? 0 : 1) * (1 - t)) }; for (let i = 0; i < n; i++) for (const e of [-1, 1]) { const a = i / n, b = (i + 1) / n; put(a, 0); put(b, 0); put(b, e); put(a, 0); put(b, e); put(a, e) } }
        trail(0, 0, w * 1.1); trail(w * 0.8, w * 2.4, w * 0.8); trail(-w * 0.8, -w * 2.4, w * 0.8); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.wake = new THREE.Mesh(g, foam.clone()); scene.add(this.wake); this.shift(at, yaw)
    }
    /** Puts it on the water there; the height does not matter. */
    shift(at: THREE.Vector3, yaw: number) { super.shift(new THREE.Vector3(at.x, SEA - this.rideHeight() - 0.1, at.z), yaw); this.rope = { x: at.x, z: at.z, yaw } }
    stow() { super.stow(); this.wake.visible = false }
    /** It never burns or sinks: after too many knocks it is only slower. */
    strike(way: THREE.Vector3, hard: number) { this.harm = Math.min(this.harm, 0.3); super.strike(way, Math.min(hard, 18)); this.harm = Math.min(this.harm, 0.5) }

    /** gas and turn: -1 to 1. hold: nobody is in it. */
    drive(gas: number, turn: number, _drift: boolean, hold = 0) {
        const { body, spec, waters, rope } = this, p = body.translation(), v = body.linvel(), yaw = this.yaw(), fx = Math.sin(yaw), fz = Math.cos(yaw), top = spec.top * this.boost, free = !hold, pedals = this.kind === 'pedalo'; this.clock += STEP; this.gas = free ? gas : 0; this.steer = damp(this.steer, free ? turn * spec.lock : 0, 5, STEP)
        const now = v.x * fx + v.z * fz, aside = v.x * fz - v.z * fx, fast = clamp(now / spec.top, -0.4, 1.3); let x: number, z: number, rate: number
        if (free) {
            const want = gas * (gas > 0 ? top * (1 - this.harm * 0.35) : top * 0.35), pull = (gas ? spec.pull : 0.25 + Math.abs(now) * 0.28) * STEP, s = now + clamp(want - now, -pull, pull), o = aside * (1 - 1.7 * STEP); x = fx * s + fz * o; z = fz * s - fx * o
            rate = this.steer / spec.lock * (pedals ? 0.75 * (now < -0.3 ? -1 : 1) : 0.95 * clamp(Math.abs(now) / 5, gas ? 0.3 : 0.1, 1) * (now < -0.3 ? -1 : 1)); rope.x = p.x; rope.z = p.z; rope.yaw = yaw
        } else { const k = 1 - Math.exp(-2.5 * STEP); x = v.x + (clamp((rope.x - p.x) * 0.8, -0.7, 0.7) - v.x) * k; z = v.z + (clamp((rope.z - p.z) * 0.8, -0.7, 0.7) - v.z) * k; rate = clamp(Math.atan2(Math.sin(rope.yaw - yaw), Math.cos(rope.yaw - yaw)), -0.4, 0.4) }
        const east = waters.east(p.z), held = (a: number, lo: number, hi: number) => clamp(a, lo, Math.max(lo, hi)), x1 = held(x, (waters.x0 - p.x) * 1.5, (east - p.x) * 1.5), z1 = held(z, (waters.z0 - p.z) * 1.5, (waters.z1 - p.z) * 1.5); this.edge = free && (p.x < waters.x0 + 4 || p.z < waters.z0 + 4 || p.z > waters.z1 - 4); x = x1; z = z1
        const t = this.clock, wave = Math.sin(t * 1.3 + p.x * 0.35) * 0.035 + Math.sin(t * 0.9 + p.z * 0.3) * 0.03, lift = pedals ? 0 : Math.max(0, fast) * 0.14; body.setLinvel({ x, y: clamp((SEA + wave + lift - p.y) * 6, -4, 4), z }, true)
        const nose = Math.sin(t * 1.1 + p.z * 0.4) * 0.018 - (pedals ? 0.01 : 0.085) * Math.max(0, fast), bank = Math.sin(t * 0.8 + p.x * 0.4) * 0.022 - (pedals ? 0.04 : 0.3) * this.steer / spec.lock * Math.max(0, fast)
        const q = new THREE.Quaternion().copy(body.rotation() as THREE.Quaternion), e = new THREE.Quaternion().setFromAxisAngle(UP, yaw).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(nose, 0, bank))).multiply(q.invert()); if (e.w < 0) e.set(-e.x, -e.y, -e.z, -e.w)
        body.setAngvel({ x: clamp(e.x * 9, -2, 2), y: clamp(e.y * 9, -1, 1) + rate, z: clamp(e.z * 9, -2, 2) }, true); this.startStep()
    }

    draw(a: number) {
        super.draw(a); for (const r of this.parts.rotors) r.o.rotation[r.axis] = this.turns * 0.45
        const root = this.parts.root, m = this.wake.material as THREE.MeshBasicMaterial, k = clamp(Math.abs(this.speed) / (this.kind === 'pedalo' ? 9 : 14), 0, 1); this.wake.visible = root.visible && k > 0.04; m.opacity = k * 0.8; this.wake.position.set(root.position.x, SEA + 0.05, root.position.z); this.wake.rotation.y = this.yaw(); this.wake.scale.z = 0.5 + k * 0.9
    }
}
