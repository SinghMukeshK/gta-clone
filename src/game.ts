import * as THREE from 'three'
import { RAPIER, GROUP, GRAVITY, STEP, clamp, damp, turnTo } from './physics.ts'
import { Person, seated, type Look } from './person.ts'
import { Vehicle, type Kind, type Order } from './vehicle.ts'
import { GOOD_SLEEP, MODES, type Mode, type Rules } from './modes.ts'
import { Aircraft, type Bounds } from './aircraft.ts'
import { Boat, SEA, type Waters } from './boat.ts'
import { Traffic, type Net, type Thing } from './traffic.ts'
import { Cow } from './cow.ts'
import { Police } from './police.ts'
import { Jobs } from './jobs.ts'
import type { Park, Ride } from './park.ts'
import type { Gateway } from './gateway.ts'
import type { Stadium } from './stadium.ts'
import type { Zoo } from './zoo.ts'
import type { Ways } from './ways.ts'
import type { Burst } from './effects.ts'
import type { Noise } from './sound.ts'
import type { Prop } from './props.ts'
import type { Rail } from './rail.ts'
import { dressed, outfits, type Wear, type Who } from './looks.ts'
import { Family, chairAt, type House } from './family.ts'
import { CHANNELS, Chore, DESK, SEARCH, SHIFTS, Screens, repair } from './household.ts'
import { CHAIRS, WARDROBES, type Screen, type Seat } from './rooms.ts'
import { HOUSE_SOFA, HOUSE_WARDROBES } from './house.ts'
import type { buildGate } from './gate.ts'
import { NAMES, PAINTS, PRICES, SHOWROOM, TRIAL, TUNED, type Owned, type buildShowroom } from './showroom.ts'
import type { Aboard, Express } from './express.ts'
import { Cooking, DISHES, GOODS, MOST, firstFood, type Good } from './kitchen.ts'

/** x: right, z: forwards, as the camera sees it. The others are true for the step in which the key went down. */
export type Input = { x: number; z: number; yaw: number; run: boolean; drift: boolean; jump: boolean; punch: boolean; use: boolean; flop: boolean; horn: boolean; /** up 1, down -1: for flying */ lift: number }
export const idle = (): Input => ({ x: 0, z: 0, yaw: 0, run: false, drift: false, jump: false, punch: false, use: false, flop: false, horn: false, lift: 0 })

/** Where the game happens: the test block, or the city. */
export type Route = { points: THREE.Vector3[]; loop: boolean; along: number }
/** lie: where the feet of a sleeper are. side: where one stands up again. yaw: the way the feet point. */
export type Bed = { lie: THREE.Vector3; middle: THREE.Vector3; side: THREE.Vector3; yaw: number; wide: number }
/** A night, in seconds: lying down, the next morning while it is dark, the light again, getting up, on one's feet. */
export const NIGHT = { down: 0.9, dark: 1.1, dawn: 2.6, light: 4.6, up: 5.7, end: 6.5 }
export type Place = {
    start: THREE.Vector3; look: number; parked: { kind: Kind; at: THREE.Vector3; yaw: number }[]; props: Prop[]; carts: Prop[][]; /** those with a place of their own: in the garage of the villa, and the buses at the station */ fleet?: { kind: Kind; at: THREE.Vector3; yaw: number; colour: number }[]; crowd: number; cows: number
    /** The streets to drive on; without them there is no traffic. */
    net?: Net; ways?: Ways; named?: { name: string; at: THREE.Vector3 }[]
    /** The villa: its rooms, and what moves in them. */
    home?: House & { screens: Screen[]; door: { at: THREE.Vector3; yaw: number }; bays: { at: THREE.Vector3; yaw: number }[]; grounds(p: THREE.Vector3): boolean; water(p: THREE.Vector3): number | null; stove: { top: THREE.Vector3; stand: THREE.Vector3; yaw: number; show(cook: Cooking | null, dt: number): void }; live(feet: THREE.Vector3, body: THREE.Mesh, dt: number): void }
    /** Where cars are sold, and the gate of the city. */
    showroom?: ReturnType<typeof buildShowroom>; gate?: ReturnType<typeof buildGate>
    /** The local trains. */
    rail?: Rail
    /** the long-distance trains at the station, for the map */ express?: { trains: Express[]; at(p: { x: number; z: number }): Express | null; draw(): void; places(): number[][] }
    /** Where helicopter and plane stand, and how far they may fly. */
    /** where the boats lie */ jetty?: { waters: Waters; ashore(p: { x: number; z: number }, half: number): THREE.Vector3 | null; inside(p: { x: number; z: number }): boolean }
    pads?: { kind: 'heli' | 'plane' | 'jet'; at: THREE.Vector3; yaw: number; dress?: { colour: number; name: string } }[]; area?: Bounds
    /** The amusement park. */
    park?: Park; gateway?: Gateway; stadium?: Stadium; zoo?: Zoo
    /** Street lamps in the way of this vehicle break; gives back where. fallen: those lying about. */
    smash?(v: Vehicle): THREE.Vector3[]; fallen?: Prop[]
    /** A free place at the side of a street, this far away. */
    spot(near: THREE.Vector3, from: number, to: number): { at: THREE.Vector3; yaw: number } | null
    /** A footpath to walk on, not far from here. */
    route(near: THREE.Vector3, close: boolean): Route | null
    /** Where somebody can stand at this point of the map, or close to it; null for the sea and beyond the city. */
    land?(at: { x: number; z: number }): THREE.Vector3 | null
    /** Whether a house stands at this point. */
    built?(x: number, z: number): boolean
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
const DEALER: Look = { skin: 0xa8734c, shirt: 0xf4f1e8, jacket: 0x23262d, collar: 0xc4161c, trousers: 0x23262d, hair: 0x15110f, moustache: true }
const DRIVERS = LOOKS.filter((l) => !l.saree && !l.jacket)
const V = () => new THREE.Vector3(), smooth = (v: number) => { const k = clamp(v, 0, 1); return k * k * (3 - 2 * k) }

export class Game {
    world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 })
    props: Prop[]; place: Place; me: Person; cars: Vehicle[]; car: Vehicle; walkers: Walker[] = []; cows: Cow[] = []; traffic: Traffic | null = null; police: Police | null = null; jobs: Jobs | null = null
    aircraft: Aircraft[] = []; notice = '' // notice: something to tell the player
    /** The night in the bed: how long it has gone on. */
    sleeper: { bed: Bed; t: number; from: THREE.Vector3; yaw: number } | null = null
    rested = false; morning = false // rested: slept, and no fare since. morning: true when the clock has to go on to the next one
    /** What is at home to cook with, and for how many hours the last meal still gives strength: one runs faster then. */
    food = firstFood(); fed = 0; cook: Cooking | null = null; private heard = 0
    /** The list that is open: what the cart sells, or what can be cooked. */
    list: 'cart' | 'stove' | 'wardrobe' | 'tv' | 'desk' | 'shop' | null = null
    /** At home: the family, the televisions and computers, where the player sits, and what is being worked on. */
    family: Family | null = null; screens: Screens | null = null; sat: { seat: Seat; from: THREE.Vector3; tv: number; pc: number } | null = null; chore: Chore | null = null; /** what the player rides on in the amusement park, and where they got in */ fun: Ride | null = null; private bench: Vehicle | null = null
    /** The time in the city, as the one who keeps it says; skip: hours that work took. */
    clock = 11; day = 1; skip = 0; desk = { day: 0, done: 0 }
    /** What somebody at home says. */
    said: { who: string; words: string; left: number; at: THREE.Vector3 } | null = null; private telly = 0; private told = false
    money = 0; changed = false // changed: there is something to save
    /** What came in and went out, newest first. */
    book: { what: string; sum: number }[] = []
    /** Money that comes in, or goes out when it is less than nothing. */
    paid(sum: number, what: string) { this.changed = true; if (!sum) return; this.money += sum; this.book.unshift({ what, sum }); this.book.length = Math.min(this.book.length, 30) }
    noises: { what: Noise; at: THREE.Vector3; loud: number; high?: number }[] = [] // since the last picture
    bursts: Burst[] = [] // since the last picture: what broke
    mode: Mode = 'missions'
    perks = new Set<string>() // cheat codes that are on
    private mending = 0; private scene: THREE.Object3D; private ordered = new Map<Kind, Vehicle>(); private heads = false
    /** Who the player is. */
    who: Who = 'dev'
    become(who: Who) { if (who === this.who) return; this.who = who; this.me.wear(dressed(who, this.wear)) }
    /** What the player has on, from a wardrobe at home. */
    wear: Wear = ''
    dress(wear: Wear) { if (wear === this.wear) return; this.wear = wear; this.me.wear(dressed(this.who, wear)); this.changed = true }
    readonly fleet: Vehicle[] = []
    /** The cars the player has bought; each has its place in the car court of the villa. */
    owned: Owned[] = []; private mine: Vehicle[] = []
    /** A car of the showroom on a test drive, and the seconds that are left. */
    trial: { v: Vehicle; left: number; of: Owned } | null = null; dealer: Person | null = null; private word = 0; private gated = { side: 0, at: -99 }
    /** The express train the player drives; driving is false meanwhile. */
    train: Express | null = null; /** where the player is inside it, as a passenger; null at the controls */ aboard: Aboard | null = null
    driving = false; time = 0
    private hitAt = -9; private tipped = 0; private safe = new THREE.Vector3(); shake = 0; freeze = 0 // for the camera, and the short stop when a punch lands
    private paces = 0; private hopLeft = 0; private jumpAsked = 0

    constructor(scene: THREE.Object3D, build: (scene: THREE.Object3D, world: RAPIER.World) => Place) {
        this.world.timestep = STEP; this.scene = scene
        const place = this.place = build(scene, this.world); this.props = place.props
        this.cars = place.parked.map((a) => new Vehicle(scene, this.world, a.kind, a.at, a.yaw)); this.car = this.cars[0]
        this.me = new Person(scene, this.world, dressed('dev', ''), place.start, true); this.me.yaw = place.look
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
        for (const p of place.pads || []) { const v = new Aircraft(scene, this.world, p.kind, p.at, p.yaw, place.area!, p.dress); v.park(p.at, p.yaw); this.aircraft.push(v); this.cars.push(v) }
        for (const f of place.fleet || []) { const v = f.kind === 'pedalo' || f.kind === 'motorboat' ? new Boat(scene, this.world, f.kind, f.at, f.yaw, f.colour, place.jetty!.waters) : new Vehicle(scene, this.world, f.kind, f.at, f.yaw, f.colour); v.base = { at: f.at, yaw: f.yaw }; v.stow(); this.fleet.push(v) } this.keep(place.start)
        if (place.home) { const h = place.home, s = this.screens = new Screens(scene, h.screens, h.at, h.yaw); this.family = new Family(scene, this.world, h); for (const [x, z, on] of [[-10.5, -4.38, 1], [-17.9, -4.38, 3]]) { const i = s.near(h.at(x, 0.25, z + 1)); if (i >= 0) s.on[i] = on } }
        if (place.showroom) { const d = place.showroom.dealer; this.dealer = new Person(scene, this.world, DEALER, d.at); this.dealer.yaw = d.yaw }
        for (const a of this.cars) a.track.save()
    }
    /** Those with a place of their own stand there when the player is near, and are put away when nobody is. */
    private keep(here: THREE.Vector3) {
        const far = (p: { x: number; z: number }) => Math.hypot(p.x - here.x, p.z - here.z)
        for (const v of this.fleet) {
            v.parts.light.visible = this.driving && v === this.car // parked at home they do not light up the walls
            if (this.driving && v === this.car || v.driver || v.role) continue; const { at, yaw } = v.base!, i = this.cars.indexOf(v), p = v.body.translation()
            if (i >= 0) { if ((far(p) > 185 || p.y < -2 && !(v instanceof Boat)) && far(at) > 60) { v.stow(); this.cars.splice(i, 1) } continue }
            if (far(at) < 150 && !this.cars.some((o) => o.gap(at) < v.spec.half[0] + 0.1)) { v.back(); v.park(at, yaw); this.cars.push(v) }
        }
    }
    get rules(): Rules { return MODES[this.mode] }
    /** Another way to play: a job in progress is put back, to be started again later. */
    setMode(mode: Mode) { if (mode === this.mode) return; this.rise(); this.list = this.cook = null; this.me.doing = ''; this.mode = mode; this.jobs?.drop(); if (!this.rules.police) this.police?.clear() }
    /** At the wheel of one of these at once; false when there is no room for it. */
    startIn(kind: Order) {
        const { me, place } = this; if (this.driving && this.car.kind === kind) return true; this.rise(); this.alight(place.start.clone()); this.ashore(place.start)
        if (this.flying) { const v = this.flying, down = place.land?.(v.body.translation()) || place.start; v.goHome(); this.driving = false; me.root.scale.setScalar(1); me.stepOut(down.clone(), me.yaw) }
        else if (this.driving) { const v = this.car; v.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.driving = false; me.root.scale.setScalar(1); me.stepOut(me.freeSpot(v.point(v.spec.door, 0, v.spec.seat[2])), v.yaw()) }
        else if (me.state !== 'up') { const at = me.centre().clone(); me.stow(); me.back(at) }
        place.update(this.below(), true); this.world.step()
        if (!this.deliver(kind)) { me.place(place.start); place.update(place.start, true); this.world.step(); if (!this.deliver(kind)) return false } // no kerb here: from the taxi stand
        this.car = kind === 'heli' ? this.aircraft.find((a) => a.kind === 'heli')! : this.ordered.get(kind)!; this.driving = true; this.tipped = 0; me.ride(); this.seat(); place.update(this.below(), true); this.safe.copy(me.centre()); return true
    }
    /** The player's aircraft, while flying it. */
    get flying() { return this.driving && this.car instanceof Aircraft ? this.car : null }
    /** The player's boat, while out with it. */
    get sailing() { return this.driving && this.car instanceof Boat ? this.car : null }
    /** Out of the boat, which goes back to its rope, to this place. */
    private ashore(at: THREE.Vector3) { const v = this.sailing; if (!v) return; v.park(v.base!.at, v.base!.yaw); this.driving = false; this.me.root.scale.setScalar(1); this.me.stepOut(at.clone(), this.me.yaw) }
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
    private beep(v: Vehicle) { this.noise('horn', v.point(0, 0, 1), 1, { taxi: 1, car: 1.12, auto: 1.35, bus: 0.72, jeep: 1.05, suv: 0.95, sport: 1.1, cop: 1.05, ambulance: 0.9, truck: 0.66, bike: 1.4, heli: 1.2, plane: 0.9, coupe: 1.05, wedge: 1.15, stallion: 1.2, hyper: 1, scooter: 1.5, cycle: 3, jet: 0.5, pedalo: 2.4, motorboat: 0.8 }[v.kind]) }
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
        this.fair(); this.sights(); if (input.use) this.use()
        for (const a of this.cars) { const own = this.driving && a === this.car; a.tough = !this.rules.damage || own && this.perks.has('TANK'); a.boost = (own && this.perks.has('FAST') ? 1.6 : 1) * a.tuned; if (!own && !a.role) a.siren = false }
        for (const a of this.cars) if (!(this.driving && a === this.car) && !this.traffic?.drives(a)) a.drive(0, 0, false, 1)
        this.traffic?.step(this.things())
        for (const c of this.cows) if (c.step(me.centre()) && me.state === 'up') { const d = me.pos.clone().sub(c.pos()).setY(0).normalize(); me.knock(d.multiplyScalar(6.5).setY(4)); this.shake = 0.8; this.noise('thud', me.centre()) }
        const auto = this.car
        if (input.horn && this.driving) { if (auto.parts.flash) auto.siren = !auto.siren; else this.beep(auto); for (const w of this.walkers) { const d = w.who.pos.clone().sub(auto.body.translation() as THREE.Vector3), f = auto.velocity().setY(0); if (d.length() < 14 && d.normalize().dot(f.normalize()) > 0.6) w.scared = Math.max(w.scared, 0.8) } }
        if (this.list && !this.open()) this.list = null
        if (this.said && ((this.said.left -= STEP) < 0 || this.said.at.distanceTo(me.pos) > 6)) this.said = null
        if (this.sleeper) this.dream()
        else if (this.chore) this.atWork(input)
        else if (this.fun) { /* only holding on */ }
        else if (this.sat) { if (input.x || input.z || input.jump) this.getUp() }
        else if (this.cook) this.atStove(input)
        else if (this.train && this.aboard) this.travel(input); else if (this.train) { const t = this.train; t.drive(input.z); this.ride(); if (t.say) { this.notice = t.say; t.say = '' } if (input.horn) this.noise('train', me.centre(), 5); for (const { who } of this.folk()) if (t.hits(who)) this.noise('thud', who.centre(), 1.2) }
        else if (this.flying) this.flying.fly(input.z, -input.x, input.lift); else if (this.driving) auto.drive(input.z, -input.x, input.drift); else this.onFoot(input)
        for (const w of this.walkers) this.stroll(w)
        this.police?.step(); this.jobs?.step(); this.market(); this.family?.step(this.clock, { pos: me.centre().setY(me.centre().y - 0.9), up: me.state === 'up' && !this.driving }); this.indoors()
        this.wreck(); this.place.rail?.step(this)
        this.world.step()
        for (const f of this.place.fallen || []) f.track.save()
        for (const a of this.cars) a.after(); me.after(); for (const w of this.folk()) w.who.after(); if (this.jobs) for (const p of this.jobs.people()) p.after(); this.dealer?.after(); for (const p of this.props) p.track.save(); for (const c of this.cows) c.track.save()
        for (const v of this.aircraft) if (v.crash > 4 && v.fresh) this.airCrash(v)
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
        const boat = this.sailing; if (boat && Math.abs(boat.speed) > 1 && (this.paces += STEP * (boat.kind === 'pedalo' ? 1.5 : Math.abs(boat.speed) / 5)) > 1) { this.paces = 0; this.noise('paddle', me.centre()); if (Math.abs(boat.speed) > 7) for (const s of [-1, 1]) this.burst('splash', boat.point(s * 0.9, 0, 1.2).setY(SEA + 0.1), V().set(0, 1, 0), Math.min(5, Math.abs(boat.speed) * 0.22)) }
        if (me.landing > 6) { this.shake = Math.max(this.shake, 0.25); me.landing = 0 }
        const p = me.centre(); if (p.y < -3 || this.flying && this.flying.wet > 2.5) this.rescue(); else if (p.y > -0.2 && (this.driving ? auto.up() > 0.8 : me.state === 'up' && me.grounded)) this.safe.copy(p)
    }

    burst(what: Burst['what'], at: THREE.Vector3, way: THREE.Vector3, hard = 5, colour?: number) { if (this.bursts.length < 40) this.bursts.push({ what, at: at.clone(), way: way.clone(), hard, colour }) }

    /** An aircraft hit something: that gets its share. */
    private airCrash(v: Aircraft) {
        const way = v.was.clone(), hard = Math.max(v.crash, v.shock * 0.85), mid = V().copy(v.body.translation() as THREE.Vector3), own = this.driving && this.car === v; if (way.lengthSq() < 1) return; way.normalize(); v.fresh = false; const real = this.rules.damage
        if (own && v.broken) this.notice = 'It will not fly any more. E to get out once it lies still'
        // the wall, the tree or the ground in front of it
        const side = V().set(way.z, 0, -way.x); let met = false
        for (const o of [0, 1, -1, v.spec.cabin.half[0], -v.spec.cabin.half[0]]) {
            const from = mid.clone().addScaledVector(side, o).addScaledVector(way, -1), h = this.world.castRayAndGetNormal(new RAPIER.Ray(from, way), v.spec.half[2] + 4, true, undefined, GROUP.onlyWorld); if (!h || h.timeOfImpact <= 0) continue
            const n = V().copy(h.normal as THREE.Vector3), at = from.addScaledVector(way, h.timeOfImpact), flat = Math.abs(n.y) > 0.6, house = !flat && !!this.place.built?.(at.x - n.x * 0.5, at.z - n.z * 0.5)
            met = true; if (real) this.burst(house || flat && hard > 9 ? 'wall' : flat ? 'crash' : 'tree', at, n, hard); break
        }
        for (const o of this.cars) {
            if (o === v || !o.body.isEnabled() || Math.abs(o.body.translation().y - mid.y) > 3 || !(v.touches(o) || o.gap(mid) < v.spec.half[2] * 0.6)) continue
            const away = V().copy(o.body.translation() as THREE.Vector3).sub(mid).setY(0).normalize().add(way.clone().setY(0)).normalize(), m = o.spec.mass, k = met ? 0.12 : 0.3
            if (o.driver && !o.role && hard > 7) this.pullOut(o, 0); o.strike(away.clone().negate(), Math.min(20, hard * 0.8)); o.body.applyImpulse(away.multiplyScalar(m * Math.min(8, hard * k)).setY(m * Math.min(3.5, hard * 0.16)), true); o.body.applyTorqueImpulse({ x: m * (Math.random() - 0.5), y: m * (Math.random() - 0.5) * 2, z: m * (Math.random() - 0.5) }, true)
        }
        for (const { who } of this.folk()) { const d = who.centre().clone().sub(mid); if (who.state === 'up' && Math.abs(d.y) < 3 && d.setY(0).length() < 4) who.knock(d.normalize().multiplyScalar(4 + hard * 0.2).setY(3)) }
        for (const w of this.walkers) if (w.who.pos.distanceTo(mid) < 35) w.scared = 6
        if (own) this.shake = Math.max(this.shake, Math.min(1.2, hard / 14))
    }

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

    /** Straight to a point of the map: on foot, in the same vehicle on the nearest street, or in the air above it. False where nobody can be. */
    goTo(to: { x: number; z: number }) {
        const { me, place, traffic: t } = this, from = this.below(), at = place.land?.(to); if (!at) { place.update(from, true); return false }
        this.rise(); this.alight(at.clone()); this.ashore(at)
        if (this.flying?.broken) { const v = this.flying; v.leave(); this.driving = false; me.root.scale.setScalar(1); me.stepOut(at.clone(), me.yaw) } // the wreck stays behind
        const own = this.driving ? this.car : null, air = this.flying, far = at.distanceTo(from) > 150
        if (air) { const p = air.body.translation(); air.body.setTranslation({ x: at.x, y: Math.max(p.y, 75), z: at.z }, true); air.track.save(); air.track.save(); this.seat() }
        else if (own) {
            const taken = (p: THREE.Vector3, v: Vehicle) => v !== own && Math.abs(v.body.translation().y - p.y) < 4 && v.gap(p) < own.spec.half[2] + 0.8
            const stops = [0, 8, -8, 16, -16, 26, -26].map((d) => { const s = place.ways!.stop('', at); return d ? place.ways!.stop('', s.road.clone().add(V().set(Math.sin(s.yaw) * d, 0, Math.cos(s.yaw) * d))) : s })
            const s = stops.find((s) => !this.cars.some((v) => taken(s.road, v)) && !place.carts.some((c) => c[0].mesh.visible && c[0].track.p1.distanceTo(s.road) < own.spec.half[2] + 1.5)) || stops[0]
            for (const v of this.cars) if (v.driver && !v.role && taken(s.road, v)) t?.send(v, s.road, 60, 170, this.things())
            const { harm, fire } = own; own.body.setLinvel({ x: 0, y: 0, z: 0 }, true); own.shift(s.road, s.yaw); own.harm = harm; own.fire = fire; this.seat()
        } else { if (me.state !== 'up') { me.stow(); me.back(at) } me.place(at); me.vel.set(0, 0, 0) }
        const here = this.below(); place.update(here, true); this.world.step(); this.safe.copy(this.me.centre()); this.tipped = 0
        if (far) { // the streets there are busy at once
            this.moveOn(here); for (const w of this.walkers) if (w.who.state === 'up') this.sendOff(w, true)
            if (t) for (const v of this.cars) if (v.driver && !v.role && v !== this.car) t.send(v, here, 14, 175, this.things())
        }
        return true
    }

    /** Off the map or in the sea: back to the nearest street, in the same vehicle. */
    private rescue() {
        const { me, place, safe } = this, k = place.ways?.stop('', safe); place.update(safe, true)
        if (this.flying?.broken) { const v = this.flying, at = k ? k.kerb : safe.clone().setY(0.2); v.goHome(); this.driving = false; me.root.scale.setScalar(1); me.stepOut(at.clone(), k ? k.yaw : 0); this.notice = `The sea has the ${v.spec.name}. Another one stands ${v.home.at.x < -600 ? 'at the airport' : 'on the promenade'}`; return }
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
        const dry = me.depth; me.wade(this.place.home?.water(me.pos) ?? null); if (dry <= 0.3 && me.depth > 0.3) { this.noise('splash', me.pos); this.burst('splash', V().copy(me.pos).setY(me.pos.y + me.depth), V().set(0, 1, 0), 6) }
        const want = V().set(-input.x, 0, input.z); if (want.lengthSq() > 1) want.normalize()
        want.applyAxisAngle(new THREE.Vector3(0, 1, 0), input.yaw).multiplyScalar((input.run ? this.perks.has('RUSH') ? 12 : this.fed > 0 ? 8 : 6.6 : 3) * (me.swims ? 0.45 : 1))
        // A jump still counts just after leaving an edge, or when pressed just before landing.
        this.hopLeft = me.grounded ? 0.1 : this.hopLeft - STEP; this.jumpAsked = input.jump ? 0.12 : this.jumpAsked - STEP
        const jump = this.jumpAsked > 0 && this.hopLeft > 0; if (jump) this.jumpAsked = this.hopLeft = 0
        if (input.punch && me.punch()) { const near = this.inReach(2.4, 0); if (near) me.yaw = Math.atan2(near.pos.x - me.pos.x, near.pos.z - me.pos.z) }
        if (jump) this.noise('jump', me.pos)
        me.sure = this.perks.has('JUMP'); me.walk(want, jump)
        if (me.grounded && me.state === 'up' && (this.paces += Math.hypot(me.vel.x, me.vel.z) * STEP) > (input.run ? 1.5 : 0.85)) { this.paces = 0; this.noise(me.depth > 0.1 ? 'paddle' : 'step', me.pos); if (me.swims) this.burst('splash', V().copy(me.pos).setY(me.pos.y + me.depth), V().set(0, 1, 0), 1) }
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
        for (const t of place.express?.trains || []) if (t !== this.train && t.away && t.beside(here) > 250 && Math.hypot(t.coaches[0].x - here.x, t.coaches[0].z - here.z) > 400) t.goHome()
        this.keep(here); place.moveOn(here, this.cars.filter((v) => !v.base && v !== driven && !v.driver && !v.role && !v.lost && v !== this.jobs?.loan && !(v instanceof Aircraft)))
        for (const v of this.aircraft) if (v !== driven && (v.broken && v.fire <= 0 && far(v) > 90 || far(v) > 260 && Math.hypot(v.home.at.x - here.x, v.home.at.z - here.z) > 60 || v.body.translation().y < -2) && far(v) > 1) v.goHome() // so that it can always be found again
        for (const c of this.cows) if (c.pos().distanceTo(here) > 150) { const s = place.spot(here, 60, 130); if (s) c.place(s.at, s.yaw + Math.random() * 3) }
        if (Math.random() < 0.15 && this.cows.length) { const c = this.cows[Math.floor(Math.random() * this.cows.length)]; this.noise('moo', c.pos(), 0.6) }
        if (!t) return
        for (const v of this.cars) if (v.lost && v !== driven && v !== this.car && far(v) > 175) { v.lost = false; v.mend(); this.man(v, DRIVERS[Math.floor(Math.random() * DRIVERS.length)]) } // far out of sight, somebody takes it: the streets stay busy
        for (const v of this.cars) { if (!v.driver || v.role || v === driven) continue; const d = t.drivers.find((o) => o.v === v); if (!d || far(v) > 175 || d.blocked > 14 && far(v) > 45) t.send(v, here, 85, 160, this.things()) }
    }

    /** The vehicle close enough to get into: a parked one, or one that is hardly moving. */
    canRide() {
        if (this.me.state !== 'up') return null
        const far = (v: Vehicle) => v.role || v instanceof Aircraft && v.broken || Math.abs(v.body.translation().y - this.me.pos.y) > (v.kind === 'jet' ? 4.5 : 2.6) ? 99 : v.gap(this.me.pos) // not through the floor, from the roof of a garage
        const best = this.cars.reduce((a, b) => far(b) < far(a) ? b : a); return far(best) < 1.5 && Math.abs(best.speed) < 3.5 ? best : null
    }

    /** The express train beside the player, close enough to get in. */
    canBoard() { return this.me.state === 'up' && !this.driving ? this.place.express?.at(this.me.pos) || null : null }
    /** At the ends of the train one takes the controls, at the other coaches one gets in as a passenger. */
    drives(t: Express) { const k = t.coachAt(this.me.pos); return k === 0 || k === t.coaches.length - 1 }
    private board(t: Express) { for (const o of this.place.express!.trains) if (o !== t && o.away) o.goHome(); this.train = t; if (!this.drives(t)) { this.inside(t.enter(this.me.pos)); t.wait = 12; this.notice = `${t.name}: it leaves in a few seconds. Walk through the coaches, or sit down at a window`; return } t.say = 'W to go, S to brake, H for the horn. Stop at a platform and press E to get out'; this.noise('door', this.me.centre()); this.me.ride(); this.ride() }
    private inside(a: Aboard) { const { me } = this, t = this.train!; this.aboard = a; t.open(true); me.ride(); me.strolling = true; me.doing = ''; me.root.visible = true; this.noise('door', this.settleIn()) }
    /** From the cab into the coach behind it; the train drives on by itself. */
    leaveCab() { const t = this.train; if (!t || this.aboard) return; t.wait = t.speed ? 0 : 10; this.inside(t.behind()); this.notice = 'The train drives by itself now. Go back to the door of the cab to drive' }
    /** Puts the passenger where they are in the moving train. */
    private settleIn() { const { me } = this, t = this.train!, a = this.aboard!, yaw = t.coaches[a.k].yaw + a.yaw, at = t.out(a.k, a.x, a.z); me.last.copy(at); me.pos.copy(at); me.yaw = yaw; me.root.rotation.set(0, yaw, 0); me.root.position.copy(at); if (a.seat >= 0) me.root.position.y = t.seat(a.seat).y; me.root.scale.setScalar(a.seat >= 0 ? 0.94 : 1); return at }
    /** A step as a passenger. */
    private travel(input: Input) {
        const { me } = this, t = this.train!, a = this.aboard!; t.cruise(); if (t.say) { this.notice = t.say; t.say = '' } for (const { who } of this.folk()) if (t.hits(who)) this.noise('thud', who.centre(), 1.2)
        if (a.seat < 0) {
            const want = V().set(-input.x, 0, input.z), len = Math.min(1, want.length()); if (len > 0.1) want.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), input.yaw - t.coaches[a.k].yaw).multiplyScalar(len * (input.run ? 3.6 : 1.9)); else want.set(0, 0, 0)
            if (len > 0.1) { a.yaw = turnTo(a.yaw, Math.atan2(want.x, want.z), 11, STEP); t.stroll(a, want.x * STEP, want.z * STEP); if ((this.paces += want.length() * STEP) > 0.85) { this.paces = 0; this.noise('step', me.pos) } } a.walk = damp(a.walk, want.length(), 12, STEP)
        } else a.walk = 0
        me.vel.set(Math.sin(me.yaw) * a.walk, 0, Math.cos(me.yaw) * a.walk); this.settleIn(); if (this.tick++ % 20 === 0) t.board?.say(t.speed ? `${t.cab > 0 ? 'Mumbai Central – North' : 'Next: Mumbai Central'}  ·  ${Math.round(Math.abs(t.speed) * 3.6)} km/h` : t.name)
    }
    private tick = 0
    /** What a passenger can do right here. */
    berth(): { say: string; short: string; run(): void } | null {
        const t = this.train, a = this.aboard; if (!t || !a) return null; const { me } = this, up = (i: number) => { a.seat = -1; me.strolling = true; me.doing = ''; const c = t.seat(i); a.x = clamp(a.x, -0.2, t.style === 'seats' ? 0.2 : 0.87); if (t.style === 'berths') a.x = 0.67; a.z = c.z }
        if (a.seat >= 0) { const i = a.seat; return { say: 'stand up', short: 'Stand up', run: () => up(i) } }
        const cab = t.cabHere(a); if (cab) return { say: 'drive the train', short: 'Drive', run: () => { if (cab !== t.cab && t.speed) { this.notice = 'The train drives from the other end now'; return } t.cab = cab; this.aboard = null; t.open(false); me.strolling = false; me.root.scale.setScalar(1); t.say = 'W to go, S to brake, C to go back into the coach'; this.noise('door', me.centre()); this.ride() } }
        if (Math.abs(a.z) > 9.7) { const at = Math.abs(t.speed) < 0.3 ? t.door(a.k) : null; return at && { say: 'get out on the platform', short: 'Get out', run: () => { this.alight(me.freeSpot(at.setY(at.y + 0.1))); this.noise('door', at) } } }
        const i = t.chair(a); return i < 0 ? null : { say: 'sit down', short: 'Sit', run: () => { const c = t.seat(i); a.seat = i; a.x = c.x; a.z = c.z; a.yaw = c.turn; me.strolling = false; me.doing = 'sit' } }
    }
    /** The driver goes where the cab goes. */
    private ride() { const p = this.train!.tip(); this.me.root.position.set(p.x - Math.sin(p.yaw) * 2, 1.6, p.z - Math.cos(p.yaw) * 2); this.me.pos.copy(this.me.root.position); this.me.root.visible = false }
    /** Out of the train, here; it goes back to the station when nobody is near. */
    private alight(at: THREE.Vector3, yaw = this.me.yaw) { const t = this.train; if (!t) return; t.speed = 0; this.train = null; if (this.aboard) { this.aboard = null; t.open(false); this.me.strolling = false; this.me.doing = ''; this.me.root.scale.setScalar(1) } this.me.root.visible = true; this.me.stepOut(at, yaw) }

    /** The bed beside the player. */
    canSleep() { const { me, place } = this; return me.state === 'up' && !this.driving && place.home?.beds.find((b) => {
        const x = me.pos.x - b.middle.x, z = me.pos.z - b.middle.z, s = Math.sin(b.yaw), c = Math.cos(b.yaw)
        return Math.abs(b.side.y - me.pos.y) < 0.6 && Math.hypot(Math.max(0, Math.abs(x * s + z * c) - 1.05), Math.max(0, Math.abs(x * c - z * s) - b.wide / 2)) < 1.1
    }) || null }
    private sleep(bed: Bed) {
        if (this.police?.stars) { this.notice = 'Not while the police are after you'; return } if (this.jobs?.now) { this.notice = 'Finish the job first'; return }
        if (this.family?.asleep(this.place.home!.beds.indexOf(bed))) { this.notice = 'Somebody sleeps here. Your bed is in the first-floor bedroom'; return }
        this.sleeper = { bed, t: 0, from: this.me.pos.clone(), yaw: this.me.yaw }; this.me.ride(); this.me.lying = true; this.settle(0)
    }
    /** The car in the showroom that the player stands at. */
    atStand() { const { me, place: { showroom: s } } = this; return s && me.state === 'up' && !this.driving && !this.train && s.inside(me.pos) ? s.near(me.pos) : null }
    /** What the showroom offers right here. */
    private shop() {
        const { me, dealer, place: { showroom: s } } = this; if (!s || !dealer || this.list || this.driving || this.train || me.state !== 'up' || !s.inside(me.pos)) return null
        if (dealer.pos.distanceTo(me.pos) < 2.9) return { say: 'talk to Mr Kapoor', short: 'Talk', run: () => { const words = s.dealer.lines[this.word++ % s.dealer.lines.length]; this.said = { who: 'Mr Kapoor', words, left: 2.5 + words.length * 0.055, at: me.pos.clone() }; me.yaw = Math.atan2(dealer.pos.x - me.pos.x, dealer.pos.z - me.pos.z); this.noise('voice', dealer.pos, 1, 0.9) } }
        const c = s.near(me.pos); return c && { say: `look at the ${NAMES[c.kind].toLowerCase()}, ₹${PRICES[c.kind].toLocaleString('en-IN')}`, short: 'Look', run: () => { this.list = 'shop'; me.vel.set(0, 0, 0); me.yaw = Math.atan2(c.at.x - me.pos.x, c.at.z - me.pos.z) } }
    }
    /** How many cars can be bought: the last place at home is kept for the one that Kaki's last job brings. */
    get room() { return (this.place.home?.bays.length || 0) - (this.jobs && !this.jobs.finale ? 1 : 0) }
    /** A line of the showroom's list was picked. */
    private deal(i: number) {
        const s = this.atStand()!, of: Owned = { kind: s.kind, colour: PAINTS[s.paint][1] }; if (i === 1) { this.place.showroom!.repaint(s.i); this.noise('click', this.me.centre()); return } this.list = null
        if (i === 2) { this.endTrial(); const v = this.lend(of); this.trial = { v, left: TRIAL, of }; this.sitIn(v); this.notice = 'Two minutes: drive wherever you like'; return }
        this.paid(-PRICES[s.kind], `${SHOWROOM}: ${NAMES[s.kind].toLowerCase()}`); this.noise('cash', this.me.centre()); const v = this.keepOne(of); this.clearReady(); v.back(); v.park(this.place.showroom!.ready.at, this.place.showroom!.ready.yaw); if (!this.cars.includes(v)) this.cars.push(v)
        this.jobs!.news = { title: 'It is yours', text: `The ${NAMES[s.kind].toLowerCase()} waits outside. Left alone, it goes home to your car court`, good: true }; this.changed = true
    }
    /** Nothing else stands where the cars of the showroom wait. */
    private clearReady() { const { at } = this.place.showroom!.ready; for (const v of [...this.cars]) if (v.gap(at) < 3 && !(this.driving && v === this.car)) { if (v.base) v.park(v.base.at, v.base.yaw); else { const s = this.place.spot(at, 25, 110); if (s) v.park(s.at, s.yaw) } } }
    /** A car of the showroom, outside and ready to go. It is not the player's. */
    lend(of: Owned) { const { at, yaw } = this.place.showroom!.ready; this.clearReady(); const v = new Vehicle(this.scene, this.world, of.kind, at, yaw, of.colour); v.tuned = TUNED; v.park(at, yaw); this.cars.push(v); return v }
    /** Back to the showroom with it. Whoever sits in it gets out first. */
    takeBack(v: Vehicle) { if (this.driving && this.car === v) this.setDown(); if (this.car === v) this.car = this.cars[0]; const i = this.cars.indexOf(v); if (i >= 0) this.cars.splice(i, 1); v.scrap(this.world) }
    private setDown() { const { me, car: v } = this; v.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.driving = false; me.root.scale.setScalar(1); me.stepOut(me.freeSpot(v.point(v.spec.door, 0, v.spec.seat[2])), v.yaw()) }
    private sitIn(v: Vehicle) { const { me } = this; this.said = null; this.car = v; this.driving = true; this.tipped = 0; me.vel.set(0, 0, 0); me.ride(); this.seat(); this.noise('door', me.centre()) }
    private endTrial() { const t = this.trial; if (!t) return; this.trial = null; this.takeBack(t.v) }
    /** One more car of the player's own, with the next place in the car court. v: when it is there already. */
    keepOne(of: Owned, v?: Vehicle) { const bays = this.place.home!.bays, { at, yaw } = bays[this.owned.length % bays.length]; if (!v) { v = new Vehicle(this.scene, this.world, of.kind, at, yaw, of.colour); v.stow() } v.tuned = TUNED; v.base = { at, yaw }; this.owned.push(of); this.mine.push(v); this.fleet.push(v); return v }
    /** The cars the player has, as they were kept; those of before go. */
    setOwned(list: Owned[]) { this.endTrial(); for (const v of this.mine) { const i = this.fleet.indexOf(v); if (i >= 0) this.fleet.splice(i, 1); this.takeBack(v) } this.mine = []; this.owned = []; if (this.place.home) for (const o of list.slice(0, this.place.home.bays.length)) this.keepOne({ ...o }); this.keep(this.below()) }
    /** A step of the showroom and of the gate. */
    private market() {
        const { me, dealer, trial: t, place: { showroom: s, gate } } = this, here = me.centre()
        if (dealer && s) { const far = dealer.pos.distanceToSquared(here); if (dealer.state === 'up' && far < 90 * 90) { if (far < 25) dealer.yaw = Math.atan2(here.x - dealer.pos.x, here.z - dealer.pos.z); else dealer.yaw = s.dealer.yaw; dealer[far > 45 * 45 ? 'glide' : 'walk'](V()) } }
        if (t) {
            const was = t.left, own = this.driving && this.car === t.v; t.left -= STEP; if (was > 20 && t.left <= 20) this.notice = 'Twenty seconds of your test drive are left'
            if (t.left < 0 || t.v.harm >= 0.8 || !own && t.v.gap(here) > 14) { const wreck = t.v.harm >= 0.8; this.endTrial(); this.notice = wreck ? 'Mr Kapoor has taken the wreck away. He is not pleased' : 'The test drive is over. Mr Kapoor has taken the car back' }
        }
        if (gate) { const side = gate.side(here), g = this.gated; if (side && g.side && side !== g.side && this.time - g.at > 15 && !this.notice) { g.at = this.time; this.notice = side < 0 ? 'Welcome to Mumbai, the City of Dreams' : 'Phir milenge! Come back soon' } g.side = side }
    }

    /** A step of the night; whatever keys are pressed. */
    private dream() {
        const s = this.sleeper!, was = s.t, at = (t: number) => was < t && s.t >= t; s.t += STEP
        if (at(NIGHT.dawn)) { this.morning = this.changed = true; if (this.rules.hour === null) this.rested = true } // an evening in Relax is only for fun
        for (const t of [3.1, 3.9, 4.7]) if (at(t)) this.noise('alarm', this.me.centre())
        if (s.t >= NIGHT.end) { this.rise(); this.notice = this.rested ? `Good morning! Your next taxi fare pays ₹${GOOD_SLEEP} more` : 'Good morning!' } else this.settle(s.t)
    }
    /** Puts the model where it is at this time of the night: on its way into the bed, in it, or out of it. */
    private settle(t: number) {
        const { bed, from, yaw } = this.sleeper!, late = t > NIGHT.dawn, k = smooth(t / NIGHT.down) * (1 - smooth((t - NIGHT.up) / (NIGHT.end - NIGHT.up))), r = this.me.root
        r.position.lerpVectors(late ? bed.side : from, bed.lie, k); r.quaternion.setFromEuler(new THREE.Euler(0, late ? bed.yaw : yaw, 0)).slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, bed.yaw, 0, 'YXZ')), k)
    }
    /** How dark it is before the eyes of the sleeper, 0 to 1. */
    get veil() { const t = this.sleeper?.t; return t === undefined ? 0 : t < NIGHT.dawn ? smooth((t - NIGHT.dark) / 1) : 1 - smooth((t - NIGHT.light) / 1) }
    /** Out of the bed, also in the middle of the night. */
    private rise() { this.chore = null; this.bench = null; this.said = null; if (this.sat) this.getUp(); this.getOff(); if (this.list === 'wardrobe' || this.list === 'tv' || this.list === 'desk') this.list = null; if (this.me.doing && !this.cook) this.me.doing = ''; const s = this.sleeper; if (!s) return; this.sleeper = null; this.me.lying = false; this.me.stepOut(s.bed.side.clone(), s.bed.yaw) }

    /** The wardrobe in front of the player. */
    private closet() { const { me } = this, h = this.place.home; return h && [...WARDROBES, ...HOUSE_WARDROBES].find((w) => { const p = h.at(w.x, w.y, w.z).add(V().set(Math.sin(h.yaw + w.turn), 0, Math.cos(h.yaw + w.turn)).multiplyScalar(0.95)); return Math.abs(p.y - me.pos.y) < 0.6 && Math.hypot(p.x - me.pos.x, p.z - me.pos.z) < 0.78 }) }
    /** The television the player looks at. */
    private get set() { return this.sat ? this.sat.tv : this.screens?.near(this.me.pos) ?? -1 }
    private get shifts() { return this.desk.day === this.day ? this.desk.done : 0 }
    /** Whether the open list still belongs to where the player is. */
    private open() { switch (this.list) { case 'cart': return this.canBuy(); case 'stove': return this.canCook(); case 'wardrobe': return this.me.state === 'up' && !!this.closet(); case 'tv': return this.set >= 0; case 'shop': return !!this.atStand(); case 'desk': return !!this.sat && this.sat.pc >= 0; default: return false } }
    /** What the house offers right here: somebody to talk to, clothes, a computer, a television, a seat. */
    offer(): { say: string; short: string; run(): void } | null {
        const shop = this.shop() || this.queue() || this.lunch(); if (shop) return shop
        const { me, place: { home }, screens, family } = this; if (!home || !screens || me.state !== 'up' || this.driving || this.train || this.list || this.chore || this.cook || me.pos.distanceTo(home.at(0, 0, 0)) > 60) return null
        const kin = family?.near(me.pos), name = kin?.who.who.name.split(',')[0], d = kin && V().copy(kin.who.who.pos).sub(me.pos).setY(0).normalize(), talk = kin ? { say: `talk to ${name}`, short: 'Talk', run: () => { if (this.jobs?.teller === kin.who.kin) { kin.who.told = 8; const p = kin.who.who.pos; me.yaw = Math.atan2(p.x - me.pos.x, p.z - me.pos.z); this.said = null; return this.jobs.tell() } const [who, words] = family!.talk(kin.who); this.said = { who, words, left: 2.5 + words.length * 0.055, at: me.pos.clone() }; const p = kin.who.who.pos; me.yaw = Math.atan2(p.x - me.pos.x, p.z - me.pos.z); this.noise('voice', p, 1, kin.who.kin === 'brother' ? 1.7 : ['mom', 'sister', 'aunt', 'grandmother'].includes(kin.who.kin) ? 1.4 : 0.9) } } : null
        if (talk && d && kin!.far < 1.5 && d.x * Math.sin(me.yaw) + d.z * Math.cos(me.yaw) > 0.6) return talk
        const closet = this.closet(); if (closet) return { say: 'change your clothes', short: 'Clothes', run: () => { this.list = 'wardrobe'; me.vel.set(0, 0, 0); me.yaw = home.yaw + closet.turn; this.noise('door', me.centre(), 0.5) } }
        const by = (s: Seat, far: number) => { const p = home.at(s.x, s.y, s.z); return Math.abs(p.y - me.pos.y) < 0.6 && Math.hypot(p.x - me.pos.x, p.z - me.pos.z) < far }
        const chair = [CHAIRS.study, CHAIRS.laptop].find((s) => by(s, 1.25)); if (chair) return { say: 'work on the computer', short: 'Computer', run: () => { if (this.police?.stars) { this.notice = 'Not while the police are after you'; return } const look = this.jobs?.wants('desk'); if (this.jobs?.now && !look) { this.notice = 'Finish the job first'; return } this.sitDown(chair, 'type'); if (look) { this.chore = new Chore('desk', SEARCH.name, SEARCH.steps); me.doing = 'type' } else this.list = 'desk' } }
        if (screens.near(me.pos) >= 0) return { say: 'watch TV', short: 'TV', run: () => { this.list = 'tv'; me.vel.set(0, 0, 0) } }
        const sofa = [CHAIRS.living[1], CHAIRS.theatre[1], CHAIRS.back[1], CHAIRS.hall[1], HOUSE_SOFA[1]].find((s) => by(s, 1.35)); if (sofa) return { say: 'sit down and watch TV', short: 'Sit', run: () => { this.sitDown(sofa, 'sit'); if (this.sat!.tv >= 0) this.list = 'tv' } }
        return talk
    }
    private sitDown(seat: Seat, doing: Person['doing']) {
        const { me } = this, c = chairAt(this.place.home!, seat, 1), eye = c.floor.clone().addScaledVector(V().set(Math.sin(c.yaw), 0, Math.cos(c.yaw)), 1.6), s = this.screens!
        this.sat = { seat, from: me.pos.clone(), tv: doing === 'sit' ? s.near(eye, 6.5) : -1, pc: doing === 'type' ? s.computer(c.floor) : -1 }; me.yaw = c.yaw; me.rest(c.at, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.yaw), 'sit', false, c.floor)
    }
    private frame = { at: new THREE.Vector3(), turn: new THREE.Quaternion() }
    /** One step of everything that turns in the amusement park. */
    private fair() {
        const { me, place: { park } } = this, here = me.centre(); if (!park || here.distanceTo(park.middle) > 900) return
        const p = park.local(me.pos), on = me.state === 'up' && !this.driving && !this.train, close = here.distanceTo(park.middle) < 90
        for (const r of park.rides) {
            const own = this.fun === r, n = r.step(own, on && r.near(p.x, p.z) && p.y < 2), at = own ? here : park.at(r.exit[0], 2, r.exit[2])
            if (own && n === 'in') { this.getOff(); this.notice = r.locked ? `What a ride! ${Math.round(park.coaster.top * 3.6)} km/h at the fastest` : 'That was the last round. Ride again?'; this.noise('bell', at); continue }
            if (!close) continue; if (n === 'ratchet') this.noise(n, at, own ? 0.7 : 0.35); else if (n === 'scream') { this.noise('crowd', at, 2.4, 1.6); this.noise('whoosh', at, own ? 1.6 : 0.8) } else if (n === 'bell') this.noise(n, at, 0.7); else if (n === 'whoosh') { this.noise(n, at, 0.9); this.noise('crowd', at, 1.1) } else if (n === 'tune') this.noise(n, at, own ? 0.5 : 0.9, [1, 1.26, 1.5, 1.26, 1.68, 1.5][Math.floor(this.time * 1.3) % 6])
        }
        if (this.fun) { this.fun.draw(1); this.hold() } else if (on && park.coaster.hits(p)) { const a = me.pos.clone().sub(park.middle).setY(0).normalize(); me.knock(a.multiplyScalar(7).setY(5)); this.shake = 1; this.noise('thud', here, 1.4) }
    }
    /** One step of the sights: the pigeons at the Gateway, the match in the stadium, the animals in the zoo. */
    private sights() {
        const { me, place: { gateway, stadium, zoo } } = this, here = me.centre()
        if (gateway && here.distanceTo(gateway.middle) < 130 && gateway.step(STEP, here)) this.noise('flock', here, 0.8)
        if (stadium) { const far = here.distanceTo(stadium.middle); if (far < 400) { const n = stadium.step(STEP), by = Math.max(0.15, 1.3 - far / 230); if (far < 260) { if (n === 'bat') this.noise('clink', here, by * 1.4); else if (n) this.noise(n === 'groan' ? 'crowd' : 'cheer', here, by * (n === 'cheer' ? 0.8 : n === 'roar' ? 1.2 : 2)) } } }
        if (zoo && here.distanceTo(zoo.middle) < 200) { zoo.step(STEP); if ((this.growl -= STEP) < 0) { this.growl = 9 + Math.random() * 14; const e = zoo.pens[Math.floor(Math.random() * zoo.pens.length)], at = zoo.at(e.c.feed, 1, e.edge); if (at.distanceTo(here) < 45 && e.c.noise !== 'chew') this.noise(e.c.noise, at, 0.8, e.c.pitch ?? 1) } }
    }
    private growl = 6
    /** Whom one can feed right here. */
    private lunch() {
        const { me, place: { zoo } } = this; if (!zoo || me.state !== 'up' || this.driving || this.train || this.list || this.chore || this.cook || !zoo.inside(me.pos)) return null
        const e = zoo.near(zoo.local(me.pos)); if (!e) return null; const who = e.c.name.toLowerCase()
        return { say: `feed the ${who}`, short: 'Feed', run: () => { if (!zoo.feed(e)) { this.notice = `The ${who} are still eating`; return } const at = zoo.at(e.c.feed, 0, e.edge); me.yaw = Math.atan2(at.x - me.pos.x, at.z - me.pos.z); this.noise(e.c.noise, me.centre(), 1, e.c.pitch ?? 1); this.notice = `You throw ${e.c.food} over the fence. ${e.c.fact}.` } }
    }
    /** Keeps the player on the seat. */
    private hold() {
        const { me, frame: f } = this, r = this.fun!; this.place.park!.seat(r, f); const up = V().set(0, 1, 0).applyQuaternion(f.turn), way = V().set(0, 0, 1).applyQuaternion(f.turn); if (Math.hypot(way.x, way.z) > 0.2 && up.y > 0) me.yaw = Math.atan2(way.x, way.z)
        me.rest(f.at.clone().addScaledVector(up, r.pose === 'horse' ? -0.84 : -0.82), f.turn, r.pose, false, f.at.clone().setY(f.at.y - 0.45))
    }
    /** The seat as it is drawn now, for the eye. */
    get view() { return this.fun ? this.frame : null }
    /** What one can ride on right here. */
    private queue() {
        const { me, place: { park } } = this; if (!park || me.state !== 'up' || this.driving || this.train || this.list || this.chore || this.cook || me.pos.distanceTo(park.middle) > 90) return null
        const p = park.local(me.pos), r = p.y < 2 ? park.rides.find((r) => r.near(p.x, p.z)) : undefined; if (!r) return null; const left = r.ready()
        if (left) return { say: 'ask when the train comes back', short: 'Wait', run: () => { this.notice = `The train is on its way: ${r.ready()} seconds` } }
        return { say: r.say, short: r.short, run: () => { if (this.police?.stars) { this.notice = 'Not while the police are after you'; return } me.vel.set(0, 0, 0); r.board(p.x, p.z); this.fun = r; r.draw(1); this.hold(); this.noise('click', me.centre()); this.notice = `${r.name}: ${r.locked ? 'hands up, here we go!' : 'enjoy the ride!'}` } }
    }
    private getOff() { const r = this.fun; if (!r) return; this.fun = null; const { me } = this, park = this.place.park!; if (me.state === 'riding') me.stand(me.freeSpot(park.at(...r.exit)), park.yaw + r.yaw) }
    private getUp() { const s = this.sat; if (!s) return; this.sat = null; this.list = null; if (this.me.state === 'riding') this.me.stand(this.me.freeSpot(s.from), this.me.yaw) }
    /** The front end of a vehicle. */
    private front(v: Vehicle) { return v.point(0, 0, v.spec.half[2]) }
    /** A damaged vehicle in the garage at home, with the player in front of it. */
    canRepair() {
        const { me, place: { home } } = this; if (!home || me.state !== 'up' || this.driving || home.room(me.pos) !== 'Garage') return null
        return this.cars.find((v) => { if (v.harm < 0.05 || v.fire > 0 || v.driver || v.role || v instanceof Aircraft || Math.abs(v.speed) > 0.5 || v.up() < 0.8) return false; const p = v.body.translation(), x = me.pos.x - p.x, z = me.pos.z - p.z, s = Math.sin(v.yaw()), c = Math.cos(v.yaw()), on = x * s + z * c; return on > v.spec.half[2] - 0.5 && v.gap(me.pos) < 1.4 }) || null
    }
    private startRepair() { const v = this.canRepair()!, { me } = this, p = this.front(v); this.bench = v; me.vel.set(0, 0, 0); me.yaw = Math.atan2(p.x - me.pos.x, p.z - me.pos.z); this.chore = repair(v.spec.name, v.harm) }
    /** One of the cars at home has had a knock, for the player to repair. */
    dentOne(home = false) { const v = this.fleet.find((v) => v.kind === 'suv'); if (!v) return; if (home && !(this.driving && this.car === v)) { if (!this.cars.includes(v)) { v.back(); this.cars.push(v) } v.park(v.base!.at, v.base!.yaw) } if (!this.cars.includes(v)) return; v.strike(V().set(Math.sin(v.yaw()), 0, Math.cos(v.yaw())), 9); v.harm = 0.4; v.hit = null }
    /** A step of work, at the computer or on a car. */
    private atWork(input: Input) {
        const c = this.chore!, { me } = this, v = this.bench, stop = (why: string) => { this.chore = this.bench = null; me.doing = this.sat ? 'sit' : ''; this.notice = why }
        if (c.kind === 'repair' ? me.state !== 'up' || !v || !this.cars.includes(v) || v.gap(me.pos) > 2 : !this.sat) { stop(''); return }
        c.away = input.x || input.z ? c.away + STEP : 0; if (c.away > 0.5) { stop(c.kind === 'desk' ? 'You left the work. Nothing is paid' : 'You left the car as it was'); this.getUp(); return }
        if (c.kind === 'repair') { me.walk(V()); me.doing = 'fix' } else me.doing = 'type'
        if (!c.pass(STEP)) return
        if (c.kind === 'repair') { v!.mend(); this.jobs?.finished('repair'); stop(`${c.perfect ? 'As good as new!' : 'It runs again.'} You repaired the ${v!.spec.name} yourself`); this.noise('bell', me.centre()); this.changed = true; return }
        if (c.dish.name === SEARCH.name) { stop('Found him'); this.jobs?.finished('desk'); this.noise('bell', me.centre()); return }
        const d = DESK.find((o) => o.name === c.dish.name)!; if (this.forFun) stop('Nicely done'); else { stop(`₹${d.pay} earned. It took ${d.hours} hour${d.hours > 1 ? 's' : ''}`); this.desk = { day: this.day, done: this.shifts + 1 }; this.paid(d.pay, `Computer: ${d.name}`); this.skip += d.hours } this.noise('cash', me.centre()); this.list = 'desk'
    }
    /** What the televisions sound like, and a word of advice at the garage. */
    private indoors() {
        const { screens: s, me } = this, home = this.place.home; if (!s || !home) return
        if ((this.telly -= STEP) < 0) { this.telly = 0.42; const p = me.centre(), i = s.near(p.clone().setY(p.y - 0.9), 6), on = i < 0 ? 0 : s.on[i]; if (on) { const beat = Math.round(this.time / 0.42), at = s.at(i); if (on === 4) this.noise('tune', at, 1, [1, 1.125, 1.25, 1.5, 1.667, 1.5, 1.25, 1.125][beat % 8]); else if (on === 3 && beat % 3 === 0) this.noise('tune', at, 0.7, 1.5 + (beat * 7 % 5) * 0.25); else if (on === 2 && beat % 3 === 0) this.noise('crowd', at, beat % 9 ? 0.6 : 1.3); else if (on === 1 && beat % 2) this.noise('voice', at, 0.6, 1.2) } }
        if (this.driving && this.car.harm > 0.05 && !this.flying && home.room(this.car.body.translation() as THREE.Vector3) === 'Garage') { if (!this.told) { this.told = true; this.notice = 'Park, get out and stand in front of it to repair it yourself' } } else this.told = false
    }

    /** The stove, when the player stands at it. */
    canCook() { const { me } = this, s = this.place.home?.stove; return !!s && me.state === 'up' && !this.driving && Math.hypot(s.stand.x - me.pos.x, s.stand.z - me.pos.z) < 1.1 && Math.abs(s.stand.y - me.pos.y) < 0.6 }
    /** A street cart beside the player that stands on its wheels; a vehicle that is closer comes first, unless one is buying already. */
    canBuy() {
        const { me } = this; if (me.state !== 'up' || this.driving || this.train) return false
        const gaps = this.place.carts.filter((c) => c[0].mesh.visible && c[0].track.p1.y > 0.2 && new THREE.Vector3(0, 1, 0).applyQuaternion(c[0].track.q1).y > 0.85).map((c) => Math.hypot(c[0].track.p1.x - me.pos.x, c[0].track.p1.z - me.pos.z) - 0.75), gap = Math.min(99, ...gaps)
        const v = gap < 1.2 && Math.abs(me.pos.y) < 1 && this.list !== 'cart' ? this.canRide() : null; return gap < 1.2 && Math.abs(me.pos.y) < 1 && !(v && v.gap(me.pos) < gap)
    }
    /** An evening in Relax is only for fun: nothing is used up, and nothing is gained. */
    private get forFun() { return this.rules.hour !== null }
    /** The lines of the open list. */
    offers(): { name: string; about: string; ok: boolean }[] {
        if (this.list === 'cart') return (Object.keys(GOODS) as Good[]).map((k) => { const g = GOODS[k], n = this.food[k]; return { name: `${g.name} ₹${g.price}`, about: n >= MOST ? 'The fridge is full' : this.money < g.price ? 'Not enough money' : `${n} at home`, ok: n < MOST && this.money >= g.price } })
        if (this.list === 'wardrobe') return outfits(this.who).map((o) => ({ name: o.name, about: o.key === this.wear ? 'You wear this' : '', ok: true }))
        if (this.list === 'tv') return [...CHANNELS, 'Off'].map((name, i) => ({ name, about: this.screens!.on[this.set] === (i + 1) % 5 ? 'On now' : '', ok: true }))
        if (this.list === 'shop') {
            const s = this.atStand(); if (!s) return []; const price = PRICES[s.kind], full = this.owned.length >= this.room, next = PAINTS[(s.paint + 1) % PAINTS.length][0], busy = this.police?.stars ? 'Not while the police are after you' : this.jobs?.now ? 'Finish the job first' : ''
            return [{ name: `Buy it ₹${price.toLocaleString('en-IN')}`, about: full ? 'Your car court is full' : this.money < price ? 'Not enough money' : PAINTS[s.paint][0], ok: !full && this.money >= price }, { name: 'Another colour', about: `Next: ${next.toLowerCase()}`, ok: true }, { name: 'Test drive', about: busy || 'Two minutes, free', ok: !busy }]
        }
        if (this.list === 'desk') { const tired = !this.forFun && this.shifts >= SHIFTS; return DESK.map((d) => ({ name: d.name, about: tired ? 'Enough for today' : this.forFun ? 'Just for fun' : `₹${d.pay} · ${d.hours} h`, ok: !tired })) }
        return DISHES.map((d) => { const n = this.food[d.needs], ok = this.forFun || n > 0; return { name: d.name, about: ok ? `Uses ${GOODS[d.needs].name.toLowerCase()}${this.forFun ? '' : ` (${n} at home)`}` : `No ${GOODS[d.needs].name.toLowerCase()}: buy some at a street cart`, ok } })
    }
    /** A line of the list was picked. */
    pick(i: number) {
        const o = this.list && this.offers()[i]; if (!o || !o.ok) return
        if (this.list === 'cart') { const k = (Object.keys(GOODS) as Good[])[i]; this.food[k]++; this.paid(-GOODS[k].price, `${GOODS[k].name} from a cart`); this.noise('cash', this.me.centre(), 0.7); return }
        if (this.list === 'wardrobe') { this.dress(outfits(this.who)[i].key); this.noise('cloth', this.me.centre()); return }
        if (this.list === 'tv') { this.screens!.on[this.set] = (i + 1) % 5; this.noise('click', this.me.centre()); return }
        if (this.list === 'desk') { const d = DESK[i]; this.list = null; this.chore = new Chore('desk', d.name, d.steps); this.me.doing = 'type'; return }
        if (this.list === 'shop') return this.deal(i)
        const s = this.place.home!.stove; this.list = null; this.cook = new Cooking(DISHES[i]); this.me.vel.set(0, 0, 0); this.me.place(new THREE.Vector3(s.stand.x, this.me.pos.y, s.stand.z)); this.me.yaw = s.yaw
    }
    /** A step in the kitchen. Who walks away, or is taken away, leaves the food as it was. */
    private atStove(input: Input) {
        const c = this.cook!, { me } = this, s = this.place.home!.stove, stop = (why = '') => { this.cook = null; me.doing = ''; if (why) this.notice = why }
        if (me.state !== 'up' || Math.hypot(s.stand.x - me.pos.x, s.stand.z - me.pos.z) > 1) { stop(); if (me.state === 'up') this.onFoot(input); return }
        c.away = (input.x || input.z) && c.phase !== 'eat' ? c.away + STEP : 0; if (c.away > 0.5) return stop('You left the stove. Nothing is used up')
        me.yaw = s.yaw; me.walk(V()); me.doing = c.phase === 'eat' ? 'eat' : c.phase === 'cook' ? 'cook' : ''
        if ((this.heard += STEP) > 0.3) { this.heard = 0; if (c.step?.sizzles) this.noise('sizzle', me.centre(), 0.8); if (c.lit && c.at >= c.dish.poured || c.phase === 'served') this.burst('steam', s.top.clone().setY(s.top.y + 0.2), V(), c.phase === 'served' ? 0.12 : 0.22) }
        if (!c.pass(STEP)) return
        const more = !this.forFun; stop(more ? `${c.perfect ? 'Delicious!' : 'Not bad.'} You run faster for ${c.hours} hours` : c.perfect ? 'Delicious!' : 'Not bad'); this.noise('bell', me.centre())
        if (more) { this.food[c.dish.needs] = Math.max(0, this.food[c.dish.needs] - 1); this.fed = Math.max(this.fed, c.hours); this.changed = true }
    }

    private use() {
        const me = this.me; if (this.sleeper) return
        const busy = this.chore || this.cook; if (busy) { const n = busy.act(); if (n) { this.noise(n, me.centre()); if (n === 'hammer' && this.bench) this.burst('crash', this.front(this.bench).setY(me.pos.y + 0.75), V().set(Math.sin(me.yaw), 0.5, Math.cos(me.yaw)).negate(), 3, this.bench.paintColour) } return }
        if (this.list) { const was = this.list; this.list = null; if (was === 'desk') this.getUp(); return } if (this.sat) return this.getUp()
        if (this.fun) { if (this.fun.locked) this.notice = 'Hold on! You can get off when it stops'; else this.getOff(); return }
        if (this.aboard) { this.berth()?.run(); return }
        if (this.train) { const t = this.train; if (Math.abs(t.speed) > 0.3) { this.notice = 'Stop the train first'; return } const at = t.door(); if (!at) { this.notice = 'You can get out only at a platform'; return } this.alight(me.freeSpot(at.setY(at.y + 0.1)), t.tip().yaw); this.noise('door', at); return }
        if (this.jobs?.canTalk()) return this.jobs.begin()
        if (!this.driving) {
            const o = this.offer(); if (o) return o.run()
            const bed = this.canSleep(); if (bed) return this.sleep(bed)
            if (this.canCook()) { this.list = 'stove'; return } if (this.canBuy()) { this.list = 'cart'; return }
            if (this.canRepair()) return this.startRepair()
            const v = this.canRide(); if (!v) { const t = this.canBoard(); if (t) this.board(t); return }
            this.car = v; if (v.up() < 0.6) { v.setUpright(); return }
            if (v.driver) this.pullOut(v)
            this.driving = true; this.noise('door', me.centre()); me.ride(); this.seat(); if (v.kind === 'cycle' && v.base) this.notice = 'Chintu: “Hey! That is MY cycle! Bring it back!”'; return
        }
        const v = this.car
        if (v instanceof Boat) {
            const at = this.place.jetty!.ashore(v.body.translation(), v.spec.half[2]); if (!at) { this.notice = 'Bring the boat back to the jetty to get out'; return } if (Math.abs(v.speed) > 2.5) { this.notice = 'Slow down first'; return }
            this.driving = false; me.root.scale.setScalar(1); this.noise('door', me.centre()); me.stepOut(me.freeSpot(at), Math.PI / 2); return
        }
        if (v instanceof Aircraft) { if (v.broken) { if (!v.landed) { this.notice = 'Hold on'; return } this.climbOut(v); return } if (!v.landed) { this.notice = 'Land first'; return } if (Math.abs(v.speed) > 3) { this.notice = 'Slow down first'; return } v.leave() }
        else if (Math.abs(v.speed) > 4.5 || v.up() < 0.5) return this.fallOut(v.velocity().add(v.point(Math.sign(v.spec.door), 0, 0).sub(v.body.translation() as THREE.Vector3).multiplyScalar(2.2)).setY(1.5))
        if (v.fire > 0) { v.fire = 13; this.notice = 'Run!' } // about four seconds
        this.driving = false; me.root.scale.setScalar(1); this.noise('door', me.centre()); me.stepOut(me.freeSpot(v.point(v.spec.door, 0, v.spec.seat[2])), v.yaw())
    }

    /** Out of a wreck, however it lies: beside it, on whatever is there. */
    private climbOut(v: Aircraft) {
        const { me } = this, mid = v.body.translation(), yaw = v.yaw(); if (v.fire > 0) { v.fire = 13; this.notice = 'Run!' } v.leave(); this.driving = false; me.root.scale.setScalar(1); this.noise('door', me.centre()); let at: THREE.Vector3 | null = null
        for (const [d, a] of [[1.9, 1], [1.9, -1], [2.6, 1], [2.6, -1], [3.4, 2], [3.4, 0]] as const) { // both sides, then behind and in front
            const x = mid.x + Math.sin(yaw + a * Math.PI / 2) * d, z = mid.z + Math.cos(yaw + a * Math.PI / 2) * d, hit = this.world.castRay(new RAPIER.Ray({ x, y: mid.y + 1.2, z }, { x: 0, y: -1, z: 0 }), 4, true, undefined, GROUP.onlyWorld); if (!hit || hit.timeOfImpact < 0.3) continue
            const p = V().set(x, mid.y + 1.2 - hit.timeOfImpact + 0.05, z); if (!this.world.intersectionWithShape({ x, y: p.y + 0.95, z }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(0.5, 0.33), undefined, undefined, undefined, v.body)) { at = p; break }
        }
        me.stepOut(at || me.freeSpot(V().set(mid.x, mid.y + 1.2, mid.z)), yaw)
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
        const near = this.cars.filter((v) => v !== this.car && !v.role && !(v instanceof Aircraft) && !(v instanceof Boat) && far(v) < 45 && v.harm < 1).sort((a, b) => far(a) - far(b)).slice(0, 4)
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

    /** What the "Wasted" screen shows; set when the police catch the player, cleared by whoever showed it. */
    arrest: { stars: number; time: number; fine: number } | null = null
    /** The police have the player: a fine, and out again at Azad Maidan. */
    caught() {
        const { me, place, police, jobs } = this, fine = Math.min(this.money, 50 + police!.stars * 100), k = place.ways!.stop('', place.named!.find((n) => n.name === 'Azad Maidan')!.at)
        this.arrest = { stars: police!.stars, time: police!.chased, fine }
        this.rise(); this.alight(k.kerb); this.driving = false; me.stow(); me.root.scale.setScalar(1); me.back(k.kerb); me.yaw = k.yaw; place.update(k.kerb, true); police!.clear(); for (const v of this.aircraft) v.leave(); this.paid(-fine, 'Police: caught')
        jobs!.fail('The police caught you.'); jobs!.news = { title: 'Caught', text: fine ? `Fine ₹${fine}. Let out at Azad Maidan.` : 'Nothing in your pockets. Let out at Azad Maidan.', good: false }; this.noise('fail', me.centre())
    }
    /** Settles it with an officer on the spot. */
    pay() { const p = this.police?.price() || 0; if (!p || this.money < p) return; this.paid(-p, 'Police: fine settled'); this.police!.calm(); this.jobs!.news = { title: 'Settled', text: `Fine ₹${p}`, good: true }; this.noise('cash', this.me.centre()) }
    /** To the taxi stand, with a clean record. */
    toStand() { this.police?.clear(); if (this.me.state === 'down') { this.me.stow(); this.me.back(this.place.start) } this.reset() }
    /** Where a game begins: in front of the player's own house, or at the stand where there is no house. */
    get door() { return this.place.home?.door || { at: this.place.start, yaw: this.place.look } }
    /** Home, with a clean record. */
    toHome() { this.toStand(); const { at, yaw } = this.door; this.me.place(at); this.me.yaw = yaw; this.place.update(at, true); this.world.step() }

    /** Back to the start; things that were pushed about go back to their places. */
    reset() {
        const none = { x: 0, y: 0, z: 0 }, { me, place } = this
        this.rise(); this.alight(place.start.clone()); this.driving = false; me.root.scale.setScalar(1); if (me.state === 'riding') me.stepOut(place.start.clone(), place.look); if (me.state === 'up') { me.place(place.start); me.vel.set(0, 0, 0) }
        place.update(place.start, true)
        for (const v of this.aircraft) v.goHome()
        const first = this.cars[0], spot = place.parked[0]; if (!first.driver) first.park(spot.at, spot.yaw)
        for (const p of this.props) { const o = p.track.body; o.setEnabled(true); p.mesh.visible = true; o.setTranslation(p.home, true); o.setRotation({ ...none, w: 1 }, true); o.setLinvel(none, true); o.setAngvel(none, true) }
    }

    draw(a: number, dt: number) {
        { const k = this.place.park; if (k && this.me.centre().distanceTo(k.middle) < 900) { for (const r of k.rides) r.draw(a); if (this.fun) this.hold() } }
        { const { gateway, stadium, zoo } = this.place, c = this.me.centre(); if (gateway && c.distanceTo(gateway.middle) < 200) gateway.draw(); stadium?.draw(c.distanceTo(stadium.middle)); zoo?.draw(dt, c.distanceTo(zoo.middle)) }
        this.place.rail?.draw(this.me.centre()); this.place.express?.draw()
        if (this.heads !== this.perks.has('HEAD') || this.heads) { this.heads = this.perks.has('HEAD'); for (const p of [this.me, ...this.folk().map((w) => w.who), ...(this.jobs?.people() || []), ...(this.dealer ? [this.dealer] : [])]) p.joint.head.scale.setScalar(this.heads ? 2.4 : 1) }
        for (const o of this.cars) o.draw(a); this.me.astride = this.driving && (this.car.kind === 'bike' || this.car.kind === 'cycle'); this.me.pedal = this.driving && (this.car.kind === 'cycle' || this.car.kind === 'pedalo') ? this.car.turns * 0.45 : null; this.me.draw(a, dt); { const here = this.me.centre(), s = this.screens, c = this.chore; this.family?.draw(a, dt, here); if (s) { s.desk = this.sat && this.sat.pc >= 0 && c ? { at: this.sat.pc, k: (c.at + (c.step?.times ? c.taps / c.step.times : 0)) / c.dish.steps.length, name: c.dish.name } : null; s.frame(dt, here) } } if (this.sleeper) this.settle(this.sleeper.t + a * STEP); this.place.home?.stove.show(this.cook, dt); const here = this.me.centre(); this.place.showroom?.live(here, dt); for (const p of [...this.folk().map((w) => w.who), ...(this.jobs?.people() || []), ...(this.dealer ? [this.dealer] : [])]) { p.seen(p.pos.distanceTo(here)); p.draw(a, dt) }
        if (this.driving) { this.me.root.scale.setScalar(this.car.spec.size); this.me.root.position.copy(this.car.parts.root.position).add(new THREE.Vector3(...this.car.spec.seat).applyQuaternion(this.car.parts.root.quaternion)); this.me.root.quaternion.copy(this.car.parts.root.quaternion) }
        for (const p of this.props) p.track.read(a, p.mesh.position, p.mesh.quaternion)
        for (const p of this.place.fallen || []) if (p.mesh.visible) p.track.read(a, p.mesh.position, p.mesh.quaternion)
        for (const c of this.cows) c.draw(a, dt)
    }
}
