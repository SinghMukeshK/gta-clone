import * as THREE from 'three'
import { RAPIER, GROUP, Track } from './physics.ts'

export type Prop = { track: Track; mesh: THREE.Object3D; home: THREE.Vector3 }

/** A picture drawn in the browser; the tests have none. */
export function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
    if (typeof document === 'undefined') return null
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')!)
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat) }
    return t
}
let seed = 7
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
export const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]
export const speckle = (c: CanvasRenderingContext2D, base: string, dots: number, dark: number) => {
    c.fillStyle = base; c.fillRect(0, 0, c.canvas.width, c.canvas.height)
    for (let i = 0; i < dots; i++) { c.fillStyle = `rgba(${rnd() > 0.5 ? '255,245,225' : '20,15,10'},${rnd() * dark})`; const s = 1 + rnd() * 4; c.fillRect(rnd() * c.canvas.width, rnd() * c.canvas.height, s, s) }
}

export const std = (color: number, map: THREE.Texture | null = null, roughness = 0.92) => new THREE.MeshStandardMaterial({ color, map, roughness })

/** Things that can be pushed about. */
export function makeLoose(scene: THREE.Object3D, world: RAPIER.World, props: Prop[]) {
    const wood = std(0x9a6b3d), tank = std(0x1c1d1f, null, 0.6), pole = std(0x4d5052, null, 0.6)
    const loose = (mesh: THREE.Object3D, shapes: RAPIER.ColliderDesc[], mass: number, x: number, y: number, z: number) => {
        mesh.traverse((o) => { o.castShadow = o.receiveShadow = true }); scene.add(mesh)
        const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(0.05).setAngularDamping(0.25))
        for (const s of shapes) world.createCollider(s.setMass(mass / shapes.length).setFriction(0.6).setRestitution(0.1).setCollisionGroups(GROUP.prop), body)
        props.push({ track: new Track(body), mesh, home: new THREE.Vector3(x, y, z) }); return body
    }
    /** A fruit cart; gives back its parts, the cart itself first. */
    const thela = (x: number, z: number, fruit: number) => {
        const first = props.length
        const o = new THREE.Group(), part = (geo: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number) => { const b = new THREE.Mesh(geo, m); b.position.set(px, py, pz); o.add(b); return b }
        part(new THREE.BoxGeometry(1.9, 0.08, 1.1), wood, 0, 0.2, 0); for (const s of [-1, 1]) { part(new THREE.BoxGeometry(1.9, 0.12, 0.05), std(0x2b7a78), 0, 0.3, s * 0.53); part(new THREE.BoxGeometry(0.05, 0.12, 1.1), std(0x2b7a78), s * 0.93, 0.3, 0) }
        for (const sx of [-0.65, 0.65]) for (const s of [-0.48, 0.48]) { const w = part(new THREE.TorusGeometry(0.27, 0.03, 8, 22), tank, sx, -0.17, s); part(new THREE.BoxGeometry(0.03, 0.5, 0.03), pole, 0, 0, 0).position.copy(w.position); part(new THREE.BoxGeometry(0.5, 0.03, 0.03), pole, sx, -0.17, s); part(new THREE.BoxGeometry(0.05, 0.36, 0.05), wood, sx, 0.02, s) }
        const C = RAPIER.ColliderDesc
        loose(o, [C.cuboid(0.95, 0.04, 0.55).setTranslation(0, 0.2, 0), C.cuboid(0.95, 0.06, 0.03).setTranslation(0, 0.3, 0.53), C.cuboid(0.95, 0.06, 0.03).setTranslation(0, 0.3, -0.53), C.cuboid(0.03, 0.06, 0.55).setTranslation(0.93, 0.3, 0), C.cuboid(0.03, 0.06, 0.55).setTranslation(-0.93, 0.3, 0), C.cuboid(0.8, 0.29, 0.45).setTranslation(0, -0.15, 0)], 38, x, 0.6, z)
        const geo = new THREE.SphereGeometry(0.085, 12, 9), m = std(fruit, null, 0.6)
        for (let i = 0; i < 28; i++) loose(new THREE.Mesh(geo, m), [C.ball(0.085)], 0.3, x - 0.72 + (i % 7) * 0.24, 0.92 + (i >= 21 ? 0.02 : 0), z - 0.33 + Math.floor(i / 7) * 0.22).setAngularDamping(1.5)
        return props.slice(first)
    }
    return { loose, thela }
}

/** Puts a cart, fruit and all, somewhere else. */
export function moveCart(parts: Prop[], at: THREE.Vector3, yaw: number) {
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), from = parts[0].home.clone().setY(0)
    for (const { track, home, mesh } of parts) {
        home.copy(home.clone().sub(from).applyQuaternion(turn).add(at)); const b = track.body
        b.setEnabled(true); mesh.visible = true; b.setTranslation(home, true); b.setRotation(turn, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); track.save(); track.save()
    }
}
