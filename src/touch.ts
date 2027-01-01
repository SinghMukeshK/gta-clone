import { clamp } from './physics.ts'

/** What the thumbs do is passed on as the keys that do the same. */
type Hands = { press(code: string): void; release(code: string): void; look(x: number, y: number): void }
const REACH = 52 // how far the stick goes, in pixels

/** Thumbs instead of keys: a stick wherever the left thumb lands, buttons under the right one, and a drag anywhere else looks around. */
export class Touch {
    on = false; x = 0; z = 0; far = 0 // far: how far the stick is pushed, 0 to 1
    /** Two arrows to steer a car with, in place of the stick. */
    private arrows = true; private root: HTMLElement; private stick: HTMLElement; private knob: HTMLElement; private hands: Hands
    private thumb: { id: number; x: number; y: number } | null = null; private eye: { id: number; x: number; y: number } | null = null; private held = new Map<number, HTMLElement>()

    constructor(root: HTMLElement, hands: Hands) {
        this.root = root; this.hands = hands; this.stick = root.querySelector('#stick')!; this.knob = this.stick.querySelector('i')!
        root.addEventListener('pointerdown', (e) => {
            e.preventDefault(); const b = (e.target as HTMLElement).closest<HTMLElement>('[data-key]')
            try { root.setPointerCapture(e.pointerId) } catch { /* already lifted */ }
            if (b) { this.held.set(e.pointerId, b); b.classList.add('down'); hands.press(b.dataset.key!) }
            else if (e.clientX < innerWidth * 0.45 && !this.thumb && !(this.arrows && root.dataset.mode === 'drive')) { this.thumb = { id: e.pointerId, x: Math.max(REACH + 12, e.clientX), y: Math.min(innerHeight - REACH - 12, e.clientY) }; this.stick.style.left = this.thumb.x + 'px'; this.stick.style.top = this.thumb.y + 'px'; this.stick.classList.add('down'); this.push(e) }
            else if (!this.eye) this.eye = { id: e.pointerId, x: e.clientX, y: e.clientY }
        })
        root.addEventListener('pointermove', (e) => {
            if (this.thumb?.id === e.pointerId) this.push(e)
            else if (this.held.get(e.pointerId)?.classList.contains('turn')) { // the thumb slides over from one arrow to the other
                const b = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.turn'); if (b && b !== this.held.get(e.pointerId)) { this.lift(e.pointerId); this.held.set(e.pointerId, b); b.classList.add('down'); hands.press(b.dataset.key!) }
            }
            else if (this.eye?.id === e.pointerId) { hands.look((e.clientX - this.eye.x) * 2.4, (e.clientY - this.eye.y) * 2); this.eye.x = e.clientX; this.eye.y = e.clientY }
        })
        for (const n of ['pointerup', 'pointercancel'] as const) root.addEventListener(n, (e) => this.lift(e.pointerId))
        root.addEventListener('contextmenu', (e) => e.preventDefault())
        for (const n of ['touchstart', 'touchmove', 'gesturestart']) root.addEventListener(n, (e) => { if (e.cancelable) e.preventDefault() }, { passive: false }) // no zooming, no swiping back
    }

    private push(e: PointerEvent) {
        const t = this.thumb!, dx = e.clientX - t.x, dy = e.clientY - t.y, d = Math.hypot(dx, dy), k = d > REACH ? REACH / d : 1
        this.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`; this.far = Math.min(1, d / REACH)
        const dead = (v: number) => Math.sign(v) * clamp((Math.abs(v) - 0.12) / 0.88, 0, 1); this.x = dead(dx * k / REACH); this.z = dead(-dy * k / REACH)
    }
    private lift(id: number) {
        const b = this.held.get(id); if (b) { this.held.delete(id); if (![...this.held.values()].includes(b)) { b.classList.remove('down'); this.hands.release(b.dataset.key!) } }
        if (this.thumb?.id === id) { this.thumb = null; this.x = this.z = this.far = 0; this.knob.style.transform = ''; this.stick.style.left = this.stick.style.top = ''; this.stick.classList.remove('down') }
        if (this.eye?.id === id) this.eye = null
    }
    /** All fingers off, as after a pause. */
    letGo() { for (const id of [...this.held.keys()]) this.lift(id); if (this.thumb) this.lift(this.thumb.id); this.eye = null }

    /** What steers a car: the arrows or the stick. */
    get by() { return this.arrows ? 'Arrows' : 'Stick' }
    steer(by: 'arrows' | 'stick') { this.letGo(); this.arrows = by === 'arrows'; this.root.dataset.steer = by }

    /** Which buttons there are. use: what the button for getting in, out or talking says; empty: not now. */
    show(mode: 'foot' | 'drive' | 'train' | 'fly', use: string) {
        if (this.root.dataset.mode !== mode) { this.letGo(); this.root.dataset.mode = mode }
        const b = this.root.querySelector<HTMLElement>('#use')!; if (b.textContent !== use) b.textContent = use; b.hidden = !use
    }
}
