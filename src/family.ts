import * as THREE from 'three'
import { Person, type Look } from './person.ts'
import { RAPIER, STEP, clamp, turnTo } from './physics.ts'
import { CHAIRS, FLOORS, type Seat } from './rooms.ts'
import type { Bed } from './game.ts'

const { G, U, T, POOL } = FLOORS, Q = Math.PI / 2, YARD = 0.06
type V3 = [number, number, number]
/** Where the family walks, in units of the villa. Every line between two of these is free of walls and furniture; the stairs are lines too. */
export const NODES: Record<string, V3> = {
    // ground floor
    front: [0, G, 3], hall: [0, G, -2.4], west: [-6.8, G, -2.7], kitchen: [-6.8, G, -5.2], cook: [-5.2, G, -5.7], sink: [-5.2, G, -8.7], sinkW: [-9.7, G, -8.7], living: [-7.4, G, 1.2], theatre: [-14.6, G, -3], theatre2: [-14.4, G, 2.6], westDoor: [-12, G, -3], gym: [-14.6, G, -6.2],
    foot: [3, G, -3.2], foot2: [3, G, -5.7], foot3: [2.6, G, -9.2], dinW: [6.3, G, 0.5], dinS: [6.3, G, 3.2], dinE: [10.9, G, 3], dinE2: [10.9, G, 0.5], dinN: [8.9, G, -2.6], dinN2: [6.3, G, -2.6], eastDoor: [12, G, 1.5], games: [14, G, 1.5], games2: [14, G, -3], music: [14.6, G, -6.3],
    // outside
    porch: [0, G, 6.6], left: [-5.6, YARD, 7.9], bench: [-15, YARD, 7.3], steps: [-8, YARD, 8.5], deck0: [-8, POOL, 10.9], deck: [-8, POOL, 12.7], deckW: [-14.8, POOL, 12.8], right: [5.6, YARD, 7.9], lawn: [7.6, YARD, 9.4], lawn2: [7.6, YARD, 14.4], gazebo0: [11.3, YARD, 11], gazebo: [14, 0.34, 12],
    garage0: [2.3, G, -9.4], garage: [2.3, YARD, -12], garageW: [-20.9, YARD, -13.6],
    // first floor
    s1a: [4, G, -9.2], s1b: [10.5, U, -9.2], u1: [11.4, U, -9.2], u2: [11.4, U, -6.4], u3: [2.2, U, -6.2], lounge: [0.5, U, -2.4], bed: [-6.4, U, -2.4], bed2: [-6.3, U, 2.2], bedDoor: [-11.5, U, 2.9], kids: [-14.5, U, 2.9], kids2: [-14.6, U, -3], play: [-14.6, U, -6], guest: [6.4, U, -2.4], guest2: [6.4, U, 2.5], s2z: [2.6, U, -9.2], kidsBed: [-17, U, 0.5],
    // second floor
    s2a: [4, U, -9.2], s2b: [10.5, T, -9.2], t1: [11.4, T, -9.2], t2: [11.4, T, -6.4], t3: [2.5, T, -6], family: [2.5, T, -3.2], pooja0: [-2, T, -3.2], pooja: [-2, T, -6.8], familyW: [-3.1, T, 0.2], master: [-6, T, -2.4], sunset: [6, T, -2.4], familyS: [0, T, 4.4], balcony: [0, T, 7],
}
/** Which of them one can go between. */
export const LINES = ['front-hall-west-kitchen-cook-sink-sinkW', 'west-westDoor-theatre-theatre2', 'theatre-gym', 'front-living-west', 'hall-foot-foot2-foot3-s1a-s1b-u1-u2-u3-lounge-bed-bed2-bedDoor-kids-kids2-play', 'kids-kidsBed', 'lounge-guest-guest2', 'hall-dinW-dinS-dinE-dinE2', 'dinW-dinN2-dinN', 'dinE2-eastDoor-games-games2-music', 'front-porch-left-steps-deck0-deck-deckW', 'left-bench', 'porch-right-lawn-lawn2', 'lawn-gazebo0-gazebo', 'foot3-garage0-garage-garageW', 'u3-s2z-s2a-s2b-t1-t2-t3-family-pooja0-pooja', 'pooja0-familyW', 'pooja0-master', 'family-sunset', 'family-familyS-balcony']
const NEXT: Record<string, string[]> = {}; for (const l of LINES) l.split('-').forEach((n, i, all) => { for (const o of [all[i - 1], all[i + 1]]) if (o) (NEXT[n] ||= []).push(o) })
const gap = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** The shortest way from one point to another. */
export function wayBetween(from: string, to: string): V3[] {
    const far = new Map([[from, 0]]), by = new Map<string, string>(), open = new Set([from])
    while (open.size) { let n = ''; for (const o of open) if (!n || far.get(o)! < far.get(n)!) n = o; open.delete(n); if (n === to) break; for (const m of NEXT[n]) { const d = far.get(n)! + gap(NODES[n], NODES[m]); if (d < (far.get(m) ?? Infinity)) { far.set(m, d); by.set(m, n); open.add(m) } } }
    const way: V3[] = []; for (let n: string | undefined = to; n; n = by.get(n)) way.unshift(NODES[n]); return way
}

/** What somebody does at a place. node: where they come from. turn: which way they look, as the furniture is turned. */
export type Spot = { node: string; turn?: number; at?: V3; seat?: Seat; bed?: number; second?: true; doing?: Person['doing'] }
const sit = (node: string, seat: Seat, doing: Person['doing'] = 'sit'): Spot => ({ node, seat, doing }), stand = (node: string, at: V3, turn: number, doing: Person['doing'] = ''): Spot => ({ node, at, turn, doing })
const C = CHAIRS
export const SPOTS: Record<string, Spot> = {
    pray1: stand('pooja', [-2.6, T, -7.3], Math.PI, 'pray'), pray2: stand('pooja', [-1.4, T, -7.3], Math.PI, 'pray'), sink: stand('sinkW', [-9.7, G, -9], Math.PI, 'cook'), island: stand('cook', [-5.4, G, -7], -Q, 'cook'),
    eat1: sit('dinW', C.dining[0], 'eat'), eat2: sit('dinW', C.dining[1], 'eat'), eat3: sit('dinW', C.dining[2], 'eat'), eat4: sit('dinE2', C.dining[3], 'eat'), eat5: sit('dinE2', C.dining[4], 'eat'), eat6: sit('dinE2', C.dining[5], 'eat'), serve1: stand('dinS', [8.7, G, 3], Math.PI), serve2: stand('dinN', [8.9, G, -2.1], 0),
    sofa1: sit('living', C.living[0]), sofa2: sit('living', C.living[2]), chair: sit('living', C.side), film1: sit('theatre2', C.theatre[0]), film2: sit('theatre2', C.theatre[2]), film3: sit('theatre2', C.back[0]), film4: sit('theatre2', C.back[2]),
    bench: sit('bench', C.bench), gazebo: stand('gazebo', [14.5, 0.34, 12.2], 0), ball: stand('lawn2', [7.6, YARD, 14.6], 0.6), deck: stand('deckW', [-15.4, POOL, 13], 0), balcony: stand('balcony', [1.2, T, 7.4], 0), tools: stand('garageW', [-21.7, YARD, -14], -Q, 'fix'),
    gym: stand('gym', [-16.9, G, -5.9], Math.PI, 'train'), cue: stand('games', [14.4, G, 0.9], Q), piano: sit('music', C.piano, 'type'), lesson: sit('kids', C.desk, 'type'), toys: stand('play', [-15, U, -6.2], -Q), hall1: sit('familyW', C.hall[0]), hall2: sit('familyW', C.hall[2]),
    bedMom: { node: 'master', bed: 2 }, bedDad: { node: 'master', bed: 2, second: true }, bedGrandma: { node: 'guest', bed: 1 }, bedGrandpa: { node: 'guest', bed: 1, second: true }, bedAunt: { node: 'sunset', bed: 3 }, bedUncle: { node: 'sunset', bed: 3, second: true }, bedSister: { node: 'kidsBed', bed: 4 }, bedBrother: { node: 'kidsBed', bed: 5 },
}

export type Kin = 'mom' | 'dad' | 'sister' | 'brother' | 'grandfather' | 'grandmother' | 'uncle' | 'aunt'
type Relative = { name: string; /** how tall, 1 is a grown-up */ size: number; pace: number; look: Look; /** from which hour on, and where */ day: [number, string][]; lines: string[]; /** said while busy with that */ busy: Record<string, string> }
export const FAMILY: Record<Kin, Relative> = {
    mom: { name: 'Mom', size: 0.95, pace: 1.3, look: { skin: 0xb98562, hair: 0x1b1411, saree: true, trim: 0xe0b040, shirt: 0x8a2f3a, trousers: 0x2f8f6b, bindi: true, bangles: true }, day: [[5.5, 'pray1'], [7, 'sink'], [9.5, 'sofa1'], [12, 'sink'], [13, 'serve1'], [14, 'hall1'], [17.5, 'sink'], [20, 'serve1'], [21, 'sofa1'], [22.5, 'bedMom']],
        lines: ['Have you eaten? There is a stove and a full fridge, use them!', 'Drive slowly. That sea road is full of taxis.', 'Your clothes are in the wardrobe, clean and ironed.', 'Call me when you are late. That is all I ask.'], busy: { cook: 'Not now, the tadka is burning! Dinner is at eight.', pray: 'Shh. Say a small prayer too, then your day goes well.' } },
    dad: { name: 'Dad', size: 1, pace: 1.3, look: { skin: 0xa8734c, hair: 0x2a2420, shirt: 0xdfe6ee, trousers: 0x4b4f58, moustache: true, belly: 0.6, glasses: 0x2a2320 }, day: [[6, 'gazebo'], [8, 'eat1'], [9, 'tools'], [13, 'eat1'], [14, 'sofa2'], [16.5, 'tools'], [20, 'eat1'], [21, 'sofa2'], [22.8, 'bedDad']],
        lines: ['A dented car? Park it in our garage, stand in front of it and repair it yourself.', 'Money does not grow on trees. The computer in the study does pay, though.', 'In my time we pushed our first car to start it.', 'Lock the garage. No, wait, it does that by itself now.'], busy: { fix: 'Hand me that spanner! If your car has a dent, stand in front of it and we get it straight.' } },
    sister: { name: 'Anu, your sister', size: 0.9, pace: 1.5, look: { skin: 0xb98562, hair: 0x1a1310, girl: true, style: 'tail', shirt: 0x8a5fd0, trousers: 0x3c5a86, shoes: 0xf0eeea }, day: [[6.5, 'lesson'], [8, 'eat2'], [9, 'lesson'], [10.5, 'hall1'], [13, 'eat2'], [14, 'lesson'], [16, 'piano'], [18, 'deck'], [20, 'eat2'], [21, 'film1'], [22.3, 'bedSister']],
        lines: ['Nice clothes! Did you find them in my wardrobe?', 'Chintu hid the remote again. Just press a button on the TV.', 'Take me along in the helicopter. Please!', 'The pool is warm today.'], busy: { type: 'I am practising. Wait for the good part!' } },
    brother: { name: 'Chintu, your brother', size: 0.76, pace: 1.7, look: { skin: 0xb07b52, hair: 0x15110f, style: 'curly', shirt: 0xf2a51c, trousers: 0x2c5fa8, shoes: 0xd23c2e }, day: [[7.5, 'eat3'], [8.5, 'toys'], [10.5, 'film1'], [13, 'eat3'], [14, 'toys'], [16, 'ball'], [18.5, 'toys'], [20, 'eat3'], [21, 'film2'], [22, 'bedBrother']],
        lines: ['Ten cars and you walk?!', 'Can I ride the red bike? I am almost tall enough!', 'I saw you fall over. Do it again!', 'Cricket or cartoons? Cartoons!'], busy: { sit: 'Sit down! The best part is coming.' } },
    grandfather: { name: 'Grandfather', size: 0.96, pace: 0.85, look: { skin: 0xa8744f, hair: 0xdedad2, kurta: true, shirt: 0xf4f1e8, trousers: 0xf0ece0, moustache: true, glasses: 0x17181a, cap: 0xf4f1e8 }, day: [[5.5, 'bench'], [8, 'eat4'], [9, 'sofa2'], [13, 'eat4'], [14, 'bedGrandpa'], [16, 'bench'], [20, 'eat4'], [21, 'bedGrandpa']],
        lines: ['I saw this road when it had more horses than cars.', 'The trains from Mumbai Central were black with steam, and never late.', 'Sit with me a while. The city will wait.', 'A good driver looks far ahead, in the street and in life.'], busy: {} },
    grandmother: { name: 'Grandmother', size: 0.9, pace: 0.85, look: { skin: 0xb98a63, hair: 0xd9d4cb, saree: true, trim: 0xc9a24a, shirt: 0xf0ead8, trousers: 0xe6dcc6, glasses: 0x6a4a2a, bindi: true, bangles: true }, day: [[5.5, 'pray2'], [8, 'eat5'], [9, 'chair'], [13, 'eat5'], [14, 'bedGrandma'], [16, 'pray2'], [18, 'chair'], [20, 'eat5'], [21, 'bedGrandma']],
        lines: ['You are too thin. Eat something!', 'Come here, let me look at you. Yes, you look like your grandfather.', 'God bless you, child.', 'Do not run on the stairs.'], busy: { pray: 'I am praying for you, and for whoever meets you on the road.' } },
    uncle: { name: 'Uncle', size: 1.02, pace: 1.3, look: { skin: 0x96643f, hair: 0x14100e, shirt: 0xc8553d, trousers: 0x2c3a55, beard: 0.7, belly: 0.4 }, day: [[6.5, 'gym'], [8, 'eat6'], [9, 'cue'], [13, 'eat6'], [14, 'balcony'], [16, 'deck'], [18, 'cue'], [20, 'eat6'], [21, 'film3'], [23.5, 'bedUncle']],
        lines: ['One game of billiards? I let you win last time.', 'I know a shortcut to CSMT. Do not ask how.', 'The suv pulls best, the sports car is faster. I tried both.', 'Do not tell your aunt I skipped the gym.'], busy: { train: 'Ninety-eight… ninety-nine… no, do not count!' } },
    aunt: { name: 'Aunt', size: 0.95, pace: 1.3, look: { skin: 0xa8734c, hair: 0x1d1512, girl: true, style: 'long', kurta: true, trim: 0xf0e0b0, shirt: 0x2f6fb0, trousers: 0xf3efe6, dupatta: 0xf28aa8, shoes: 0xb5793a, bindi: true }, day: [[6.5, 'deck'], [7.5, 'island'], [9.5, 'piano'], [12, 'island'], [13, 'serve2'], [14, 'hall2'], [17.5, 'island'], [20, 'serve2'], [21, 'film4'], [23, 'bedAunt']],
        lines: ['There is a saree in the wardrobe that would suit anybody.', 'Your uncle says he goes to the gym. I have my doubts.', 'Take a taxi fare or two, then bring me some vegetables.', 'The music room is open for everybody. Mind the sitar.'], busy: { type: 'This one is an old film song. Your grandfather asked for it.', cook: 'Try the chutney. Too much chilli? No? Good.' } },
}
/** Where somebody is at this hour; the day before goes on until the first line of the list. */
export const spotAt = (kin: Kin, hour: number) => { const d = FAMILY[kin].day; let s = d.at(-1)![1]; for (const [from, name] of d) if (hour >= from) s = name; return s }

/** The villa's side of it: units to metres, the beds, and the paint that shines as the rooms do. */
export type House = { at(x: number, y: number, z: number): THREE.Vector3; yaw: number; beds: Bed[]; paint: THREE.Material; /** feet that open doors */ feet: THREE.Vector3[]; room(p: THREE.Vector3): string; under(p: THREE.Vector3): boolean }
/** What they say first once the house is safe. */
const PROUD: Record<Kin, string> = { mom: 'Our home, and all of you in it. Thank you, my dear.', dad: 'You repaired the car and saved the house. I only told two hundred people.', sister: 'The judge framed my picture. Our picture. Fine, your picture.', brother: 'I told everybody at school that you fly a helicopter!', grandfather: 'The papers are in a bank now. I wrote down which bank. Somewhere.', grandmother: 'That was a fine drive. When is the next hearing?', uncle: 'We did it! Well, you did it. I held the door.', aunt: 'I read your grandfather’s love letter to everybody. Twice.' }
const AROUND = 48 // metres from the house within which the family is there at all
type Member = { kin: Kin; who: Person; spot: string; way: THREE.Vector3[]; /** there, and busy */ there: boolean; waits: number; told: number; out?: boolean; plain: THREE.Material | THREE.Material[] }

/** Where the root of somebody stands who sits here. */
export function chairAt(h: Pick<House, 'at' | 'yaw'>, s: Seat, size: number) { const p = h.at(s.x, s.y, s.z); p.y += s.high + 0.1 - 0.92 * size; return { at: p, yaw: h.yaw + s.turn, floor: h.at(s.x, s.y, s.z) } }

/** The family at home: each has a day of their own, and walks from one place to the next through the doors and over the stairs. */
export class Family {
    members: Member[] = []; here = false; /** those who are out with the player */ away = new Set<Kin>(); /** the house was saved */ proud = false; private hour = -1; private home: House
    constructor(scene: THREE.Object3D, world: RAPIER.World, home: House) {
        this.home = home
        for (const kin of Object.keys(FAMILY) as Kin[]) { const f = FAMILY[kin], who = new Person(scene, world, f.look, home.at(0, 0, 20)); who.name = f.name; who.root.scale.setScalar(f.size); who.stow(); this.members.push({ kin, who, spot: '', way: [], there: false, waits: 0, told: 0, plain: who.mesh.material }) }
    }
    /** Right there, without walking. */
    private put(m: Member, name: string) { m.spot = name; m.way = []; this.settle(m) }
    /** Sits, lies or stands down where the day wants them. */
    private settle(m: Member) {
        const s = SPOTS[m.spot], { who } = m, size = FAMILY[m.kin].size, h = this.home; m.there = true; m.waits = 0
        if (s.bed !== undefined) {
            const b = h.beds[s.bed], at = b.lie.clone(); if (s.second) at.add(new THREE.Vector3(Math.cos(b.yaw), 0, -Math.sin(b.yaw)).multiplyScalar(-b.wide / 2)); else if (b.wide < 1.2) at.add(new THREE.Vector3(Math.cos(b.yaw), 0, -Math.sin(b.yaw)).multiplyScalar(-b.wide / 4))
            at.add(new THREE.Vector3(Math.sin(b.yaw), 0, Math.cos(b.yaw)).multiplyScalar((size - 1) * 1.75)); who.rest(at, new THREE.Quaternion().setFromEuler(new THREE.Euler(-Q, b.yaw, 0, 'YXZ')), '', true)
        } else if (s.seat) { const p = chairAt(h, s.seat, size); who.yaw = p.yaw; who.rest(p.at, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw), s.doing || 'sit', false, p.floor) }
        else { who.capsule.setEnabled(true); who.carry(h.at(...s.at!), h.yaw + s.turn!, 0); who.doing = s.doing || '' }
    }
    /** On the way to another place. */
    private leave(m: Member, name: string) {
        const was = SPOTS[m.spot], to = SPOTS[name], at = (p: V3) => this.home.at(...p), goal = to.at || (to.seat ? [to.seat.x, to.seat.y, to.seat.z] as V3 : null), rest = m.there && (was.seat || was.bed !== undefined)
        // who is still on the way goes on from the nearest point they know
        let from = was.node; if (!m.there) { const p = m.who.pos; from = Object.keys(NODES).reduce((a, b) => at(NODES[b]).distanceTo(p) < at(NODES[a]).distanceTo(p) ? b : a) }
        if (rest) m.who.stand(was.seat ? at([was.seat.x, was.seat.y, was.seat.z]) : this.home.beds[was.bed!].side.clone(), m.who.yaw)
        m.way = [...wayBetween(from, to.node), ...goal ? [goal] : []].map(at); m.spot = name; m.there = false; m.who.doing = ''; m.waits = 0
    }
    step(hour: number, player: { pos: THREE.Vector3; up: boolean }) {
        const { home } = this, far = player.pos.distanceTo(home.at(0, 0, 0)), jump = this.hour < 0 || Math.abs(hour - this.hour) > 0.2 && Math.abs(hour - this.hour) < 23.8; this.hour = hour
        if (far > AROUND + 8 && this.here) { this.here = false; home.feet.length = 0; for (const m of this.members) m.who.stow() }
        if (far > AROUND && !this.here) return; const fresh = !this.here; this.here = true; home.feet.length = 0
        for (const m of this.members) {
            const f = FAMILY[m.kin], want = spotAt(m.kin, hour), { who } = m; if (this.away.has(m.kin)) { if (who.root.visible || who.capsule.isEnabled()) who.stow(); m.out = true; continue }
            const again = m.out; m.out = false; if (fresh || again) who.back(home.at(0, 0, 20))
            if (fresh || jump || again) this.put(m, want); else if (want !== m.spot) this.leave(m, want)
            m.told = Math.max(0, m.told - STEP)
            if (m.there) { const s = SPOTS[m.spot]; if (s.at) { const d = player.pos.clone().sub(who.pos), close = m.told > 0 && d.length() < 4; if (!close) who.doing = s.doing || ''; else who.doing = 'talk'; who.carry(who.pos.clone(), turnTo(who.yaw, close ? Math.atan2(d.x, d.z) : home.yaw + s.turn!, 6, STEP), 0) } continue }
            // somebody stands in the way: wait a moment, then squeeze past
            const to = m.way[0]; if (!to) { this.settle(m); continue } const d = to.clone().sub(who.pos), len = d.length(), flat = Math.hypot(d.x, d.z), gap = player.pos.clone().sub(who.pos), ahead = gap.x * d.x + gap.z * d.z > 0
            if (player.up && ahead && Math.abs(gap.y) < 1 && Math.hypot(gap.x, gap.z) < 0.85 && m.waits < 1.2) { m.waits += STEP; who.carry(who.pos.clone(), who.yaw, 0); continue }
            if (m.waits && Math.hypot(gap.x, gap.z) > 1.2) m.waits = 0; who.capsule.setEnabled(!m.waits)
            const go = Math.min(len, f.pace * STEP); who.carry(who.pos.clone().addScaledVector(d, len ? go / len : 0), flat > 0.02 ? turnTo(who.yaw, Math.atan2(d.x, d.z), 9, STEP) : who.yaw, f.pace); home.feet.push(who.pos); if (len <= f.pace * STEP) m.way.shift()
        }
    }
    draw(a: number, dt: number, eye: THREE.Vector3) {
        if (!this.here) return
        for (const m of this.members) { if (this.away.has(m.kin)) continue; const { who } = m, at = who.root.position, far = at.distanceTo(eye); who.root.visible = far < 28; if (!who.root.visible) continue; who.seen(far); who.draw(a, dt); who.mesh.material = this.home.under(who.pos) ? this.home.paint : m.plain as THREE.Material }
    }
    private find(kin: Kin) { return this.members.find((m) => m.kin === kin)! }
    /** Where somebody stands or sits at home; null while nobody is near enough to see. */
    where(kin: Kin) { return this.here && !this.away.has(kin) ? this.find(kin).who.pos : null }
    sleeps(kin: Kin) { return SPOTS[spotAt(kin, Math.max(0, this.hour))].bed !== undefined }
    /** Which beds somebody lies in. */
    asleep(bed: number) { return this.here && this.members.some((m) => m.there && !this.away.has(m.kin) && SPOTS[m.spot].bed === bed) }
    /** Who is close enough to talk to, and awake. */
    near(pos: THREE.Vector3) {
        if (!this.here) return null; let best: Member | null = null, least = 1.75
        for (const m of this.members) { if (this.away.has(m.kin) || m.there && SPOTS[m.spot].bed !== undefined) continue; const p = m.who.pos, d = Math.hypot(p.x - pos.x, p.z - pos.z); if (d < least && Math.abs(p.y - pos.y) < 0.9) { least = d; best = m } }
        return best && { who: best, far: least }
    }
    /** What they have to say: about what they are doing, or something else each time. */
    private said = new Map<Kin, number>()
    talk(m: Member): [string, string] {
        const f = FAMILY[m.kin], n = this.said.get(m.kin) || 0, busy = m.there ? f.busy[SPOTS[m.spot].doing || ''] : undefined; this.said.set(m.kin, n + 1); m.told = 5; if (this.proud && !n) return [f.name, PROUD[m.kin]]
        return [f.name, !n && busy ? busy : f.lines[(busy ? clamp(n - 1, 0, 99) : n) % f.lines.length]]
    }
}
