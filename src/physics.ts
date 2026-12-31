import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'

export { RAPIER }
export const STEP = 1 / 60
export const GRAVITY = 14 // a little more than real, so falls and jumps feel quick

const WORLD = 1, PROP = 2, VEHICLE = 4, NPC = 8, RAG = 16, PLAYER = 32
const g = (is: number, hits: number) => (is << 16) | hits
/** What each kind of thing is, and what it bumps into. People on their feet are knocked over by code, not by contact. */
export const GROUP = {
    world: g(WORLD, 0xffff),
    prop: g(PROP, 0xffff),
    vehicle: g(VEHICLE, WORLD | PROP | VEHICLE | RAG | PLAYER),
    wheel: g(VEHICLE, WORLD | PROP),
    npc: g(NPC, WORLD | PROP | PLAYER),
    player: g(PLAYER, WORLD | PROP | VEHICLE | NPC),
    debris: g(PROP, WORLD), // lies about, and is in nobody's way
    rag: g(RAG, WORLD | PROP | VEHICLE),
    onlyWorld: g(0xffff, WORLD),
}

/** Remembers the last two positions of a body, so that drawing stays smooth at any screen speed. */
export class Track {
    body: RAPIER.RigidBody
    p0 = new THREE.Vector3(); p1 = new THREE.Vector3()
    q0 = new THREE.Quaternion(); q1 = new THREE.Quaternion()
    constructor(body: RAPIER.RigidBody) { this.body = body; this.save(); this.save() }
    save() {
        this.p0.copy(this.p1); this.q0.copy(this.q1)
        this.p1.copy(this.body.translation() as THREE.Vector3); this.q1.copy(this.body.rotation() as THREE.Quaternion)
    }
    read(a: number, p: THREE.Vector3, q: THREE.Quaternion) { p.lerpVectors(this.p0, this.p1, a); q.slerpQuaternions(this.q0, this.q1, a) }
}

export const damp = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt)
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
export const turnTo = (from: number, to: number, rate: number, dt: number) => {
    const d = Math.atan2(Math.sin(to - from), Math.cos(to - from))
    return from + d * (1 - Math.exp(-rate * dt))
}
