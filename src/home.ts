import * as THREE from 'three'
import { MODES, type Mode } from './modes.ts'
import { SPEC, showcase, type Order } from './vehicle.ts'
import { CAST, type Who } from './looks.ts'
import { standing } from './person.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
export const GARAGE: [Order, string][] = [['suv', 'Off-roader'], ['taxi', 'Taxi'], ['auto', 'Auto'], ['bus', 'Bus'], ['heli', 'Helicopter'],
    ['sport', 'Sports car'], ['cop', 'Police car'], ['ambulance', 'Ambulance'], ['truck', 'Truck'], ['bike', 'Bike']]
/** mode: another way to play; without it, on as before. */
type Act = { play(mode?: Mode, kind?: Order): void; fresh(): void; leave(): void; bring(kind: Order): string | null /* what went wrong */; become(who: Who): void }

/** The home page, and the same page while the game is paused. */
export class Home {
    first = true // not played yet since the page was opened
    private act: Act; private saved = ''; private panel = $('panel'); private from: HTMLElement | null = null; private times: number[] = []
    private main = $<HTMLButtonElement>('play'); private again = $<HTMLButtonElement>('continue'); private fresh = $<HTMLButtonElement>('fresh')

    constructor(act: Act) {
        this.act = act
        this.again.onclick = () => this.go(); this.main.onclick = () => this.open('modes', this.main)
        this.fresh.onclick = () => { if (this.saved || !this.first) this.open('new', this.fresh); else this.open('modes', this.fresh) }
        for (const b of document.querySelectorAll<HTMLButtonElement>('#menu [data-open]')) b.onclick = () => { this.open(b.dataset.open!, b); if (b.dataset.open === 'exit' && this.first) window.close() } // browsers allow this only for a window that a page opened
        $('back').onclick = () => this.close(); for (const b of document.querySelectorAll<HTMLButtonElement>('#panel .no')) b.onclick = () => this.close()
        $('sure').onclick = () => { act.fresh(); this.open('modes', this.fresh) }; $('leave').onclick = () => act.leave()
        const full = $('full'); full.hidden = !document.fullscreenEnabled; full.onclick = () => { void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}) }
        document.addEventListener('fullscreenchange', () => full.setAttribute('aria-label', document.fullscreenElement ? 'Leave full screen' : 'Full screen'))
        for (const [mode, m] of Object.entries(MODES) as [Mode, typeof MODES[Mode]][]) {
            const b = document.createElement('button'), small = document.createElement('small'); b.type = 'button'; b.dataset.mode = mode; small.textContent = m.text; b.append(m.name, small); $('modes').append(b)
            b.onclick = () => mode === 'drive' ? this.open('pick', this.from || b) : this.go(mode)
        }
        for (const [who, c] of Object.entries(CAST) as [Who, typeof CAST[Who]][]) { const b = document.createElement('button'), img = document.createElement('img'); b.type = 'button'; b.dataset.who = who; img.alt = ''; b.append(img, c.name); b.onclick = () => act.become(who); $('faces').append(b) }
        const card = (to: string, kind: Order, name: string) => { const b = document.createElement('button'), img = document.createElement('img'), small = document.createElement('small'); b.type = 'button'; img.alt = ''; img.dataset.kind = kind; small.textContent = `Up to ${Math.round(SPEC[kind].top * 3.6)} km/h`; b.append(img, name, small); $(to).append(b); return b }
        for (const [kind, name] of GARAGE) {
            if (kind !== 'heli') card('wheels', kind, name).onclick = () => this.go('drive', kind)
            card('cars', kind, name).onclick = () => { const wrong = act.bring(kind); if (wrong) { $('garageSays').textContent = wrong; return } this.close(); this.say(`${name} ordered. It waits at the kerb near you.`) }
        }
    }
    private go(mode?: Mode, kind?: Order) { this.close(); this.act.play(mode, kind) }
    say(text: string) { $('msg').textContent = text }

    /** saved: what there is to go on with, or nothing. mode: how it is played. busy: in the middle of a job. */
    show(saved: string, mode: Mode, busy = false) {
        this.saved = saved; const paused = !this.first; document.body.classList.toggle('paused', paused)
        this.main.hidden = paused; $('change').hidden = !paused; for (const b of document.querySelectorAll<HTMLElement>('#modes button')) { if (saved || paused) b.setAttribute('aria-current', String(b.dataset.mode === mode)); else b.removeAttribute('aria-current') }
        $('modesSay').textContent = busy ? 'Same city, same money. The job you are doing starts over if you change.' : 'Same city, same money. You can change at any time from the pause menu.'; this.again.disabled = !saved && !paused; this.again.classList.toggle('main', paused); this.again.querySelector('small')!.textContent = saved
        this.say(paused ? `Paused: ${MODES[mode].name}. The city is waiting for you.` : saved ? `Last time: ${MODES[mode].name}` : ''); for (const b of document.querySelectorAll<HTMLButtonElement>('#menu [data-open], #fresh')) b.disabled = false
        $('exitHome').hidden = paused; $('exitGame').hidden = !paused; (paused ? this.again : this.main).focus({ focusVisible: false } as FocusOptions) // ready for Enter, without a frame around it
    }

    get asking() { return !this.panel.hidden }
    private open(what: string, from: HTMLElement) {
        this.from = from; for (const s of this.panel.querySelectorAll<HTMLElement>('section')) { s.hidden = s.dataset.panel !== what; if (!s.hidden) $('panelTitle').textContent = s.dataset.title! }
        $('garageSays').textContent = 'Pick one. It will be at the kerb near you when you play.'; this.panel.hidden = false; this.panel.scrollTop = 0; $('back').focus()
    }
    close() { if (this.panel.hidden) return; this.panel.hidden = true; this.from?.focus() }

    /** Every picture; ms: how long the last one took. */
    frame(ms: number) { this.times.push(ms); let sum = 0; for (const t of this.times) sum += t; if (sum < 500) return; $('fps').textContent = `FPS: ${Math.round(this.times.length * 1000 / sum)}`; this.times = [] }

    /** Pictures of the real models, taken once. */
    photos() {
        let r: THREE.WebGLRenderer; try { r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }) } catch { return } // the garage works without them
        r.setSize(384, 216, false); r.toneMapping = THREE.ACESFilmicToneMapping; const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xfff3dc, 3.2), camera = new THREE.PerspectiveCamera(24, 16 / 9, 0.1, 120); sun.position.set(6, 9, 7); scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x8a8378, 2.2))
        for (const [kind] of GARAGE) {
            const car = showcase(kind); scene.add(car); const box = new THREE.Box3().setFromObject(car), mid = box.getCenter(new THREE.Vector3()), wide = box.getSize(new THREE.Vector3()); if (kind === 'heli') wide.x = 2
            camera.position.copy(mid).add(new THREE.Vector3(0.78, 0.34, 0.62).normalize().multiplyScalar(Math.hypot(wide.x, wide.y, wide.z) * (kind === 'heli' ? 1.9 : 1.75))); camera.lookAt(mid); r.render(scene, camera)
            const url = r.domElement.toDataURL(); for (const i of document.querySelectorAll<HTMLImageElement>(`#menu img[data-kind=${kind}]`)) i.src = url
            scene.remove(car)
        }
        r.setSize(256, 256, false); camera.aspect = 1; camera.fov = 20; camera.updateProjectionMatrix(); sun.position.set(2, 3, 6)
        for (const [who, c] of Object.entries(CAST)) { const o = standing(c.look); o.rotation.y = 0.3; scene.add(o); camera.position.set(0, 1.63, 1.75); camera.lookAt(0, 1.56, 0); r.render(scene, camera); const url = r.domElement.toDataURL(); for (const i of document.querySelectorAll<HTMLImageElement>(`.faces [data-who=${who}] img`)) i.src = url; scene.remove(o) }
        r.dispose(); r.forceContextLoss()
    }
}
