import * as THREE from 'three'
import { SPEC, showcase, type Order } from './vehicle.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const GARAGE: [Order, string][] = [['suv', 'Off-roader'], ['taxi', 'Taxi'], ['auto', 'Auto'], ['bus', 'Bus'], ['heli', 'Helicopter'],
    ['sport', 'Sports car'], ['cop', 'Police car'], ['ambulance', 'Ambulance'], ['truck', 'Truck'], ['bike', 'Bike']]
type Act = { play(): void; fresh(): void; leave(): void; bring(kind: Order): string | null /* what went wrong */ }

/** The home page, and the same page while the game is paused. */
export class Home {
    first = true // not played yet since the page was opened
    private act: Act; private saved = ''; private panel = $('panel'); private from: HTMLElement | null = null; private times: number[] = []
    private main = $<HTMLButtonElement>('play'); private again = $<HTMLButtonElement>('continue'); private fresh = $<HTMLButtonElement>('fresh')

    constructor(act: Act) {
        this.act = act
        this.main.onclick = this.again.onclick = () => this.go()
        this.fresh.onclick = () => { if (this.saved || !this.first) this.open('new', this.fresh); else this.go() }
        for (const b of document.querySelectorAll<HTMLButtonElement>('#menu [data-open]')) b.onclick = () => { this.open(b.dataset.open!, b); if (b.dataset.open === 'exit' && this.first) window.close() } // browsers allow this only for a window that a page opened
        $('back').onclick = () => this.close(); for (const b of document.querySelectorAll<HTMLButtonElement>('#panel .no')) b.onclick = () => this.close()
        $('sure').onclick = () => { this.close(); act.fresh(); this.go() }; $('leave').onclick = () => act.leave()
        const full = $('full'); full.hidden = !document.fullscreenEnabled; full.onclick = () => { void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}) }
        document.addEventListener('fullscreenchange', () => full.setAttribute('aria-label', document.fullscreenElement ? 'Leave full screen' : 'Full screen'))
        for (const [kind, name] of GARAGE) {
            const b = document.createElement('button'), img = document.createElement('img'), small = document.createElement('small'); b.type = 'button'; img.alt = ''; img.dataset.kind = kind; small.textContent = `Up to ${Math.round(SPEC[kind].top * 3.6)} km/h`; b.append(img, name, small); $('cars').append(b)
            b.onclick = () => { const wrong = act.bring(kind); if (wrong) { $('garageSays').textContent = wrong; return } this.close(); this.say(`${name} ordered. It waits at the kerb near you.`) }
        }
    }
    private go() { this.close(); this.act.play() }
    say(text: string) { $('msg').textContent = text }

    /** saved: what there is to go on with, or nothing. */
    show(saved: string) {
        this.saved = saved; const paused = !this.first; document.body.classList.toggle('paused', paused)
        this.main.hidden = paused; this.again.disabled = !saved && !paused; this.again.classList.toggle('main', paused); this.again.querySelector('small')!.textContent = saved
        this.say(paused ? 'Paused. The city is waiting for you.' : ''); for (const b of document.querySelectorAll<HTMLButtonElement>('#menu [data-open], #fresh')) b.disabled = false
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
        r.dispose(); r.forceContextLoss()
    }
}
