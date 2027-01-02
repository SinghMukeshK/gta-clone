import * as THREE from 'three'
import { RAPIER, GROUP } from './physics.ts'
import { join, type Piece } from './mesh.ts'

const unit = new THREE.BoxGeometry(1, 1, 1), stub = new THREE.CylinderGeometry(1, 1, 1, 20), ball = new THREE.IcosahedronGeometry(1, 2)
/** For one building: its own directions, its shapes sorted by material, and what can be bumped into. In metres from the middle of its floor. */
export class Kit<K extends string> {
    root = new THREE.Group(); body: RAPIER.RigidBody; list = {} as Record<K, Piece[]>; private world: RAPIER.World; private spot: Spot
    constructor(scene: THREE.Object3D, world: RAPIER.World, spot: Spot, y: number, kinds: K[]) {
        this.world = world; this.spot = spot; const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spot.yaw); this.root.position.set(spot.x, y, spot.z); this.root.quaternion.copy(turn); scene.add(this.root); for (const k of kinds) this.list[k] = []
        this.body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(spot.x, y, spot.z).setRotation(turn))
    }
    private add(d: RAPIER.ColliderDesc, x: number, y: number, z: number, t = 0, group = GROUP.world) { this.world.createCollider(d.setTranslation(x, y, z).setRotation({ x: 0, y: Math.sin(t / 2), z: 0, w: Math.cos(t / 2) }).setFriction(0.9).setCollisionGroups(group), this.body) }
    solid(x: number, y: number, z: number, w: number, h: number, d: number, t = 0) { this.add(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2), x, y, z, t) }
    /** A wall that only feet and wheels notice, not the camera. */
    veil(x: number, y: number, z: number, w: number, h: number, d: number, t = 0) { this.add(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2), x, y, z, t, GROUP.prop) }
    /** A ramp, tipped around its own width. */
    slope(x: number, y: number, z: number, w: number, h: number, d: number, tip: number) { this.world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setRotation({ x: Math.sin(tip / 2), y: 0, z: 0, w: Math.cos(tip / 2) }).setFriction(0.9).setCollisionGroups(GROUP.world), this.body) }
    /** soft: the camera passes through it. */
    round(x: number, y: number, z: number, r: number, h: number, soft = false) { this.add(RAPIER.ColliderDesc.cylinder(h / 2, r), x, y, z, 0, soft ? GROUP.prop : GROUP.world) }
    /** A solid with flat sides around these corners (x, y, z, x, y, z, ...). */
    hull(points: number[]) { const d = RAPIER.ColliderDesc.convexHull(new Float32Array(points)); if (d) this.world.createCollider(d.setFriction(0.9).setCollisionGroups(GROUP.world), this.body) }
    /** A thin skin of triangles that the camera passes through. */
    net(points: Float32Array, index: Uint32Array) { this.world.createCollider(RAPIER.ColliderDesc.trimesh(points, index).setCollisionGroups(GROUP.prop), this.body) }
    box(k: K, color: number, x: number, y: number, z: number, w: number, h: number, d: number, t = 0) { this.list[k].push({ geo: unit, color, at: [x, y, z], scale: [w, h, d], turn: [0, t, 0] }) }
    /** A box that can be bumped into as well. */
    block(k: K, color: number, x: number, y: number, z: number, w: number, h: number, d: number, t = 0) { this.box(k, color, x, y, z, w, h, d, t); this.solid(x, y, z, w, h, d, t) }
    tube(k: K, color: number, x: number, y: number, z: number, r: number, h: number) { this.list[k].push({ geo: stub, color, at: [x, y, z], scale: [r, h, r] }) }
    orb(k: K, color: number, x: number, y: number, z: number, r: number) { this.list[k].push({ geo: ball, color, at: [x, y, z], scale: [r, r, r] }) }
    /** One thing to draw for all of a kind. */
    mesh(k: K, m: THREE.Material, cast = true, into: THREE.Object3D = this.root) { const o = new THREE.Mesh(join(this.list[k]), m); o.castShadow = cast; o.receiveShadow = true; into.add(o); return o }
    at(x: number, y: number, z: number) { const p = place(this.spot, x, z); return new THREE.Vector3(p.x, this.root.position.y + y, p.z) }
}
export type Spot = { x: number; z: number; yaw: number }
/** From the directions of a building to the city, and back. */
export const place = (s: Spot, x: number, z: number) => ({ x: s.x + x * Math.cos(s.yaw) + z * Math.sin(s.yaw), z: s.z + z * Math.cos(s.yaw) - x * Math.sin(s.yaw) })
export const within = (s: Spot, p: { x: number; z: number }) => { const a = p.x - s.x, b = p.z - s.z; return { x: a * Math.cos(s.yaw) - b * Math.sin(s.yaw), z: a * Math.sin(s.yaw) + b * Math.cos(s.yaw) } }
/** An outline in tenths of a metre, as the city has them. */
export const outline = (s: Spot, p: number[][]) => p.flatMap(([x, z]) => { const q = place(s, x, z); return [Math.round(q.x * 10), Math.round(q.z * 10)] })
/** A picture on an upright rectangle that looks along +z (or -z when back). part: left, top, right, bottom in the picture, 0 to 1. */
export function poster(x: number, y: number, z: number, w: number, h: number, part: number[], back = false, turn = 0) {
    const g = new THREE.PlaneGeometry(w, h), [l, t, r, b] = part, uv = g.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, l + (r - l) * uv.getX(i), 1 - b + (b - t) * uv.getY(i))
    return g.rotateY((back ? Math.PI : 0) + turn).translate(x, y, z)
}
