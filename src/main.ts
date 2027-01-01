import * as THREE from 'three'
import { RAPIER, GROUP, STEP, clamp, damp, turnTo } from './physics.ts'
import { Game, idle } from './game.ts'
import { MISSIONS } from './jobs.ts'
import { buildBlock } from './block.ts'
import { buildCity, type CityData } from './city.ts'
import { makeMap } from './map.ts'
import { Sky, clock, darkness } from './sky.ts'
import { Quality, type Level } from './quality.ts'
import { Effects } from './effects.ts'
import { Sound } from './sound.ts'
import { vehicleLights } from './vehicle.ts'
import { Touch } from './touch.ts'
import { Phone } from './phone.ts'
import { CHEATS } from './cheats.ts'
import { Home } from './home.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const play = $<HTMLButtonElement>('play'), label = play.querySelector('b')!

const MORNING = 11 // when the game begins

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

    const effects = new Effects(scene)
    const quality = new Quality(renderer, scene, sky, game, beams), store = { get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private window: not kept */ } } }
    const gfx = [...document.querySelectorAll<HTMLButtonElement>('#gfx button')], choose = (q: string) => { store.set('graphics', q); quality.choose(q as Level | 'auto'); for (const b of gfx) b.setAttribute('aria-pressed', String(b.dataset.q === q)) }
    for (const b of gfx) b.onclick = () => choose(b.dataset.q!)
    const kept = store.get('graphics'); choose(gfx.some((b) => b.dataset.q === kept) ? kept! : 'auto')

    // What was earned and done is kept in this browser
    const { jobs, police } = game
    try { const s = JSON.parse(store.get('progress') || '{}'); if (jobs && Number.isFinite(s.money) && Number.isFinite(s.done)) { game.money = Math.max(0, Math.round(s.money)); jobs.done = clamp(Math.round(s.done), 0, MISSIONS.length) } } catch { /* unreadable: start afresh */ }
    const saved = () => !jobs || !game.money && !jobs.done ? '' : '₹' + game.money.toLocaleString('en-IN')
    const home = new Home({
        play: () => void start(), leave: () => location.reload(),
        fresh() { game.money = 0; if (jobs) { jobs.done = 0; jobs.fail(''); jobs.news = null; jobs.failed = false } game.perks.clear(); game.toStand(); yaw = game.place.look; hour = MORNING; store.set('progress', '{}') },
        bring(kind) { const g = game.deliver(kind); game.draw(1, 0.001); return g ? null : game.driving && game.car.kind === kind ? 'You are already in it.' : 'No free kerb for it here. Try another one, or play and call it from another street.' },
    })
    /** Shows where to go. */
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0x2fd47a, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false, alphaMap: fade() })); pillar.visible = false; scene.add(pillar)
    function fade() { const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d')!, l = g.createLinearGradient(0, 0, 0, 64); l.addColorStop(0, '#000'); l.addColorStop(1, '#bbb'); g.fillStyle = l; g.fillRect(0, 0, 4, 64); return new THREE.CanvasTexture(c) }
    let way: THREE.Vector3[] = [], planned = -9

    const size = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() }
    addEventListener('resize', () => { size(); if (playing && upright()) pause() }); size()

    // Keys and mouse
    const keys = new Set<string>(), input = idle(); let playing = false, yaw = game.place.look, pitch = 0.22, looked = -9, now = 0, hour = MORNING, running = store.get('run') === 'on'
    const taps: Record<string, 'jump' | 'use' | 'flop' | 'horn'> = { Space: 'jump', KeyE: 'use', KeyR: 'flop', KeyH: 'horn' }
    addEventListener('keydown', (e) => {
        if (e.code === 'KeyM' && map && !e.repeat && (playing || !$('whole').hidden)) return showMap(!!$('whole').hidden)
        if (e.code === 'Escape' && home.asking) return home.close()
        if (e.code === 'Escape' && phone.open) return ring(false)
        if (e.code === 'Escape' && (playing || !$('whole').hidden)) return pause()
        if (!playing || e.metaKey || e.ctrlKey) return
        if (['Space', 'Backspace', 'Tab', 'Enter'].includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault()
        if (e.repeat) return
        thumbs(false); if (e.code === 'KeyP') return ring(!phone.open); if (phone.open && phone.key(e.code)) return
        press(e.code)
    })
    /** A key goes down, or the button on the screen that stands for it. */
    function press(code: string) {
        const e = { code }; if (code === 'Pause') return pause(); if (code === 'Phone') return ring(!phone.open); if (code === 'KeyM') return showMap(true); if (code === 'Punch') { input.punch = true; return }
        keys.add(e.code); if (taps[e.code]) input[taps[e.code]] = true
        if (e.code === 'Backspace') { if (police?.stars) tell('Not while the police are after you'); else { jobs?.fail('You left it.'); if (jobs) jobs.failed = false; game.toStand() } }
        if (e.code === 'KeyF') game.pay()
        if (e.code === 'KeyQ') { always(!running); tell(running ? 'Run mode on: hold Shift to walk' : 'Run mode off: hold Shift to run') }
        if (e.code === 'Enter') jobs?.retry()
        if (e.code === 'KeyT') hour = (hour + 3) % 24
        if (e.code === 'KeyN') tell(loud() ? 'Sound on' : 'Sound off')
    }
    const mark = (id: string, on: boolean) => { $(id).setAttribute('aria-pressed', String(on)); $(id).textContent = on ? 'On' : 'Off' }
    const always = (on: boolean) => { running = on; store.set('run', on ? 'on' : 'off'); mark('runSet', on) }, loud = () => { const on = sound.toggle(); store.set('sound', on ? 'on' : 'off'); mark('soundSet', on); return on }
    if (store.get('sound') === 'off') sound.toggle(); mark('soundSet', sound.on); mark('runSet', running); $('soundSet').onclick = loud; $('runSet').onclick = () => always(!running)
    addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { if (playing) pause() })
    const canvas = renderer.domElement, look = (x: number, y: number) => { yaw -= x * 0.0024; pitch = clamp(pitch + y * 0.002, -0.35, 1.2); looked = now }
    addEventListener('mousemove', (e) => { if (playing && (document.pointerLockElement === canvas || e.buttons & 2)) look(clamp(e.movementX, -200, 200), clamp(e.movementY, -200, 200)) })
    /** Thumbs or keys: whatever was used last. */
    const touch = new Touch($('touch'), { press, release: (code) => keys.delete(code), look })
    function thumbs(on: boolean) { if (touch.on === on && document.body.classList.contains('touch') === on) return; touch.on = on; touch.letGo(); document.body.classList.toggle('touch', on) }
    const upright = () => touch.on && innerHeight > innerWidth
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') thumbs(true) }, true); thumbs(matchMedia('(pointer: coarse)').matches)
    $('hint').onclick = () => { if (order) press(order) }; $('whole').onclick = () => { if (touch.on) showMap(false) }

    /** The phone in the player's hand; the city goes on meanwhile. */
    const phone = new Phone($('phone'), (word) => { const r = CHEATS.find((c) => c.word === word)!.run(game); if (typeof r === 'string') return r; hour = r.hour; return r.say }, (word) => game.perks.has(word), () => ring(false))
    function ring(open: boolean) { if (phone.open === open) return; phone.show(open); document.body.classList.toggle('calling', open); if (touch.on) touch.letGo(); else if (open) { if (document.pointerLockElement) document.exitPointerLock() } else grab() }
    /** Takes the mouse. The browser refuses this for a second after Esc; the right button turns the camera then. */
    const grab = async () => { if (!touch.on) try { await canvas.requestPointerLock() } catch { /* plays on without */ } }
    addEventListener('contextmenu', (e) => { if (playing) e.preventDefault() })
    addEventListener('mousedown', (e) => { if (playing && e.button === 0 && !touch.on && e.target === canvas) input.punch = true })
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && !phone.open && (playing || !$('whole').hidden)) pause() })

    /** The game stands still while the whole map is open. */
    function showMap(on: boolean) { if (on) ring(false); touch.letGo(); $('whole').hidden = !on; $('hud').hidden = on; playing = !on; if (on) sound.quiet(); else sound.start(); keys.clear(); if (on) { const p = game.me.centre(); map!.whole(p.x, p.z, facing(), way, [...(jobs?.blips() || []), ...game.aircraft.map((v) => ({ x: v.body.translation().x, z: v.body.translation().z, colour: '#7a3f8f', name: v.kind === 'heli' ? 'Helicopter' : 'Plane' }))], place!.rail!.places()) } }
    const facing = () => game.driving ? game.car.yaw() : game.me.yaw
    function pause() { if (phone.open) { phone.show(false); document.body.classList.remove('calling') } touch.letGo(); $('whole').hidden = true; playing = false; sound.quiet(); keys.clear(); Object.assign(input, idle()); if (document.pointerLockElement) document.exitPointerLock(); $('menu').hidden = false; $('hud').hidden = true; spot(); home.show(saved()) }
    /** The name of the street, in the corner of the home page. */
    function spot() { const n = place?.street(game.me.centre()); $('here').hidden = !n; if (n) $('here').querySelector('span')!.textContent = `${n}, Mumbai` }
    async function start() {
        sound.start()
        if (touch.on) { // the whole screen, sideways, where the phone allows it
            try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await (screen.orientation as ScreenOrientation & { lock(o: string): Promise<void> }).lock('landscape') } catch { /* an iPhone does not */ }
            for (let i = 0; i < 10 && upright(); i++) await new Promise((r) => setTimeout(r, 50))
            if (upright()) { sound.quiet(); home.say('Turn your phone sideways, then press play.'); return }
        }
        playing = true; home.first = false; $('menu').hidden = true; $('hud').hidden = false; (document.activeElement as HTMLElement | null)?.blur(); await grab()
    }

    // Camera: behind the player, never inside a wall
    const aim = game.place.start.clone(), target = new THREE.Vector3(), back = new THREE.Vector3(); let far = 4.5, fov = 62
    function follow(dt: number) {
        const { me, car, driving } = game
        if (driving) { target.copy(car.parts.root.position).y += car.spec.eye; if (now - looked > 1.1 && Math.abs(car.speed) > 1.5) { yaw = turnTo(yaw, car.yaw() + (car.speed < -1.5 && !game.flying ? Math.PI : 0), 2.6, dt); pitch = damp(pitch, 0.24, 2, dt) } }
        else if (me.state === 'down') target.copy(me.joint.hips.getWorldPosition(target)).y += 0.6
        else { target.copy(me.root.position).y += 1.5 }
        const k = 1 - Math.exp(-(me.state === 'down' ? 9 : 24) * dt); aim.lerp(target, k); if (aim.distanceTo(target) > 8) aim.copy(target)
        back.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
        const want = driving ? car.spec.far : 4.3, wall = game.world.castShape(aim, { x: 0, y: 0, z: 0, w: 1 }, back, new RAPIER.Ball(0.25), 0, want, true, undefined, GROUP.onlyWorld)
        const free = wall ? Math.max(0.6, wall.time_of_impact) : want; far = free < far ? free : damp(far, free, 5, dt)
        camera.position.copy(aim).addScaledVector(back, far)
        me.root.visible = far > 1 || driving // not a screen full of head when standing at a wall
        const s = game.shake * game.shake * 0.35; game.shake = Math.max(0, game.shake - dt * 2.2)
        camera.position.x += Math.sin(now * 71) * s; camera.position.y = Math.max(0.25, camera.position.y + Math.sin(now * 93) * s); camera.lookAt(aim)
        const quick = driving ? Math.min(1.1, Math.abs(car.speed) / 20) : Math.max(0, Math.hypot(me.vel.x, me.vel.z) - 3.5) / 9
        fov = damp(fov, 62 + quick * 16, 5, dt); camera.fov = fov; camera.updateProjectionMatrix()
        const dark = darkness(hour); sky.set(hour, aim, camera.position); place?.night(dark, hour); vehicleLights(dark)
        beams.intensity = driving ? dark * 90 : 0; if (driving) { beams.position.copy(car.point(0, 0.4, car.spec.half[2])); beams.target.position.copy(car.point(0, -0.6, car.spec.half[2] + 14)) }
    }

    /** The view of the home page: behind the player, along the sea. */
    function pose() {
        const at = game.place.start, a = game.place.look + 0.2, s = Math.sin(a), c = Math.cos(a), tall = innerHeight > innerWidth ? 7 : 4.6
        camera.position.set(at.x - s * tall, at.y + 2.3, at.z - c * tall); camera.fov = 50; camera.updateProjectionMatrix(); camera.lookAt(at.x + s * 8, at.y + 2.3 - (tall + 8) * 0.14, at.z + c * 8); game.me.root.visible = true
        const dark = darkness(hour); sky.set(hour, at, camera.position); place?.night(dark, hour); vehicleLights(dark)
    }

    const hint = $('hint'), speed = $('speed'), number = speed.querySelector('span')!; let begun = 0, named = 0, zoom = 0.95, note = '', noteEnds = 0, order = '' // order: the key that the hint asks for
    const tell = (text: string) => { note = text; noteEnds = now + 1.8 }
    function hud() {
        const near = game.driving ? null : game.canRide(), fine = police?.price() || 0, air = game.flying, say = now < noteEnds ? note : air ? (air.turned ? 'The city ends here' : now - begun < 9 ? air.kind === 'heli' ? 'Space up, Shift down, W and S forwards and back, A and D to turn. Land to get out.' : 'Hold W for speed, then Space to climb. Shift down, S slower, A and D to turn. Land to get out.' : '') : fine ? (game.money >= fine ? `F: settle it with the officer for ₹${fine}` : '') : jobs?.failed && !jobs.now ? 'Enter: try the job again' : jobs?.canTalk() ? 'E: talk to Shanti Kaki' : game.driving ? (now - begun < 5 ? `W and S to drive, A and D to steer, Space to drift, H for the ${game.car.parts.flash ? 'siren' : 'horn'}, E to get out` : '')
            : near ? (near.up() < 0.6 ? `E: put the ${near.spec.name} back on its wheels` : `E: take the ${near.spec.name}`) : ''
        if (!game.driving) begun = now
        if (game.notice) { tell(game.notice); game.notice = '' }
        const thumb = touch.on, key = /^(E|F|Enter): /.exec(say); order = key ? { E: 'KeyE', F: 'KeyF', Enter: 'Enter' }[key[1]]! : ''
        const text = !thumb ? say : key ? say.slice(key[0].length).replace(/^./, (c) => c.toUpperCase()) : now >= noteEnds && now - begun < 9 && game.driving && !air?.turned ? air ? air.kind === 'heli' ? 'Up and Down to climb and sink, the stick to fly. Land to get out.' : 'Push the stick forwards for speed, then Up to climb. Land to get out.' : now - begun < 5 ? 'Stick to steer, Gas and Brake on the right' : '' : say
        if (hint.textContent !== text) { hint.textContent = text; hint.hidden = !text } hint.classList.toggle('tap', thumb && !!order)
        if (thumb) touch.show(air ? 'fly' : game.driving ? 'drive' : 'foot', game.driving ? 'Get out' : near ? near.up() < 0.6 ? 'Set up' : 'Get in' : jobs?.canTalk() ? 'Talk' : '')
        if (map) {
            const p = game.me.centre(); zoom = damp(zoom, game.driving ? 0.62 : 0.95, 0.05, 1); map.draw(p.x, p.z, yaw, facing(), game.cars.map((v) => ({ x: v.body.translation().x, z: v.body.translation().z, colour: { taxi: '#f0b90b', auto: '#f2b705', car: '#ffffff', bus: '#c8321f', jeep: '#2a5cff', suv: '#8fa27a', sport: '#3f7bff', cop: '#ffffff', ambulance: '#ffffff', truck: '#2f7be0', bike: '#ff4a3d', heli: '#7a3f8f', plane: '#7a3f8f' }[v.kind], here: !v.driver })), zoom, way, jobs?.blips(), police?.stars ? police.officers.map((w) => w.who.pos) : [], place!.rail!.places())
            if (now > named) { named = now + 0.5; const n = place!.street(p); if ($('where').textContent !== n) $('where').textContent = n; $('time').textContent = clock(hour) }
        }
        if (jobs) work()
        put('height', air && air.height > 1 ? `${Math.round(air.height)}\u00a0m up` : '')
        speed.hidden = !game.driving; number.textContent = String(Math.round(Math.abs(game.car.speed) * 3.6))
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
        put('who', v.line?.[0] || ''); put('words', v.line?.[1] || ''); $('talk').hidden = !v.line
        $('held').hidden = police!.held < 0.05; $('held').style.setProperty('--k', String(Math.min(1, police!.held)))
        if (jobs!.news) { const n = jobs!.news; jobs!.news = null; newsEnds = now + 4; put('newsTitle', n.title); put('newsText', n.text); $('news').classList.toggle('bad', !n.good) } $('news').hidden = now > newsEnds
        pillar.visible = !!t; if (t) { const wide = jobs!.now ? 2.2 : 0.9; pillar.position.set(t.x, 0.1, t.z); pillar.scale.set(wide, 9, wide); pillar.material.opacity = clamp((Math.hypot(t.x - p.x, t.z - p.z) - 2) / 25, 0.1, 0.8); pillar.material.color.set(jobs!.now || t !== jobs!.kaki.pos ? 0x2fd47a : 0xf0793a) }
        if (game.changed) { game.changed = false; store.set('progress', JSON.stringify({ money: game.money, done: jobs!.done })) }
    }

    const ear = new THREE.Vector3()
    function hear(dt: number) {
        const right = (p: { x: number; z: number }) => { const dx = p.x - ear.x, dz = p.z - ear.z; return clamp((-Math.cos(yaw) * dx + Math.sin(yaw) * dz) / (Math.hypot(dx, dz) + 3), -1, 1) }
        game.me.centre(ear); const far = (p: { x: number; z: number }) => Math.hypot(p.x - ear.x, p.z - ear.z)
        for (const n of game.noises) { const d = far(n.at); sound.play(n.what, n.loud / (1 + d * d / 90), right(n.at), n.high) } game.noises.length = 0
        const cars = game.cars.filter((v) => v.driver || game.driving && v === game.car).map((v) => { const p = v.body.translation(), own = game.driving && v === game.car; return { kind: v.kind, speed: v.speed, gas: v.gas, far: own ? 0 : far(p), side: right(p), own } }).sort((a, b) => a.far - b.far).slice(0, 5)
        sound.frame(dt, cars, place ? place.shoreFar(ear) : 999, darkness(hour), Math.min(999, ...game.cars.filter((v) => v.siren).map((v) => far(v.body.translation()))), place?.rail?.near ? { far: place.rail.near.far, speed: place.rail.near.speed, side: right(place.rail.near) } : undefined)
    }

    const held = (...c: string[]) => c.some((k) => keys.has(k)) ? 1 : 0
    let before = performance.now(), acc = 0
    renderer.setAnimationLoop((t) => {
        const dt = clamp((t - before) / 1000, 0, 0.06), took = t - before; before = t; now += dt // slower than that, and the game slows down instead of falling behind
        if (playing) {
            input.x = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'); input.z = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown')
            if (touch.on) { input.x = clamp(input.x + touch.x, -1, 1); if (!game.driving || game.flying) input.z = clamp(input.z + touch.z, -1, 1) }
            input.run = touch.on ? touch.far > 0.94 : running !== !!held('ShiftLeft', 'ShiftRight'); input.drift = !!held('Space'); input.lift = held('Space') - held('ShiftLeft', 'ShiftRight'); input.yaw = yaw
            if (game.freeze > 0) game.freeze -= dt; else acc += dt
            while (acc >= STEP) { game.step(input); acc -= STEP; input.jump = input.punch = input.use = input.flop = input.horn = false }
            hour = (hour + dt / 40) % 24 // a day takes sixteen minutes
            game.draw(acc / STEP, dt); follow(dt); for (const b of game.bursts) effects.burst(b); game.bursts.length = 0; effects.amount = { light: 0.45, medium: 0.75, high: 1 }[quality.level]; effects.frame(dt, game.cars, aim, renderer.domElement.height / 2 / Math.tan(camera.fov * Math.PI / 360), darkness(hour)); hud(); hear(dt)
        } else if (home.first && !$('menu').hidden) { // people and traffic are about, but nobody plays yet
            acc += dt; const still = { ...idle(), yaw: game.place.look }; while (acc >= STEP) { game.step(still); acc -= STEP } game.noises.length = game.bursts.length = 0; game.draw(acc / STEP, dt); pose()
        } else { yaw += dt * 0.05; follow(dt) }
        if (!$('menu').hidden) home.frame(took)
        if (playing || home.first) quality.frame(Math.min(200, took)); place?.sight(aim, quality.far)
        renderer.render(scene, camera)
    })
    game.draw(1, 1)
    if (import.meta.env.DEV) Object.assign(window, { touch, game, renderer, quality, turn: (y: number, p = 0.22) => { yaw = y; pitch = p; looked = now }, at: (h: number) => { hour = h } })
    play.disabled = false; label.textContent = 'Play game'; spot(); home.show(saved()); setTimeout(() => home.photos(), 300)
}
main().catch((e) => { console.error(e); label.textContent = 'Could not start'; $('msg').textContent = 'This browser could not start the game. Try an up-to-date Chrome or Safari.' })
