import * as THREE from 'three'
import { clamp } from './physics.ts'
import { join, type Piece } from './mesh.ts'
import type { Noise } from './sound.ts'

/** What is bought at a cart and kept at home. Tea, sugar, oil, spices and flattened rice never run out. */
export const GOODS = { milk: { name: 'Milk', price: 30 }, veg: { name: 'Vegetables', price: 20 }, eggs: { name: 'Eggs', price: 25 } } as const
export type Good = keyof typeof GOODS
export type Food = Record<Good, number>
export const MOST = 9 // of each, in the fridge
export const firstFood = (): Food => ({ milk: 1, veg: 1, eggs: 1 }) // enough to try everything once

/** press: what E does now. short: the same on a button. times: how often. wait: in seconds, the best moment begins, ends, and then it is too late. */
export type Step = { text: string; press: string; short: string; times?: number; wait?: [number, number, number]; sizzles?: true; /** what is heard */ sound?: Noise }
/** hours: how long it keeps one going when it turned out well. lit, poured: from which step on there is a flame, and something in the pan. */
export type Dish = { name: string; needs: Good; hours: number; eat: string; short: string; steps: Step[]; lit: number; poured: number }
export const DISHES: Dish[] = [
    { name: 'Masala chai', needs: 'milk', hours: 5, eat: 'drink your chai', short: 'Drink', lit: 1, poured: 2, steps: [
        { text: 'A pot of water and milk.', press: 'light the stove', short: 'Light' }, { text: 'The flame is on.', press: 'pour in the milk', short: 'Pour' },
        { text: 'Let it get hot, then add tea, ginger and cardamom.', press: 'add the tea', short: 'Add tea', wait: [3, 4.4, 5.6] }, { text: 'It rises! Take it off just before it boils over.', press: 'take it off the stove', short: 'Take off', wait: [2.6, 3.7, 4.3] }] },
    { name: 'Kanda poha', needs: 'veg', hours: 8, eat: 'eat your poha', short: 'Eat', lit: 1, poured: 2, steps: [
        { text: 'Onions, chillies and peanuts are cut and ready.', press: 'light the stove', short: 'Light' }, { text: 'The oil is hot.', press: 'put the onions in', short: 'Onions' },
        { text: 'Fry them until they are golden.', press: 'add the poha', short: 'Add poha', wait: [3.2, 4.8, 6], sizzles: true }, { text: 'Stir it well.', press: 'stir', short: 'Stir', times: 4, sizzles: true }, { text: 'Let it steam a little, then take it off.', press: 'take it off the stove', short: 'Take off', wait: [2.2, 3.6, 4.8] }] },
    { name: 'Omelette', needs: 'eggs', hours: 8, eat: 'eat your omelette', short: 'Eat', lit: 2, poured: 3, steps: [
        { text: 'Beat the eggs with onion and chilli.', press: 'beat the eggs', short: 'Beat', times: 5 }, { text: 'The eggs are ready.', press: 'light the stove', short: 'Light' }, { text: 'The pan is hot.', press: 'pour in the eggs', short: 'Pour' },
        { text: 'Wait until the edges are firm, then turn it over.', press: 'turn it over', short: 'Turn', wait: [2.8, 4, 5], sizzles: true }, { text: 'The other side needs less time.', press: 'take it off the stove', short: 'Take off', wait: [1.6, 2.6, 3.4], sizzles: true }] },
]
const BITE = 3.2 // how long eating takes

/** One dish on the stove: which step, how long it has gone on, and how often it was too early or too late. */
export class Cooking {
    dish: Dish; at = 0; t = 0; taps = 0; slips = 0; said = ''; phase: 'cook' | 'served' | 'eat' | 'done' = 'cook'; away = 0
    private ends: 'served' | 'done'; private late: string
    /** ends: what comes after the last step. */
    constructor(dish: Dish, ends: 'served' | 'done' = 'served', late = 'Too late: it got a bit dark.') { this.dish = dish; this.ends = ends; this.late = late }
    get step(): Step | null { return this.phase === 'cook' ? this.dish.steps[this.at] : null }
    get lit() { return this.phase === 'cook' && this.at >= this.dish.lit }
    get perfect() { return !this.slips }
    /** What E does now. */
    get press() { return this.step?.press || (this.phase === 'served' ? this.dish.eat : '') }
    get short() { return this.step?.short || (this.phase === 'served' ? this.dish.short : '') }
    private next(say = '') { this.said = say; this.t = this.taps = 0; if (++this.at >= this.dish.steps.length) this.phase = this.ends }
    /** E was pressed; gives back what is heard. */
    act(): Noise | null {
        if (this.phase === 'served') { this.phase = 'eat'; this.t = 0; this.said = ''; return 'clink' } const s = this.step; if (!s) return null
        if (s.times) { if (++this.taps >= s.times) this.next(); return 'clink' }
        if (!s.wait) { const lights = this.at + 1 === this.dish.lit; this.next(); return lights ? 'flame' : 'sizzle' }
        if (this.t < s.wait[0]) { if (this.t > 0.4) { this.slips++; this.said = 'Too early. Give it a moment.' } return null } // not the second half of a double press
        const well = this.t <= s.wait[1]; if (!well) this.slips++; this.next(well ? 'Just right!' : 'A little late.'); return well ? 'bell' : 'sizzle'
    }
    /** True when the last bite is eaten. */
    pass(dt: number) {
        this.t += dt; const s = this.step
        if (s?.wait && this.t > s.wait[2]) { this.slips++; this.next(this.late) }
        if (this.phase === 'eat' && this.t > BITE) { this.phase = 'done' } return this.phase === 'done'
    }
    /** How much of the dish is still there. */
    get left() { return this.phase === 'eat' ? 1 - this.t / BITE : this.phase === 'done' ? 0 : 1 }
    /** How long this keeps one going. */
    get hours() { return this.perfect ? this.dish.hours : Math.round(this.dish.hours * 0.6) }
}

type V3 = [number, number, number]
/** What is on the stove, in metres, seen from the one who cooks: x to the right, z towards them, 0 on the worktop. glow: paint that shines as the room does. */
export function makeStove(glow: () => THREE.MeshStandardMaterial) {
    const root = new THREE.Group(), unit = new THREE.BoxGeometry(1, 1, 1), tube = new THREE.CylinderGeometry(1, 1, 1, 24), bowl = new THREE.CylinderGeometry(1, 0.8, 1, 24, 1, true), ball = new THREE.IcosahedronGeometry(1, 1), plain = glow()
    const open = glow(); open.side = THREE.DoubleSide
    const make = (list: Piece[], to: THREE.Object3D = root, m = plain) => { const o = new THREE.Mesh(join(list), m); to.add(o); return o }, p = (geo: THREE.BufferGeometry, color: number, at: V3, scale: V3, turn: V3 = [0, 0, 0]): Piece => ({ geo, color, at, scale, turn })
    const X = -0.2, Y = 0.075, STEEL = 0xb9c0c6, BLACK = 0x1c1d22
    const flame = new THREE.Mesh(join(Array.from({ length: 14 }, (_, i) => { const a = i / 14 * Math.PI * 2; return p(new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0), i % 2 ? 0x2f7bff : 0x6fb4ff, [Math.cos(a) * 0.085, 0, Math.sin(a) * 0.085], [0.013, 0.04, 0.013], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]) })), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false })); flame.position.set(X, Y - 0.012, 0); root.add(flame)
    /** Something in the pan, whose colour changes. */
    const food = (geo: THREE.BufferGeometry, to: THREE.Object3D) => make([p(geo, 0xffffff, [0, 0, 0], [1, 1, 1])], to, glow()) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
    const pot = new THREE.Group(), pan = new THREE.Group(); for (const g of [pot, pan]) { g.position.set(X, Y + 0.022, 0); root.add(g) }
    make([p(bowl, STEEL, [0, 0.065, 0], [0.115, 0.13, 0.115])], pot, open); make([p(tube, STEEL, [0, 0.004, 0], [0.092, 0.008, 0.092]), p(unit, BLACK, [0.02, 0.1, 0.2], [0.026, 0.02, 0.18])], pot)
    make([p(bowl, BLACK, [0, 0.03, 0], [0.16, 0.06, 0.16])], pan, open); make([p(tube, BLACK, [0, 0.004, 0], [0.13, 0.008, 0.13]), p(unit, 0x5a3a22, [0.05, 0.05, 0.25], [0.03, 0.022, 0.2], [0.1, 0.2, 0])], pan)
    const milk = food(new THREE.CylinderGeometry(0.106, 0.1, 0.01, 24), pot), foam = food(new THREE.SphereGeometry(0.104, 20, 8, 0, 7, 0, Math.PI / 2), pot), egg = food(new THREE.CylinderGeometry(0.125, 0.12, 0.014, 18), pan)
    const grains = (of: number[], n: number, size: number, seed: number) => { const g: Piece[] = []; for (let i = 0; i < n; i++) { const a = i * 2.4 + seed, r = Math.sqrt((i + 0.5) / n) * 0.118; g.push(p(ball, of[i % of.length], [Math.cos(a) * r, (1 - r / 0.14) * 0.022 + (i % 3) * 0.004, Math.sin(a) * r], [size, size * 0.55, size * 0.8], [0, a, 0])) } return g }
    const ONION = [0xf0d9dc, 0xe2b6c4, 0x4d9a3a, 0xc98a4a], POHA = [0xf3cf3f, 0xf7dc6a, 0xf0c52e, 0xf3cf3f, 0x4d9a3a, 0xc98a4a, 0xf7dc6a]
    const onions = make(grains(ONION, 46, 0.014, 0), pan, glow()) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>, poha = make(grains(POHA, 150, 0.0135, 1), pan); for (const o of [onions, poha]) o.position.y = 0.012
    const bits = make(grains([0xe2b6c4, 0x4d9a3a, 0xd0452f], 16, 0.007, 2), egg)
    // the bowl for the eggs, and the plate or glass it is served in
    const mix = new THREE.Group(); mix.position.set(-0.62, 0, 0.02); root.add(mix); make([p(bowl, 0xf7f7f4, [0, 0.045, 0], [0.105, 0.09, 0.105])], mix, open); make([p(tube, 0xf2c53a, [0, 0.055, 0], [0.095, 0.006, 0.095])], mix); const fork = make([p(unit, STEEL, [0, 0.1, 0], [0.01, 0.2, 0.014])], mix)
    const table = new THREE.Group(); table.position.set(-0.56, 0, 0.1); root.add(table)
    const glass = new THREE.Group(), plate = new THREE.Group(); table.add(glass, plate); make([p(tube, 0xd8e6ea, [0, 0.005, 0], [0.032, 0.01, 0.032])], glass); { const m = new THREE.MeshStandardMaterial({ color: 0xdff0f4, transparent: true, opacity: 0.35, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }), o = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.033, 0.115, 12, 1, true).translate(0, 0.0575, 0), m); glass.add(o) }
    const tea = make([p(new THREE.CylinderGeometry(0.038, 0.032, 0.09, 12).translate(0, 0.045, 0), 0xb06a35, [0, 0, 0], [1, 1, 1])], glass); tea.position.y = 0.01
    make([p(new THREE.CylinderGeometry(0.125, 0.085, 0.016, 28), 0xf7f7f4, [0, 0.008, 0], [1, 1, 1]), p(unit, STEEL, [0.17, 0.006, 0], [0.014, 0.006, 0.17])], plate)
    const heap = make(grains(POHA, 120, 0.0125, 3).map((g) => ({ ...g, at: [g.at![0] * 0.75, g.at![1] * 2.2, g.at![2] * 0.75] as V3 })), plate), fold = make([p(new THREE.CylinderGeometry(0.1, 0.1, 0.022, 22, 1, false, 0, Math.PI), 0xefbf45, [0, 0.011, 0.03], [1, 1, 1]), ...[[-0.04, -0.01], [0.02, -0.03], [0.05, 0], [-0.01, 0.01]].map(([x, z], i) => p(ball, [0x4d9a3a, 0xd0452f][i % 2], [x, 0.023, z + 0.055], [0.008, 0.004, 0.008]))], plate); for (const o of [heap, fold]) o.position.y = 0.016
    const c = new THREE.Color(), from = new THREE.Color()
    const mixed = (a: number, b: number, k: number) => c.copy(from.set(a)).lerp(new THREE.Color(b), clamp(k, 0, 1))
    let time = 0
    return {
        root,
        /** cook: what is going on; null when nobody cooks. */
        show(cook: Cooking | null, dt: number) {
            time += dt; const d = cook ? DISHES.indexOf(cook.dish) : 0, in0 = cook && cook.phase === 'cook' && cook.at >= cook.dish.poured, s = cook?.step, k = s?.wait ? cook!.t / s.wait[1] : 0
            flame.visible = !!cook?.lit; if (flame.visible) flame.scale.set(1, 0.85 + Math.sin(time * 31) * 0.1 + Math.sin(time * 47) * 0.08, 1)
            pot.visible = d === 0; pan.visible = d !== 0; milk.visible = foam.visible = !!in0 && d === 0; onions.visible = poha.visible = egg.visible = false
            if (in0 && d === 0) { const last = cook!.at === 3, rise = last ? Math.min(1.25, k) : 0; milk.position.y = 0.06 + rise * 0.05; milk.material.color.copy(last ? mixed(0xd9a878, 0xa9642f, k) : c.set(0xf4efe4)); foam.position.y = milk.position.y + 0.003; foam.scale.set(1, 0.06 + rise ** 3 * 0.38 + Math.sin(time * 9) * 0.02 * k, 1); foam.visible = last || k > 0.7; foam.material.color.copy(last ? mixed(0xe8c49a, 0xc98a55, k) : c.set(0xfbf8f0)) }
            if (in0 && d === 1) { const grown = cook!.at > 2; poha.visible = grown; onions.visible = !grown; onions.material.color.copy(mixed(0xffffff, 0xc08a45, k * 0.9)); const stir = cook!.at === 3 ? cook!.taps * 0.8 + Math.max(0, 1 - cook!.t) * 0.2 : 0; poha.rotation.y = stir; pan.rotation.z = 0 }
            if (in0 && d === 2) { egg.visible = true; const over = cook!.at === 4, turn = over ? Math.min(1, cook!.t / 0.45) : 1; egg.position.y = 0.018 + (over ? Math.sin(turn * Math.PI) * 0.2 : 0); egg.rotation.x = over ? (turn - 1) * Math.PI : 0; egg.material.color.copy(over ? mixed(0xe9b043, 0xb97a2b, k * 0.7) : mixed(0xffdf57, 0xf0bd45, k)); bits.visible = !over }
            mix.visible = d === 2 && !!cook && cook.phase === 'cook' && cook.at < 3; if (mix.visible) { const a = cook!.at === 0 && cook!.taps ? time * 16 : 0; fork.position.set(Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04); fork.rotation.z = 0.35 }
            const out = !!cook && cook.phase !== 'cook' && cook.phase !== 'done', left = cook?.left ?? 1; glass.visible = out && d === 0; plate.visible = out && d !== 0; heap.visible = d === 1 && left > 0.04; fold.visible = d === 2 && left > 0.04
            tea.scale.y = Math.max(0.02, left); const size = Math.max(0.05, Math.sqrt(left)); heap.scale.setScalar(size); fold.scale.set(size, 1, size)
        },
    }
}
