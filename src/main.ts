import * as THREE from 'three'
import { RAPIER, GROUP, STEP, clamp, damp, turnTo } from './physics.ts'
import { Game, NIGHT, idle } from './game.ts'
import { MISSIONS } from './jobs.ts'
import { STORY } from './story.ts'
import { buildBlock } from './block.ts'
import { buildCity, type CityData } from './city.ts'
import { makeMap } from './map.ts'
import { Sky, clock, darkness } from './sky.ts'
import { Quality, type Level } from './quality.ts'
import { Effects } from './effects.ts'
import { Sound } from './sound.ts'
import { vehicleLights, type Order } from './vehicle.ts'
import { Touch } from './touch.ts'
import { Phone } from './phone.ts'
import { CHEATS } from './cheats.ts'
import { Fireworks } from './fireworks.ts'
import { villaAt } from './villa.ts'
import { FLOOR } from './carriage.ts'
import type { Who } from './looks.ts'
import { Home } from './home.ts'
import type { Ride } from './park.ts'
import { MODES, type Mode } from './modes.ts'
import { firstFood } from './kitchen.ts'
import { ALARM, DAY, Days, blank, lasted, read } from './save.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const play = $<HTMLButtonElement>('play'), label = play.querySelector('b')!

async function main() {
    const block = location.search === '?block' // the small test block of phase 1
    const [data] = await Promise.all([block ? null : fetch('city.json').then((r) => { if (!r.ok) throw new Error('The map did not arrive'); return r.json() as Promise<CityData> }), RAPIER.init()])
    const renderer = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('c'), antialias: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08
    const scene = new THREE.Scene(), sky = new Sky(scene, block ? 55 : 130, block ? 170 : 640, block ? 240 : 660), sound = new Sound()
    const beams = new THREE.SpotLight(0xffedc4, 0, 42, 0.62, 0.6, 1.1); scene.add(beams, beams.target)
    const camera = new THREE.PerspectiveCamera(62, 1, 0.15, block ? 260 : 700)
    const city = data && buildCity(data); let place: ReturnType<ReturnType<typeof buildCity>> | null = null
    const game = new Game(scene, (s, w) => { if (!city) return buildBlock(s, w); return place = city(s, w) })
    const map = data && makeMap(data, $<HTMLCanvasElement>('map'), document.querySelector<HTMLCanvasElement>('#whole canvas')!); if (!map) $('map').hidden = $('street').hidden = true

    const effects = new Effects(scene), fireworks = new Fireworks(scene)
    const quality = new Quality(renderer, scene, sky, game, beams), store = { get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private window: not kept */ } } }
    const gfx = [...document.querySelectorAll<HTMLButtonElement>('#gfx button')], choose = (q: string) => { store.set('graphics', q); quality.choose(q as Level | 'auto'); for (const b of gfx) b.setAttribute('aria-pressed', String(b.dataset.q === q)) }
    for (const b of gfx) b.onclick = () => choose(b.dataset.q!)
    const kept = store.get('graphics'); choose(gfx.some((b) => b.dataset.q === kept) ? kept! : 'auto')

    game.toHome()
    // What was earned and done is kept in this browser
    const { jobs, police } = game
    let now = 0, fresh = true // fresh: no way to play chosen yet since the page was opened
    const time = new Days(), past = read(store.get('progress'), MISSIONS.length, STORY.length), known = past || blank(); let live = false // live: there is something to keep
    game.money = known.money; game.book = known.book; game.rested = known.rested; game.food = known.food; game.fed = known.fed; game.desk = known.desk; game.dress(known.wear); game.setOwned(known.owned); game.changed = false; game.dentOne(); if (jobs) { jobs.done = known.done; jobs.tale = known.tale; if (game.family) game.family.proud = jobs.tale >= STORY.length } time.begin(known.hour, known.day); let last = known.car, mode = known.mode, there = !!past, savedAt = 0
    const save = () => { if (!live) return; savedAt = now; there = true; store.set('progress', JSON.stringify({ money: game.money, done: jobs?.done || 0, tale: jobs?.tale || 0, ...time.real, mode, car: last, who: game.who, wear: game.wear, desk: game.desk, rested: game.rested, food: game.food, fed: game.fed, owned: game.owned, book: game.book })) }
    addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save() })
    const saved = () => there ? `Day ${time.real.day}\n₹${game.money.toLocaleString('en-IN')}` : ''
    const home = new Home({
        play: (m, kind) => void start(m, kind), leave: () => location.reload(),
        fresh() { game.money = 0; game.book = []; game.rested = false; game.food = firstFood(); game.fed = 0; game.desk = { day: 0, done: 0 }; game.dress(''); game.setOwned([]); fireworks.stop(); if (game.family) game.family.proud = false; if (jobs) { jobs.done = jobs.tale = 0; jobs.fail(''); jobs.news = null; jobs.failed = false } game.perks.clear(); game.toHome(); yaw = game.door.yaw; time.begin(); mode = 'missions'; last = 'taxi'; fresh = true; live = there = false; store.set('progress', '{}') },
        become: (who) => become(who),
        bring(kind) { const g = game.deliver(kind); game.draw(1, 0.001); return g ? null : game.driving && game.car.kind === kind ? 'You are already in it.' : 'No free kerb for it here. Try another one, or play and call it from another street.' },
    })
    /** Who the player is: only the face and the clothes change. */
    function become(who: Who) { game.become(who); for (const b of document.querySelectorAll<HTMLElement>('#faces button')) b.setAttribute('aria-pressed', String(b.dataset.who === who)); if (live) save() }
    become(known.who)
    /** Shows where to go. */
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0x2fd47a, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false, alphaMap: fade() })); pillar.visible = false; scene.add(pillar)
    function fade() { const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d')!, l = g.createLinearGradient(0, 0, 0, 64); l.addColorStop(0, '#000'); l.addColorStop(1, '#bbb'); g.fillStyle = l; g.fillRect(0, 0, 4, 64); return new THREE.CanvasTexture(c) }
    let way: THREE.Vector3[] = [], planned = -9

    const size = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() }
    addEventListener('resize', () => { size(); if (!$('wasted').hidden) renderer.render(scene, camera); if (playing && upright()) pause() }); size()

    // Keys and mouse
    const keys = new Set<string>(), input = idle(); let playing = false, yaw = game.door.yaw, pitch = 0.22, looked = -9, running = store.get('run') === 'on'
    const taps: Record<string, 'jump' | 'use' | 'flop' | 'horn'> = { Space: 'jump', KeyE: 'use', KeyR: 'flop', KeyH: 'horn' }
    addEventListener('keydown', (e) => {
        if ((e.target as HTMLElement).matches?.('input')) { if (e.code === 'Escape') (e.target as HTMLElement).blur(); return } // writing on the phone
        if (phone.open && (e.target as HTMLElement).matches?.('#phone button, #phone a') && /^(Enter|NumpadEnter|Space|Tab)$/.test(e.code)) return
        if (playing && game.sleeper && (e.code === 'KeyM' || e.code === 'KeyP')) return // asleep
        if (e.code === 'KeyM' && map && !e.repeat && (playing || !$('whole').hidden)) { const on = !!$('whole').hidden; showMap(on); if (!on) void grab(); return }
        if (e.code === 'KeyZ' && !$('whole').hidden && !e.repeat) return closer(!map!.closer)
        if (!$('whole').hidden && /^(Equal|Minus|NumpadAdd|NumpadSubtract)$/.test(e.code)) { map!.zoom(/Equal|Add/.test(e.code) ? 1.4 : 1 / 1.4, innerWidth / 2, innerHeight / 2); return drawMap() }
        if (e.code === 'Escape' && home.asking) return home.close()
        if (e.code === 'Escape' && phone.open) return phone.back()
        if (e.code === 'Escape' && !$('whole').hidden) { showMap(false); void grab(); return }
        if (e.code === 'Escape' && (playing || !$('whole').hidden)) return pause()
        if (!playing || e.metaKey || e.ctrlKey) return
        if (['Space', 'Backspace', 'Tab', 'Enter'].includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault()
        if (e.repeat) return
        thumbs(false); if (e.code === 'KeyP') return ring(!phone.open); if (phone.open && phone.key(e.code)) return
        press(e.code)
    })
    /** A key goes down, or the button on the screen that stands for it. */
    function press(code: string) {
        const e = { code }; if (code === 'Pause') return pause(); if (game.sleeper && code !== 'KeyN') return; if (code === 'Phone') return ring(!phone.open); if (code === 'KeyM') return showMap(true); if (code === 'Punch') { input.punch = true; return }
        keys.add(e.code); if (taps[e.code]) input[taps[e.code]] = true
        const line = /^(?:Digit|Numpad)([1-6])$/.exec(code); if (line) { game.pick(+line[1] - 1); return }
        if (e.code === 'Backspace') { if (police?.stars) tell('Not while the police are after you'); else { jobs?.fail('You left it.'); if (jobs) jobs.failed = false; game.toHome(); yaw = game.door.yaw } }
        if (e.code === 'KeyC' && game.train) game.leaveCab()
        else if (e.code === 'KeyC' && game.fun) { if (game.fun.eye[0]) { view = (view + 1) % VIEWS.length; tell(`View: ${VIEWS[view].far ? VIEWS[view].name : 'from the seat'}`) } }
        else if (e.code === 'KeyC' && game.driving) { view = (view + 1) % VIEWS.length; yaw = game.car.yaw(); tell(`View: ${VIEWS[view].name}`) }
        if (e.code === 'KeyL' && game.driving && !game.flying) { lights = !lights; tell(lights ? 'Headlights on' : 'Headlights as needed') }
        if (e.code === 'KeyF') game.pay()
        if (e.code === 'KeyQ') { always(!running); tell(running ? 'Run mode on: hold Shift to walk' : 'Run mode off: hold Shift to run') }
        if (e.code === 'Enter') jobs?.retry()
        if (e.code === 'KeyT') time.to((time.hour + 3) % 24)
        if (e.code === 'KeyN') tell(loud() ? 'Sound on' : 'Sound off')
    }
    for (const b of document.querySelectorAll<HTMLElement>('#list [data-pick]')) b.onclick = () => { game.pick(+b.dataset.pick!); b.blur() }; $('listShut').onclick = () => { game.list = null }
    const mark = (id: string, on: boolean) => { $(id).setAttribute('aria-pressed', String(on)); $(id).textContent = on ? 'On' : 'Off' }
    const always = (on: boolean) => { running = on; store.set('run', on ? 'on' : 'off'); mark('runSet', on) }, loud = () => { const on = sound.toggle(); store.set('sound', on ? 'on' : 'off'); mark('soundSet', on); return on }
    if (store.get('sound') === 'off') sound.toggle(); mark('soundSet', sound.on); mark('runSet', running); $('soundSet').onclick = loud; $('runSet').onclick = () => always(!running)
    addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => setTimeout(() => { if (playing && !(phone.open && document.hasFocus())) pause() })) // a click into the film on the phone takes the keys away too, but not the window
    const canvas = renderer.domElement, look = (x: number, y: number) => { yaw -= x * 0.0024; pitch = clamp(pitch + y * 0.002, -0.35, 1.2); looked = now }
    addEventListener('mousemove', (e) => { if (playing && (document.pointerLockElement === canvas || e.buttons & 2 || phone.app === 'camera' && e.buttons & 1 && e.target === canvas)) look(clamp(e.movementX, -200, 200), clamp(e.movementY, -200, 200)) })
    /** Thumbs or keys: whatever was used last. */
    const touch = new Touch($('touch'), { press, release: (code) => keys.delete(code), look })
    function thumbs(on: boolean) { if (touch.on === on && document.body.classList.contains('touch') === on) return; touch.on = on; touch.letGo(); document.body.classList.toggle('touch', on) }
    const steering = [...document.querySelectorAll<HTMLButtonElement>('#steering button')], steer = (by: string) => { store.set('steering', by); touch.steer(by as 'arrows' | 'stick'); for (const b of steering) b.setAttribute('aria-pressed', String(b.dataset.steer === by)) }; for (const b of steering) b.onclick = () => steer(b.dataset.steer!); steer(store.get('steering') === 'stick' ? 'stick' : 'arrows')
    const upright = () => touch.on && innerHeight > innerWidth
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') thumbs(true) }, true); thumbs(matchMedia('(pointer: coarse)').matches)
    $('hint').onclick = () => { if (order) press(order) }; $('closer').onclick = () => closer(!map!.closer); $('shut').onclick = () => { showMap(false); void grab() }

    /** The phone in the player's hand; the city goes on meanwhile. */
    const code = (word: string) => { const r = CHEATS.find((c) => c.word === word)!.run(game); if (typeof r === 'string') return r; time.to(r.hour); return r.say }
    /** Why one cannot simply be somewhere else now. */
    const bound = () => police?.stars ? 'Not while the police are after you' : jobs?.now ? jobs.now.fare ? 'Not with a passenger in the taxi' : 'Not during a job' : ''
    const phone = new Phone($('phone'), {
        clock: () => { const m = Math.floor(time.hour * 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` },
        close: () => ring(false), cheat: code, on: (word) => game.perks.has(word), map: () => showMap(true), sound: () => sound.on, loud: () => void loud(), run: () => running, always: () => always(!running), graphics: () => store.get('graphics') || 'auto', choose, who: () => game.who, become,
        call(who) {
            if (who === 'taxi') return code('TAXI'); if (who === 'ambulance') return code('HELP'); if (who === 'mechanic') return game.driving ? code('MEND') : 'Sit in the vehicle first, then call again'
            if (who === 'police') { const s = police?.stars || 0, p = police?.price() || 0; return !game.rules.police ? 'Nobody is on duty this evening' : !s ? 'Control room: nobody has complained about you' : p ? `An officer is beside you. Settle it for ₹${p} in the Bank app` : 'Control room: we are on our way to you. Wait for an officer to settle the fine' }
            return jobs?.now ? `Kaki: ${jobs.view().goal || 'Go on with the job, and hurry'}` : game.rules.jobs === 'none' ? 'Kaki: No work in this mode. Enjoy the evening!' : (jobs?.done || 0) >= MISSIONS.length ? 'Kaki: You have done every job. I am proud of you! And that car suits you' : 'Kaki: I have work for you. Come to the taxi stand near Marine Drive'
        },
        bring(kind) { const wrong = game.driving && game.car.kind === kind ? 'You are already in it' : ''; return wrong || (game.deliver(kind) ? 'It waits at the kerb near you' : 'No free kerb for it here. Try another one, or another street') },
        goHome() { const no = bound(); if (no) return no; if (!game.goTo(villaAt(0, 0, 31))) return 'The way home is blocked. Try again'; yaw = Math.atan2(villaAt(0, 0, 0).x - game.me.pos.x, villaAt(0, 0, 0).z - game.me.pos.z); game.me.yaw = yaw; pitch = 0.22; planned = named = -9; looked = now; return 'Home: the Golden Villa' },
        bank: () => ({ money: game.money, fine: police?.price() || 0, book: game.book }), pay: () => { const p = police?.price() || 0; if (!p) return 'There is nothing to pay any more'; if (game.money < p) return 'Not enough money'; game.pay(); return `₹${p} paid. The police have calmed down` },
        fireworks() { fireworks.start(); return darkness(time.hour) < 0.5 ? 'Here they go. They look best at night' : 'Happy New Year, Mumbai!' }, evening() { time.to(21); return 'It is 9 at night now' },
        look: (x, y) => selfie ? (side = clamp(side - x * 0.004, -1.1, 1.1), high = clamp(high + y * 0.003, -0.5, 0.7)) : look(x, y),
        flip() { if (selfie) { selfie = false; return '' } if (game.driving || game.train || game.me.state !== 'up') return 'Stand on your feet for a selfie'; selfie = true; side = 0.25; high = 0.05; return '' },
        shoot, film(on) { if (on) sound.quiet(); else if (playing) sound.start() },
    })
    /** What the camera of the phone sees: from the eyes of the player, or the player's own face. */
    const eye = new THREE.PerspectiveCamera(58, 0.75, 0.08, camera.far); let selfie = false, side = 0, high = 0, turn = 0
    function aimEye(shape: number) {
        const { me } = game, d = new THREE.Vector3(), t = game.train?.tip()
        if (selfie && (game.driving || game.train || me.state !== 'up')) selfie = false
        if (selfie) { const face = me.joint.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.1, 0)), a = me.root.rotation.y + side; d.set(Math.sin(a) * Math.cos(high), Math.sin(high), Math.cos(a) * Math.cos(high)); const wall = game.world.castRay(new RAPIER.Ray(face, d), 1.15, true, undefined, GROUP.onlyWorld), far = Math.max(0.4, (wall ? wall.timeOfImpact : 1.15) - 0.12); eye.position.copy(face).addScaledVector(d, far); eye.lookAt(face.x, face.y - 0.06, face.z) }
        else {
            if (t) eye.position.set(t.x + Math.sin(t.yaw) * 0.6, 3.1, t.z + Math.cos(t.yaw) * 0.6); else if (game.driving) eye.position.copy(game.car.point(0, game.car.spec.half[1] + 0.75, 0)); else if (me.state === 'up') eye.position.copy(me.root.position).setY(me.root.position.y + 1.62); else eye.position.copy(aim)
            const p = pitch - 0.16; eye.lookAt(eye.position.x + Math.sin(yaw) * Math.cos(p), eye.position.y - Math.sin(p), eye.position.z + Math.cos(yaw) * Math.cos(p))
        }
        eye.aspect = shape; eye.fov = 2 * Math.atan(Math.tan((selfie ? 50 : 58) * Math.PI / 360) / phone.zoom) * 180 / Math.PI; eye.updateProjectionMatrix()
    }
    /** Draws that view in a corner of the large picture, which is painted over afterwards, and copies it. w, h: in pixels of the screen. */
    function snap(to: HTMLCanvasElement, w: number, h: number) {
        const k = renderer.getPixelRatio(), { me } = game, seen = me.root.visible, W = Math.floor(w * k), H = Math.floor(h * k); if (W < 2 || H < 2) return; if (to.width !== W || to.height !== H) { to.width = W; to.height = H }
        aimEye(w / h); me.root.visible = selfie; const rest = pillar.visible; pillar.visible = false; renderer.shadowMap.autoUpdate = false
        renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h); renderer.setScissorTest(true); renderer.render(scene, eye); renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.shadowMap.autoUpdate = true; me.root.visible = seen; pillar.visible = rest
        const g = to.getContext('2d')!; g.setTransform(selfie ? -1 : 1, 0, 0, 1, selfie ? W : 0, 0); g.drawImage(renderer.domElement, 0, renderer.domElement.height - H, W, H, 0, 0, W, H) // a selfie is a mirror
    }
    async function shoot() { const box = phone.finder.getBoundingClientRect(), shape = box.width / box.height || 0.7, h = Math.min(innerHeight, innerWidth / shape), c = document.createElement('canvas'); snap(c, h * shape, h); renderer.render(scene, camera); return new Promise<Blob | null>((done) => c.toBlob(done, 'image/jpeg', 0.9)) }
    function ring(open: boolean) { if (phone.open === open) return; phone.show(open); document.body.classList.toggle('calling', open); if (touch.on) touch.letGo(); else if (open) { if (document.pointerLockElement) document.exitPointerLock() } else grab() }
    /** Takes the mouse. The browser refuses this for a second after Esc; the right button turns the camera then. */
    const grab = async () => { if (!touch.on) try { await canvas.requestPointerLock() } catch { /* plays on without */ } }
    addEventListener('contextmenu', (e) => { if (playing) e.preventDefault() })
    addEventListener('mousedown', (e) => { if (!playing || e.button !== 0 || touch.on || e.target !== canvas) return; if (phone.open) { if (phone.app !== 'camera') ring(false) } else input.punch = true })
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && !phone.open && playing) pause() })

    /** The map: all of it, or the streets around the player with their names. */
    function closer(on: boolean) { map!.show(on ? game.me.centre() : undefined); drawMap() }
    /** Redrawn once for each picture at most, however fast the mouse moves. */
    let due = false; const redraw = () => { if (due) return; due = true; requestAnimationFrame(() => { due = false; if (!$('whole').hidden) drawMap() }) }
    /** On the map: a click goes there, a drag moves it, the wheel or two fingers bring it closer. */
    {
        const box = $('whole').querySelector('canvas')!, tip = $('tip'), on = new Map<number, { x: number; y: number }>(); let moved = 0
        const point = (x: number, y: number) => {
            const p = map!.under(x, y), sea = p && place!.area && p.x < place!.area.west(p.z) - 40, ok = !!p && !sea && data!.boxes.some(([a, b, c, d]) => p.x * 10 > a && p.x * 10 < c && p.z * 10 > b && p.z * 10 < d); box.style.cursor = ok ? 'pointer' : 'default'
            tip.hidden = !ok; if (!ok) return; const n = called(x, y) || place!.street(new THREE.Vector3(p!.x, 0, p!.z)); tip.textContent = n ? `Go to ${n}` : 'Go here'; const left = x > innerWidth - tip.offsetWidth - 24; tip.style.transform = `translate(${left ? x - tip.offsetWidth - 14 : x + 16}px, ${Math.max(6, y - 36)}px)`
        }
        box.addEventListener('pointerdown', (e) => { if (e.button) return; if (!on.size) moved = 0; on.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { box.setPointerCapture(e.pointerId) } catch { /* already lifted */ } })
        box.addEventListener('pointermove', (e) => {
            const was = on.get(e.pointerId); if (!was) { if (e.pointerType !== 'touch') point(e.clientX, e.clientY); return }
            const dx = e.clientX - was.x, dy = e.clientY - was.y, other = [...on].find(([id]) => id !== e.pointerId)?.[1]; if (!other && moved + Math.hypot(dx, dy) < 6) return // not a drag yet
            moved += Math.hypot(dx, dy); tip.hidden = true
            if (other) { moved += 9; const far = (p: { x: number; y: number }) => Math.max(20, Math.hypot(p.x - other.x, p.y - other.y)); map!.zoom(far({ x: e.clientX, y: e.clientY }) / far(was), (e.clientX + other.x) / 2, (e.clientY + other.y) / 2); map!.pan(dx / 2, dy / 2) } else { box.style.cursor = 'grabbing'; map!.pan(dx, dy) }
            was.x = e.clientX; was.y = e.clientY; redraw()
        })
        box.addEventListener('pointerup', (e) => { if (!on.delete(e.pointerId)) return; if (moved < 6) goTo(e.clientX, e.clientY); else if (e.pointerType !== 'touch') point(e.clientX, e.clientY) }); box.addEventListener('pointercancel', (e) => { on.delete(e.pointerId); moved = 9 }); box.addEventListener('pointerleave', () => { tip.hidden = true })
        box.addEventListener('wheel', (e) => { e.preventDefault(); map!.zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120) * (e.ctrlKey ? 0.01 : 0.0025)), e.clientX, e.clientY); tip.hidden = true; redraw() }, { passive: false })
        addEventListener('resize', redraw)
    }
    /** The landmark whose dot is at this point of the map. */
    const called = (x: number, y: number) => { const a = map!.under(x - 14, y - 14), b = map!.under(x + 14, y + 14); return a && b ? place!.named!.find(({ at }) => at.x > a.x && at.x < b.x && at.z > a.z && at.z < b.z)?.name : undefined }
    /** To the place that was clicked on the map. */
    function goTo(x: number, y: number) {
        const p = map!.under(x, y); if (!p) return; const say = (text: string) => { $('mapSays').textContent = text }
        const no = bound(); if (no) return say(no + '.')
        if (!game.goTo(p)) return say('You can’t go there. Pick a street or a building.')
        const name = called(x, y); showMap(false); void grab(); yaw = facing(); pitch = 0.22; planned = named = -9; looked = now; const n = name || place!.street(game.me.centre()); tell(n ? `You are at ${n}` : 'Here you are')
    }
    /** The game stands still while the whole map is open. */
    function showMap(on: boolean) { if (on) ring(false); touch.letGo(); $('whole').hidden = !on; $('hud').hidden = on; playing = !on; if (on) sound.quiet(); else sound.start(); keys.clear(); $('tip').hidden = true; $('mapSays').textContent = ''; if (on) { if (document.pointerLockElement) document.exitPointerLock(); closer(false) } }
    function drawMap() { const p = game.me.centre(); map!.whole(p.x, p.z, facing(), way, [...(jobs?.blips() || []), ...game.aircraft.map((v) => ({ x: v.body.translation().x, z: v.body.translation().z, colour: '#7a3f8f', name: v.kind === 'jet' ? 'Airliner' : v.spec.name.replace(/^./, (c) => c.toUpperCase()) }))], [...place!.rail!.places(), ...place!.express!.places()]); $('closer').textContent = map!.closer ? 'Whole city' : 'Closer' }
    const facing = () => game.train ? game.train.tip().yaw : game.driving ? game.car.yaw() : game.me.yaw
    function pause() { if (phone.open) { phone.show(false); document.body.classList.remove('calling') } touch.letGo(); $('whole').hidden = true; playing = false; sound.quiet(); keys.clear(); Object.assign(input, idle()); if (document.pointerLockElement) document.exitPointerLock(); $('menu').hidden = false; $('hud').hidden = true; spot(); save(); home.show(saved(), mode, !!jobs?.now) }
    /** Caught by the police: the picture stands still in grey, with the stars and how long the player got away. */
    function wasted() {
        const { stars, time: t, fine } = game.arrest!; game.arrest = null; if (jobs) jobs.news = null // said on this screen
        if (phone.open) { phone.show(false); document.body.classList.remove('calling') } touch.letGo(); playing = false; keys.clear(); Object.assign(input, idle()); if (document.pointerLockElement) document.exitPointerLock()
        $('wastedStars').textContent = '★'.repeat(stars) + '☆'.repeat(4 - stars); $('wastedStars').setAttribute('aria-label', `${stars} of 4`); $('wastedTime').textContent = lasted(t); $('wastedFine').textContent = fine ? `Fine ₹${fine.toLocaleString('en-IN')}. Let out at Azad Maidan.` : 'Nothing in your pockets. Let out at Azad Maidan.'
        $('hud').hidden = true; $('wasted').hidden = false; document.body.classList.add('busted'); save()
        const b = $<HTMLButtonElement>('toMenu'); b.disabled = true; setTimeout(() => { b.disabled = false; b.focus(); if (!$('wasted').hidden) sound.quiet() }, 1200) // not by a key that is still down from driving
    }
    $('toMenu').onclick = () => { $('wasted').hidden = true; document.body.classList.remove('busted'); yaw = facing(); pitch = 0.22; planned = named = -9; looked = now; pause() }
    $('toMenu').addEventListener('keydown', (e) => { if (e.repeat) e.preventDefault() })
    /** The name of the street, in the corner of the home page. */
    function spot() { const n = place?.street(game.me.centre()); $('here').hidden = !n; if (n) $('here').querySelector('span')!.textContent = `${n}, Mumbai` }
    /** The way to play that was picked, or the one of last time. */
    function enter(to?: Mode, kind?: Order) {
        const change = !!to && to !== mode; if (!fresh && !change && !kind) return // on as before
        if (to) mode = to; if (kind) last = kind; game.setMode(mode); if (fresh || change) time.enter(mode); const at = mode === 'drive' ? game.startIn(last) : true; fresh = false
        yaw = facing(); planned = named = -9; looked = now; tell(at ? { roam: 'Free roam: the city is yours', missions: 'Missions: see what Shanti Kaki has for you', drive: 'W and S to drive, A and D to steer', relax: 'Relax: a quiet evening, no police, no jobs' }[mode] : 'No free kerb for it here: take it from another street')
        if (mode === 'drive' && at && touch.on) tell(`${touch.by} to steer, Gas and Brake on the right`)
    }
    async function start(to?: Mode, kind?: Order) {
        sound.start()
        if (touch.on) { // the whole screen, sideways, where the phone allows it
            try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await (screen.orientation as ScreenOrientation & { lock(o: string): Promise<void> }).lock('landscape') } catch { /* an iPhone does not */ }
            for (let i = 0; i < 10 && upright(); i++) await new Promise((r) => setTimeout(r, 50))
            if (upright()) { sound.quiet(); home.say('Turn your phone sideways, then press play.'); return }
        }
        enter(to, kind); live = true; save(); playing = true; home.first = false; $('menu').hidden = true; $('hud').hidden = false; (document.activeElement as HTMLElement | null)?.blur(); await grab()
    }

    // Camera: behind the player, never inside a wall
    const VIEWS = [{ name: 'behind', far: 1 }, { name: 'further back', far: 1.7 }, { name: 'from the bonnet', far: 0 }]; let view = 0, lights = false // lights: switched on by hand, also by day
    const aim = game.door.at.clone(), target = new THREE.Vector3(), back = new THREE.Vector3(); let far = 4.5, fov = 62, end = 0, seated = -1, rig: { k: number; aim: THREE.Vector3; yaw: number } | null = null // rig: where the eye was in the coach in the last picture; end: end: which cab of the train was used in the last picture
    function follow(dt: number) {
        const { me, car, driving, train, aboard } = game, cab = train?.tip(), night = game.sleeper
        if (train && aboard) { // the eye goes along with the coach, and stays inside it
            if (rig) { const c = train.coaches[rig.k], p = train.out(rig.k, rig.aim.x, rig.aim.z); aim.set(p.x, rig.aim.y, p.z); yaw += Math.atan2(Math.sin(c.yaw - rig.yaw), Math.cos(c.yaw - rig.yaw)) } else { yaw = me.yaw; pitch = 0.12; aim.copy(me.pos).y += 1.5 }
            if (aboard.seat !== seated) { seated = aboard.seat; if (seated >= 0) { const c = train.seat(seated); yaw = train.coaches[aboard.k].yaw + Math.atan2(Math.sin(c.turn) + Math.sign(c.x) * 0.7, Math.cos(c.turn)); pitch = 0.04 } } // a first look out of the window
        } else { rig = null; seated = -1 }
        if (night && now - looked > 1.1) { yaw = turnTo(yaw, night.bed.yaw + Math.PI, 3, dt); pitch = damp(pitch, 0.5, 3, dt) } // from the foot of the bed
        const sat = game.sat, dressing = game.list === 'wardrobe', fixing = game.chore?.kind === 'repair'; if (now - looked > 1.1 && (sat || dressing || fixing)) { yaw = turnTo(yaw, me.yaw + (dressing ? Math.PI : sat ? sat.pc >= 0 ? 0.55 : 0 : 0.8), 4, dt); pitch = damp(pitch, dressing ? 0.1 : sat ? 0.25 : 0.3, 4, dt) } // at the screen, into the face, over the shoulder
        const stove = game.cook && place?.home?.stove; if (stove && now - looked > 1.1) { yaw = turnTo(yaw, stove.yaw + 0.75, 4, dt); pitch = damp(pitch, 0.62, 4, dt) } // over the shoulder
        if (train && cab && !aboard) { if (end !== train.cab) { if (end) yaw = cab.yaw; end = train.cab } target.set(cab.x - Math.sin(cab.yaw) * 3, 5.2, cab.z - Math.cos(cab.yaw) * 3); if (now - looked > 1.1 && Math.abs(train.speed) > 1) { yaw = turnTo(yaw, cab.yaw, 2.6, dt); pitch = damp(pitch, 0.16, 2, dt) } } else end = 0
        if (train && aboard) target.copy(me.pos).y += aboard.seat >= 0 ? 1.2 : 1.55; else if (train) { /* above the cab */ } else if (driving) { target.copy(car.parts.root.position).y += car.spec.eye; if (now - looked > 1.1 && Math.abs(car.speed) > 1.5) { yaw = turnTo(yaw, car.yaw() + (car.speed < -1.5 && !game.flying && VIEWS[view].far ? Math.PI : 0), 2.6, dt); pitch = damp(pitch, 0.24, 2, dt) } }
        else if (night) target.copy(night.bed.middle).y += 0.4 + 0.9 * clamp((night.t - NIGHT.up) / (NIGHT.end - NIGHT.up), 0, 1)
        else if (stove) target.copy(stove.top).y += 0.12
        else if (me.state === 'down') target.copy(me.joint.hips.getWorldPosition(target)).y += 0.6
        else if (sat) target.copy(me.pos).y += sat.pc >= 0 ? 1.15 : 1.5
        else { target.copy(me.root.position).y += dressing ? 1.05 : 1.5 }
        const k = 1 - Math.exp(-(me.state === 'down' ? 9 : 24) * dt); aim.lerp(target, k); if (aim.distanceTo(target) > 8) aim.copy(target)
        back.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
        const bonnet = driving && !train && !game.flying && !VIEWS[view].far, want = aboard ? aboard.seat >= 0 ? 0.05 : 1.9 : train ? 22 : driving ? car.spec.far * (VIEWS[view].far || 1) : stove ? 1.55 : sat ? sat.pc >= 0 ? 1.15 : 1.7 : dressing ? 2.5 : place?.home?.under(me.pos) ? 2.7 : 4.3, wall = game.world.castShape(aim, { x: 0, y: 0, z: 0, w: 1 }, back, new RAPIER.Ball(0.25), 0, train ? 0.01 : want, true, undefined, GROUP.onlyWorld)
        const free = wall && !train ? Math.max(0.6, wall.time_of_impact) : want; far = free < far ? free : damp(far, free, 5, dt)
        camera.position.copy(aim).addScaledVector(back, far)
        if (train && aboard) { const e = train.into(aboard.k, camera.position), a = train.into(aboard.k, aim); e.z = clamp(e.z, aboard.k === train.cars[1] ? -11.3 : -99, aboard.k === train.cars[0] ? 11.3 : 99); const [lo, hi, top] = train.eyes(e.z), q = train.out(aboard.k, aboard.seat < 0 ? clamp(e.x, lo, hi) : e.x, e.z); camera.position.set(q.x, clamp(camera.position.y, q.y + 0.35, q.y - FLOOR + top), q.z); rig = { k: aboard.k, aim: new THREE.Vector3(a.x, aim.y, a.z), yaw: train.coaches[aboard.k].yaw } }
        me.root.visible = aboard ? aboard.seat < 0 && camera.position.distanceTo(aim) > 1.15 : !train && (far > 1 || driving) // not a screen full of head when standing at a wall
        const s = game.shake * game.shake * 0.35; game.shake = Math.max(0, game.shake - dt * 2.2)
        camera.position.x += Math.sin(now * 71) * s; camera.position.y = Math.max(0.25, camera.position.y + Math.sin(now * 93) * s); if (bonnet) { const h = car.spec.half, q = car.spec.cabin; camera.position.copy(car.point(0, h[1] + (q.half[2] > h[2] * 0.8 ? q.at[1] : 0.42), q.half[2] > h[2] * 0.8 ? h[2] + 0.1 : h[2] * 0.5)); camera.lookAt(car.point(Math.sin(yaw - car.yaw()) * 20, h[1] - (pitch - 0.24) * 16, Math.cos(yaw - car.yaw()) * 20 + h[2])) } else camera.lookAt(aim)
        ridden(dt); const quick = game.fun ? game.fun.speed() / 24 : aboard ? 0 : train ? Math.abs(train.speed) / 45 : driving ? Math.min(1.1, Math.abs(car.speed) / 20) : Math.max(0, Math.hypot(me.vel.x, me.vel.z) - 3.5) / 9
        fov = damp(fov, 62 + quick * 16, 5, dt); camera.fov = fov; camera.updateProjectionMatrix()
        const dark = darkness(time.hour); sky.set(time.hour, aim, camera.position); place?.night(dark, time.hour); vehicleLights(driving && lights ? Math.max(dark, 0.45) : dark); $('lights').classList.toggle('lit', lights || dark > 0.3)
        beams.intensity = train ? dark * 260 : driving ? Math.max(dark, lights ? 0.5 : 0) * 90 : 0; if (train && cab) { const s = Math.sin(cab.yaw), c = Math.cos(cab.yaw); beams.position.set(cab.x + s * 0.5, 3, cab.z + c * 0.5); beams.target.position.set(cab.x + s * 24, 0, cab.z + c * 24) } else if (driving) { beams.position.copy(car.point(0, 0.4, car.spec.half[2])); beams.target.position.copy(car.point(0, -0.6, car.spec.half[2] + 14)) }
    }

    let riding: Ride | null = null, heading = 0; const leaning = new THREE.Quaternion(), eyeAt = new THREE.Vector3()
    /** On a ride the eye leans and turns over with the seat. */
    function ridden(dt: number) {
        const r = game.fun, seat = game.view; if (!r || !seat) { if (riding) { riding = null; yaw = game.me.yaw; pitch = 0.22 } return }
        const now0 = game.me.yaw, fresh = r !== riding; let off = fresh ? 0 : Math.atan2(Math.sin(yaw - heading), Math.cos(yaw - heading)); if (fresh) { riding = r; pitch = 0.02; leaning.copy(seat.turn) } heading = now0
        if (now - looked > 1.5 && r.eye[0]) { off = damp(off, 0, 3, dt); pitch = damp(pitch, 0.06, 3, dt) } yaw = heading + off; leaning.slerp(seat.turn, 1 - Math.exp(-14 * dt))
        const back = r.eye[0] * VIEWS[view].far, high = back ? r.eye[1] + (back - r.eye[0]) * 0.35 : 0.98, p = pitch; eyeAt.set(-Math.sin(off) * Math.cos(p), Math.sin(p), -Math.cos(off) * Math.cos(p)); camera.position.copy(eyeAt).multiplyScalar(back).add(target.set(0, high, back ? 0 : 0.06)).applyQuaternion(leaning).add(seat.at)
        target.copy(eyeAt).applyQuaternion(leaning).negate().multiplyScalar(10).add(camera.position); camera.up.set(0, 1, 0).applyQuaternion(leaning); camera.lookAt(target); camera.up.set(0, 1, 0); game.me.root.visible = back > 1; aim.copy(seat.at)
    }

    /** The view of the home page: behind the player, who looks at the house. */
    function pose() {
        const at = game.door.at, a = game.door.yaw + 0.2, s = Math.sin(a), c = Math.cos(a), tall = innerHeight > innerWidth ? 7 : 4.6
        camera.position.set(at.x - s * tall, at.y + 2.3, at.z - c * tall); camera.fov = 50; camera.updateProjectionMatrix(); camera.lookAt(at.x + s * 8, at.y + 2.3 - (tall + 8) * 0.14, at.z + c * 8); game.me.root.visible = true
        const dark = darkness(time.hour); sky.set(time.hour, at, camera.position); place?.night(dark, time.hour); vehicleLights(dark)
    }

    const hint = $('hint'), speed = $('speed'), number = speed.querySelector('span')!; let begun = 0, named = 0, zoom = 0.95, note = '', noteEnds = 0, order = '' // order: the key that the hint asks for
    $('ticks').innerHTML = Array.from({ length: 11 }, (_, i) => `<path d="M50 5v${i % 5 ? 5 : 9}" transform="rotate(${i * 24 - 120} 50 50)"/>`).join('')
    const tell = (text: string) => { note = text; noteEnds = now + 1.8 }
    function hud() {
        const cook = game.cook || game.chore, sat = game.sat, offer = game.offer(), bed = !offer && !sat && game.canSleep(), stand = !offer && !game.list && !cook && game.canCook(), cart = !offer && !game.list && game.canBuy(), fix = !offer && !bed && !stand && !cart && !cook && !game.list && game.canRepair(), near = game.fun || game.driving || game.train || offer || sat || fix || bed || cook || game.list || stand || cart ? null : game.canRide(), train = game.train, berth = game.berth(), board = near || game.train ? null : game.canBoard(), fine = police?.price() || 0, air = game.flying, say = cook ? cook.press ? `E: ${cook.press}` : '' : game.list ? '' : now < noteEnds ? note : game.aboard ? berth ? `E: ${berth.say}` : '' : train ? Math.abs(train.speed) < 0.3 && train.door() ? 'E: get out on the platform' : now - begun < 12 ? 'W to go, S to brake, H for the horn. Standing still, S takes you to the cab at the other end. C: into the coach.' : '' : air?.broken ? (air.landed ? 'E: get out of the wreck' : 'Hold on') : air ? (air.turned ? 'The city ends here' : now - begun < 9 ? air.kind === 'heli' ? 'Space up, Shift down, W and S forwards and back, A and D to turn. Land to get out.' : (air.kind === 'jet' ? 'Hold W until 180 km/h, then Space to climb.' : 'Hold W for speed, then Space to climb.') + ' Shift down, S slower, A and D to turn. Land to get out.' : '') : fine ? (game.money >= fine ? `F: settle it with the officer for ₹${fine}` : '') : jobs?.failed && !jobs.now ? 'Enter: try the job again' : jobs?.canTalk() ? 'E: talk to Shanti Kaki' : sat ? 'E: stand up' : offer ? `E: ${offer.say}` : fix ? `E: repair the ${fix.spec.name}` : bed ? 'E: sleep until 6:30 am' : stand ? 'E: cook something' : cart ? 'E: buy food' : game.sailing ? (game.sailing.edge ? 'The bay ends here' : now - begun < 8 ? `W to ${game.sailing.kind === 'pedalo' ? 'pedal' : 'go'}, S to slow down and go back, A and D to steer. Get out at the jetty with E` : '') : game.driving ? (now - begun < 5 ? `W and S to drive, A and D to steer, Space to drift, H for the ${game.car.parts.flash ? 'siren' : 'horn'}, E to get out` : '')
            : game.fun ? game.fun.locked ? now - begun < 8 && !touch.on ? 'Hold on! C changes the view' : '' : 'E: get off' : near ? (near.up() < 0.6 ? `E: put the ${near.spec.name} back on its wheels` : `E: take the ${near.spec.name}`) : board ? game.drives(board) ? `E: drive the ${board.name}` : `E: get into the ${board.name}` : ''
        if (!game.driving && !train && !game.fun) begun = now
        if (game.notice) { tell(game.notice); noteEnds = now + Math.max(1.8, game.notice.length * 0.07); game.notice = '' }
        const thumb = touch.on, key = /^(E|F|Enter): /.exec(say); order = key ? { E: 'KeyE', F: 'KeyF', Enter: 'Enter' }[key[1]]! : ''
        let text = !thumb ? say : key ? say.slice(key[0].length).replace(/^./, (c) => c.toUpperCase()) : now >= noteEnds && now - begun < 9 && game.driving && !air?.turned && !air?.broken ? air ? air.kind === 'heli' ? 'Up and Down to climb and sink, the stick to fly. Land to get out.' : (air.kind === 'jet' ? 'Push the stick forwards until 180 km/h, then Up to climb.' : 'Push the stick forwards for speed, then Up to climb.') + ' Land to get out.' : game.sailing?.edge ? 'The bay ends here' : now - begun < 5 ? `${touch.by} to steer, Gas and Brake on the right${game.sailing ? '. Get out at the jetty' : ''}` : '' : say
        if (thumb && (train || / train |cab|station/.test(text))) text = text.replace('W to go, S to brake, H for the horn.', 'Gas to go, Brake to stop.').replace('press E', 'tap Get out').replace('tap Get out to get out', 'tap Get out').replace('press S', 'tap Brake').replace('S takes you', 'Brake takes you').replace('W to go', 'Gas to go').replace(' C: into the coach.', '').replace(', C to go back into the coach', '').trim()
        if (hint.textContent !== text) { hint.textContent = text; hint.hidden = !text } hint.classList.toggle('tap', thumb && !!order)
        if (thumb) touch.show(game.aboard ? 'foot' : train ? 'train' : air ? 'fly' : game.driving ? 'drive' : 'foot', game.aboard ? berth?.short || '' : game.driving || train ? 'Get out' : game.fun ? game.fun.locked ? '' : 'Get off' : board ? game.drives(board) ? 'Drive' : 'Get in' : near ? near.up() < 0.6 ? 'Set up' : 'Get in' : jobs?.canTalk() ? 'Talk' : sat && !cook ? 'Stand up' : offer ? offer.short : fix ? 'Repair' : bed ? 'Sleep' : cook ? cook.short : stand ? 'Cook' : cart ? 'Buy' : '')
        kitchen()
        if (map) {
            const p = game.me.centre(); zoom = damp(zoom, game.driving || train ? 0.62 : 0.95, 0.05, 1); map.draw(p.x, p.z, yaw, facing(), game.cars.map((v) => ({ x: v.body.translation().x, z: v.body.translation().z, colour: { taxi: '#f0b90b', auto: '#f2b705', car: '#ffffff', bus: '#c8321f', jeep: '#2a5cff', suv: '#8fa27a', sport: '#3f7bff', cop: '#ffffff', ambulance: '#ffffff', truck: '#2f7be0', bike: '#ff4a3d', heli: '#7a3f8f', plane: '#7a3f8f', coupe: '#c8141c', wedge: '#0d6a3a', stallion: '#e0100c', hyper: '#6fc3ee', scooter: '#58b9a6', cycle: '#ff8a1f', jet: '#7a3f8f', pedalo: '#ffc21a', motorboat: '#ff6a13' }[v.kind], here: !v.driver })), zoom, way, jobs?.blips(), police?.stars ? police.officers.map((w) => w.who.pos) : [], [...place!.rail!.places(), ...place!.express!.places()])
            if (now > named) { named = now + 0.5; const n = place!.street(p); if ($('where').textContent !== n) $('where').textContent = n; $('time').textContent = `${time.counts ? `Day ${time.day}` : MODES[mode].name} · ${clock(time.hour)}${game.fed > 0 ? ' · Well fed' : ''}`; const x = game.driving && !air ? place!.next(p, facing()) : null; put('next', x ? `Next: ${x.name} · ${Math.round(x.far / 10) * 10}\u00a0m` : '') }
        }
        if (jobs) work()
        put('height', air && !air.broken && air.height > 1 ? `${Math.round(air.height)}\u00a0m up` : '')
        if (thumb && game.driving && !air) { const k = Math.abs(game.car.speed) * 3.6; $('needle').setAttribute('transform', `rotate(${Math.min(1, k / (game.car.spec.racer ? 270 : 200)) * 240 - 120} 50 50)`); const g = k < 1 ? 'N' : game.car.speed < 0 ? 'R' : String(Math.min(6, 1 + Math.floor(k / 28))); if ($('gear').textContent !== g) $('gear').textContent = g }
        speed.hidden = !game.driving && !train; number.textContent = String(Math.round(Math.abs(train ? train.speed : game.car.speed) * 3.6))
    }

    /** The list of a cart or of the kitchen, and the dish on the stove. */
    function kitchen() {
        const { list } = game, cook = game.cook || game.chore, rows = list ? game.offers() : []; $('list').hidden = !list; $('dish').hidden = !cook
        if (list) { put('listTitle', { cart: 'Street cart', stove: 'What do you want to cook?', wardrobe: 'What do you want to wear?', tv: 'What is on TV?', desk: 'Work on the computer', shop: 'Marine Motors' }[list]); $('list').classList.toggle('many', rows.length > 3); document.querySelectorAll<HTMLButtonElement>('#list [data-pick]').forEach((b, i) => { const o = rows[i]; b.hidden = !o; if (!o) return; b.disabled = !o.ok; for (const [q, text] of [['b', o.name], ['small', o.about]]) { const e = b.querySelector(q)!; if (e.textContent !== text) e.textContent = text } }) }
        if (!cook) return; const s = cook.step, w = s?.wait
        put('dishTitle', cook.dish.name); put('dishText', s ? s.text + (s.times ? ` ${cook.taps} of ${s.times}` : '') : cook.phase === 'served' ? cook.perfect ? 'Perfect! It smells wonderful.' : 'Ready. It will still taste good.' : ''); put('dishSays', s ? cook.said : '')
        $('heat').hidden = !w; if (w) { const o = $('heat').style; o.setProperty('--a', w[0] / w[2] * 100 + '%'); o.setProperty('--b', w[1] / w[2] * 100 + '%'); o.setProperty('--t', Math.min(1, cook.t / w[2]) * 100 + '%') }
    }
    const put = (id: string, text: string) => { const o = $(id); if (o.textContent !== text) o.textContent = text; o.hidden = !text }
    let newsEnds = 0
    /** Money, stars, the job, and what somebody says. */
    function work() {
        const v = jobs!.view(), t = jobs!.target, p = game.me.centre(), s = police!.stars
        if (now > planned + 0.6) { planned = now; way = t && Math.hypot(t.x - p.x, t.z - p.z) > 25 ? place!.ways!.path(p.clone().setY(0), t.clone().setY(0)) : [] }
        let far = 0; for (let i = 1; i < way.length; i++) far += way[i].distanceTo(way[i - 1])
        put('money', '₹' + game.money.toLocaleString('en-IN')); put('stars', s ? '★'.repeat(s) + '☆'.repeat(4 - s) : ''); $('stars').classList.toggle('fading', !!s && !police!.seen)
        put('job', v.title); put('goal', v.goal && v.goal + (far > 40 ? ` · ${Math.round(far / 10) * 10}\u00a0m` : '')); put('left', v.left === null ? '' : `${Math.floor(v.left / 60)}:${String(Math.floor(v.left % 60)).padStart(2, '0')}`); $('left').classList.toggle('late', v.left !== null && v.left < 20)
        const line = v.line || (game.said && [game.said.who, game.said.words]); put('who', line?.[0] || ''); put('words', line?.[1] || ''); $('talk').hidden = !line
        $('held').hidden = police!.held < 0.05; $('held').style.setProperty('--k', String(Math.min(1, police!.held)))
        if (jobs!.news) { const n = jobs!.news; jobs!.news = null; newsEnds = now + 4; put('newsTitle', n.title); put('newsText', n.text); $('news').classList.toggle('bad', !n.good) } $('news').hidden = now > newsEnds
        pillar.visible = !!t; if (t) { const wide = jobs!.now ? 2.2 : 0.9; const close = jobs!.close; pillar.position.set(t.x, close ? Math.max(0.1, t.y) : 0.1, t.z); pillar.scale.set(close ? 0.5 : wide, close ? 2.5 : 9, close ? 0.5 : wide); pillar.material.opacity = clamp((Math.hypot(t.x - p.x, t.z - p.z) - 2) / 25, 0.1, 0.8); pillar.material.color.set(jobs!.now || t !== jobs!.kaki.pos ? 0x2fd47a : 0xf0793a) }
        if (jobs!.party) { jobs!.party = false; if (game.family) game.family.proud = true; if (time.counts) { time.to(20); named = -9 } fireworks.start(); tell('Dinner is ready: the whole family is at the table') }
        if (game.changed) { game.changed = false; save() }
    }

    const ear = new THREE.Vector3()
    function hear(dt: number) {
        const right = (p: { x: number; z: number }) => { const dx = p.x - ear.x, dz = p.z - ear.z; return clamp((-Math.cos(yaw) * dx + Math.sin(yaw) * dz) / (Math.hypot(dx, dz) + 3), -1, 1) }
        game.me.centre(ear); const far = (p: { x: number; z: number }) => Math.hypot(p.x - ear.x, p.z - ear.z)
        for (const n of game.noises) { const d = far(n.at); sound.play(n.what, n.loud / (1 + d * d / 90), right(n.at), n.high) } game.noises.length = 0
        const cars = game.cars.filter((v) => v.driver || game.driving && v === game.car).map((v) => { const p = v.body.translation(), own = game.driving && v === game.car; return { kind: v.kind, speed: v.speed, gas: v.gas, far: own ? 0 : far(p), side: right(p), own } }).sort((a, b) => a.far - b.far).slice(0, 5)
        sound.frame(dt, cars, place ? place.shoreFar(ear) : 999, darkness(time.hour), Math.min(999, ...game.cars.filter((v) => v.siren).map((v) => far(v.body.translation()))), game.train ? { far: 4, speed: Math.abs(game.train.speed), side: 0 } : game.fun ? { far: 3, speed: game.fun.speed(), side: 0 } : place?.rail?.near ? { far: place.rail.near.far, speed: place.rail.near.speed, side: right(place.rail.near) } : undefined)
    }

    const held = (...c: string[]) => c.some((k) => keys.has(k)) ? 1 : 0
    let before = performance.now(), acc = 0, eaten = time.real.day * 24 + time.real.hour
    renderer.setAnimationLoop((t) => {
        const dt = clamp((t - before) / 1000, 0, 0.06), took = t - before; before = t; now += dt; if (!$('wasted').hidden) return // the last picture stays. Slower than that, and the game slows down instead of falling behind
        if (playing) {
            input.x = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'); input.z = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown')
            if (touch.on) { input.x = clamp(input.x + touch.x, -1, 1); if (!game.driving || game.flying || game.aboard) input.z = clamp(input.z + touch.z, -1, 1) }
            input.run = touch.on ? touch.far > 0.94 : running !== !!held('ShiftLeft', 'ShiftRight'); input.drift = !!held('Space'); input.lift = held('Space') - held('ShiftLeft', 'ShiftRight'); input.yaw = yaw
            if (game.freeze > 0) game.freeze -= dt; else acc += dt
            while (acc >= STEP && !game.arrest) { game.step(input); acc -= STEP; input.jump = input.punch = input.use = input.flop = input.horn = false }
            if (game.arrest) { acc = 0; hear(dt); return wasted() }
            time.pass(dt * 24 / DAY + game.skip); if (game.skip) { game.skip = 0; named = -9 } game.clock = time.hour; game.day = time.day
            { const hours = time.real.day * 24 + time.real.hour; game.fed = Math.max(0, game.fed - Math.max(0, hours - eaten)); eaten = hours } // a meal wears off with the day, however it passes
            if (game.sleeper && phone.open) ring(false)
            if (game.morning) { game.morning = false; time.to(ALARM); named = -9; $('nightDay').textContent = time.counts ? `Day ${time.day}` : 'Good morning'; $('nightTime').textContent = clock(time.hour); save() }
            if (now > savedAt + 15) save()
            game.draw(acc / STEP, dt); follow(dt); place?.home?.live(game.driving ? game.me.root.position : game.me.pos, game.me.mesh, dt); for (const b of game.bursts) effects.burst(b); game.bursts.length = 0; effects.amount = { light: 0.45, medium: 0.75, high: 1 }[quality.level]; effects.frame(dt, game.cars, aim, renderer.domElement.height / 2 / Math.tan(camera.fov * Math.PI / 360), darkness(time.hour)); fireworks.frame(dt, aim, yaw, renderer.domElement.height / 2 / Math.tan(camera.fov * Math.PI / 360), effects.amount, (at) => game.noise('boom', at, 40)); hud(); hear(dt); if (phone.open) { phone.tick(); if (phone.app === 'camera' && (quality.level !== 'light' || ++turn % 2)) snap(phone.finder, phone.finder.clientWidth, phone.finder.clientHeight) }
        } else if (home.first && !$('menu').hidden) { // people and traffic are about, but nobody plays yet
            acc += dt; const still = { ...idle(), yaw: game.place.look }; while (acc >= STEP) { game.step(still); acc -= STEP } game.noises.length = game.bursts.length = 0; game.draw(acc / STEP, dt); pose()
        } else { yaw += dt * 0.05; follow(dt) }
        { const veil = playing ? game.veil : 0, box = $('night'), text = playing && (game.sleeper?.t || 0) >= NIGHT.dawn; box.hidden = !veil; box.style.opacity = String(veil); $('nightDay').hidden = $('nightTime').hidden = !text; document.body.classList.toggle('asleep', playing && !!game.sleeper) }
        if (!$('menu').hidden) home.frame(took)
        if (playing || home.first) quality.frame(Math.min(200, took)); place?.sight(aim, quality.far)
        renderer.render(scene, camera)
    })
    game.draw(1, 1)
    if (import.meta.env.DEV) Object.assign(window, { touch, game, phone, fireworks, time, renderer, quality, turn: (y: number, p = 0.22) => { yaw = y; pitch = p; looked = now }, at: (h: number) => { time.hour = h } })
    play.disabled = false; label.textContent = 'Play game'; spot(); home.show(saved(), mode); setTimeout(() => home.photos(), 300)
}
main().catch((e) => { console.error(e); label.textContent = 'Could not start'; $('msg').textContent = 'This browser could not start the game. Try an up-to-date Chrome or Safari.' })
