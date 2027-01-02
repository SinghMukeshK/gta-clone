import { MODES, isMode, type Mode } from './modes.ts'
import { SPEC, type Order } from './vehicle.ts'
import { isWear, isWho, type Wear, type Who } from './looks.ts'
import { isOwned, type Owned } from './showroom.ts'
import { GOODS, MOST, firstFood, type Food, type Good } from './kitchen.ts'

export const MORNING = 11 // when the first day begins
export const ALARM = 6.5 // when one wakes up at home
export const DAY = 24 * 60 // how long a day takes, in seconds
/** What is kept in the browser. car: the one picked last for driving. */
export type Save = { money: number; done: number; /** chapters of the family's story */ tale: number; day: number; hour: number; mode: Mode; car: Order; who: Who; /** the clothes from the wardrobe */ wear: Wear; /** the day somebody last worked at the computer, and how often on it */ desk: { day: number; done: number }; /** slept well, and no taxi fare since */ rested: boolean; /** in the kitchen at home */ food: Food; /** hours that the last meal still keeps the player going */ fed: number; /** cars from the showroom */ owned: Owned[]; /** what came in and went out, newest first */ book: { what: string; sum: number }[] }
export const blank = (): Save => ({ money: 0, done: 0, tale: 0, day: 1, hour: MORNING, mode: 'missions', car: 'taxi', who: 'dev', wear: '', desk: { day: 0, done: 0 }, rested: false, food: firstFood(), fed: 0, owned: [], book: [] })

/** Reads what was kept; anything missing or broken becomes as new, the rest stays. Older ones have only money and done. jobs: how many there are. */
export function read(text: string | null, jobs: number, tales = 8): Save | null {
    let s: Record<string, unknown>; try { s = JSON.parse(text || '{}') } catch { return null }
    if (!s || typeof s !== 'object' || Array.isArray(s) || !Object.keys(s).length) return null
    const o = blank(), whole = (v: unknown, from: number, to: number, or: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(to, Math.max(from, Math.round(v))) : or
    o.money = whole(s.money, 0, 1e12, 0); o.done = whole(s.done, 0, jobs, 0); o.tale = whole(s.tale, 0, tales, 0); o.day = whole(s.day, 1, 1e6, 1)
    if (typeof s.hour === 'number' && s.hour >= 0 && s.hour < 24) o.hour = s.hour
    if (isMode(s.mode)) o.mode = s.mode; if (typeof s.car === 'string' && Object.hasOwn(SPEC, s.car) && !['car', 'jeep', 'plane', 'heli'].includes(s.car)) o.car = s.car as Order
    if (isWho(s.who)) o.who = s.who; if (isWear(s.wear)) o.wear = s.wear
    if (s.desk && typeof s.desk === 'object') { const d = s.desk as Record<string, unknown>; o.desk = { day: whole(d.day, 0, 1e6, 0), done: whole(d.done, 0, 99, 0) } }
    o.rested = s.rested === true; if (typeof s.fed === 'number' && s.fed > 0) o.fed = Math.min(24, s.fed)
    if (s.food && typeof s.food === 'object') for (const k of Object.keys(GOODS) as Good[]) o.food[k] = whole((s.food as Record<string, unknown>)[k], 0, MOST, o.food[k])
    if (Array.isArray(s.owned)) o.owned = s.owned.filter(isOwned).slice(0, 8).map(({ kind, colour }) => ({ kind, colour }))
    if (Array.isArray(s.book)) o.book = s.book.filter((e) => e && typeof e.what === 'string' && Number.isFinite(e.sum)).slice(0, 30).map((e) => ({ what: e.what.slice(0, 60), sum: e.sum }))
    return o
}

/** The time in the city. A mode with its own hour has a clock of its own; the day goes on where it was afterwards. */
export class Days {
    hour = MORNING; day = 1; private aside: { hour: number; day: number } | null = null
    get real() { return this.aside || { hour: this.hour, day: this.day } }
    /** Whether this time counts. */
    get counts() { return !this.aside }
    begin(hour = MORNING, day = 1) { this.hour = hour; this.day = day; this.aside = null }
    pass(hours: number) { this.hour += hours; while (this.hour >= 24) { this.hour -= 24; this.day++ } }
    /** On to this hour: tomorrow's, when today's is over. */
    to(hour: number) { if (hour < this.hour) this.day++; this.hour = hour }
    enter(mode: Mode) { const own = MODES[mode].hour; if (this.aside) { Object.assign(this, this.aside); this.aside = null } if (own !== null) { this.aside = { hour: this.hour, day: this.day }; this.hour = own } }
}

/** A length of time in words: 47 s, 2 min 05 s. */
export const lasted = (seconds: number) => { const s = Math.floor(seconds), m = Math.floor(s / 60); return m ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${s} s` }
