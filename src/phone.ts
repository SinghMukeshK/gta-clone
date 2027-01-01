import { CHEATS, cheat, letters } from './cheats.ts'
import { APPS, VIDEOS, film, type App } from './apps.ts'
import { CAST, isWho, type Who } from './looks.ts'
import { Photos, type Photo } from './photos.ts'
import { GARAGE } from './home.ts'
import type { Order } from './vehicle.ts'

export type Entry = { what: string; sum: number }
export type Contact = 'kaki' | 'taxi' | 'ambulance' | 'police' | 'mechanic'
/** What the phone asks of the game. Where a text comes back, it is said on the phone. */
type Hands = {
    clock(): string; close(): void; cheat(word: string): string; on(word: string): boolean; call(who: Contact): string
    bring(kind: Order): string; goHome(): string; map(): void; bank(): { money: number; fine: number; book: Entry[] }; pay(): string; fireworks(): string; evening(): string
    sound(): boolean; loud(): void; run(): boolean; always(): void; graphics(): string; choose(q: string): void; who(): Who; become(who: Who): void
    /** the camera: drag to look, zoom, the other way round, and the picture itself */ look(x: number, y: number): void; flip(): string; shoot(): Promise<Blob | null>; /** a film starts or ends */ film(on: boolean): void
}
const CALLS: [Contact, string, string][] = [['kaki', 'Shanti Kaki', 'Taxi stand'], ['taxi', 'Taxi', 'Comes to the kerb near you'], ['ambulance', 'Ambulance', '108'], ['police', 'Police', '100'], ['mechanic', 'Mechanic', 'Repairs the vehicle you sit in']]
const rupees = (n: number) => '₹' + Math.abs(n).toLocaleString('en-IN')
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, kind = '', text = '') => { const o = document.createElement(tag); if (kind) o.className = kind; if (text) o.textContent = text; if (tag === 'button') (o as HTMLButtonElement).type = 'button'; return o }

/** The mobile phone in the player's hand, with its apps. */
export class Phone {
    app: App | null = null; zoom = 1
    /** Where the camera shows what it sees; only looked at while the camera is open. */
    finder = el('canvas', 'finder')
    private root: HTMLElement; private hands: Hands; private photos = new Photos(); private front: HTMLElement; private inside: HTMLElement; private title: HTMLElement; private body: HTMLElement; private toast: HTMLElement; private number = ''; private urls: string[] = []; private sayEnds = 0

    constructor(root: HTMLElement, hands: Hands) {
        this.root = root; this.hands = hands; const $ = (q: string) => root.querySelector<HTMLElement>(q)!; this.front = $('#front'); this.inside = $('#inside'); this.title = $('#inside h3'); this.body = $('#inside .body'); this.toast = $('#toast')
        const icon = (app: App, to: HTMLElement, label = true) => { const b = el('button', 'icon'), i = el('i'); i.style.background = APPS[app].back; i.innerHTML = APPS[app].icon; b.append(i); if (label) b.append(el('span', '', APPS[app].name)); else b.setAttribute('aria-label', APPS[app].name); b.dataset.app = app; b.onclick = () => this.start(app); to.append(b) }
        icon('newyear', $('#head')); for (const a of ['camera', 'gallery', 'youtube', 'settings', 'home', 'maps', 'bank', 'vehicles', 'cheats'] as const) icon(a, $('#grid')); for (const a of ['phone', 'camera', 'gallery'] as const) icon(a, $('#dock'), false)
        $('#inside .back').onclick = () => this.back(); $('#homeBar').onclick = () => this.back()
        root.addEventListener('pointerup', () => setTimeout(() => { const a = document.activeElement as HTMLElement | null; if (a?.matches('button') && root.contains(a)) a.blur() })) // or the space bar would press it again
        const held = new Map<number, { x: number; y: number }>(); this.finder.onpointerdown = (e) => { held.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { this.finder.setPointerCapture(e.pointerId) } catch { /* already lifted */ } }
        this.finder.onpointermove = (e) => { const was = held.get(e.pointerId); if (!was) return; const other = [...held].find(([id]) => id !== e.pointerId)?.[1]; if (other) { const far = (p: { x: number; y: number }) => Math.max(10, Math.hypot(p.x - other.x, p.y - other.y)); this.closer(far({ x: e.clientX, y: e.clientY }) / far(was)) } else hands.look((was.x - e.clientX) * 1.6, (was.y - e.clientY) * 1.6); was.x = e.clientX; was.y = e.clientY }
        this.finder.onpointerup = this.finder.onpointercancel = (e) => { held.delete(e.pointerId) }; this.finder.addEventListener('wheel', (e) => { e.preventDefault(); this.closer(Math.exp(-e.deltaY * 0.002)) }, { passive: false })
    }
    get open() { return !this.root.hidden }
    show(open: boolean) { this.leave(); this.root.hidden = !open; if (open) this.tick() }
    /** The clock, and a message that has been there long enough. */
    tick() { const t = this.hands.clock(); for (const c of this.root.querySelectorAll('.clock')) if (c.textContent !== t) c.textContent = t; if (!this.toast.hidden && performance.now() > this.sayEnds) this.toast.hidden = true }
    say(text: string) { this.toast.textContent = text; this.toast.hidden = !text; this.sayEnds = performance.now() + 2600 + text.length * 25 }
    /** To the home screen; from there the phone goes away. */
    back() { if (this.app === 'gallery' && this.body.dataset.one) return void this.gallery(); if (this.app) this.leave(); else this.hands.close() }

    private leave() { if (this.app === 'youtube') this.hands.film(false); this.app = null; this.inside.hidden = true; this.front.hidden = false; this.body.replaceChildren(); this.toast.hidden = true; this.forget() }
    private forget() { for (const u of this.urls) URL.revokeObjectURL(u); this.urls.length = 0 }
    private sheet(app: App, ...what: HTMLElement[]) { this.app = app; this.front.hidden = true; this.inside.hidden = false; this.inside.dataset.app = app; this.title.textContent = APPS[app].name; delete this.body.dataset.one; this.body.replaceChildren(...what); this.body.scrollTop = 0 }
    private row(title: string, small: string, act?: () => void) { const b = el(act ? 'button' : 'div', 'row'), t = el('span', '', title); if (small) t.append(el('small', '', small)); b.append(t); if (act) b.onclick = act; return b }

    start(app: App) {
        if (app === 'maps') return this.hands.map()
        if (app === 'home') return this.say(this.hands.goHome())
        ;({ newyear: () => this.newYear(), camera: () => this.camera(), gallery: () => void this.gallery(), youtube: () => this.youtube(), settings: () => this.settings(), bank: () => this.bank(), vehicles: () => this.vehicles(), cheats: () => this.cheats(), phone: () => this.dial() })[app]()
    }

    private newYear() {
        const year = new Date().getFullYear(), now = new Date().getMonth() === 11 ? year + 1 : year, go = el('button', 'wide', 'Start the fireworks'), dark = el('button', 'wide dim', 'Make it 9 at night first'); go.onclick = () => this.say(this.hands.fireworks()); dark.onclick = () => this.say(this.hands.evening())
        const card = el('div', 'card'); card.append(el('b', '', 'Happy New Year'), el('strong', '', String(now)), el('small', '', 'Mumbai lights up the sky. Look up above the roofs in front of you.')); this.sheet('newyear', card, go, dark)
    }

    private camera() {
        const keys = el('div', 'keys2'), last = el('button', 'last'), shut = el('button', 'shutter'), turn = el('button', 'turn'); last.setAttribute('aria-label', 'Gallery'); shut.setAttribute('aria-label', 'Take a picture'); turn.setAttribute('aria-label', 'Selfie, or the other way round'); turn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9a8.500 8.500 0 0 1 15-2M20 15a8.500 8.500 0 0 1-15 2M19.500 2.500V7H15M4.500 21.500V17H9"/></svg>'
        const near = el('div', 'zoom'); for (const z of [1, 2, 5]) { const b = el('button', '', `${z}×`); b.onclick = () => { this.zoom = z; this.closer(1) }; near.append(b) }
        const thumb = async () => { const [p] = await this.photos.list(); if (this.app === 'camera') { last.replaceChildren(); if (p) last.append(this.picture(p)) } }; last.onclick = () => void this.gallery(); turn.onclick = () => this.say(this.hands.flip())
        shut.onclick = async () => { shut.disabled = true; this.finder.classList.add('flash'); const b = await this.hands.shoot(); if (b) { await this.photos.add(b); await thumb() } else this.say('That did not work. Try again'); this.finder.classList.remove('flash'); shut.disabled = false }
        keys.append(last, shut, turn); this.zoom = 1; this.sheet('camera', this.finder, near, keys); this.closer(1); void thumb()
    }
    private closer(k: number) { this.zoom = Math.min(8, Math.max(1, this.zoom * k)); for (const b of this.body.querySelectorAll('.zoom button')) b.setAttribute('aria-pressed', String(Math.abs(parseFloat(b.textContent!) - this.zoom) < 0.3)) }

    private picture(p: Photo) { const i = el('img'), u = URL.createObjectURL(p.blob); this.urls.push(u); i.src = u; i.alt = `Picture of ${new Date(p.id).toLocaleString()}`; return i }
    private async gallery() {
        this.sheet('gallery'); const all = await this.photos.list(); if (this.app !== 'gallery') return; this.forget()
        if (!all.length) { this.body.replaceChildren(el('p', 'empty', 'No pictures yet. Take one with the camera.')); return }
        const g = el('div', 'photos'); for (const p of all) { const b = el('button'); b.append(this.picture(p)); b.onclick = () => this.one(p); g.append(b) } this.body.replaceChildren(g)
    }
    private one(p: Photo) {
        const big = this.picture(p), keys = el('div', 'two'), keep = el('a', 'wide dim', 'Save a copy'), away = el('button', 'wide dim', 'Delete'); keep.href = big.src; keep.download = `mumbai-${p.id}.jpg`
        let sure = false; away.onclick = async () => { if (!sure) { sure = true; away.textContent = 'Really delete?'; return } await this.photos.remove(p.id); void this.gallery() }; keys.append(keep, away); big.className = 'big'; this.body.replaceChildren(big, keys); this.body.dataset.one = '1'
    }

    private youtube() {
        const list = el('div', 'films'), box = el('form', 'find'), text = el('input'), go = el('button', '', 'Go'), screen = el('div', 'film'); screen.hidden = true; text.type = 'search'; text.placeholder = 'Search, or paste a link'; text.setAttribute('aria-label', 'Search YouTube, or paste a link'); go.type = 'submit'; box.append(text, go)
        const play = (id: string) => { const f = el('iframe'); f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.title = 'YouTube video'; screen.replaceChildren(f); screen.hidden = false; this.body.scrollTop = 0; this.hands.film(true) }
        for (const [id, title, by] of VIDEOS) { const b = el('button', 'row'), i = el('img'), t = el('span', '', title); t.append(el('small', '', by)); i.src = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`; i.alt = ''; i.loading = 'lazy'; b.append(i, t); b.onclick = () => play(id); list.append(b) }
        box.onsubmit = (e) => { e.preventDefault(); const q = text.value.trim(); if (!q) return; const id = film(q); text.blur(); if (id) play(id); else { open(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, '_blank', 'noopener'); this.say('The search opens in a new tab. Paste the link of a video here to watch it on this phone') } }
        this.sheet('youtube', screen, box, list)
    }

    private settings() {
        const h = this.hands, swap = (title: string, on: () => boolean, act: () => void) => { const b = el('button', 'row swap'), mark = () => b.setAttribute('aria-pressed', String(on())); b.append(el('span', '', title), el('i')); b.onclick = () => { act(); mark() }; mark(); return b }
        const gfx = el('div', 'choices'); for (const q of ['auto', 'light', 'medium', 'high']) { const b = el('button', '', q[0].toUpperCase() + q.slice(1)); b.dataset.q = q; b.onclick = () => { h.choose(q); mark() }; gfx.append(b) } const mark = () => { for (const b of gfx.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.q === h.graphics())) }; mark()
        const faces = el('div', 'faces'); faces.append(...[...document.querySelectorAll<HTMLElement>('#faces button')].map((b) => { const c = b.cloneNode(true) as HTMLElement; c.onclick = () => { if (isWho(c.dataset.who)) { h.become(c.dataset.who); for (const o of faces.children) o.setAttribute('aria-pressed', String(o === c)); this.say(`You are ${CAST[c.dataset.who].name} now`) } }; return c }))
        this.sheet('settings', el('h4', '', 'Character'), faces, el('h4', '', 'Game'), swap('Sound', h.sound, h.loud), swap('Always run', h.run, h.always), el('h4', '', 'Graphics'), gfx)
    }

    private bank() {
        const { money, fine, book } = this.hands.bank(), card = el('div', 'card money'); card.append(el('small', '', 'Balance'), el('strong', '', rupees(money))); const all: HTMLElement[] = [card]
        if (fine) { const b = el('button', 'wide', `Pay the police fine of ${rupees(fine)}`); b.onclick = () => { const r = this.hands.pay(); this.bank(); this.say(r) }; all.push(b) }
        all.push(el('h4', '', 'Statement')); if (!book.length) all.push(el('p', 'empty', 'Nothing yet. Do a job for Shanti Kaki, or pick up a passenger with a taxi.')); for (const e of book) { const r = this.row(e.what, ''); r.append(el('b', e.sum < 0 ? 'out' : 'in', `${e.sum < 0 ? '−' : '+'}${rupees(e.sum)}`)); all.push(r) } this.sheet('bank', ...all)
    }

    private vehicles() { const g = el('div', 'rides'); for (const [kind, name] of GARAGE) { const b = el('button'), i = el('img'), from = document.querySelector<HTMLImageElement>(`#cars img[data-kind=${kind}]`); i.alt = ''; if (from?.src) i.src = from.src; b.append(i, name); b.onclick = () => this.say(this.hands.bring(kind)); g.append(b) } this.sheet('vehicles', el('p', 'note', 'Tap one. It comes to the kerb near you.'), g) }

    private cheats() {
        const rows = CHEATS.map((c) => { const b = this.row(c.title, '', () => { this.say(this.hands.cheat(c.word)); mark() }); b.append(el('b', '', c.word)); return b }), mark = () => CHEATS.forEach((c, i) => { if (c.lasts) { const on = this.hands.on(c.word); rows[i].setAttribute('aria-pressed', String(on)); rows[i].lastElementChild!.textContent = on ? 'On' : c.word } }); mark(); this.sheet('cheats', el('p', 'note', 'Tap one, or dial its letters on the phone: CASH is 2274.'), ...rows)
    }

    private dial() {
        const shown = el('div', 'number'), pad = el('div', 'pad'), people = el('div', 'people'), tabs = el('div', 'two tabs'); this.number = ''
        const key = (text: string, under: string, act: () => void, kind = '') => { const b = el('button', kind, text); if (under) b.append(el('small', '', under)); b.setAttribute('aria-label', text); b.onclick = act; pad.append(b) }
        for (let d = 1; d <= 9; d++) key(String(d), letters(d) || '\u00a0', () => this.type(String(d))); key('Clear', '', () => this.wipe(), 'word'); key('0', '', () => this.type('0')); key('Call', '', () => this.call(), 'word go')
        for (const [who, name, small] of CALLS) people.append(this.row(name, small, () => this.say(this.hands.call(who))))
        const tab = (dial: boolean) => { shown.hidden = pad.hidden = !dial; people.hidden = dial; a.setAttribute('aria-pressed', String(dial)); b.setAttribute('aria-pressed', String(!dial)) }, a = el('button', '', 'Keypad'), b = el('button', '', 'Contacts'); a.onclick = () => tab(true); b.onclick = () => tab(false); tabs.append(a, b)
        this.sheet('phone', shown, pad, people, tabs); tab(true)
    }
    /** Takes a key of the keyboard; true when it was for the phone. */
    key(code: string) {
        if (this.app !== 'phone') return false; const d = /^(?:Digit|Numpad)(\d)$/.exec(code)
        if (d) this.type(d[1]); else if (code === 'Backspace') this.put(this.number.slice(0, -1)); else if (code === 'Enter' || code === 'NumpadEnter') this.call(); else return false
        return true
    }
    private put(n: string) { this.number = n; const o = this.body.querySelector('.number'); if (o) o.textContent = n }
    private type(d: string) { if (this.number.length < 10) this.put(this.number + d) }
    private wipe() { this.put('') }
    private call() { const n = this.number, c = cheat(n); if (!n) return; this.wipe(); this.say(n === '100' ? this.hands.call('police') : n === '108' ? this.hands.call('ambulance') : c ? this.hands.cheat(c.word) : 'This number does not exist') }
}
