import * as THREE from 'three'
import { clamp } from './physics.ts'
import { Cooking, type Step } from './kitchen.ts'
import type { Screen } from './rooms.ts'
import type { Noise } from './sound.ts'

/** Something done with the hands, step by step as in the kitchen: work at the computer, or on a car. */
export class Chore extends Cooking {
    sound: Noise; kind: 'desk' | 'repair'
    constructor(kind: Chore['kind'], name: string, steps: Step[]) { super({ name, needs: 'veg', hours: 0, eat: '', short: '', steps, lit: 99, poured: 99 }, 'done', 'Too late. It took a little longer.'); this.kind = kind; this.sound = kind === 'desk' ? 'type' : 'ratchet' }
    override act(): Noise | null { const s = this.step, n = super.act(); return n === null || n === 'bell' ? n : s?.sound || this.sound }
}

/** Work on the computer at home: hours: how long it takes in the city. */
export const DESK: { name: string; pay: number; hours: number; steps: Step[] }[] = [
    { name: 'Type a school letter', pay: 40, hours: 1, steps: [{ text: 'The letter is for the whole school.', press: 'type', short: 'Type', times: 8 }, { text: 'Check the spelling, then send it.', press: 'send it', short: 'Send', wait: [1.6, 3, 4.2] }] },
    { name: 'Taxi accounts', pay: 80, hours: 2, steps: [{ text: 'Shanti Kaki’s fares of this week.', press: 'type the numbers', short: 'Type', times: 10 }, { text: 'The computer adds them up.', press: 'save the sheet', short: 'Save', wait: [2, 3.3, 4.5] }, { text: 'Now the fuel bills.', press: 'type', short: 'Type', times: 6 }, { text: 'Everything adds up.', press: 'send it', short: 'Send' }] },
    { name: 'Design a film poster', pay: 130, hours: 3, steps: [{ text: 'A train, a hero, a sunset.', press: 'draw', short: 'Draw', times: 12 }, { text: 'The colours flow in. Stop when they look right.', press: 'stop', short: 'Stop', wait: [2.4, 3.3, 4.3] }, { text: 'The title, in large letters.', press: 'type', short: 'Type', times: 8 }, { text: 'It is being sent.', press: 'finish', short: 'Finish', wait: [1.8, 2.9, 4] }] },
]
/** For the family's story: no pay. */
export const SEARCH: { name: string; steps: Step[] } = { name: 'Who is Mr Mogra?', steps: [{ text: 'Type his name.', press: 'type', short: 'Type', times: 7 }, { text: 'Hundreds of pages. Stop at the one about his towers.', press: 'stop', short: 'Stop', wait: [1.8, 3, 4] }, { text: 'Two towers without a permit!', press: 'send it to Anu', short: 'Send' }] }
export const SHIFTS = 3 // as many of these a day

/** What a dent needs: more hammering the worse it is. */
export const repair = (name: string, harm: number) => new Chore('repair', `Repair the ${name}`, [
    { text: 'Look at the damage first.', press: 'open it up', short: 'Open', sound: 'door' }, { text: 'Hammer out the dents.', press: 'hammer', short: 'Hammer', times: Math.round(5 + clamp(harm, 0, 1) * 7), sound: 'hammer' },
    { text: 'Tighten the bolts.', press: 'turn the spanner', short: 'Tighten', times: 5 }, { text: 'Fill in the oil. Stop at the mark.', press: 'stop', short: 'Stop', wait: [2.2, 3.2, 4.1], sound: 'clink' }, { text: 'Now see if it starts.', press: 'start the engine', short: 'Start', sound: 'engine' },
])

export const CHANNELS = ['News', 'Cricket', 'Cartoons', 'Music'] as const // 0 is off, then these
const W = 256, H = 144

/** The television sets and computers of the house: pictures that move, for those who are near. */
export class Screens {
    private all: { s: Screen; at: THREE.Vector3; yaw: number; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; pc: boolean }[] = []
    /** What is on, one for each television. */
    on: number[] = []; private time = 0; private due = 0; private sheets: { c: CanvasRenderingContext2D; map: THREE.CanvasTexture }[] = []; /** the computer in use, and how far the work is, 0 to 1 */ desk: { at: number; k: number; name: string } | null = null
    constructor(scene: THREE.Object3D, screens: Screen[], at: (x: number, y: number, z: number) => THREE.Vector3, yaw: number) {
        for (const s of screens) {
            const turn = yaw + s.turn, [x, y, z] = s.off, p = at(s.x, s.y, s.z); p.add(new THREE.Vector3(x * Math.cos(turn) + z * Math.sin(turn), y, z * Math.cos(turn) - x * Math.sin(turn)))
            const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s.wide, s.tall), new THREE.MeshBasicMaterial({ color: 0x0c1016, toneMapped: false })); mesh.position.copy(p); mesh.rotation.set(s.tilt || 0, turn, 0, 'YXZ'); scene.add(mesh); this.all.push({ s, at: p, yaw: turn, mesh, pc: !!s.pc })
        }
        this.on = this.sets.map(() => 0)
    }
    get sets() { return this.all.filter((o) => !o.pc) }
    /** The television somebody stands at, or looks at from a seat. */
    near(p: THREE.Vector3, most = 1.7) { let best = -1, least = most; this.sets.forEach((o, i) => { const d = Math.hypot(o.at.x - p.x, o.at.z - p.z), front = (p.x - o.at.x) * Math.sin(o.yaw) + (p.z - o.at.z) * Math.cos(o.yaw); if (front > 0 && d < least && o.at.y - p.y > 0 && o.at.y - p.y < 2.2) { least = d; best = i } }); return best }
    /** The computer at this seat. */
    computer(p: THREE.Vector3) { const pcs = this.all.filter((o) => o.pc); return pcs.findIndex((o) => Math.hypot(o.at.x - p.x, o.at.z - p.z) < 1.9 && Math.abs(o.at.y - p.y - 0.9) < 0.9) }
    at(i: number) { return this.sets[i]?.at }
    private sheet(i: number) { if (typeof document === 'undefined') return null; return this.sheets[i] ||= (() => { const c = document.createElement('canvas'); c.width = W; c.height = H; const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; return { c: c.getContext('2d')!, map } })() }
    frame(dt: number, eye: THREE.Vector3) {
        this.time += dt; const fresh = (this.due -= dt) < 0; if (fresh) this.due = 0.08; const wanted = new Set<number>(); let n = 0, pc = 0
        for (const o of this.all) {
            const near = o.at.distanceTo(eye) < 26, which = o.pc ? (this.desk?.at === pc++ ? 5 : 6) : this.on[n++]; o.mesh.visible = near; if (!near) continue
            const sheet = which ? this.sheet(which) : null, m = o.mesh.material, map = sheet?.map || null; if (m.map !== map) { m.map = map; m.needsUpdate = true } m.color.set(map ? 0xffffff : which ? 0x3f6f9a : 0x0c1016); if (sheet) wanted.add(which)
        }
        if (fresh) for (const i of wanted) { const s = this.sheets[i]; PICTURES[i](s.c, this.time, this.desk); s.map.needsUpdate = true }
    }
}

type Ink = CanvasRenderingContext2D
const box = (c: Ink, k: string, x: number, y: number, w: number, h: number) => { c.fillStyle = k; c.fillRect(x, y, w, h) }, disc = (c: Ink, k: string, x: number, y: number, r: number, s = r) => { c.fillStyle = k; c.beginPath(); c.ellipse(x, y, r, s, 0, 0, 7); c.fill() }, text = (c: Ink, k: string, s: string, x: number, y: number, size: number, heavy = 700) => { c.fillStyle = k; c.font = `${heavy} ${size}px system-ui, sans-serif`; c.fillText(s, x, y) }
const HEADS = 'Rain expected by evening  •  Marine Drive: slow traffic at Churchgate  •  Vande Bharat leaves on time  •  Mango prices fall again  •  Cow blocks lane, police wait  •  '
/** What the channels show, and the computer at work and at rest. */
const PICTURES: Record<number, (c: Ink, t: number, desk: Screens['desk']) => void> = {
    1(c, t) {
        box(c, '#123a6b', 0, 0, W, H); for (let i = 0; i < 9; i++) box(c, i % 2 ? '#1d5796' : '#174a82', i * 30, 40 - (i * 23 % 30), 26, 90) // the city behind the newsreader
        box(c, '#0d2748', 150, 14, 94, 62); { const a = Math.floor(t / 4) % 3; if (a === 0) { disc(c, '#ffd34d', 180, 38, 12); disc(c, '#dfe8f2', 200, 48, 20, 11); for (let i = 0; i < 6; i++) box(c, '#7fc0f0', 184 + i * 7, 58 + (t * 40 + i * 9) % 14, 2, 6) } else if (a === 1) { box(c, '#3d434c', 150, 52, 94, 24); for (let i = 0; i < 3; i++) { const x = 150 + (t * 26 + i * 36) % 80; box(c, ['#f0b90b', '#c8321f', '#ffffff'][i], x, 46, 16, 9) } } else { box(c, '#8c6a3c', 150, 60, 94, 16); box(c, '#f4f6f8', 150 + (t * 20 % 20), 36, 74, 20); box(c, '#1f4fa0', 150 + (t * 20 % 20), 46, 74, 4) } }
        const nod = Math.sin(t * 3) * 1.5; disc(c, '#1a1310', 78, 46 + nod, 19, 21); disc(c, '#b98562', 78, 51 + nod, 14, 17); box(c, '#1a1310', 64, 30 + nod, 28, 10); disc(c, '#7a2f33', 78, 62 + nod, 4, 1 + Math.abs(Math.sin(t * 9)) * 2.5); disc(c, '#17181a', 72, 49 + nod, 1.6); disc(c, '#17181a', 84, 49 + nod, 1.6); disc(c, '#a8283a', 78, 104, 34, 34); box(c, '#dfe6ee', 20, 102, 120, 12)
        box(c, '#c62828', 0, 114, 52, 30); text(c, '#fff', 'NEWS', 8, 134, 14, 800); box(c, '#fff8e8', 52, 114, W - 52, 30); c.save(); c.beginPath(); c.rect(52, 114, W - 52, 30); c.clip(); const x = -(t * 42 % 1250); c.font = '700 14px system-ui, sans-serif'; const w = c.measureText(HEADS).width; for (let i = 0; i < 3; i++) text(c, '#17181a', HEADS, 56 + (x % w) + i * w, 134, 14); c.restore()
    },
    2(c, t) {
        box(c, '#7fc0ea', 0, 0, W, 34); for (let i = 0; i < 64; i++) disc(c, ['#e0563c', '#f7c325', '#fff8e8', '#3a6ea5'][(i * 7) % 4], i * 4 + 2, 30 + (i % 3) * 5 - Math.abs(Math.sin(t * 5 + i)) * 2, 2.4)
        box(c, '#3f9a45', 0, 44, W, H); for (let i = 0; i < 6; i++) box(c, '#48a84e', i * 48, 44, 24, H); c.fillStyle = '#d9bf8a'; c.beginPath(); c.moveTo(112, 52); c.lineTo(144, 52); c.lineTo(170, H); c.lineTo(86, H); c.fill()
        const k = t % 4 / 4, man = (x: number, y: number, s: number, shirt: string) => { box(c, shirt, x - 5 * s, y - 20 * s, 10 * s, 13 * s); box(c, '#f4f4f0', x - 5 * s, y - 8 * s, 4 * s, 9 * s); box(c, '#f4f4f0', x + s, y - 8 * s, 4 * s, 9 * s); disc(c, '#8f5f3e', x, y - 24 * s, 4 * s); box(c, shirt, x - 4 * s, y - 29 * s, 8 * s, 4 * s) }
        for (const x of [123, 128, 133]) box(c, '#fff8e8', x, 46, 1.6, 14); man(104 + Math.min(k * 4, 1) * 14, 62, 0.8, '#1f6fd0'); man(142, 130, 1.5, '#f28a2c'); c.save(); c.translate(134, 112); c.rotate(k > 0.42 && k < 0.62 ? 2.2 - (k - 0.42) * 14 : 0.4); box(c, '#e0b673', -3, 0, 6, 26); c.restore()
        if (k > 0.22 && k < 0.45) { const q = (k - 0.22) / 0.23; disc(c, '#ffffff', 124 + q * 8, 50 + q * 66, 1.5 + q * 2) } else if (k >= 0.45) { const q = (k - 0.45) / 0.55; disc(c, '#ffffff', 132 - q * 120, 116 - Math.sin(q * 2.6) * 96, 3.4 - q * 2) }
        const balls = Math.floor(t / 4), runs = 146 + balls * 4 % 80; box(c, '#17243f', 0, 124, W, 20); text(c, '#f7c325', `MUMBAI ${runs}/3`, 8, 139, 13, 800); text(c, '#fff', `${16 + Math.floor(balls / 6) % 4}.${balls % 6} overs`, 128, 139, 12); if (k > 0.7) { box(c, '#f7c325', 190, 56, 58, 30); text(c, '#17181a', 'FOUR!', 196, 77, 17, 800) }
    },
    3(c, t) {
        box(c, '#8fd8ff', 0, 0, W, H); disc(c, '#ffd34d', 220, 26, 15); for (let i = 0; i < 4; i++) { const x = (i * 90 - t * 14) % 340; disc(c, '#ffffff', x < -40 ? x + 340 : x, 30 + i % 2 * 18, 20, 9) } for (let i = 0; i < 5; i++) { const x = ((i * 80 - t * 30) % 400 + 400) % 400 - 60; disc(c, '#5dbb63', x, 124, 52, 30) } box(c, '#8a5a34', 0, 122, W, 22); for (let i = 0; i < 14; i++) box(c, '#a8744a', ((i * 22 - t * 70) % 308 + 308) % 308 - 22, 124, 14, 5)
        // a mouse on a small taxi, and a cat behind it
        const b = Math.abs(Math.sin(t * 8)) * 3, cat = 54 + Math.sin(t * 0.9) * 22; box(c, '#f7c325', 150, 98 - b, 62, 20); box(c, '#17181a', 160, 84 - b, 38, 16); for (const x of [164, 198]) disc(c, '#17181a', x, 119, 8); disc(c, '#b8bec6', 178, 76 - b, 11); for (const x of [169, 188]) disc(c, '#e8a5b4', x, 65 - b, 7); disc(c, '#17181a', 174, 75 - b, 2); disc(c, '#17181a', 183, 75 - b, 2); disc(c, '#e0563c', 178, 80 - b, 2)
        const s = Math.sin(t * 14); disc(c, '#f0793a', cat, 102 - b, 25, 14); for (const [x, k] of [[-14, s], [14, -s]]) box(c, '#d8632a', cat + x + k * 6, 110 - b, 7, 14); disc(c, '#f0793a', cat + 26, 88 - b, 14); c.fillStyle = '#f0793a'; for (const x of [16, 30]) { c.beginPath(); c.moveTo(cat + x, 80 - b); c.lineTo(cat + x + 4, 64 - b); c.lineTo(cat + x + 10, 79 - b); c.fill() } for (const x of [22, 32]) { disc(c, '#fff', cat + x, 86 - b, 4); disc(c, '#17181a', cat + x + 1.5, 86 - b, 2) } box(c, '#17181a', cat + 24, 95 - b, 10, 2)
    },
    4(c, t) {
        const beat = Math.abs(Math.sin(t * 4.2)); for (let i = 0; i < 8; i++) box(c, `hsl(${(i * 45 + t * 50) % 360} 70% ${26 + beat * 12}%)`, i * 32, 0, 32, 104); box(c, '#2a1a3a', 0, 100, W, 44); for (let i = 0; i < 16; i++) { const h = 8 + Math.abs(Math.sin(t * 5 + i * 1.7)) * 34; box(c, '#ffd34d', i * 16 + 3, H - h, 10, h) }
        for (const [i, x] of [58, 128, 198].entries()) { const s = Math.sin(t * 4.2 + i), y = 98 - Math.abs(s) * 7, k = ['#f28aa8', '#f7c325', '#35c0c8'][i]; c.fillStyle = k; c.beginPath(); c.moveTo(x, y - 44); c.lineTo(x + 22 + s * 5, y); c.lineTo(x - 22 + s * 5, y); c.fill(); disc(c, '#a8734c', x, y - 50, 8); disc(c, '#1a1310', x, y - 55, 9, 6); c.strokeStyle = '#a8734c'; c.lineWidth = 4; for (const q of [-1, 1]) { c.beginPath(); c.moveTo(x, y - 36); c.lineTo(x + q * 16, y - 44 - s * q * 8); c.lineTo(x + q * 22, y - 62 - s * q * 8); c.stroke() } }
    },
    5(c, _t, desk) {
        const k = desk?.k || 0; box(c, '#dfe5ea', 0, 0, W, H); box(c, '#2f6fb0', 0, 0, W, 18); text(c, '#fff', desk?.name || '', 8, 13, 11); box(c, '#ffffff', 26, 26, W - 52, H - 26)
        if (desk?.name.includes('poster')) { const g = c.createLinearGradient(0, 30, 0, H); g.addColorStop(0, '#7b3fa8'); g.addColorStop(1, '#f0793a'); c.globalAlpha = clamp(k * 1.6, 0.05, 1); c.fillStyle = g; c.fillRect(66, 32, 124, 108); c.globalAlpha = 1; if (k > 0.2) disc(c, '#ffd34d', 128, 92, 24); if (k > 0.4) { box(c, '#f4f6f8', 66, 104, 124 * clamp((k - 0.4) * 4, 0, 1), 16); box(c, '#1f4fa0', 66, 111, 124 * clamp((k - 0.4) * 4, 0, 1), 4) } if (k > 0.65) text(c, '#fff', 'LAST TRAIN HOME'.slice(0, Math.ceil((k - 0.65) * 60)), 72, 54, 13, 800) }
        else { const n = k * 10; for (let i = 0; i < 10; i++) { const w = clamp(n - i, 0, 1) * (150 + (i * 37) % 44); if (desk?.name.includes('accounts')) { if (n > i) { box(c, '#c3ccd4', 34, 42 + i * 10, 186, 1); text(c, '#24262a', `Trip ${i + 1}`, 36, 40 + i * 10, 9); text(c, '#1f7a44', `₹${80 + i * 37 % 90}`, 176, 40 + i * 10, 9) } } else box(c, i ? '#5a636c' : '#1f4f80', 36, 34 + i * 10, w, i ? 3 : 5) } }
    },
    6(c, t) { const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#1f5fa0'); g.addColorStop(1, '#37b0b8'); c.fillStyle = g; c.fillRect(0, 0, W, H); disc(c, '#ffffff22', 190 + Math.sin(t * 0.4) * 20, 60, 50); disc(c, '#ffffff22', 70, 100 + Math.sin(t * 0.3) * 14, 36); for (let i = 0; i < 4; i++) box(c, ['#ffd34d', '#fff8e8', '#f0793a', '#7cc142'][i], 12, 12 + i * 26, 18, 16); box(c, '#0f2740cc', 0, H - 16, W, 16) },
}
