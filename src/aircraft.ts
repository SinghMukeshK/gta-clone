import * as THREE from 'three'
import { RAPIER, GROUP, STEP, clamp, damp } from './physics.ts'
import { Vehicle } from './vehicle.ts'

type Part = { x0: number; x1: number; z0: number; z1: number }
export type Bounds = { /** the city is made of these */ parts: Part[]; /** where the sea begins, going west */ west(z: number): number }
const TOP = 170 // nobody gets higher than this
const UP = new THREE.Vector3(0, 1, 0)

/** A helicopter or a small plane. Flown the easy way: it keeps itself level, and never falls out of the sky at once. */
export class Aircraft extends Vehicle {
    home: { at: THREE.Vector3; yaw: number }; height = 0; landed = true; power = 0; turned = false // turned: at the edge of the city, on its way back
    /** Too badly hit to fly: it falls, and lies where it comes to rest. */
    /** was: how it moved just before the last knock. fresh: that knock was not dealt with yet. */
    was = new THREE.Vector3(); fresh = false
    broken = false; wet = 0; shock = 0; private dazed = 0 // wet: seconds it lies in the sea. shock: the knocks of the last moment together; dazed: seconds until the pilot has it under control again
    private rev = 0; private angle = 0; private busy = false; private world: RAPIER.World; private area: Bounds
    constructor(scene: THREE.Object3D, world: RAPIER.World, kind: 'heli' | 'plane', at: THREE.Vector3, yaw: number, area: Bounds) { super(scene, world, kind, at, yaw); this.world = world; this.home = { at: at.clone(), yaw }; this.area = area }

    goHome() { this.leave(); this.park(this.home.at, this.home.yaw) }
    /** Nobody at the stick. */
    leave() { this.body.setGravityScale(1, true); this.power = 0; this.busy = false; this.landed = true; this.turned = false }

    /** gas, turn (left is 1) and lift: -1 to 1. */
    fly(gas: number, turn: number, lift: number) {
        const { body } = this, p = body.translation(), v = body.linvel(), yaw = this.yaw(), fx = Math.sin(yaw), fz = Math.cos(yaw), ride = this.rideHeight(), heli = this.kind === 'heli'
        if (this.broken) { // nobody flies this any more: it is a falling thing like any other
            this.busy = false; body.setGravityScale(1, true); this.turned = false; this.gas = 0; const under = this.world.castRay(new RAPIER.Ray(p, { x: 0, y: -1, z: 0 }), 260, true, undefined, GROUP.onlyWorld); this.height = under ? Math.max(0, under.timeOfImpact - ride) : 0; this.landed = body.linvel().x ** 2 + body.linvel().y ** 2 + body.linvel().z ** 2 < 6
            this.wet = p.x < this.area.west(p.z) - 3 && p.y < 2 ? this.wet + STEP : 0; this.drive(0, 0, false, 1); return
        }
        this.dazed = Math.max(0, this.dazed - STEP); const hold = this.dazed > 0 ? 0.05 : 1 // after a knock it goes where it was thrown for a moment
        this.busy = true; body.setGravityScale(this.dazed > 0 ? 0.5 : 0, true)
        const hit = p.x < this.area.west(p.z) ? null : this.world.castRay(new RAPIER.Ray(p, { x: 0, y: -1, z: 0 }), 260, true, undefined, GROUP.onlyWorld), floor = hit ? p.y - hit.timeOfImpact : 0.8 // over the sea it stays just above the waves
        this.height = p.y - ride - floor; this.landed = !!hit && this.height < 0.3; const ground = this.height < 0.3
        let x: number, z: number, up: number, rate: number, nose: number, bank: number
        // the edge of the city: turned back gently
        const off = (a: Part) => Math.hypot(Math.max(a.x0 - p.x, 0, p.x - a.x1), Math.max(a.z0 - p.z, 0, p.z - a.z1)), a = this.area.parts.reduce((a, b) => off(b) < off(a) ? b : a), out = off(a) > 0; this.turned = out
        if (heli) {
            this.rev = Math.min(1, this.rev + STEP / 1.4); const free = this.rev > 0.75 ? 1 : 0; if (ground && lift <= 0) gas = 0
            const s = gas * (gas > 0 ? 27 : 11) * free, k = 1 - Math.exp(-(gas ? 1.1 : 1.7) * STEP); x = v.x + (fx * s - v.x) * k; z = v.z + (fz * s - v.z) * k; up = lift * (lift > 0 ? 10 : 8) * free; rate = ground ? 0 : turn * 1.5
            if (p.x < a.x0) x = Math.max(x, 3); if (p.x > a.x1) x = Math.min(x, -3); if (p.z < a.z0) z = Math.max(z, 3); if (p.z > a.z1) z = Math.min(z, -3)
            nose = ground ? 0 : clamp((x * fx + z * fz) / 27, -0.5, 1) * 0.3; bank = ground ? 0 : -turn * 0.22; this.power = this.rev
        } else {
            this.power = clamp(this.power + gas * STEP * (gas > 0 ? 0.7 : 0.8), 0, 1); this.rev = damp(this.rev, 0.25 + this.power * 0.75, 2, STEP)
            const now = v.x * fx + v.z * fz, want = ground && gas < 0 && now < 1 ? -4 : this.power * 44, s = now + clamp(want - now, (ground ? -14 : -8) * STEP, 10 * STEP), wing = clamp((s - 12) / 8, 0, 1) // from 12 m/s the wings begin to carry
            x = fx * s; z = fz * s; up = lift * (lift > 0 ? 11 : 13) * wing - (1 - wing) * 7
            if (out && !ground) { const to = Math.atan2((a.x0 + a.x1) / 2 - p.x, (a.z0 + a.z1) / 2 - p.z), off = Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)); turn = clamp(off * 2, -1, 1) }
            rate = ground ? turn * clamp(s / 6, -0.6, 1) * 1.1 : turn * 0.95; nose = ground ? 0 : clamp(-up / 22, -0.45, 0.35); bank = ground ? 0 : -turn * 0.75
        }
        up = Math.min(up, (TOP - p.y) * 0.6); if (up < 0) up = Math.max(up, -(1.2 + Math.max(0, this.height) * 1.1)) // softly down
        const vy = Math.max(damp(v.y, up, 3.2, STEP), -Math.max(-0.4, this.height) * 6)
        if (hold < 1) { x = v.x + (x - v.x) * hold; z = v.z + (z - v.z) * hold; this.power *= 0.97 }
        body.setLinvel({ x, y: hold < 1 ? v.y + (vy - v.y) * hold : vy, z }, true)
        // towards the attitude it should have; pushes from outside only last a moment
        const q = new THREE.Quaternion().copy(body.rotation() as THREE.Quaternion), goal = new THREE.Quaternion().setFromAxisAngle(UP, yaw).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(nose, 0, bank))), e = goal.multiply(q.invert()); if (e.w < 0) e.set(-e.x, -e.y, -e.z, -e.w)
        const w = body.angvel(), mix = (is: number, to: number) => is + (to - is) * hold; body.setAngvel({ x: mix(w.x, clamp(e.x * 9, -3, 3)), y: mix(w.y, clamp(e.y * 9, -1, 1) + rate), z: mix(w.z, clamp(e.z * 9, -3, 3)) }, true)
        this.gas = heli ? this.rev * 0.6 + Math.abs(gas) * 0.4 : this.power; this.startStep()
    }

    after() {
        super.after(); const hard = this.crash; this.shock = this.shock * 0.95 + (hard > 1 ? hard : 0); if (hard > 4) { this.was.copy(this.before); this.fresh = true } if (hard < 2.5 || !this.busy && !this.broken) return
        this.dazed = Math.max(this.dazed, Math.min(1.6, 0.3 + hard * 0.07)); if (!this.tough && !this.broken && (this.shock > 11 || this.harm >= 0.55)) this.wreck()
    }
    /** The blades snap, and it spins as it was hit. */
    wreck() { this.broken = true; this.busy = false; this.power = 0; this.body.setGravityScale(1, true); for (const r of this.parts.rotors) r.o.scale.set(r.axis === 'x' ? 1 : 0.45, r.axis === 'y' ? 1 : 0.45, r.axis === 'z' ? 1 : 0.45) }
    boom() { super.boom(); this.wreck() }
    mend() { super.mend(); this.broken = false; this.dazed = this.shock = this.wet = 0; for (const r of this.parts.rotors) r.o.scale.setScalar(1) }

    draw(a: number) {
        super.draw(a); if (!this.busy) this.rev = Math.max(0, this.rev - (this.broken ? 0.03 : 0.006)); this.angle += this.rev * 0.62
        for (const r of this.parts.rotors) r.o.rotation[r.axis] = this.angle * r.fast
    }
}
