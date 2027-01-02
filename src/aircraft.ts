import * as THREE from 'three'
import { RAPIER, GROUP, STEP, clamp, damp } from './physics.ts'
import { Vehicle } from './vehicle.ts'

type Part = { x0: number; x1: number; z0: number; z1: number }
export type Bounds = { /** the city is made of these */ parts: Part[]; /** where the sea begins, going west */ west(z: number): number; /** solid ground out there */ isle?(x: number, z: number): boolean }
const TOP = 170 // nobody gets higher than this
/** Speed, how fast it gains it, from where the wings begin to carry and over how much more they take over, turns on the ground and in the air, how it climbs and sinks, the steepest bank. */
const WINGS = { plane: { top: 44, gain: 10, from: 12, over: 8, ground: 1.1, turn: 0.95, up: 11, down: 13, bank: 0.75, high: TOP }, jet: { top: 88, gain: 9, from: 40, over: 12, ground: 0.4, turn: 0.42, up: 15, down: 13, bank: 0.5, high: 250 } }
const UP = new THREE.Vector3(0, 1, 0)

/** A helicopter or a small plane. Flown the easy way: it keeps itself level, and never falls out of the sky at once. */
export class Aircraft extends Vehicle {
    home: { at: THREE.Vector3; yaw: number }; height = 0; landed = true; power = 0; turned = false // turned: at the edge of the city, on its way back
    /** Too badly hit to fly: it falls, and lies where it comes to rest. */
    /** was: how it moved just before the last knock. fresh: that knock was not dealt with yet. */
    was = new THREE.Vector3(); fresh = false
    broken = false; wet = 0; shock = 0; private dazed = 0 // wet: seconds it lies in the sea. shock: the knocks of the last moment together; dazed: seconds until the pilot has it under control again
    private rev = 0; private angle = 0; private busy = false; private world: RAPIER.World; private area: Bounds
    constructor(scene: THREE.Object3D, world: RAPIER.World, kind: 'heli' | 'plane' | 'jet', at: THREE.Vector3, yaw: number, area: Bounds, /** another look and name than the others of its kind */ dress?: { colour: number; name: string }) { super(scene, world, kind, at, yaw, dress?.colour); if (dress) this.spec = { ...this.spec, name: dress.name }; this.world = world; this.home = { at: at.clone(), yaw }; this.area = area }

    goHome() { this.leave(); this.park(this.home.at, this.home.yaw) }
    /** Nobody at the stick. */
    leave() { this.body.setGravityScale(1, true); this.power = 0; this.busy = false; this.landed = true; this.turned = false }

    private sea(p: { x: number; z: number }, by = 0) { return p.x < this.area.west(p.z) - by && !this.area.isle?.(p.x, p.z) }
    /** gas, turn (left is 1) and lift: -1 to 1. */
    fly(gas: number, turn: number, lift: number) {
        const { body } = this, p = body.translation(), v = body.linvel(), yaw = this.yaw(), fx = Math.sin(yaw), fz = Math.cos(yaw), ride = this.rideHeight(), heli = this.kind === 'heli'
        if (this.broken) { // nobody flies this any more: it is a falling thing like any other
            this.busy = false; body.setGravityScale(1, true); this.turned = false; this.gas = 0; const under = this.world.castRay(new RAPIER.Ray(p, { x: 0, y: -1, z: 0 }), 340, true, undefined, GROUP.onlyWorld); this.height = under ? Math.max(0, under.timeOfImpact - ride) : 0; this.landed = body.linvel().x ** 2 + body.linvel().y ** 2 + body.linvel().z ** 2 < 6
            this.wet = this.sea(p, 3) && p.y < 2 ? this.wet + STEP : 0; this.drive(0, 0, false, 1); return
        }
        this.dazed = Math.max(0, this.dazed - STEP); const hold = this.dazed > 0 ? 0.05 : 1 // after a knock it goes where it was thrown for a moment
        this.busy = true; body.setGravityScale(this.dazed > 0 ? 0.5 : 0, true)
        const hit = this.sea(p) ? null : this.world.castRay(new RAPIER.Ray(p, { x: 0, y: -1, z: 0 }), 340, true, undefined, GROUP.onlyWorld), floor = hit ? p.y - hit.timeOfImpact : 0.8 // over the sea it stays just above the waves
        this.height = p.y - ride - floor; this.landed = !!hit && this.height < 0.3; const ground = this.height < 0.3
        let x: number, z: number, up: number, rate: number, nose: number, bank: number
        // the edge of the city: turned back gently
        const w = WINGS[this.kind === 'jet' ? 'jet' : 'plane'], soon = this.kind === 'jet' ? 2.4 : heli ? 0 : 0.8, px = p.x + v.x * soon, pz = p.z + v.z * soon, off = (a: Part) => Math.hypot(Math.max(a.x0 - px, 0, px - a.x1), Math.max(a.z0 - pz, 0, pz - a.z1)), a = this.area.parts.reduce((a, b) => off(b) < off(a) ? b : a), out = off(a) > 0; this.turned = out
        if (heli) {
            this.rev = Math.min(1, this.rev + STEP / 1.4); const free = this.rev > 0.75 ? 1 : 0; if (ground && lift <= 0) gas = 0
            const s = gas * (gas > 0 ? 27 : 11) * free, k = 1 - Math.exp(-(gas ? 1.1 : 1.7) * STEP); x = v.x + (fx * s - v.x) * k; z = v.z + (fz * s - v.z) * k; up = lift * (lift > 0 ? 10 : 8) * free; rate = ground ? 0 : turn * 1.5
            if (p.x < a.x0) x = Math.max(x, 3); if (p.x > a.x1) x = Math.min(x, -3); if (p.z < a.z0) z = Math.max(z, 3); if (p.z > a.z1) z = Math.min(z, -3)
            nose = ground ? 0 : clamp((x * fx + z * fz) / 27, -0.5, 1) * 0.3; bank = ground ? 0 : -turn * 0.22; this.power = this.rev
        } else {
            this.power = clamp(this.power + gas * STEP * (gas > 0 ? 0.7 : 0.8), 0, 1); this.rev = damp(this.rev, 0.25 + this.power * 0.75, 2, STEP)
            const now = v.x * fx + v.z * fz, want = ground && gas < 0 && now < 1 ? -4 : this.power * w.top, s = now + clamp(want - now, (ground ? -14 : -8) * STEP, w.gain * STEP), wing = clamp((s - w.from) / w.over, 0, 1)
            x = fx * s; z = fz * s; up = lift * (lift > 0 ? w.up : w.down) * wing - (1 - wing) * 7
            if (out && !ground) { const to = Math.atan2((a.x0 + a.x1) / 2 - p.x, (a.z0 + a.z1) / 2 - p.z), off = Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)); turn = clamp(off * 2, -1, 1) }
            rate = ground ? turn * clamp(s / 6, -0.6, 1) * w.ground : turn * (out ? Math.max(w.turn, 0.62) : w.turn); const room = this.kind === 'jet' ? 0.02 + Math.max(0, this.height) / 20 : 1 // neither the tail nor a wing of the long one touches the runway
            nose = ground ? 0 : clamp(-up / 22, -Math.min(0.45, room), Math.min(0.35, room)); bank = ground ? 0 : clamp(-turn * w.bank, -room, room)
        }
        up = Math.min(up, ((heli ? TOP : w.high) - p.y) * 0.6); if (up < 0) up = Math.max(up, -(1.2 + Math.max(0, this.height) * 1.1)) // softly down
        const vy = Math.max(damp(v.y, up, 3.2, STEP), -Math.max(-0.4, this.height) * 6)
        if (hold < 1) { x = v.x + (x - v.x) * hold; z = v.z + (z - v.z) * hold; this.power *= 0.97 }
        body.setLinvel({ x, y: hold < 1 ? v.y + (vy - v.y) * hold : vy, z }, true)
        // towards the attitude it should have; pushes from outside only last a moment
        const q = new THREE.Quaternion().copy(body.rotation() as THREE.Quaternion), goal = new THREE.Quaternion().setFromAxisAngle(UP, yaw).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(nose, 0, bank))), e = goal.multiply(q.invert()); if (e.w < 0) e.set(-e.x, -e.y, -e.z, -e.w)
        const spin = body.angvel(), mix = (is: number, to: number) => is + (to - is) * hold; body.setAngvel({ x: mix(spin.x, clamp(e.x * 9, -3, 3)), y: mix(spin.y, clamp(e.y * 9, -1, 1) + rate), z: mix(spin.z, clamp(e.z * 9, -3, 3)) }, true)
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
