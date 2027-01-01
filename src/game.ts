import * as THREE from 'three'
import { RAPIER, GRAVITY, STEP } from './physics.ts'
import { Person, seated, type Look } from './person.ts'
import { Vehicle, type Kind, type Order } from './vehicle.ts'
import { Aircraft, type Bounds } from './aircraft.ts'
import { Traffic, type Net, type Thing } from './traffic.ts'
import { Cow } from './cow.ts'
import { Police } from './police.ts'
import { Jobs } from './jobs.ts'
import type { Ways } from './ways.ts'
import type { Burst } from './effects.ts'
import type { Noise } from './sound.ts'
import type { Prop } from './props.ts'
import type { Rail } from './rail.ts'

/** x: right, z: forwards, as the camera sees it. The others are true for the step in which the key went down. */
export type Input = { x: number; z: number; yaw: number; run: boolean; drift: boolean; jump: boolean; punch: boolean; use: boolean; flop: boolean; horn: boolean; /** up 1, down -1: for flying */ lift: number }
export const idle = (): Input => ({ x: 0, z: 0, yaw: 0, run: false, drift: false, jump: false, punch: false, use: false, flop: false, horn: false, lift: 0 })

/** Where the game happens: the test block, or the city. */
export type Route = { points: THREE.Vector3[]; loop: boolean; along: number }
export type Place = {
    start: THREE.Vector3; look: number; parked: { kind: Kind; at: THREE.Vector3; yaw: number }[]; props: Prop[]; carts: Prop[][]; crowd: number; cows: number
    /** The streets to drive on; without them there is no traffic. */
    net?: Net; ways?: Ways; named?: { name: string; at: THREE.Vector3 }[]
    /** The local trains. */
    rail?: Rail
    /** Where helicopter and plane stand, and how far they may fly. */
    pads?: { kind: 'heli' | 'plane'; at: THREE.Vector3; yaw: number }[]; area?: Bounds
    /** Street lamps in the way of this vehicle break; gives back where. fallen: those lying about. */
    smash?(v: Vehicle): THREE.Vector3[]; fallen?: Prop[]
    /** A free place at the side of a street, this far away. */
    spot(near: THREE.Vector3, from: number, to: number): { at: THREE.Vector3; yaw: number } | null
    /** A footpath to walk on, not far from here. */
    route(near: THREE.Vector3, close: boolean): Route | null
    /** Called every step with where the player is. all: load everything near at once. */
    update(at: THREE.Vector3, all?: boolean): void
    /** Brings parked vehicles and carts left far behind to the streets around the player. */
    moveOn(at: THREE.Vector3, parked: Vehicle[]): void
}
export type Walker = { who: Person; points: THREE.Vector3[]; loop: boolean; next: number; way: 1 | -1; pace: number; aside: number; scared: number; stuck: number; hits: number; hitAt: number
    /** For police and Bunty's boys: when to think again, whether they see the player, whether they have had enough. */
    plan?: number; sees?: boolean; out?: boolean }
const LOOKS: Look[] = [
    { skin: 0xa8734c, shirt: 0xe9e3d5, trousers: 0x4b4f58, hair: 0x1a1512, moustache: true, belly: 0.7 }, { skin: 0xb07b52, shirt: 0xb3272d, trousers: 0xd9a21b, hair: 0x15110f, saree: true, trim: 0xa8202c }, { skin: 0x8a5a3c, shirt: 0x26344c, jacket: 0x26344c, collar: 0x8d7a62, trousers: 0x3b3f47, hair: 0x120e0c, beard: 0.7 }, { skin: 0x7d5233, shirt: 0x3f7cac, trousers: 0x2f2a28, hair: 0x15110f, beard: 0.4 },
    { skin: 0xb98562, shirt: 0xc8553d, trousers: 0x5b5346, hair: 0x201713, long: true }, { skin: 0x96643f, shirt: 0x1f6f6a, trousers: 0x8a2f6b, hair: 0x15110f, saree: true }, { skin: 0xa8744f, shirt: 0x30343a, jacket: 0x4d5236, collar: 0xc9bda6, trousers: 0x6d5a44, shoes: 0xb9b2a6, hair: 0x1c1410 }, { skin: 0x7a4e32, shirt: 0xf4f1e8, trousers: 0xf0ece0, hair: 0x15110f, cap: 0xf4f1e8, kurta: true, beard: 0.8 },
    { skin: 0x9a6843, shirt: 0x5f8f5a, trousers: 0x37415a, hair: 0x9a948c, moustache: true, belly: 0.5 }, { skin: 0xb98a63, shirt: 0xe07a2f, trousers: 0x2c6e49, hair: 0x6d655d, saree: true }, { skin: 0x74492f, shirt: 0xe9e3d5, jacket: 0x6a4529, collar: 0xd9cfbd, trousers: 0x2c3a55, shoes: 0x3a2a20, hair: 0x100c0a, beard: 0.5 }, { skin: 0xa8734c, shirt: 0xd9a441, trousers: 0x3a3330, hair: 0x17120f },
    { skin: 0x8a5a38, shirt: 0x7a3f8f, trousers: 0x27324a, hair: 0x15110f, beard: 0.6, long: true }, { skin: 0x8f5f3e, shirt: 0xe8d3a0, trousers: 0x2456a0, hair: 0x15110f, saree: true, trim: 0xe9e6df }, { skin: 0x7d5233, shirt: 0xa9743b, trousers: 0x4a4038, hair: 0x15110f, moustache: true, kurta: true },
]
const DRIVERS = LOOKS.filter((l) => !l.saree && !l.jacket)
/** The player. */
const HERO: Look = { skin: 0xb98562, hair: 0x17110d, jacket: 0x5f2430, collar: 0xa9aeaa, shirt: 0xf4f6f6, trousers: 0xc4b7a4, shoes: 0x541a24, beard: 0.75 }
const V = () => new THREE.Vector3()

export class Game {
    world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 })
    props: Prop[]; place: Place; me: Person; cars: Vehicle[]; car: Vehicle; walkers: Walker[] = []; cows: Cow[] = []; traffic: Traffic | null = null; police: Police | null = null; jobs: Jobs | null = null
    aircraft: Aircraft[] = []; notice = '' // notice: something to tell the player
    money = 0; changed = false // changed: there is something to save
    noises: { what: Noise; at: THREE.Vector3; loud: number; high?: number }[] = [] // since the last picture
    bursts: Burst[] = [] // since the last picture: what broke
    perks = new Set<string>() // cheat codes that are on
    private mending = 0; private scene: THREE.Object3D; private ordered = new Map<Kind, Vehicle>(); private heads = false
    driving = false; time = 0
    private hitAt = -9; private tipped = 0; private safe = new THREE.Vector3(); shake = 0; freeze = 0 // for the camera, and the short stop when a punch lands
    private paces = 0; private hopLeft = 0; private jumpAsked = 0

    constructor(scene: THREE.Object3D, build: (scene: THREE.Object3D, world: RAPIER.World) => Place) {
        this.world.timestep = STEP; this.scene = scene
        const place = this.place = build(scene, this.world); this.props = place.props
        this.cars = place.parked.map((a) => new Vehicle(scene, this.world, a.kind, a.at, a.yaw)); this.car = this.cars[0]
        this.me = new Person(scene, this.world, HERO, place.start, true); this.me.yaw = place.look
        this.safe.copy(place.start); this.world.step(); place.update(place.start, true); this.world.step()
        for (let i = 0; i < place.crowd; i++) {
            const who = new Person(scene, this.world, LOOKS[i % LOOKS.length], place.start), w: Walker = { who, points: [], loop: false, next: 0, way: 1, pace: 1.2 + ((i * 37) % 100) / 140, aside: 1.2, scared: 0, stuck: 0, hits: 0, hitAt: 0 }
            this.sendOff(w, true); this.walkers.push(w)
        }
        for (let i = 0; i < place.cows; i++) { const s = place.spot(place.start, 40 + i * 10, 90 + i * 25); if (s) this.cows.push(new Cow(scene, this.world, s.at, s.yaw + 1, [0xe9dfcd, 0x8b5e3c, 0xb9a48a, 0x3b332e][i % 4])) }
        if (place.net) {
            const t = this.traffic = new Traffic(place.net, (v) => this.beep(v))
            for (const [i, kind] of (['taxi', 'car', 'taxi', 'bus', 'taxi', 'car', 'auto', 'taxi', 'car', 'taxi', 'bus', 'taxi', 'car', 'auto'] as Kind[]).entries()) {
                const v = new Vehicle(scene, this.world, kind, new THREE.Vector3(0, 2, 0)); this.man(v, DRIVERS[i % DRIVERS.length]); this.cars.push(v)
                if (!t.send(v, place.start, 12, 175, this.things())) v.park(new THREE.Vector3(place.start.x + 400, 0, i * 12), 0)
            }
        }
        if (place.ways) { this.police = new Police(scene, this); this.jobs = new Jobs(scene, this) }
        for (const p of place.pads || []) { const v = new Aircraft(scene, this.world, p.kind, p.at, p.yaw, place.area!); v.park(p.at, p.yaw); this.aircraft.push(v); this.cars.push(v) }
        for (const a of this.cars) a.track.save()
    }
    /** The player's aircraft, while flying it. */
    get flying() { return this.driving && this.car instanceof Aircraft ? this.car : null }
    /** Where the player is on the map, however high up. */
    below() { return this.me.centre().setY(0.2) }

    /** Everybody on foot who can be hit: people of the city, police, Bunty's boys. */
    folk() { return this.police ? [...this.walkers, ...this.police.officers, ...this.jobs!.boys] : this.walkers }
    /** Sees to it that there is one of these on the streets. */
    bring(kind: Kind) { if (!this.traffic || this.cars.some((v) => v.kind === kind && !v.role)) return; const i = this.spare.cars.findIndex((v) => v.kind === kind); if (i < 0) return; const v = this.spare.cars.splice(i, 1)[0]; v.back(); this.cars.push(v); this.traffic.send(v, this.me.centre(), 40, 170, this.things()) }

    private spare = { walkers: [] as Walker[], cars: [] as Vehicle[] }
    /** How many people and drivers there are; the others wait outside the game. */
    limit(people: number, drivers: number) {
        const { traffic: t, spare } = this, here = this.me.centre(); if (!t) return
        const far = (p: { x: number; z: number }) => Math.hypot(p.x - here.x, p.z - here.z)
        this.walkers.sort((a, b) => far(a.who.pos) - far(b.who.pos)); while (this.walkers.length > people) { const w = this.walkers.pop()!; w.who.stow(); spare.walkers.push(w) }
        while (this.walkers.length < people && spare.walkers.length) { const w = spare.walkers.pop()!; w.who.back(here); this.sendOff(w); this.walkers.push(w) }
        const driven = this.cars.filter((v) => v.driver && !v.role).sort((a, b) => far(b.body.translation()) - far(a.body.translation()))
        for (const v of driven.slice(0, Math.max(0, driven.length - drivers))) { t.drop(v); v.stow(); this.cars.splice(this.cars.indexOf(v), 1); spare.cars.push(v) }
        for (let n = driven.length; n < drivers && spare.cars.length; n++) { const v = spare.cars.pop()!; v.back(); this.cars.push(v); t.send(v, here, 60, 170, this.things()) }
    }

    noise(what: Noise, at: THREE.Vector3, loud = 1, high?: number) { if (this.noises.length < 24) this.noises.push({ what, at: at.clone(), loud, high }) }
    private beep(v: Vehicle) { this.noise('horn', v.point(0, 0, 1), 1, { taxi: 1, car: 1.12, auto: 1.35, bus: 0.72, jeep: 1.05, suv: 0.95, sport: 1.1, cop: 1.05, ambulance: 0.9, truck: 0.66, bike: 1.4, heli: 1.2, plane: 0.9 }[v.kind]) }
    /** Seats a driver. */
    private man(v: Vehicle, look: Look) { v.driver = seated(look); v.driver.position.set(...v.spec.seat); v.driver.scale.setScalar(v.spec.size); v.parts.root.add(v.driver) }

    /** Everything a driver has to look out for. */
    things() {
        const out: Thing[] = [], add = (p: { x: number; z: number }, r: number, who: object, soft: boolean) => out.push({ x: p.x, z: p.z, r, who, soft })
        for (const v of this.cars) { if (v instanceof Aircraft && v.body.translation().y > 4) continue; const [w, , l] = v.spec.half, n = v.kind === 'bus' ? 4 : 2, yaw = v.yaw(), at = v.body.translation(); for (let i = 0; i < n; i++) { const o = (l - w) * (i / (n - 1) * 2 - 1); add({ x: at.x + Math.sin(yaw) * o, z: at.z + Math.cos(yaw) * o }, w, v, false) } }
        for (const w of this.folk()) add(w.who.centre(), 0.35, w.who, true); if (this.jobs) for (const p of this.jobs.people()) add(p.pos, 0.35, p, true); if (!this.driving) add(this.me.centre(), 0.4, this.me, true)
        for (const c of this.cows) add(c.body.translation(), 0.8, c, true); for (const c of this.place.carts) if (c[0].mesh.visible) add(c[0].track.p1, 0.8, c, false)
        if (this.place.rail) out.push(...this.place.rail.things()); return out
    }

    /** Puts a person on a footpath near the player. */
    private sendOff(w: Walker, close = false) {
        const r = this.place.route(this.below(), close); if (!r) return
        const last = r.points.length - (r.loop ? 0 : 1), f = r.along * last, i = Math.min(last - 1, Math.floor(f))
        w.points = r.points; w.loop = r.loop; w.next = i + 1; w.way = 1; w.scared = w.stuck = 0
        w.who.place(r.points[i].clone().lerp(r.points[(i + 1) % r.points.length], f - i)); w.who.vel.set(0, 0, 0)
    }

    step(input: Input) {
        this.time += STEP
        const { me } = this, here = me.centre()
        this.place.update(here); if (Math.round(this.time / STEP) % 30 === 0) { const flat = this.below(); this.moveOn(flat); for (const w of this.walkers) if (w.who.state === 'up' && !w.loop && w.who.pos.distanceTo(flat) > 115) this.sendOff(w) }
        if (input.use) this.use()
        for (const a of this.cars) { const own = this.driving && a === this.car; a.tough = own && this.perks.has('TANK'); a.boost = own && this.perks.has('FAST') ? 1.6 : 1; if (!own && !a.role) a.siren = false }
        for (const a of this.cars) if (!(this.driving && a === this.car) && !this.traffic?.drives(a)) a.drive(0, 0, false, 1)
        this.traffic?.step(this.things())
        for (const c of this.cows) if (c.step(me.centre()) && me.state === 'up') { const d = me.pos.clone().sub(c.pos()).setY(0).normalize(); me.knock(d.multiplyScalar(6.5).setY(4)); this.shake = 0.8; this.noise('thud', me.centre()) }
        const auto = this.car
        if (input.horn && this.driving) { if (auto.parts.flash) auto.siren = !auto.siren; else this.beep(auto); for (const w of this.walkers) { const d = w.who.pos.clone().sub(auto.body.translation() as THREE.Vector3), f = auto.velocity().setY(0); if (d.length() < 14 && d.normalize().dot(f.normalize()) > 0.6) w.scared = Math.max(w.scared, 0.8) } }
        if (this.flying) this.flying.fly(input.z, -input.x, input.lift); else if (this.driving) auto.drive(input.z, -input.x, input.drift); else this.onFoot(input)
        for (const w of this.walkers) this.stroll(w)
        this.police?.step(); this.jobs?.step()
        this.wreck(); this.place.rail?.step(this)
        this.world.step()
        for (const f of this.place.fallen || []) f.track.save()
        for (const a of this.cars) a.after(); me.after(); for (const w of this.folk()) w.who.after(); if (this.jobs) for (const p of this.jobs.people()) p.after(); for (const p of this.props) p.track.save(); for (const c of this.cows) c.track.save()
        this.damage()
        for (const a of this.cars) if (a.crash > 2) this.noise('crash', a.point(0, 0, 1), Math.min(1.3, a.crash / 8))
        if (this.driving) {
            this.seat()
            const other = auto.crash > 0.9 && this.jobs ? this.cars.find((v) => v !== auto && Math.abs(v.body.translation().y - auto.body.translation().y) < 2.5 && v.touches(auto)) || null : null
            if (auto.crash > 0.9 && this.jobs) this.collided(auto, other)
            if (auto.crash > 2) this.shake = Math.max(this.shake, Math.min(1, auto.crash / 9)) // the driver stays in, however hard it was
            this.tipped = !this.flying && auto.up() < 0.5 && Math.abs(auto.speed) < 3 ? this.tipped + STEP : 0; if (this.tipped > 1.5) { this.tipped = 0; auto.setUpright() }
        }
        for (const a of this.cars) if (a.body.linvel().x ** 2 + a.body.linvel().z ** 2 > 0.3) this.runOver(a)
        if (me.landing > 6) { this.shake = Math.max(this.shake, 0.25); me.landing = 0 }
        const p = me.centre(); if (p.y < -3) this.rescue(); else if (p.y > -0.2 && (this.driving ? auto.up() > 0.8 : me.state === 'up' && me.grounded)) this.safe.copy(p)
    }

    burst(what: Burst['what'], at: THREE.Vector3, way: THREE.Vector3, hard = 5, colour?: number) { if (this.bursts.length < 40) this.bursts.push({ what, at: at.clone(), way: way.clone(), hard, colour }) }

    /** Before the step: lamps and fruit carts that a fast vehicle is about to hit give way instead of stopping it dead. */
    private wreck() {
        for (const v of this.driving ? [this.car, ...this.police?.jeeps || []] : this.police?.jeeps || []) {
            const s = v.velocity().setY(0), fast = s.length(); if (fast < 7) continue; const way = s.clone().divideScalar(fast)
            const slow = (k: number, hard: number) => { const l = v.body.linvel(); v.body.setLinvel({ x: l.x * k, y: l.y, z: l.z * k }, true); v.strike(way, hard); if (v === this.car) this.shake = Math.max(this.shake, 0.5) }
            for (const at of this.place.smash?.(v) || []) { this.burst('post', at, way); this.noise('crash', at, 0.9); this.noise('glass', at, 0.6); slow(0.86, 4) }
            for (const c of this.place.carts) { const p = c[0].track.p1; if (!c[0].mesh.visible || Math.abs(p.y - v.body.translation().y) > 2 || v.gap(p) > 0.75 + fast / 40 || (p.x - v.body.translation().x) * s.x + (p.z - v.body.translation().z) * s.z < 0) continue
                c[0].mesh.visible = false; c[0].track.body.setEnabled(false); for (const f of c.slice(1)) f.track.body.setLinvel({ x: s.x * (0.4 + Math.random() * 0.8) + (Math.random() - 0.5) * 5, y: 2 + Math.random() * 5, z: s.z * (0.4 + Math.random() * 0.8) + (Math.random() - 0.5) * 5 }, true); this.burst('wood', p, way); this.noise('crash', p, 0.8, 1.3); slow(0.92, 2.5) }
        }
    }

    /** After the step: sparks from knocks, fires that burn down or blow up, and repairs at the taxi stand. */
    private damage() {
        for (const v of this.cars) {
            if (v.hit) { const { at, way, hard, glass } = v.hit, own = this.driving && v === this.car; v.hit = null; this.burst('crash', at, way, hard, v.paintColour); if (glass) { this.burst('glass', v.point(0, v.spec.half[1] + 0.4, v.spec.half[2] * 0.35), way); this.noise('glass', at, 1) } if (own && hard > 7) this.freeze = Math.max(this.freeze, 0.06) }
            if (v.fire <= 0) continue; const manned = !!v.driver || this.driving && v === this.car
            if (v === this.car && this.driving && v.fire === 14) this.notice = 'On fire! It burns out while you stay in. Leave it, and it blows up'
            v.fire = Math.max(0, v.fire - STEP); if (!manned && v.fire < 9) this.explode(v)
        }
        const { car } = this, home = this.place.parked[0].at, p = car.body.translation()
        this.mending = this.jobs && this.driving && car.harm > 0.05 && Math.abs(car.speed) < 0.5 && Math.hypot(p.x - home.x, p.z - home.z) < 9 ? this.mending + STEP : 0; if (this.mending > 2.5) { car.mend(); this.mending = 0; this.notice = 'Shanti Kaki’s mechanic has fixed it: as good as new'; this.noise('cash', this.me.centre()) }
    }
    private explode(v: Vehicle) {
        const at = v.point(0, 0.3, 0); v.boom(); this.burst('boom', at, V().set(0, 1, 0), 20, v.paintColour); this.noise('boom', at, 1.6); const far = at.distanceTo(this.me.centre()); this.shake = Math.max(this.shake, Math.min(1.2, 14 / (far + 6)))
        for (const who of [...this.folk().map((w) => w.who), ...(this.driving ? [] : [this.me])]) { const d = who.centre().clone().sub(at).setY(0), len = d.length(); if (who.state === 'up' && len < 7) who.knock(d.normalize().multiplyScalar(9 - len).setY(4.5)) }
        for (const w of this.walkers) if (w.who.pos.distanceTo(at) < 30) w.scared = 6
        for (const o of this.props) { const d = o.track.p1.clone().sub(at), len = d.length(); if (len < 7 && o.mesh.visible) { const m = o.track.body.mass(); o.track.body.applyImpulse(d.setY(1.5).normalize().multiplyScalar(m * (8 - len)), true) } }
        for (const o of this.cars) if (o !== v) { const d = V().copy(o.body.translation() as THREE.Vector3).sub(at).setY(0), len = d.length(); if (len < 6.5) { o.strike(d.clone().negate().normalize(), 5); o.body.applyImpulse(d.normalize().multiplyScalar(o.spec.mass * 2.5), true) } }
    }

    /** Off the map or in the sea: back to the nearest street, in the same vehicle. */
    private rescue() {
        const { me, place, safe } = this, k = place.ways?.stop('', safe); place.update(safe, true)
        this.flying?.leave(); if (this.driving) { this.car.park(k ? k.road : safe.clone().setY(0), k ? k.yaw : this.car.yaw()); this.seat(); return }
        if (me.state === 'down') { me.stow(); me.back(safe) } me.place(k ? k.kerb : safe.clone().setY(0.2)); me.vel.set(0, 0, 0)
    }

    /** The player's vehicle hit another one, or a wall. */
    private collided(auto: Vehicle, other: Vehicle | null) {
        const hard = Math.max(auto.crash, other?.crash || 0); if (hard < 1.4) return; this.jobs!.bump(other, hard)
        if (!other?.driver || other.role === 'rival' || this.time - this.hitAt < 1.5 || Math.abs(auto.speed) + auto.crash < 5 || hard < 3.5 && other.role !== 'police' || Math.abs(other.speed) > Math.abs(auto.speed) + auto.crash) return // a scrape, or their own fault
        this.hitAt = this.time; this.police!.crime(other.role === 'police' ? 1.2 : 0.4)
    }

    private onFoot(input: Input) {
        const me = this.me
        if (input.flop && me.state === 'up') { me.knock(me.vel.clone().multiplyScalar(1.15).setY(2.5)); return }
        const want = V().set(-input.x, 0, input.z); if (want.lengthSq() > 1) want.normalize()
        want.applyAxisAngle(new THREE.Vector3(0, 1, 0), input.yaw).multiplyScalar(input.run ? this.perks.has('RUSH') ? 12 : 6.6 : 3)
        // A jump still counts just after leaving an edge, or when pressed just before landing.
        this.hopLeft = me.grounded ? 0.1 : this.hopLeft - STEP; this.jumpAsked = input.jump ? 0.12 : this.jumpAsked - STEP
        const jump = this.jumpAsked > 0 && this.hopLeft > 0; if (jump) this.jumpAsked = this.hopLeft = 0
        if (input.punch && me.punch()) { const near = this.inReach(2.4, 0); if (near) me.yaw = Math.atan2(near.pos.x - me.pos.x, near.pos.z - me.pos.z) }
        if (jump) this.noise('jump', me.pos)
        me.sure = this.perks.has('JUMP'); me.walk(want, jump)
        if (me.grounded && me.state === 'up' && (this.paces += Math.hypot(me.vel.x, me.vel.z) * STEP) > (input.run ? 1.5 : 0.85)) { this.paces = 0; this.noise('step', me.pos) }
        if (me.state === 'up' && me.fistLands()) this.hit()
    }

    /** The nearest person on their feet in front of the player. */
    private inReach(far: number, front: number) {
        const me = this.me, face = V().set(Math.sin(me.yaw), 0, Math.cos(me.yaw)); let best: Person | null = null, least = far
        for (const { who } of this.folk()) { if (who.state !== 'up') continue; const d = who.pos.clone().sub(me.pos), len = d.length(); if (len < least && d.normalize().dot(face) > front) { best = who; least = len } }
        return best
    }

    private hit() {
        const me = this.me, face = V().set(Math.sin(me.yaw), 0, Math.cos(me.yaw)), who = this.inReach(1.75, 0.3), mighty = this.perks.has('FIST')
        if (who) {
            const w = this.folk().find((x) => x.who === who)!
            const boy = !!this.jobs?.boys.includes(w); w.hits = this.time - w.hitAt < (boy ? 8 : 2.5) ? w.hits + 1 : 1; w.hitAt = this.time
            this.noise('punch', who.centre(), 1)
            const hard = w.hits >= (boy ? 2 : 3) || mighty || me.vel.length() > 5 // the third in a row, or a running punch
            if (hard) { who.knock(face.clone().multiplyScalar(mighty ? 13 : 4.5).setY(mighty ? 6 : 2.2), face.clone().multiplyScalar(110).setY(40)); w.hits = 0 } else who.vel.addScaledVector(face, 5)
            if (this.police && !boy) this.police.crime(this.police.officers.includes(w) ? hard ? 2.2 : 1 : hard ? 0.6 : 0.25)
            this.freeze = hard ? 0.09 : 0.045; this.shake = Math.max(this.shake, hard ? 0.55 : 0.25)
            for (const o of this.walkers) if (o.who.pos.distanceTo(me.pos) < 14) o.scared = Math.max(o.scared, o === w && !hard ? 0.6 : 4 + Math.random() * 3)
        }
        else this.noise('whoosh', me.centre())
        for (const c of this.cows) if (c.pos().distanceTo(me.pos) < 1.9 && c.pos().sub(me.pos).normalize().dot(face) > 0.3) { c.cross = 5; this.noise('punch', me.centre(), 0.5); this.noise('moo', c.pos(), 1.2) } // that was a mistake
        if (mighty) for (const v of this.cars) if (!v.role && v.gap(me.pos) < 1.3 && Math.abs(v.body.translation().y - me.pos.y) < 2.5 && V().copy(v.body.translation() as THREE.Vector3).sub(me.pos).setY(0).normalize().dot(face) > 0.2) { const m = v.spec.mass; v.body.applyImpulse(face.clone().multiplyScalar(m * 11).setY(m * 4), true); v.strike(face.clone().negate(), 9); this.noise('crash', me.centre(), 1); this.shake = Math.max(this.shake, 0.6) }
        const fist = me.pos.clone().addScaledVector(face, 0.8).setY(me.pos.y + 0.9)
        for (const p of this.props) if (p.track.p1.distanceTo(fist) < 0.95) { const m = p.track.body.mass(); p.track.body.applyImpulse(face.clone().multiplyScalar(Math.min(60, m * 6)).setY(m * 1.5), true); this.shake = Math.max(this.shake, 0.15); this.noise('thud', fist, 0.4) }
    }

    /** Brings what was left far behind to the streets around the player. */
    private moveOn(here: THREE.Vector3) {
        const { traffic: t, place } = this, driven = this.driving ? this.car : null, far = (v: Vehicle) => Math.hypot(v.body.translation().x - here.x, v.body.translation().z - here.z)
        place.moveOn(here, this.cars.filter((v) => v !== driven && !v.driver && !v.role && !v.lost && !(v instanceof Aircraft)))
        for (const v of this.aircraft) if (v !== driven && (far(v) > 260 && Math.hypot(v.home.at.x - here.x, v.home.at.z - here.z) > 60 || v.body.translation().y < -2) && far(v) > 1) v.goHome() // so that it can always be found again
        for (const c of this.cows) if (c.pos().distanceTo(here) > 150) { const s = place.spot(here, 60, 130); if (s) c.place(s.at, s.yaw + Math.random() * 3) }
        if (Math.random() < 0.15 && this.cows.length) { const c = this.cows[Math.floor(Math.random() * this.cows.length)]; this.noise('moo', c.pos(), 0.6) }
        if (!t) return
        for (const v of this.cars) if (v.lost && v !== driven && v !== this.car && far(v) > 175) { v.lost = false; v.mend(); this.man(v, DRIVERS[Math.floor(Math.random() * DRIVERS.length)]) } // far out of sight, somebody takes it: the streets stay busy
        for (const v of this.cars) { if (!v.driver || v.role || v === driven) continue; const d = t.drivers.find((o) => o.v === v); if (!d || far(v) > 175 || d.blocked > 14 && far(v) > 45) t.send(v, here, 85, 160, this.things()) }
    }

    /** The vehicle close enough to get into: a parked one, or one that is hardly moving. */
    canRide() {
        if (this.me.state !== 'up') return null
        const far = (v: Vehicle) => v.role ? 99 : v.gap(this.me.pos)
        const best = this.cars.reduce((a, b) => far(b) < far(a) ? b : a); return far(best) < 1.5 && Math.abs(best.speed) < 3.5 ? best : null
    }

    private use() {
        const me = this.me
        if (this.jobs?.canTalk()) return this.jobs.begin()
        if (!this.driving) {
            const v = this.canRide(); if (!v) return
            this.car = v; if (v.up() < 0.6) { v.setUpright(); return }
            if (v.driver) this.pullOut(v)
            this.driving = true; this.noise('door', me.centre()); me.ride(); this.seat(); return
        }
        const v = this.car
        if (v instanceof Aircraft) { if (!v.landed) { this.notice = 'Land first'; return } if (Math.abs(v.speed) > 3) { this.notice = 'Slow down first'; return } v.leave() }
        else if (Math.abs(v.speed) > 4.5 || v.up() < 0.5) return this.fallOut(v.velocity().add(v.point(Math.sign(v.spec.door), 0, 0).sub(v.body.translation() as THREE.Vector3).multiplyScalar(2.2)).setY(1.5))
        if (v.fire > 0) { v.fire = 13; this.notice = 'Run!' } // about four seconds
        this.driving = false; me.root.scale.setScalar(1); this.noise('door', me.centre()); me.stepOut(me.freeSpot(v.point(v.spec.door, 0, v.spec.seat[2])), v.yaw())
    }

    /** The driver lands on the road, and somebody from far away plays the part. */
    private pullOut(v: Vehicle, crime = 1) {
        v.parts.root.remove(v.driver!); v.driver = null; v.lost = true; this.traffic?.drop(v); if (crime) this.police?.crime(crime)
        const w = this.walkers.filter((x) => x.who.state === 'up').sort((a, b) => b.who.pos.distanceTo(this.me.pos) - a.who.pos.distanceTo(this.me.pos))[0]; if (!w) return
        const at = this.me.freeSpot(v.point(v.spec.door * 1.5, 0, v.spec.seat[2] - 0.8)), away = at.clone().sub(v.body.translation() as THREE.Vector3).setY(0).normalize()
        w.who.place(at); w.scared = 5; w.stuck = 0; w.who.knock(away.multiplyScalar(2.6).setY(1.5)); this.noise('thud', at, 0.6)
    }

    private fallOut(speed: THREE.Vector3) {
        this.driving = false; const { me, car: v } = this, x = v.spec.door * 0.95
        const out = v.point(x, 0.15, v.spec.seat[2]); out.y = Math.max(0.1, out.y - 0.3) + 0.6; me.root.scale.setScalar(1); me.root.position.copy(me.freeSpot(out))
        me.root.rotation.set(0, v.yaw(), 0); me.knock(speed); this.noise('thud', out)
    }

    /** Keeps the driver on the seat. */
    private seat() { const r = this.me.root; this.car.track.read(1, r.position, r.quaternion); this.me.pos.copy(r.position) }

    /** Cheat: brings one of these to the kerb near the player. */
    deliver(kind: Order) {
        const here = this.below(), near = (a: THREE.Vector3) => this.cars.some((c) => Math.hypot(c.body.translation().x - a.x, c.body.translation().z - a.z) < 5 + c.spec.half[2])
        let v = kind === 'heli' ? this.aircraft.find((a) => a.kind === 'heli') : this.ordered.get(kind); if (v && this.driving && v === this.car) v = undefined; if (!v && kind === 'heli') return false
        for (let i = 0; i < 12; i++) {
            const s = this.place.spot(here, 6 + i, 30 + i * 4); if (!s) continue; if (near(s.at)) continue
            if (!v) { v = new Vehicle(this.scene, this.world, kind, s.at, s.yaw); this.cars.push(v) } if (kind !== 'heli') this.ordered.set(kind, v)
            if (v instanceof Aircraft) v.leave(); v.park(s.at, s.yaw); return true
        }
        return false
    }
    /** Cheat: the vehicles close by go up, one after the other; their drivers get out first. */
    boom() {
        const here = this.me.centre(), far = (v: Vehicle) => Math.hypot(v.body.translation().x - here.x, v.body.translation().z - here.z)
        const near = this.cars.filter((v) => v !== this.car && !v.role && !(v instanceof Aircraft) && far(v) < 45 && v.harm < 1).sort((a, b) => far(a) - far(b)).slice(0, 4)
        near.forEach((v, i) => { if (v.driver) this.pullOut(v, 0); v.fire = 9.8 + i * 0.4 }); return near.length
    }
    /** Cheat: the cows stand around the player. */
    herd() { const here = this.me.centre(); this.cows.forEach((c, i) => { const a = this.me.yaw + (i - 1) * 0.8; c.place(this.me.freeSpot(new THREE.Vector3(here.x + Math.sin(a) * 5, here.y, here.z + Math.cos(a) * 5)), a + Math.PI); this.noise('moo', c.pos()) }) }

    stroll(w: Walker) {
        const { who } = w; if (who.state !== 'up') return
        const want = V()
        if (w.hits && this.time - w.hitAt < 0.5) { who.walk(want); return } // reeling
        if (w.scared > 0) {
            w.scared -= STEP; want.copy(who.pos).sub(this.me.centre()).setY(0).normalize().multiplyScalar(5.2)
            if (w.stuck > 0.4) want.applyAxisAngle(new THREE.Vector3(0, 1, 0), 1.4)
        } else {
            if (!w.points.length) { who.walk(want); return }
            const n = w.points.length, to = w.points[((w.next % n) + n) % n].clone().sub(who.pos).setY(0)
            if (to.length() < 1) { if (!w.loop && (w.next + w.way < 0 || w.next + w.way >= n)) w.way = w.way === 1 ? -1 : 1; w.next += w.way }
            want.copy(to).normalize().multiplyScalar(w.pace)
            if (w.stuck > 0.2) want.applyAxisAngle(new THREE.Vector3(0, 1, 0), w.aside) // round a tree or an auto
        }
        if (w.scared <= 0 && who.grounded && who.pos.distanceToSquared(this.me.pos) > 45 * 45) { who.glide(want); w.stuck = 0; return }
        const x = who.pos.x, z = who.pos.z; who.walk(want)
        w.stuck = Math.hypot(who.pos.x - x, who.pos.z - z) < want.length() * STEP * 0.3 ? w.stuck + STEP : Math.max(0, w.stuck - STEP * 0.5)
        if (w.stuck > 0.2 && w.stuck - STEP <= 0.2) w.aside = Math.random() < 0.5 ? 1.2 : -1.2
        if (w.stuck > 1.8) { w.stuck = 0; w.way = w.way === 1 ? -1 : 1; w.next = w.loop ? w.next + w.way : Math.min(w.points.length - 1, Math.max(0, w.next + w.way)) }
    }

    /** People in the way of the auto are thrown, or nudged aside when it only creeps. */
    private runOver(auto: Vehicle) {
        const inv = new THREE.Quaternion().copy(auto.body.rotation() as THREE.Quaternion).invert(), mid = V().copy(auto.body.translation() as THREE.Vector3), v = auto.velocity()
        const people = this.folk().map((w) => w.who); if (!this.driving) people.push(this.me)
        for (const who of people) {
            if (who.state !== 'up') continue
            const p = who.pos.clone().setY(who.pos.y + 0.5).sub(mid).applyQuaternion(inv)
            if (Math.abs(p.x) > auto.spec.half[0] + 0.33 || Math.abs(p.z) > auto.spec.half[2] + 0.33 || Math.abs(p.y) > 2) continue
            const side = Math.abs(p.x) > auto.spec.half[0], away = side ? auto.point(Math.sign(p.x), 0, 0).sub(mid).setY(0).normalize() : auto.point(0, 0, Math.sign(p.z)).sub(mid).setY(0).normalize(), towards = v.dot(away)
            if (towards > 2.8) { const s = v.length(); if (auto === this.car && this.driving && this.police && !this.jobs!.boys.some((w) => w.who === who)) this.police.crime(this.police.officers.some((w) => w.who === who) ? 2.5 : s < 9 ? 0.6 : 1); this.noise('thud', who.centre(), 1.2); who.knock(v.clone().multiplyScalar(0.95).addScaledVector(away, 1.5).setY(1.5 + s * 0.28)); this.shake = Math.max(this.shake, 0.3 + s / 30); for (const o of this.walkers) if (o.who.pos.distanceTo(who.pos) < 12) o.scared = 4 }
            else if (who !== this.me) who.vel.addScaledVector(away, 1.2)
        }
    }

    /** The police have the player: a fine, and out again at Azad Maidan. */
    caught() {
        const { me, place, police, jobs } = this, fine = Math.min(this.money, 50 + police!.stars * 100), k = place.ways!.stop('', place.named!.find((n) => n.name === 'Azad Maidan')!.at)
        this.driving = false; me.stow(); me.root.scale.setScalar(1); me.back(k.kerb); me.yaw = k.yaw; place.update(k.kerb, true); police!.clear(); for (const v of this.aircraft) v.leave(); this.money -= fine; this.changed = true
        jobs!.fail('The police caught you.'); jobs!.news = { title: 'Caught', text: fine ? `Fine ₹${fine}. Let out at Azad Maidan.` : 'Nothing in your pockets. Let out at Azad Maidan.', good: false }; this.noise('fail', me.centre())
    }
    /** Settles it with an officer on the spot. */
    pay() { const p = this.police?.price() || 0; if (!p || this.money < p) return; this.money -= p; this.changed = true; this.police!.calm(); this.jobs!.news = { title: 'Settled', text: `Fine ₹${p}`, good: true }; this.noise('cash', this.me.centre()) }
    /** To the taxi stand, with a clean record. */
    toStand() { this.police?.clear(); if (this.me.state === 'down') { this.me.stow(); this.me.back(this.place.start) } this.reset() }

    /** Back to the start; things that were pushed about go back to their places. */
    reset() {
        const none = { x: 0, y: 0, z: 0 }, { me, place } = this
        this.driving = false; me.root.scale.setScalar(1); if (me.state === 'riding') me.stepOut(place.start.clone(), place.look); if (me.state === 'up') { me.place(place.start); me.vel.set(0, 0, 0) }
        place.update(place.start, true)
        for (const v of this.aircraft) v.goHome()
        const first = this.cars[0], spot = place.parked[0]; if (!first.driver) first.park(spot.at, spot.yaw)
        for (const p of this.props) { const o = p.track.body; o.setEnabled(true); p.mesh.visible = true; o.setTranslation(p.home, true); o.setRotation({ ...none, w: 1 }, true); o.setLinvel(none, true); o.setAngvel(none, true) }
    }

    draw(a: number, dt: number) {
        this.place.rail?.draw(this.me.centre())
        if (this.heads !== this.perks.has('HEAD') || this.heads) { this.heads = this.perks.has('HEAD'); for (const p of [this.me, ...this.folk().map((w) => w.who), ...(this.jobs?.people() || [])]) p.joint.head.scale.setScalar(this.heads ? 2.4 : 1) }
        for (const o of this.cars) o.draw(a); this.me.astride = this.car.kind === 'bike'; this.me.draw(a, dt); const here = this.me.centre(); for (const p of [...this.folk().map((w) => w.who), ...(this.jobs?.people() || [])]) { p.seen(p.pos.distanceTo(here)); p.draw(a, dt) }
        if (this.driving) { this.me.root.scale.setScalar(this.car.spec.size); this.me.root.position.copy(this.car.parts.root.position).add(new THREE.Vector3(...this.car.spec.seat).applyQuaternion(this.car.parts.root.quaternion)); this.me.root.quaternion.copy(this.car.parts.root.quaternion) }
        for (const p of this.props) p.track.read(a, p.mesh.position, p.mesh.quaternion)
        for (const p of this.place.fallen || []) if (p.mesh.visible) p.track.read(a, p.mesh.position, p.mesh.quaternion)
        for (const c of this.cows) c.draw(a, dt)
    }
}
