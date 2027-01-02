import * as THREE from 'three'
import { RAPIER, GROUP, STEP } from './physics.ts'
import { Person, seated, type Look } from './person.ts'
import { Vehicle } from './vehicle.ts'
import type { Game, Walker } from './game.ts'

const NEED = [0, 1, 3, 6, 10], FEET = [0, 2, 3, 4, 5], JEEPS = [0, 1, 1, 2, 3], KHAKI: Look = { skin: 0x8a5a38, shirt: 0xb0925a, trousers: 0xa18450, hair: 0x15110f, moustache: true, cap: 0x1d2b4d, uniform: true, shoes: 0x3b2116 }
const CATCH = 1.6 // seconds within reach of an officer

/** Trouble brings stars, stars bring officers on foot and in jeeps. Out of their sight, the stars go again. */
export class Police {
    /** chased: seconds since the first star of this chase. */
    heat = 0; seen = false; hidden = 0; grab = 0; chased = 0; last = new THREE.Vector3(); officers: Walker[] = []; jeeps: Vehicle[] = []
    private rest: Walker[] = []; private garage: Vehicle[] = []; private crew = new Set<Vehicle>(); private was = new Map<Vehicle, { x: number; z: number; since: number }>(); private tick = 0; private game: Game
    constructor(scene: THREE.Object3D, game: Game) {
        this.game = game; const at = game.place.start
        for (let i = 0; i < 6; i++) { const who = new Person(scene, game.world, i % 2 ? KHAKI : { ...KHAKI, skin: 0xa8734c, moustache: false }, at); who.stow(); this.rest.push({ who, points: [], loop: false, next: 0, way: 1, pace: 1.4, aside: 1.2, scared: 0, stuck: 0, hits: 0, hitAt: 0 }) }
        for (let i = 0; i < 3; i++) { const v = new Vehicle(scene, game.world, 'jeep', new THREE.Vector3(at.x, 2, at.z)); v.role = 'police'; v.driver = seated(KHAKI); v.driver.position.set(...v.spec.seat); v.driver.scale.setScalar(v.spec.size); v.parts.root.add(v.driver); v.stow(); this.garage.push(v) }
    }

    get stars() { return NEED.filter((n) => this.heat >= n).length - 1 }
    /** How close they are to catching the player, 0 to 1. */
    get held() { return this.grab / CATCH }

    crime(much: number) { if (this.game.perks.has('SAFE') || !this.game.rules.police) return; const before = this.stars; this.heat = Math.min(13, this.heat + much); this.hidden = Math.min(this.hidden, 0); if (this.stars > before) { this.hidden = -10; /* time to get here */ this.last.copy(this.game.me.centre()); this.game.noise('whistle', this.last, 0.8); this.tick = 0 } }
    /** One star more; false when there are no more. */
    raise() { const s = this.stars; if (s >= NEED.length - 1) return false; this.crime(NEED[s + 1] - this.heat + 0.3); return true }
    calm() { this.heat = this.hidden = this.grab = this.chased = 0; this.seen = false }
    /** Everybody off the streets at once. */
    clear() { this.calm(); for (const w of this.officers) this.home(w); for (const v of this.jeeps) this.away(v); this.officers = []; this.jeeps = [] }

    /** What an officer close by would take to forget about it. */
    price() { const { me } = this.game, s = this.stars; return s > 0 && s < 3 && this.officers.some((w) => w.who.state === 'up' && w.who.pos.distanceTo(me.centre()) < 5) ? s * 100 : 0 }

    step() {
        const { game } = this, here = game.me.centre(), s = this.stars, low = here.y < 5 // nobody is caught in the air
        if (s) this.chased += STEP; else { this.chased = 0; this.heat = Math.max(0, this.heat - 0.07 * STEP) }
        if (this.tick++ % 30 === 0) this.manage(here)
        if (s) {
            if (this.tick % 10 === 0) { let any = false; for (const w of this.officers) any = (w.sees = w.who.state === 'up' && this.sight(w.who.centre(), here)) || any; for (const v of this.jeeps) any = this.sight(v.point(0, 1, 0), here) || any; this.seen = any }
            if (this.seen) { this.last.copy(here); this.hidden = 0 }
            else if ((this.hidden += STEP) > 8 + s * 3) { this.heat = s > 1 ? NEED[s - 1] : 0; this.hidden = 0; if (!this.stars) this.calm() }
        }
        let close = false
        for (const w of this.officers) { if (!s) { game.stroll(w); continue } this.run(w, here); const d = Math.hypot(w.who.pos.x - here.x, w.who.pos.z - here.z); if (low && w.who.state === 'up' && w.sees && d < (game.driving ? 2.6 : 1.5) && (!game.driving || Math.abs(game.car.speed) < 2)) close = true }
        const reach = s && this.tick % 45 === 1 ? game.place.ways!.reach(this.last) : null
        for (const v of this.jeeps) {
            const d = game.traffic!.drivers.find((o) => o.v === v); v.siren = s > 0; if (!d) continue; if (!s) { d.chase = undefined; continue }
            const p = v.body.translation(), far = Math.hypot(p.x - here.x, p.z - here.z); d.chase ??= { at: this.last, seen: false, on: game.me, speed: 0, reach: game.place.ways!.reach(this.last) }; if (reach) d.chase.reach = reach
            d.chase.seen = this.seen && far < 32 && this.sight(v.point(0, 1, 0), here); d.chase.on = game.driving ? game.car : game.me; d.chase.speed = game.driving ? game.car.speed : 0
            if (low && this.seen && far < 9 && game.driving && Math.abs(game.car.speed) < 1.5 && Math.abs(v.speed) < 3) close = true
            if (!game.driving && far < 17 && Math.abs(v.speed) < 1.5 && this.crew.has(v) && this.rest.length) { this.crew.delete(v); const w = this.rest.pop()!; w.who.back(game.me.freeSpot(v.point(v.spec.door * 1.2, 0, 0))); w.scared = w.stuck = w.hits = 0; w.points = []; w.sees = true; this.officers.push(w); game.noise('door', w.who.pos) }
        }
        this.grab = close && s ? this.grab + STEP * (game.me.state === 'down' ? 1.6 : 1) : Math.max(0, this.grab - STEP * 0.9)
        if (this.grab > CATCH) game.caught()
    }

    /** Twice a second: who comes, who goes home. */
    private manage(here: THREE.Vector3) {
        const { game } = this, s = this.stars, far = (p: { x: number; z: number }) => Math.hypot(p.x - here.x, p.z - here.z)
        this.officers = this.officers.filter((w) => { if (far(w.who.pos) < (s ? 125 : 55)) return true; this.home(w); return false })
        if (this.officers.length < FEET[s] && this.rest.length) { const r = game.place.route(game.below(), false); if (r) { const w = this.rest.pop()!, last = r.points.length - 1, f = r.along * last, i = Math.min(last - 1, Math.floor(f)); w.who.back(r.points[i].clone().lerp(r.points[i + 1], f - i)); w.points = r.points; w.next = i + 1; w.plan = w.stuck = w.hits = w.scared = 0; w.sees = false; this.officers.push(w) } }
        this.jeeps = this.jeeps.filter((v) => { if (s || far(v.body.translation()) < 70) return true; this.away(v); return false })
        for (const v of this.jeeps) {
            const p = v.body.translation(), f = far(p), w = this.was.get(v); if (!w || Math.hypot(p.x - w.x, p.z - w.z) > 12) this.was.set(v, { x: p.x, z: p.z, since: game.time })
            if (s && (!game.traffic!.drives(v) || f > 210 || f > 50 && (v.up() < 0.5 || w && game.time - w.since > 5))) this.sendOut(v, here) // hopelessly stuck: another one comes from elsewhere
        }
        if (this.jeeps.length < JEEPS[s] && this.garage.length) { const v = this.garage.pop()!; v.back(); game.cars.push(v); this.jeeps.push(v); this.sendOut(v, here) }
    }
    private sendOut(v: Vehicle, here: THREE.Vector3) { this.crew.add(v); this.was.delete(v); const { game } = this, r = game.place.ways!.reach(here), things = game.things(); for (let i = 0; i < 25; i++) { if (!game.traffic!.send(v, here, 65, 165, things)) return; const d = game.traffic!.drivers.find((o) => o.v === v)!; const p = v.body.translation(), y = v.yaw(); if (r.far(d.edge) < 130 + i * 12 && (here.x - p.x) * Math.sin(y) + (here.z - p.z) * Math.cos(y) > 0) return } } // from where the drive is short
    private home(w: Walker) { w.who.stow(); this.rest.push(w) }
    private away(v: Vehicle) { const { game } = this; game.traffic!.drop(v); v.siren = false; v.stow(); const i = game.cars.indexOf(v); if (i >= 0) game.cars.splice(i, 1); this.garage.push(v) }

    private sight(from: THREE.Vector3, to: THREE.Vector3) {
        const d = to.clone().sub(from); d.y += 0.5; const len = d.length(); if (len > 48) return false; if (len < 2) return true
        return !this.game.world.castRay(new RAPIER.Ray(from, d.divideScalar(len)), len - 0.5, true, undefined, GROUP.onlyWorld)
    }

    /** An officer on foot: straight at the player when in sight, otherwise along the streets to where they were last. */
    private run(w: Walker, here: THREE.Vector3) {
        const { who } = w, want = new THREE.Vector3(); if (who.state !== 'up') return; if (w.hits && this.game.time - w.hitAt < 0.5) { who.walk(want); return }
        if (w.sees) { want.copy(here).sub(who.pos).setY(0); w.plan = 0; if (want.length() < 0.9) { who.yaw = Math.atan2(want.x, want.z); want.set(0, 0, 0) } }
        else {
            if (!w.plan || w.plan <= 0) { w.points = this.game.place.ways!.path(who.pos.clone().setY(0), this.last.clone().setY(0)); w.next = 1; w.plan = 2.5 } w.plan -= STEP
            while (w.next < w.points.length - 1 && Math.hypot(w.points[w.next].x - who.pos.x, w.points[w.next].z - who.pos.z) < 1.5) w.next++
            want.copy(w.points[Math.min(w.next, w.points.length - 1)]).sub(who.pos).setY(0); if (want.length() < 0.8) want.set(0, 0, 0)
        }
        if (want.lengthSq()) want.normalize().multiplyScalar(5.7); if (w.stuck > 0.15) want.applyAxisAngle(new THREE.Vector3(0, 1, 0), w.aside)
        const x = who.pos.x, z = who.pos.z; who.walk(want); w.stuck = Math.hypot(who.pos.x - x, who.pos.z - z) < want.length() * STEP * 0.3 ? w.stuck + STEP : Math.max(0, w.stuck - STEP * 0.4); if (w.stuck > 1.2) { w.stuck = 0; w.aside = -w.aside }
    }
}
