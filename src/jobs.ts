import * as THREE from 'three'
import { STEP } from './physics.ts'
import { Person, seated, type Look } from './person.ts'
import { Vehicle, type Kind } from './vehicle.ts'
import { GOOD_SLEEP } from './modes.ts'
import type { Stop } from './ways.ts'
import type { Game, Walker } from './game.ts'

type Line = [who: string, text: string]
type Step = { goal: string; say?: Line } & ({ do: 'take'; kind: Kind } | { do: 'go'; to: string; board?: 'fernandes' | 'groom'; foot?: boolean } | { do: 'beat'; near: string } | { do: 'lose'; heat: number } | { do: 'ram'; near: string; times: number })
/** timed: the clock runs from the first drive. bumps: how many knocks are allowed. kind: the vehicle the job is done in. */
export type Mission = { title: string; talk: Line[]; steps: Step[]; pay: number; kind?: Kind; timed?: number; bumps?: number; end: Line }

const K = 'Shanti Kaki', B = 'Bunty'
export const MISSIONS: Mission[] = [
    { title: 'First fare', pay: 150, kind: 'taxi', talk: [[K, 'So you are the new driver. My late husband’s taxi has not missed a day in thirty years.'], [K, 'Mr Fernandes is waiting at Churchgate. He is never late, so neither are you.']],
        steps: [{ do: 'take', kind: 'taxi', goal: 'Get into a taxi' }, { do: 'go', to: 'Churchgate Station', board: 'fernandes', goal: 'Pick up Mr Fernandes at Churchgate Station' }, { do: 'go', to: 'Horniman Circle', goal: 'Take him to Horniman Circle', say: ['Mr Fernandes', 'Horniman Circle, please. I have been going there since before you were born.'] }], end: ['Mr Fernandes', 'Four minutes early! I do not know what to do with myself.'] },
    { title: 'Tiffin rush', pay: 250, timed: 1, talk: [[K, 'The dabbawala’s bicycle has a puncture, and four offices are hungry.'], [K, 'Hot food, cold city. Go!']],
        steps: [{ do: 'go', to: 'Churchgate Station', goal: 'Collect the tiffins at Churchgate Station', foot: true }, { do: 'go', to: 'Oval Maidan', goal: 'First tiffin: Oval Maidan', foot: true, say: ['Dabbawala', 'Four boxes. The red one is the judge’s. Do not mix them up.'] }, { do: 'go', to: 'Hutatma Chowk', goal: 'Second tiffin: Hutatma Chowk', foot: true }, { do: 'go', to: 'St Thomas Cathedral', goal: 'Third tiffin: St Thomas Cathedral', foot: true }, { do: 'go', to: 'Town Hall', goal: 'Last tiffin: Town Hall', foot: true }], end: ['Clerk', 'Still warm! And the red one is… bhindi. The judge will not be pleased.'] },
    { title: 'Bunty’s boys', pay: 300, talk: [[K, 'Bunty wants my taxi stand for his fancy app cars. He has sent three boys to scare our drivers.'], [K, 'They are at Cross Maidan. Go and have a word. A loud one.']],
        steps: [{ do: 'beat', near: 'Cross Maidan', goal: 'Knock down Bunty’s boys at Cross Maidan' }], end: [B, 'You hit my cousin! And my other cousin! This is not over!'] },
    { title: 'The wedding ride', pay: 400, kind: 'taxi', bumps: 4, talk: [[K, 'My nephew marries today, and the horse has run away.'], [K, 'Fetch him at Hutatma Chowk. The bride’s train is coming into CSMT. Gently! His turban took three hours.']],
        steps: [{ do: 'take', kind: 'taxi', goal: 'Get into a taxi' }, { do: 'go', to: 'Hutatma Chowk', board: 'groom', goal: 'Fetch the groom at Hutatma Chowk' }, { do: 'go', to: 'CSMT', goal: 'Take him gently to CSMT', say: ['Groom', 'Is it too late to go back to the horse?'] }], end: ['Groom', 'I feel sick, but that may be the wedding. Thank you!'] },
    { title: 'The borrowed bus', pay: 600, kind: 'bus', talk: [[K, 'The whole cricket team is stuck at Wankhede, and Bunty has paid off every bus.'], [K, 'So borrow one. If you stand in front of it, it stops. I did not say that.']],
        steps: [{ do: 'take', kind: 'bus', goal: 'Take a red bus: stand in front of one and it stops' }, { do: 'lose', heat: 3.5, goal: 'Lose the police: stay out of their sight', say: ['Driver', 'My bus! Police! He has not even bought a ticket!'] }, { do: 'go', to: 'Wankhede Stadium', goal: 'Bring the bus to Wankhede Stadium' }], end: ['Captain', 'We made it! All eleven of us, and somebody’s goat.'] },
    { title: 'Bunty’s last ride', pay: 1000, talk: [[K, 'Bunty has my stand’s papers in his white car, near Hutatma Chowk.'], [K, 'Bump that car until he gives up. For my husband. And for the insurance.']],
        steps: [{ do: 'ram', near: 'Hutatma Chowk', times: 4, goal: 'Ram Bunty’s car' }], end: [B, 'Take the papers! Take them! My mother is going to kill me about this car.'] },
]
const LOOK: Record<'kaki' | 'fernandes' | 'groom' | 'boy' | 'bunty', Look> = {
    kaki: { skin: 0x96643f, shirt: 0xd9572b, trousers: 0x6a1f4f, hair: 0xb9b3aa, saree: true, trim: 0xe0a93a }, fernandes: { skin: 0xa8734c, shirt: 0xe9e6df, trousers: 0x55585c, hair: 0xb9b3aa, moustache: true, long: true, belly: 0.6 }, groom: { skin: 0x96643f, shirt: 0xe8d9a8, trousers: 0xe8d9a8, hair: 0x15110f, turban: 0xc8321f, kurta: true, shoes: 0x7a4a1e, moustache: true },
    boy: { skin: 0x8a5a38, shirt: 0x17181a, trousers: 0x30343c, hair: 0x15110f, beard: 0.9 }, bunty: { skin: 0xa8734c, shirt: 0xb545a0, trousers: 0xf0ece0, hair: 0x15110f, moustache: true, belly: 0.8 },
}
type Now = { m: Mission; at: number; left: number | null; limit: number; bumps: number; hits: number; fare: number }
export type Blip = { x: number; z: number; colour: string; name?: string }

export class Jobs {
    done = 0; now: Now | null = null; goal: Stop | null = null; mark: THREE.Vector3 | null = null // where the marker stands
    boys: Walker[] = []; news: { title: string; text: string; good: boolean } | null = null; failed = false; kaki: Person; home: THREE.Vector3
    private lines: (Line & { till?: number })[] = []; private game: Game; private guest: Person; private inside: { v: Vehicle; body: THREE.Object3D } | null = null; private bunty: Vehicle; private boysOff: Walker[]
    private stops = new Map<string, Stop>(); private fare: Stop | null = null; private tick = 0; private lost = 0; private hurt = 0; private hurtAt = 0; private bumpAt = -9
    constructor(scene: THREE.Object3D, game: Game) {
        this.game = game; const p = game.place, h = p.look; this.home = p.start.clone().add(new THREE.Vector3(Math.sin(h) * 7, 0, Math.cos(h) * 7)); const person = (l: Look) => new Person(scene, game.world, l, this.home)
        this.kaki = person(LOOK.kaki); this.kaki.yaw = h + Math.PI; this.guest = person(LOOK.fernandes); this.guest.name = 'fernandes'; this.guest.stow()
        this.boysOff = [0x17181a, 0x7a1f1f, 0x274a38].map((shirt) => { const who = person({ ...LOOK.boy, shirt }); who.stow(); return { who, points: [], loop: false, next: 0, way: 1 as const, pace: 1.3, aside: 1.2, scared: 0, stuck: 0, hits: 0, hitAt: 0 } })
        this.bunty = new Vehicle(scene, game.world, 'car', p.start, 0, 0xf4f4f0); this.bunty.role = 'rival'; this.seat(this.bunty, LOOK.bunty, false); this.bunty.stow()
        for (const n of p.named!) this.stops.set(n.name, p.ways!.stop(n.name, n.at)); const w = p.named!.find((n) => n.name === 'Wankhede Stadium')!; this.stops.set(w.name, p.ways!.stop(w.name, w.at, true))
    }
    stop(name: string) { return this.stops.get(name)! }

    private seat(v: Vehicle, look: Look, behind: boolean) { const o = seated(look), [x, y, z] = v.spec.seat; o.position.set(behind ? -x : x, y, behind ? z - 0.75 : z); o.scale.setScalar(v.spec.size); v.parts.root.add(o); if (!behind) v.driver = o; return o }
    private say(...l: Line[]) { for (const a of l) this.lines.push([...a] as Line) }
    get line(): Line | null { return this.lines[0] || null }
    /** Kaki has a job, and this way of playing leads the player to it. */
    private get calls() { return !this.now && this.game.rules.jobs === 'lead' && this.done < MISSIONS.length }
    /** Ends whatever goes on, without blame. */
    drop() { this.end(); this.lines.length = 0; this.failed = false; this.news = null }
    /** Kaki is near enough to talk to, and has something to say. */
    canTalk() { return !this.now && this.game.rules.jobs !== 'none' && !this.game.driving && this.done < MISSIONS.length && this.game.me.state === 'up' && this.game.me.pos.distanceTo(this.kaki.pos) < 3 }

    begin(m = MISSIONS[this.done], fare = 0) {
        this.end(); this.failed = false; this.now = { m, at: -1, left: null, limit: 0, bumps: 0, hits: 0, fare }; this.lines.length = 0; this.say(...m.talk); this.next()
    }
    /** Again, from the taxi stand. */
    retry() { if (this.failed) { this.game.toStand(); this.begin() } }

    private next() {
        const { game } = this, n = this.now!; n.at++; const s = n.m.steps[n.at]
        if (!s) { game.paid(n.m.pay, n.fare ? 'Taxi fare' : n.m.title); game.noise('cash', game.me.centre()); const more = n.fare && game.rested ? GOOD_SLEEP : 0; if (more) { game.rested = false; game.paid(more, 'Good sleep') } this.news = { title: n.fare ? 'Fare paid' : 'Job done', text: `₹${n.m.pay}${more ? ` and ₹${more} more: you slept well` : ''}`, good: true }; this.lines.length = 0; this.say(n.m.end); if (!n.fare) this.done++; this.end(); game.changed = true; if (this.done === MISSIONS.length && !n.fare) this.say([K, 'The stand is safe, and half of it is yours. The city always needs a taxi: go and find passengers.']); return }
        if (s.say) { this.lines.length = 0; this.say(s.say) } n.hits = 0; this.goal = s.do === 'go' ? this.stop(s.to) : null
        if (s.do === 'go' && s.board) { this.guest.stow(); this.dress(s.board); this.guest.back(this.goal!.kerb); this.guest.yaw = this.goal!.yaw - Math.PI / 2 }
        if (s.do === 'lose' && game.police!.heat < s.heat) game.police!.crime(s.heat - game.police!.heat)
        if (s.do === 'beat') for (let i = 0; this.boysOff.length; i++) { const w = this.boysOff.pop()!, k = this.stop(s.near), a = k.yaw; w.who.back(k.kerb.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(i * 1.7 - 1.7))); w.who.yaw = a - Math.PI / 2; w.scared = w.hits = w.stuck = 0; w.out = false; this.boys.push(w) }
        if (s.do === 'ram') { const k = this.stop(s.near), v = this.bunty; v.back(); v.park(k.road, k.yaw); if (!game.cars.includes(v)) game.cars.push(v); this.lost = 0 }
        if (n.m.timed && n.at === 0) { let from = game.me.centre(), all = 0; for (const o of n.m.steps) if (o.do === 'go') { const k = this.stop(o.to).road; all += game.place.ways!.length(from, k); from = k } n.left = n.limit = Math.round(all / 10 * n.m.timed + 12 * n.m.steps.length) }
    }
    private dress(who: 'fernandes' | 'groom') { if (this.guest.name === who) return; this.guest.wear(LOOK[who]); this.guest.name = who }

    /** Clears the stage. */
    private end() {
        this.now = null; this.goal = this.mark = this.fare = null; this.guest.stow(); if (this.inside) { this.inside.v.parts.root.remove(this.inside.body); this.inside = null }
        for (const w of this.boys) { w.who.stow(); this.boysOff.push(w) } this.boys = []
        const i = this.game.cars.indexOf(this.bunty); if (i >= 0) { this.game.traffic!.drop(this.bunty); this.bunty.stow(); this.game.cars.splice(i, 1) }
    }
    fail(why: string) { if (!this.now) return; const own = !this.now.fare; this.end(); this.lines.length = 0; this.failed = own; this.news = { title: own ? 'Job failed' : 'Fare lost', text: why, good: false }; this.game.noise('fail', this.game.me.centre()) }

    /** The player's vehicle hit something; other: which vehicle, if it was one. */
    bump(other: Vehicle | null, hard: number) {
        const n = this.now; if (!n || this.game.time - this.bumpAt < 0.9) return; this.bumpAt = this.game.time
        if (other === this.bunty) { n.hits++; const s = n.m.steps[n.at]; if (s.do === 'ram') { if (n.hits >= s.times) this.next(); else if (n.hits === 2) this.say([B, 'Hey! That is a rented car!']); else if (n.hits === 3) this.say([B, 'Fine! We can talk about this!']) } return }
        if (hard > 3 && this.inside) { n.bumps++; if (n.m.bumps !== undefined && n.bumps > n.m.bumps) this.fail('Too many knocks. The turban is ruined.') }
    }

    step() {
        const { game } = this, { me } = game, here = me.centre(), n = this.now; this.tick++
        const l = this.lines[0]; if (l) { l.till ??= game.time + 1.6 + l[1].length * 0.045; if (game.time > l.till) this.lines.shift() }
        const stand = (who: Person) => { if (who.state === 'up') who[who.pos.distanceToSquared(me.pos) > 45 * 45 ? 'glide' : 'walk'](new THREE.Vector3()) }
        stand(this.kaki); if (this.guest.root.visible) stand(this.guest); for (const w of this.boys) this.fight(w, here)
        const near = (k: Stop, by: number) => Math.hypot(k.road.x - here.x, k.road.z - here.z) < by, stopped = game.driving && Math.abs(game.car.speed) < 1 && (!game.flying || game.flying.landed)
        if (!n) { this.goal = null; this.mark = this.calls ? this.kaki.pos : null; this.seekFare(here, stopped, near); return }
        const s = n.m.steps[n.at]; this.mark = this.goal?.road || null
        if (n.left !== null && (n.left -= STEP) < 0) return this.fail('Too late.')
        if (this.inside && !game.driving && Math.hypot(this.inside.v.body.translation().x - here.x, this.inside.v.body.translation().z - here.z) > 45) return this.fail('Your passenger walked off.')
        if (s.do === 'take') { if (game.driving && game.car.kind === s.kind) return this.next(); if (this.tick % 20 === 1) game.bring(s.kind); const c = this.nearest(s.kind, here); this.mark = c && new THREE.Vector3().copy(c.body.translation() as THREE.Vector3).setY(0) }
        else if (s.do === 'go') {
            const fit = !n.m.kind || game.driving && game.car.kind === n.m.kind, right = !this.inside || game.driving && game.car === this.inside.v
            if (fit && right && near(this.goal!, 7.5) && (stopped || s.foot && !game.driving && me.grounded)) { if (s.board) { this.guest.stow(); this.inside = { v: game.car, body: this.seat(game.car, LOOK[s.board], true) }; game.noise('door', here) } return this.next() }
        }
        else if (s.do === 'lose') { if (!game.police!.stars) return this.next() }
        else if (s.do === 'beat') { const left = this.boys.filter((w) => !w.out); if (!left.length) return this.next(); this.mark = left.reduce((a, b) => a.who.pos.distanceTo(here) < b.who.pos.distanceTo(here) ? a : b).who.centre().setY(0) }
        else {
            const v = this.bunty, p = v.body.translation(), far = Math.hypot(p.x - here.x, p.z - here.z); this.mark = new THREE.Vector3(p.x, 0, p.z)
            if (far < 38 && !game.traffic!.drives(v)) { game.traffic!.join(v, 10.5); this.say([B, 'You again? Eat my dust!']) }
            this.lost = game.traffic!.drives(v) && far > 190 ? this.lost + STEP : 0; if (this.lost > 10) return this.fail('Bunty got away.')
            if (v.up() < 0.5) return this.next()
        }
    }
    private nearest(kind: Kind, here: THREE.Vector3) { const far = (v: Vehicle) => Math.hypot(v.body.translation().x - here.x, v.body.translation().z - here.z); return this.game.cars.filter((v) => v.kind === kind && !v.role).sort((a, b) => far(a) - far(b))[0] || null }

    /** Between jobs, in an empty taxi: somebody at the kerb wants a ride. */
    private seekFare(here: THREE.Vector3, stopped: boolean, near: (k: Stop, by: number) => boolean) {
        const { game } = this, ways = game.place.ways!, off = !game.rules.fares || !game.driving || game.car.kind !== 'taxi' || !!game.police!.stars
        if (this.fare && (off || !near(this.fare, 230))) { this.fare = null; this.guest.stow() } if (off) return
        if (!this.fare) {
            if (this.tick % 60) return; const a = Math.random() * 6.3, d = 70 + Math.random() * 60, k = ways.stop('', here.clone().add(new THREE.Vector3(Math.sin(a) * d, 0, Math.cos(a) * d))); if (near(k, 45) || !near(k, 190)) return
            this.fare = k; this.dress('fernandes'); this.guest.back(k.kerb); this.guest.yaw = k.yaw - Math.PI / 2; return
        }
        if (!stopped || !near(this.fare, 7.5)) return
        const from = this.fare.road, to = [...this.stops.values()].filter((k) => { const d = k.road.distanceTo(from); return d > 220 && d < 1500 }), k = to[Math.floor(Math.random() * to.length)], pay = Math.round((25 + ways.length(from, k.road) * 0.12) / 5) * 5, look = 'fernandes' as const
        this.begin({ title: 'Taxi fare', talk: [['Passenger', `${k.name}, please.`]], pay, kind: 'taxi', steps: [{ do: 'go', to: k.name, goal: `Take the passenger to ${k.name}` }], end: ['Passenger', 'Keep the change. There is none.'] }, 1)
        this.inside = { v: game.car, body: this.seat(game.car, LOOK[look], true) }; game.noise('door', here)
    }

    /** One of Bunty's boys: comes closer, and swings. Once down, he has had enough. */
    private fight(w: Walker, here: THREE.Vector3) {
        const { game } = this, { me } = game, { who } = w; if (who.state === 'down') w.out = true; if (who.state !== 'up') return
        const d = here.clone().sub(who.pos).setY(0), far = d.length(), want = new THREE.Vector3()
        if (w.out) { if (far < 60) want.copy(d).normalize().multiplyScalar(-5) }
        else if (w.hits && game.time - w.hitAt < 0.5) { /* reeling */ }
        else if (far < 24 && !game.driving && me.state === 'up') {
            if (far > 1.25) want.copy(d).normalize().multiplyScalar(3.7); else { who.yaw = Math.atan2(d.x, d.z); if (game.time > (w.plan || 0) && who.punch()) w.plan = game.time + 1.3 + Math.random() }
            if (who.fistLands() && far < 1.7) { game.noise('punch', me.centre()); game.shake = Math.max(game.shake, 0.4); me.vel.addScaledVector(d.clone().normalize(), 4); this.hurt = game.time - this.hurtAt < 4 ? this.hurt + 1 : 1; this.hurtAt = game.time; if (this.hurt >= 4) { this.hurt = 0; me.knock(d.normalize().multiplyScalar(4).setY(2.5)) } }
        }
        if (who.pos.distanceToSquared(me.pos) > 45 * 45) who.glide(want); else who.walk(want)
    }

    /** What the screen shows. */
    view() {
        const n = this.now, s = n?.m.steps[n.at]; let goal = ''
        if (n && s) { goal = s.goal; if (this.inside && !this.game.driving) goal = 'Get back into the taxi'; else if (s.do === 'go' && n.m.kind && !(this.game.driving && this.game.car.kind === n.m.kind)) goal = `Get into a ${n.m.kind}`; if (s.do === 'ram') goal += ` · ${n.hits} of ${s.times}`; if (s.do === 'beat') goal += ` · ${this.boys.filter((w) => w.out).length} of ${this.boys.length}`; if (n.m.bumps !== undefined && this.inside) goal += ` · ${n.bumps} of ${n.m.bumps} knocks` }
        else if (this.fare) goal = 'Somebody needs a taxi: stop beside them'
        else if (this.calls && !this.failed) goal = 'See Shanti Kaki at the taxi stand'
        return { title: n?.m.title || '', goal, left: n?.left ?? null, line: this.line }
    }
    /** Where the line on the map leads. */
    get target() { return this.now ? this.mark : this.fare ? this.fare.road : this.mark }
    blips() { const out: Blip[] = []; if (this.calls) out.push({ x: this.kaki.pos.x, z: this.kaki.pos.z, colour: '#d9572b' }); const t = this.now ? this.mark : this.fare?.road; if (t) out.push({ x: t.x, z: t.z, colour: '#1f9d55' }); return out }
    people() { return [this.kaki, ...(this.guest.root.visible ? [this.guest] : [])] }
}
