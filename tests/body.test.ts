import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildBody, type Look } from '../src/body.ts'
import { seated } from '../src/person.ts'

const BONES = ['hips', 'spine', 'head', 'armL', 'armR', 'foreL', 'foreR', 'legL', 'legR', 'shinL', 'shinR'], plain: Look = { skin: 0xb98562, hair: 0x17110d, shirt: 0xf4f6f6, trousers: 0xc4b7a4 }
const KINDS: Record<string, Look> = { jacket: { ...plain, jacket: 0x5f2430 }, shirt: { ...plain, moustache: true, belly: 1 }, saree: { ...plain, saree: true }, kurta: { ...plain, kurta: true, cap: 0xffffff }, police: { ...plain, uniform: true, cap: 0x1d2b4d }, groom: { ...plain, kurta: true, turban: 0xc8321f } }

test('every kind of body is whole: right size, both sides alike, every point held by joints', () => {
    for (const [name, look] of Object.entries(KINDS)) for (const detail of [0, 1, 2] as const) {
        const g = buildBody(look, BONES, detail), p = g.getAttribute('position'), n = g.getAttribute('normal'), w = g.getAttribute('skinWeight'), b = g.getAttribute('skinIndex'), used = new Set<number>()
        for (let i = 0; i < p.count; i++) { assert.ok([p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)].every(Number.isFinite), `${name} point ${i}`); let sum = 0; for (let k = 0; k < 4; k++) { const s = w.getComponent(i, k); assert.ok(s >= 0); sum += s; assert.ok(b.getComponent(i, k) < BONES.length); if (s) used.add(b.getComponent(i, k)) } assert.ok(Math.abs(sum - 1) < 1e-4, `${name} ${sum}`) }
        assert.equal(used.size, BONES.length); g.computeBoundingBox(); const { min, max } = g.boundingBox!; assert.ok(min.y > -0.01 && min.y < 0.02 && max.y > 1.72 && max.y < 1.92, `${name} ${min.y} to ${max.y}`); assert.ok(Math.abs(min.x + max.x) < 0.02, name); assert.ok(g.index!.count / 3 < [66000, 22000, 5600][detail], `${name} ${detail}: ${g.index!.count / 3} triangles`)
    }
})

test('at the wheel they sit', () => {
    const near = seated({ ...plain, moustache: true }).levels[0].object as THREE.Mesh; near.geometry.computeBoundingBox(); const { min, max } = near.geometry.boundingBox!; assert.ok(max.z > 0.5, 'knees forward'); assert.ok(min.y > 0.2 && max.y > 1.6, `${min.y} to ${max.y}`)
})
