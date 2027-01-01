import type { CityData } from './city.ts'
import type { Blip } from './jobs.ts'

const SCALE = 0.9 // pixels for a metre on the stored picture

/** The small round map in the corner, and the whole one on M. */
export function makeMap(data: CityData, small: HTMLCanvasElement, big: HTMLCanvasElement) {
    const [x0, z0, x1, z1] = data.frame, k = SCALE / 10, sheet = document.createElement('canvas'), g = sheet.getContext('2d')!
    sheet.width = (x1 - x0) * k; sheet.height = (z1 - z0) * k; g.fillStyle = '#6aa3b8'; g.fillRect(0, 0, sheet.width, sheet.height); g.setTransform(k, 0, 0, k, -x0 * k, -z0 * k)
    { const [[, top, east], [, north, right]] = data.boxes; g.fillStyle = '#cfc5b0'; g.fillRect(right, north, east - right, top - north); } // land that was not mapped
    const fill = (rings: number[][][], colour: string) => { g.fillStyle = g.strokeStyle = colour; g.lineWidth = 6; g.beginPath(); for (const s of rings) for (const r of s) { for (let i = 0; i < r.length; i += 2) i ? g.lineTo(r[i], r[i + 1]) : g.moveTo(r[i], r[i + 1]); g.closePath() } g.fill('evenodd'); g.stroke() }
    const all = (n: 'paved' | 'green' | 'dirt' | 'ballast' | 'road') => data.tiles.flatMap((t) => t[n])
    fill(all('paved'), '#ddd2bb'); fill(all('green'), '#93b56c'); fill(all('dirt'), '#c9ab79'); fill(all('ballast'), '#8f867b'); for (const h of data.tiles.flatMap((t) => t.homes)) { g.fillStyle = '#b8a88c'; g.beginPath(); for (let i = 0; i < h.p.length; i += 2) i ? g.lineTo(h.p[i], h.p[i + 1]) : g.moveTo(h.p[i], h.p[i + 1]); g.fill() } fill(all('road'), '#fdfaf2')
    for (const l of data.lines) { g.lineJoin = 'round'; for (const [w, c, dash] of [[34, '#4a4f58', []], [18, '#f4f1ea', [70, 70]]] as const) { g.lineWidth = w; g.strokeStyle = c; g.setLineDash([...dash]); g.beginPath(); for (let i = 0; i < l.length; i += 2) if (i) g.lineTo(l[i], l[i + 1]); else g.moveTo(l[i], l[i + 1]); g.stroke() } g.setLineDash([]) }
    const arrow = (c: CanvasRenderingContext2D, s: number) => { c.fillStyle = '#c8321f'; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, -s); c.lineTo(s * 0.72, s * 0.8); c.lineTo(0, s * 0.4); c.lineTo(-s * 0.72, s * 0.8); c.closePath(); c.stroke(); c.fill() }
    /** Trains: front, middle and end of each. */
    const rake = (c: CanvasRenderingContext2D, trains: number[][], k: number, ox: number, oy: number, w: number) => { for (const t of trains) for (const [lw, col] of [[w * 1.5, '#fff'], [w, '#6a2c8c']] as const) { c.beginPath(); for (let i = 0; i < t.length; i += 2) if (i) c.lineTo(ox + t[i] * k, oy + t[i + 1] * k); else c.moveTo(ox + t[i] * k, oy + t[i + 1] * k); c.lineCap = 'round'; c.lineWidth = lw; c.strokeStyle = col; c.stroke() } }
    const s = small.getContext('2d')!, dpr = Math.min(2, devicePixelRatio), size = 196; small.width = small.height = size * dpr
    return {
        /** look: where the camera points; face: where the player does. */
        draw(x: number, z: number, look: number, face: number, cars: { x: number; z: number; colour: string; here: boolean }[], zoom: number, way: { x: number; z: number }[] = [], blips: Blip[] = [], police: { x: number; z: number }[] = [], trains: number[][] = []) {
            s.setTransform(dpr, 0, 0, dpr, 0, 0); s.clearRect(0, 0, size, size); s.save(); s.beginPath(); s.arc(size / 2, size / 2, size / 2, 0, 7); s.clip(); s.fillStyle = '#6aa3b8'; s.fillRect(0, 0, size, size)
            s.translate(size / 2, size / 2); s.rotate(look - Math.PI); s.scale(zoom, zoom); s.translate(-x, -z); s.drawImage(sheet, x0 / 10, z0 / 10, (x1 - x0) / 10, (z1 - z0) / 10)
            if (way.length > 1) { s.beginPath(); way.forEach((p, i) => i ? s.lineTo(p.x, p.z) : s.moveTo(p.x, p.z)); s.lineJoin = s.lineCap = 'round'; s.strokeStyle = '#1f9d55'; s.lineWidth = 5.5 / zoom; s.stroke() }
            rake(s, trains, 1, 0, 0, 5 / zoom)
            for (const a of cars) { const r = (a.here ? 4.4 : 3) / zoom; s.fillStyle = '#17181a'; s.fillRect(a.x - r, a.z - r, r * 2, r * 2); s.fillStyle = a.colour; s.fillRect(a.x - r * 0.62, a.z - r * 0.62, r * 1.24, r * 1.24) } // parked ones are larger
            const dot = (px: number, pz: number, r: number, c: string) => { s.beginPath(); s.arc(px, pz, r / zoom, 0, 7); s.fillStyle = c; s.fill(); s.strokeStyle = '#fff'; s.lineWidth = 2 / zoom; s.stroke() }
            for (const p of police) dot(p.x, p.z, 4.5, '#2a5cff')
            for (const b of blips) { const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz), f = Math.min(1, (size / 2 - 10) / zoom / (d || 1)); dot(x + dx * f, z + dz * f, 7, b.colour) } // held at the rim when further off
            s.restore(); s.save(); s.translate(size / 2, size / 2); s.rotate(look - face); arrow(s, 9); s.restore()
        },
        whole(x: number, z: number, face: number, way: { x: number; z: number }[] = [], blips: Blip[] = [], trains: number[][] = []) {
            const w = innerWidth, h = innerHeight, c = big.getContext('2d')!; big.width = w * dpr; big.height = h * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = '#17120e'; c.fillRect(0, 0, w, h)
            const f = Math.min((w - 40) / (x1 - x0), (h - (h < 500 ? 52 : 90)) / (z1 - z0)), ox = (w - (x1 - x0) * f) / 2, oy = h < 500 ? 8 : 20; c.drawImage(sheet, ox, oy, (x1 - x0) * f, (z1 - z0) * f)
            const at = (px: number, pz: number) => [ox + (px - x0) * f, oy + (pz - z0) * f]; c.font = `700 ${w < 900 || h < 500 ? 11 : 14}px system-ui`; c.textBaseline = 'middle'; c.lineJoin = 'round'
            if (way.length > 1) { c.beginPath(); way.forEach((p, i) => { const [a, b] = at(p.x * 10, p.z * 10); if (i) c.lineTo(a, b); else c.moveTo(a, b) }); c.lineJoin = c.lineCap = 'round'; c.strokeStyle = '#1f9d55'; c.lineWidth = 4; c.stroke() }
            rake(c, trains, f * 10, ox - x0 * f, oy - z0 * f, 5); const boxes: number[][] = []
            // each name beside its dot, on whichever side is free; where there is no room at all it is left out
            const line = w < 900 || h < 500 ? 13 : 17, name = (text: string, a: number, b: number) => {
                const tw = c.measureText(text).width, spot = [[a + 8, b], [a - tw - 8, b], [a - tw / 2, b - line * 0.8], [a - tw / 2, b + line * 0.8], [a + 8, b - line * 0.8], [a + 8, b + line * 0.8], [a - tw - 8, b - line * 0.8], [a - tw - 8, b + line * 0.8]].find(([x, y]) => x > 4 && x + tw < ox + (x1 - x0) * f - 4 && y > oy + 6 && y < oy + (z1 - z0) * f - 6 && !boxes.some((q) => x < q[0] + q[2] && q[0] < x + tw && Math.abs(q[1] - y) < line))
                if (!spot) return; boxes.push([spot[0], spot[1], tw]); c.strokeStyle = '#fffaf0e0'; c.lineWidth = 4; c.strokeText(text, spot[0], spot[1]); c.fillStyle = '#17181a'; c.fillText(text, spot[0], spot[1])
            }
            for (const p of blips) if (p.name) name(p.name, ...at(p.x * 10, p.z * 10) as [number, number])
            for (const p of data.places) { const [a, b] = at(p.x, p.z); c.fillStyle = '#17181a'; c.beginPath(); c.arc(a, b, 3.5, 0, 7); c.fill(); name(p.name, a, b) }
            for (const p of blips) { const [a, b] = at(p.x * 10, p.z * 10); c.beginPath(); c.arc(a, b, p.name ? 5 : 8, 0, 7); c.fillStyle = p.colour; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.stroke(); }
            const [a, b] = at(x * 10, z * 10); c.save(); c.translate(a, b); c.rotate(Math.PI - face); arrow(c, 12); c.restore()
        },
    }
}
