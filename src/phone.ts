import { CHEATS, cheat, digits, letters } from './cheats.ts'

/** The mobile phone: dial a cheat code, or pick one from the list. */
export class Phone {
    get open() { return !this.root.hidden }
    private root: HTMLElement; private number = ''; private use: (word: string) => string; private on: (word: string) => boolean
    private shown: HTMLElement; private reply: HTMLElement; private rows = new Map<string, HTMLElement>()

    /** use: does what the code says, and gives back the answer. on: whether one that lasts is on. */
    constructor(root: HTMLElement, use: (word: string) => string, on: (word: string) => boolean, close: () => void) {
        this.root = root; this.use = use; this.on = on; this.shown = root.querySelector('#number')!; this.reply = root.querySelector('#reply')!
        const pad = root.querySelector('#pad')!, list = root.querySelector('#codes')!
        const key = (text: string, under: string, name: string, act: () => void, kind = '') => { const b = document.createElement('button'); b.type = 'button'; b.className = kind; b.setAttribute('aria-label', name); b.append(text); const s = document.createElement('small'); s.textContent = under || '\u00a0'; b.append(s); b.onclick = act; pad.append(b) }
        for (let d = 1; d <= 9; d++) key(String(d), letters(d), String(d), () => this.type(String(d)))
        key('Clear', '', 'Clear', () => this.wipe(), 'word'); key('0', '', '0', () => this.type('0')); key('Call', '', 'Call', () => this.call(), 'word call')
        for (const c of CHEATS) { const b = document.createElement('button'), what = document.createElement('span'), code = document.createElement('small'); b.type = 'button'; what.textContent = c.title; code.textContent = `${c.word} ${digits(c.word)}`; b.append(what, code); b.onclick = () => this.dial(c.word); list.append(b); this.rows.set(c.word, b) }
        for (const t of root.querySelectorAll<HTMLButtonElement>('[data-tab]')) t.onclick = () => this.tab(t.dataset.tab!)
        root.querySelector<HTMLButtonElement>('#hangup')!.onclick = close; this.tab('dial')
    }

    show(open: boolean) { this.root.hidden = !open; this.wipe(); this.say('Dial a cheat code'); this.mark() }
    private tab(name: string) { this.root.dataset.tab = name; for (const t of this.root.querySelectorAll('[data-tab]')) t.setAttribute('aria-pressed', String((t as HTMLElement).dataset.tab === name)); this.mark() }
    private mark() { for (const c of CHEATS) if (c.lasts) { const b = this.rows.get(c.word)!, on = this.on(c.word); b.setAttribute('aria-pressed', String(on)); b.querySelector('small')!.textContent = `${on ? 'On · ' : ''}${c.word} ${digits(c.word)}` } }
    private say(text: string) { this.reply.textContent = text }
    private wipe() { this.number = this.shown.textContent = '' }

    /** Takes a key of the keyboard; true when it was for the phone. */
    key(code: string) {
        const d = /^(?:Digit|Numpad)(\d)$/.exec(code)
        if (d) this.type(d[1]); else if (code === 'Backspace') { this.number = this.number.slice(0, -1); this.shown.textContent = this.number } else if (code === 'Enter' || code === 'NumpadEnter') this.call(); else return false
        return true
    }
    private type(d: string) { if (this.number.length >= 10) return; this.number += d; this.shown.textContent = this.number; this.say('') }
    private call() { const c = cheat(this.number); if (!this.number) return; this.wipe(); if (c) this.dial(c.word); else this.say('This number does not exist') }
    private dial(word: string) { this.say(this.use(word)); this.mark() }
}
