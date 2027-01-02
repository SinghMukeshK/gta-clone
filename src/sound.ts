import type { Kind } from './vehicle.ts'

export type Noise = 'punch' | 'whoosh' | 'thud' | 'crash' | 'horn' | 'moo' | 'step' | 'jump' | 'door' | 'whistle' | 'cash' | 'fail' | 'glass' | 'boom' | 'train' | 'bell' | 'alarm' | 'sizzle' | 'flame' | 'clink' | 'splash' | 'paddle' | 'type' | 'hammer' | 'ratchet' | 'engine' | 'cloth' | 'click' | 'tune' | 'crowd' | 'voice' | 'cheer' | 'roar' | 'trumpet' | 'chatter' | 'squawk' | 'snort' | 'chew' | 'flock'
type Hum = { osc: OscillatorNode; sub: OscillatorNode; gain: GainNode; filter: BiquadFilterNode; pan: StereoPannerNode }
const BASE: Record<Kind, [number, number]> = { auto: [58, 8], taxi: [42, 4.2], car: [44, 4], bus: [26, 2.6], jeep: [36, 3.6], suv: [36, 3.6], sport: [50, 4.2], cop: [44, 4], ambulance: [36, 3.4], truck: [24, 2.6], bike: [72, 5.5], heli: [62, 0.5], plane: [74, 1.7], coupe: [48, 3.6], wedge: [56, 4], stallion: [64, 4.3], hyper: [44, 4.4], scooter: [66, 5], cycle: [0, 0], jet: [110, 1.1], pedalo: [0, 0], motorboat: [46, 3] } // pitch at rest, and what each m/s adds

/** Every sound is made here from tones and noise: there are no recordings to download. */
export class Sound {
    on = true; private ctx: AudioContext | null = null; private out!: GainNode; private noise!: AudioBuffer; private hums: Hum[] = []; private sea!: GainNode; private city!: GainNode; private bugs!: GainNode; private rumble!: GainNode; private clack = 0; private bird = 3; private wail!: { osc: OscillatorNode; gain: GainNode }

    /** Browsers allow sound only after a click. */
    start() {
        if (this.ctx) { void this.ctx.resume(); return }
        try { this.ctx = new AudioContext() } catch { return }
        const c = this.ctx; this.out = c.createGain(); this.out.gain.value = this.on ? 0.8 : 0; const press = c.createDynamicsCompressor(); this.out.connect(press).connect(c.destination)
        this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
        const bed = (type: BiquadFilterType, f: number, q = 0.7) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(this.out); s.start(); return g }
        this.sea = bed('lowpass', 520); this.city = bed('lowpass', 170); this.bugs = bed('bandpass', 4600, 14); this.rumble = bed('lowpass', 210, 1.2)
        { const osc = c.createOscillator(), gain = c.createGain(), f = c.createBiquadFilter(); osc.type = 'square'; f.type = 'lowpass'; f.frequency.value = 1500; gain.gain.value = 0; osc.connect(f).connect(gain).connect(this.out); osc.start(); this.wail = { osc, gain } }
        for (let i = 0; i < 5; i++) {
            const osc = c.createOscillator(), sub = c.createOscillator(), gain = c.createGain(), filter = c.createBiquadFilter(), pan = c.createStereoPanner(); osc.type = 'sawtooth'; sub.type = 'square'; filter.type = 'lowpass'; gain.gain.value = 0
            osc.connect(filter); sub.connect(filter); filter.connect(gain).connect(pan).connect(this.out); osc.start(); sub.start(); this.hums.push({ osc, sub, gain, filter, pan })
        }
    }
    toggle() { this.on = !this.on; if (this.ctx) this.out.gain.setTargetAtTime(this.on ? 0.8 : 0, this.ctx.currentTime, 0.03); return this.on }
    quiet() { void this.ctx?.suspend() }

    /** cars: the nearest ones, the player's own first; side is -1 (left) to 1. */
    frame(dt: number, cars: { kind: Kind; speed: number; gas: number; far: number; side: number; own: boolean }[], shore: number, night: number, siren = 999, train = { far: 999, speed: 0, side: 0 }) {
        const c = this.ctx; if (!c || c.state !== 'running') return; const t = c.currentTime
        this.hums.forEach((h, i) => {
            const v = cars[i]; if (!v || v.kind === 'cycle' || v.kind === 'pedalo') { h.gain.gain.setTargetAtTime(0, t, 0.1); return }
            const [f, k] = BASE[v.kind], gear = v.kind === 'auto' ? Math.abs(v.speed) : Math.abs(v.speed) % 8 + Math.floor(Math.abs(v.speed) / 8) * 2.4, pitch = f + gear * k + Math.abs(v.gas) * 9
            h.osc.frequency.setTargetAtTime(pitch, t, 0.06); h.sub.frequency.setTargetAtTime(pitch / 2, t, 0.06); h.filter.frequency.setTargetAtTime(240 + Math.abs(v.gas) * 380 + Math.abs(v.speed) * 26, t, 0.08); h.pan.pan.setTargetAtTime(v.own ? 0 : v.side * 0.8, t, 0.1)
            if (v.kind === 'heli') { h.gain.gain.setTargetAtTime((v.own ? 0.13 : 0.11 / (1 + v.far * v.far / 200)) * v.gas * (0.45 + 0.55 * Math.sin(t * 70)), t, 0.012); return } // the beat of the blades
            h.gain.gain.setTargetAtTime(v.own ? 0.09 + Math.abs(v.gas) * 0.05 : 0.11 / (1 + v.far * v.far / 60), t, 0.08)
        })
        const loud = train.far < 190 ? Math.min(1, train.speed / 12) / (1 + train.far * train.far / 700) : 0; this.rumble.gain.setTargetAtTime(loud * 0.75, t, 0.12)
        if (loud > 0.03 && (this.clack -= dt * train.speed) < 0) { this.clack = 10.2; for (const a of [0, 0.11]) this.tone('triangle', 190, 120, 0.05, loud * 0.22, t + a, 900, train.side) } // wheels over the joints
        this.wail.gain.gain.setTargetAtTime(siren < 200 ? 0.05 / (1 + siren * siren / 900) : 0, t, 0.15); this.wail.osc.frequency.setTargetAtTime(t % 1 < 0.5 ? 640 : 860, t, 0.03)
        this.sea.gain.setTargetAtTime(Math.max(0, 1 - shore / 130) ** 2 * (0.16 + 0.09 * Math.sin(t * 0.7) + 0.04 * Math.sin(t * 1.9)), t, 0.2); this.city.gain.setTargetAtTime(0.2 * (1 - night * 0.6), t, 0.5); this.bugs.gain.setTargetAtTime(night * 0.028 * (0.6 + 0.4 * Math.sin(t * 40)), t, 0.01)
        if ((this.bird -= dt) < 0) { this.bird = 3 + Math.random() * 9; if (night < 0.3) for (let i = 0, n = 2 + Math.floor(Math.random() * 3); i < n; i++) this.tone('sawtooth', 780, 560, 0.17, 0.018, t + i * 0.27, 1400) } // crows
    }

    play(what: Noise, loud = 1, side = 0, high = 1) {
        const c = this.ctx; if (!c || c.state !== 'running' || loud < 0.02) return; const t = c.currentTime, v = Math.min(1.4, loud)
        if (what === 'punch') { this.burst(900, 0.09, 0.5 * v, side); this.tone('sine', 150, 55, 0.16, 0.6 * v, t, 0, side) }
        else if (what === 'whoosh') this.burst(1500, 0.12, 0.1 * v, side, 'bandpass')
        else if (what === 'thud') { this.burst(320, 0.2, 0.5 * v, side); this.tone('sine', 95, 40, 0.22, 0.5 * v, t, 0, side) }
        else if (what === 'crash') { this.burst(2600, 0.45, 0.45 * v, side); this.burst(500, 0.3, 0.6 * v, side); for (const f of [410, 733, 1190]) this.tone('triangle', f, f * 0.96, 0.3, 0.07 * v, t, 0, side) }
        else if (what === 'horn') { for (const [a, l] of [[0, 0.16], [0.22, 0.3]]) for (const f of [410, 515]) this.tone('square', f * high, f * high, l, 0.075 * v, t + a, 2200, side) }
        else if (what === 'train') for (const f of [311, 370, 466]) this.tone('sawtooth', f, f * 0.985, 1.1, 0.075 * v, t, 1500, side)
        else if (what === 'bell') for (const f of [1180, 1770]) this.tone('sine', f, f * 0.995, 0.28, 0.06 * v, t, 0, side)
        else if (what === 'sizzle') this.burst(5200, 0.5, 0.05 * v, side, 'highpass')
        else if (what === 'flame') { this.burst(2400, 0.06, 0.16 * v, side, 'bandpass'); this.burst(420, 0.4, 0.22 * v, side) }
        else if (what === 'clink') this.tone('triangle', 2500, 2350, 0.09, 0.07 * v, t, 0, side)
        else if (what === 'alarm') for (let i = 0; i < 4; i++) this.tone('square', 1180, 1180, 0.07, 0.05 * v, t + i * 0.11, 3200, side)
        else if (what === 'moo') { this.tone('sawtooth', 128, 176, 0.45, 0.22 * v, t, 620, side); this.tone('sawtooth', 176, 108, 0.95, 0.26 * v, t + 0.4, 520, side) }
        else if (what === 'splash') { this.burst(900, 0.5, 0.5 * v, side); this.burst(2600, 0.25, 0.25 * v, side) }
        else if (what === 'paddle') this.burst(1100, 0.16, 0.14 * v, side)
        else if (what === 'type') for (let i = 0; i < 4; i++) { this.burst(3000 + Math.random() * 900, 0.03, 0.1 * v, side, 'bandpass', i * 0.075); this.burst(600, 0.03, 0.07 * v, side, 'lowpass', i * 0.075) }
        else if (what === 'hammer') { for (const f of [1420, 2310, 3170]) this.tone('triangle', f, f * 0.97, 0.22, 0.09 * v, t, 0, side); this.burst(900, 0.05, 0.4 * v, side) }
        else if (what === 'ratchet') for (let i = 0; i < 6; i++) this.burst(2600, 0.02, 0.16 * v, side, 'bandpass', i * 0.05)
        else if (what === 'engine') { for (let i = 0; i < 3; i++) this.tone('sawtooth', 70, 95, 0.13, 0.12 * v, t + i * 0.17, 500, side); this.tone('sawtooth', 50, 120, 0.9, 0.2 * v, t + 0.55, 420, side) }
        else if (what === 'cloth') { this.burst(2200, 0.22, 0.12 * v, side, 'bandpass'); this.burst(1500, 0.2, 0.1 * v, side, 'bandpass', 0.18) }
        else if (what === 'click') this.tone('square', 1500, 1300, 0.03, 0.04 * v, t, 3000, side)
        else if (what === 'tune') { const f = 392 * high; this.tone('triangle', f, f, 0.32, 0.05 * v, t, 1800, side); this.tone('sine', f / 2, f / 2, 0.4, 0.05 * v, t, 0, side) }
        else if (what === 'crowd') this.burst(900, 1.1, 0.07 * v, side, 'bandpass')
        else if (what === 'cheer') { this.burst(1000, 2.6, 0.2 * v, side, 'bandpass'); this.burst(1700, 1.9, 0.1 * v, side, 'bandpass', 0.15); for (let i = 0; i < 3; i++) this.tone('sine', 2200, 2500, 0.2, 0.02 * v, t + 0.3 + i * 0.35, 0, side) }
        else if (what === 'roar') { this.tone('sawtooth', 92 * high, 130 * high, 0.35, 0.3 * v, t, 480, side); this.tone('sawtooth', 130 * high, 58 * high, 1.1, 0.34 * v, t + 0.3, 420, side); this.burst(380, 1.3, 0.22 * v, side) }
        else if (what === 'trumpet') for (const f of [420, 634]) { this.tone('sawtooth', f, f * 1.7, 0.3, 0.07 * v, t, 2600, side); this.tone('sawtooth', f * 1.7, f * 1.25, 0.6, 0.07 * v, t + 0.27, 2400, side) }
        else if (what === 'chatter') for (let i = 0; i < 6; i++) this.tone('square', 760 + Math.random() * 500, 1100, 0.06, 0.035 * v, t + i * 0.1, 2600, side)
        else if (what === 'squawk') for (let i = 0; i < 3; i++) this.tone('sawtooth', 1150 * high, 760 * high, 0.14, 0.05 * v, t + i * 0.2, 3000, side)
        else if (what === 'snort') { this.burst(420 * high, 0.35, 0.35 * v, side); this.burst(300 * high, 0.5, 0.3 * v, side, 'lowpass', 0.4) }
        else if (what === 'chew') for (let i = 0; i < 5; i++) this.burst(1300, 0.06, 0.13 * v, side, 'bandpass', i * 0.24)
        else if (what === 'flock') for (let i = 0; i < 9; i++) this.burst(1500, 0.06, 0.12 * v, side, 'bandpass', i * 0.07)
        else if (what === 'voice') for (let i = 0; i < 3; i++) { const f = (150 + Math.random() * 60) * high; this.tone('sawtooth', f, f * 0.9, 0.11, 0.03 * v, t + i * 0.14, 900, side) }
        else if (what === 'step') this.burst(700, 0.05, 0.05 * v, side)
        else if (what === 'jump') this.burst(500, 0.07, 0.12 * v, side)
        else if (what === 'whistle') for (const [a, l] of [[0, 0.14], [0.2, 0.5]]) { this.tone('sine', 2300, 2380, l, 0.12 * v, t + a, 0, side); this.tone('sine', 2420, 2330, l, 0.1 * v, t + a, 0, side) }
        else if (what === 'cash') for (const [i, f] of [880, 1175, 1568].entries()) this.tone('triangle', f, f, 0.22, 0.16 * v, t + i * 0.09, 0, side)
        else if (what === 'glass') { this.burst(6500, 0.3, 0.22 * v, side, 'highpass'); for (let i = 0; i < 7; i++) this.tone('sine', 2200 + Math.random() * 3600, 2000 + Math.random() * 3000, 0.08 + Math.random() * 0.14, 0.05 * v, t + Math.random() * 0.3, 0, side) }
        else if (what === 'boom') { this.burst(240, 1.5, 1.1 * v, side); this.burst(1400, 0.5, 0.5 * v, side); this.tone('sine', 88, 26, 0.9, 0.9 * v, t, 0, side) }
        else if (what === 'fail') for (const [i, f] of [330, 262, 196].entries()) this.tone('triangle', f, f * 0.97, 0.3, 0.18 * v, t + i * 0.18, 0, side)
        else { this.burst(420, 0.1, 0.4 * v, side); this.tone('sine', 120, 70, 0.1, 0.3 * v, t, 0, side) }
    }
    private end(g: GainNode, side: number) { const p = this.ctx!.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, side)); g.connect(p).connect(this.out) }
    private tone(type: OscillatorType, from: number, to: number, long: number, v: number, at: number, cut = 0, side = 0) { const c = this.ctx!, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + long); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(v, at + 0.012); g.gain.setValueAtTime(v, at + long * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, at + long); if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; o.connect(f).connect(g) } else o.connect(g); this.end(g, side); o.start(at); o.stop(at + long + 0.05) }
    private burst(f: number, long: number, v: number, side: number, type: BiquadFilterType = 'lowpass', later = 0) { const c = this.ctx!, t = c.currentTime + later, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = type; b.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + long); s.connect(b).connect(g); this.end(g, side); s.start(t, Math.random()); s.stop(t + long + 0.05) }
}
