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

/** A shape in tenths of a metre: its outline, then its holes. */
export type Shape = number[][]
export const WHITE = new THREE.Color(1, 1, 1)

/** Collects triangles that share a material. */
export class Batch {
    pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []
    tri(p: number[][], n: number[], uv: number[][], c: THREE.Color) { for (let i = 0; i < 3; i++) { this.pos.push(...p[i]); this.nor.push(...n); this.uv.push(...uv[i]); this.col.push(c.r, c.g, c.b) } }
    quad(p: number[][], n: number[], uv: number[][], c: THREE.Color) { this.tri([p[0], p[1], p[2]], n, [uv[0], uv[1], uv[2]], c); this.tri([p[0], p[2], p[3]], n, [uv[0], uv[2], uv[3]], c) }
    /** A flat shape, facing up. k: metres the texture covers. */
    flat(s: Shape, y: number, k: number, c: THREE.Color) {
        const pts: number[][] = [], rings = s.map((r) => { const o: THREE.Vector2[] = []; for (let i = 0; i < r.length; i += 2) { o.push(new THREE.Vector2(r[i] / 10, r[i + 1] / 10)); pts.push([r[i] / 10, y, r[i + 1] / 10]) } return o })
        for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1))) {
            const A = pts[a], B = pts[b], D = pts[d], up = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]) > 0, t = up ? [A, B, D] : [A, D, B]
            this.tri(t, [0, 1, 0], t.map((p) => [p[0] / k, -p[2] / k]), c)
        }
    }
    mesh(m: THREE.Material, cast = false) {
        const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n)
        g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setAttribute('color', f(this.col, 3)); g.computeBoundingSphere()
        const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; o.matrixAutoUpdate = false; return o
    }
}
