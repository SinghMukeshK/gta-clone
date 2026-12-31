import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type Piece = { geo: THREE.BufferGeometry; color: number; at?: [number, number, number]; scale?: [number, number, number]; turn?: [number, number, number] }
export const painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })

/** Many small shapes as one, each in its own colour: one thing to draw instead of twenty. */
export function join(pieces: Piece[]) {
    return mergeGeometries(pieces.map(({ geo, color, at = [0, 0, 0], scale = [1, 1, 1], turn = [0, 0, 0] }) => {
        const g = geo.index ? geo.toNonIndexed() : geo.clone(), c = new THREE.Color(color), n = g.getAttribute('position').count, col = new Float32Array(n * 3)
        g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...scale)))
        for (let i = 0; i < n; i++) c.toArray(col, i * 3)
        g.setAttribute('color', new THREE.BufferAttribute(col, 3)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k)
        return g
    }))
}
