import type { CityData } from './city.ts'
import type { Blip } from './jobs.ts'
import { clamp } from './physics.ts'
import { streets } from './signs.ts'

const SCALE = 0.9 // pixels for a metre on the stored picture

/** The small round map in the corner, and the whole one on M. */
export function makeMap(data: CityData, small: HTMLCanvasElement, big: HTMLCanvasElement) {
    const [x0, z0, x1, z1] = data.frame, k = SCALE / 10, sheet = document.createElement('canvas'), g = sheet.getContext('2d')!
    sheet.width = (x1 - x0) * k; sheet.height = (z1 - z0) * k; g.fillStyle = '#6aa3b8'; g.fillRect(0, 0, sheet.width, sheet.height); g.setTransform(k, 0, 0, k, -x0 * k, -z0 * k)
    { const [[, top, east], [, north, right]] = data.boxes; g.fillStyle = '#cfc5b0'; g.fillRect(right, north, east - right, top - north); } // land that was not mapped
    const fill = (rings: number[][][], colour: string) => { g.fillStyle = g.strokeStyle = colour; g.lineWidth = 6; g.beginPath(); for (const s of rings) for (const r of s) { for (let i = 0; i < r.length; i += 2) i ? g.lineTo(r[i], r[i + 1]) : g.moveTo(r[i], r[i + 1]); g.closePath() } g.fill('evenodd'); g.stroke() }
    const all = (n: 'paved' | 'green' | 'dirt' | 'ballast' | 'road') => data.tiles.flatMap((t) => t[n])
    fill(all('paved'), '#ddd2bb'); fill(all('green'), '#93b56c'); fill(all('dirt'), '#c9ab79'); fill(all('ballast'), '#8f867b'); for (const h of data.tiles.flatMap((t) => t.homes)) { g.fillStyle = h.own && !h.g ? '#d4a72f' : h.own ? '#7fa3c7' : '#b8a88c'; g.beginPath(); for (let i = 0; i < h.p.length; i += 2) i ? g.lineTo(h.p[i], h.p[i + 1]) : g.moveTo(h.p[i], h.p[i + 1]); g.fill() } fill(all('road'), '#fdfaf2')
    if (data.isle) { fill(data.isle.land.map((r) => [r]), '#ddd2bb'); fill([[data.isle.runway]], '#6a6e73') }
    if (data.park) fill([[data.park]], '#f2b8cf')
    if (data.stadium) { fill([[data.stadium.stands]], '#7fa3c7'); fill([[data.stadium.field]], '#6fad40') }
    if (data.zoo) { fill([[data.zoo.land]], '#dcc79c'); fill(data.zoo.cells.map((c) => [c]), '#a9bf6a') }
    if (data.villa) { fill([[data.villa.lawn]], '#93b56c'); fill(data.villa.paths.map((p) => [p]), '#ece8de'); fill([[data.villa.pool]], '#5bb9e0'); fill(data.tiles.flatMap((t) => t.homes).filter((h) => h.own && !h.g).map((h) => [h.p]), '#d4a72f') }
    for (const l of data.lines) { g.lineJoin = 'round'; for (const [w, c, dash] of [[34, '#4a4f58', []], [18, '#f4f1ea', [70, 70]]] as const) { g.lineWidth = w; g.strokeStyle = c; g.setLineDash([...dash]); g.beginPath(); for (let i = 0; i < l.length; i += 2) if (i) g.lineTo(l[i], l[i + 1]); else g.moveTo(l[i], l[i + 1]); g.stroke() } g.setLineDash([]) }
    const named = streets(data).filter((s) => s.len > 600), CLOSE = 0.085 // pixels for a tenth of a metre on the closer view
    const view = { f: 0, x: 0, z: 0 } // the large map: how close, and what is in the middle; f 0 means all of it
    let laid = { ox: 0, oy: 0, f: 1, see: [0, 0, 0, 0] }
    const fit = () => Math.min((innerWidth - 40) / (x1 - x0), (innerHeight - (innerHeight < 500 ? 52 : 90)) / (z1 - z0))
    /** The names of the streets, along them: the main roads first, each where it fits without covering another name. f: pixels for a tenth of a metre. */
    const along = (c: CanvasRenderingContext2D, f: number, ox: number, oy: number, px: number, line: number, boxes: number[][], see: number[], close: boolean) => {
        const taken: number[][] = []; c.font = `600 ${px}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'
        for (const { name, line: l, len, main } of named) {
            if (!close && !main) continue
            const tw = c.measureText(name).width + 6, room = Math.min(tw, len * f); if (room < tw * 0.7) continue // a name may run a little past the ends of its street
            const at = (d: number) => { for (let i = 2; i < l.length; i += 2) { const s = Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]) * f; if (d <= s || i === l.length - 2) { const t = Math.min(1, d / (s || 1)); return [ox + (l[i - 2] + (l[i] - l[i - 2]) * t - x0) * f, oy + (l[i - 1] + (l[i + 1] - l[i - 1]) * t - z0) * f] } d -= s } return [0, 0] }
            let spot: number[] | null = null, least = 5
            for (let from = 0; from + room <= len * f; from += 6) {
                let a = at(from), b = at(from + room); const d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < room * 0.9) continue; let bend = 0, free = true
                const more = (tw / d - 1) / 2, ex = (b[0] - a[0]) * more, ey = (b[1] - a[1]) * more, p = a, q = b; a = [a[0] - ex, a[1] - ey]; b = [b[0] + ex, b[1] + ey]
                for (let k = 0; k <= 8 && free; k++) {
                    const m = at(from + room * k / 8), x = a[0] + (b[0] - a[0]) * k / 8, y = a[1] + (b[1] - a[1]) * k / 8; bend = Math.max(bend, Math.abs((m[0] - p[0]) * (q[1] - p[1]) - (m[1] - p[1]) * (q[0] - p[0])) / d)
                    const wx = (x - ox) / f + x0, wy = (y - oy) / f + z0
                    if (x < see[0] + 6 || x > see[2] - 6 || y < see[1] + 6 || y > see[3] - 6 || !data.boxes.some(([a, b, c, d]) => wx > a && wx < c && wy > b && wy < d) || boxes.some((q) => x > q[0] - px && x < q[0] + q[2] + px && Math.abs(y - q[1]) < (line + px) / 2) || taken.some((q) => Math.hypot(x - q[0], y - q[1]) < px * 1.35)) free = false
                }
                if (free && bend < least) { least = bend; spot = [...a, ...b] }
            }
            if (!spot) continue; const [ax, ay, bx, by] = spot; for (let k = 0; k <= tw / 5; k++) taken.push([ax + (bx - ax) * k * 5 / tw, ay + (by - ay) * k * 5 / tw])
            let turn = Math.atan2(by - ay, bx - ax); if (turn > Math.PI / 2 || turn <= -Math.PI / 2) turn += Math.PI
            c.save(); c.translate((ax + bx) / 2, (ay + by) / 2); c.rotate(turn); c.strokeStyle = '#fffaf0e0'; c.lineWidth = 3; c.strokeText(name, 0, 0); c.fillStyle = '#4a3b2c'; c.fillText(name, 0, 0); c.restore()
        }
        c.textAlign = 'left'
    }
    const arrow = (c: CanvasRenderingContext2D, s: number) => { c.fillStyle = '#c8321f'; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, -s); c.lineTo(s * 0.72, s * 0.8); c.lineTo(0, s * 0.4); c.lineTo(-s * 0.72, s * 0.8); c.closePath(); c.stroke(); c.fill() }
    /** Trains: front, middle and end of each. */
    const rake = (c: CanvasRenderingContext2D, trains: number[][], k: number, ox: number, oy: number, w: number) => { for (const t of trains) for (const [lw, col] of [[w * 1.5, '#fff'], [w, (t as { colour?: string }).colour ?? '#6a2c8c']] as const) { c.beginPath(); for (let i = 0; i < t.length; i += 2) if (i) c.lineTo(ox + t[i] * k, oy + t[i + 1] * k); else c.moveTo(ox + t[i] * k, oy + t[i + 1] * k); c.lineCap = 'round'; c.lineWidth = lw; c.strokeStyle = col; c.stroke() } }
    const north = data.rails.filter((r) => r.some((v, i) => i % 2 && v < z0)), s = small.getContext('2d')!, dpr = Math.min(2, devicePixelRatio), size = 196; small.width = small.height = size * dpr
    return {
        /** look: where the camera points; face: where the player does. */
        draw(x: number, z: number, look: number, face: number, cars: { x: number; z: number; colour: string; here: boolean }[], zoom: number, way: { x: number; z: number }[] = [], blips: Blip[] = [], police: { x: number; z: number }[] = [], trains: number[][] = []) {
            s.setTransform(dpr, 0, 0, dpr, 0, 0); s.clearRect(0, 0, size, size); s.save(); s.beginPath(); s.arc(size / 2, size / 2, size / 2, 0, 7); s.clip(); s.fillStyle = '#6aa3b8'; s.fillRect(0, 0, size, size)
            s.translate(size / 2, size / 2); s.rotate(look - Math.PI); s.scale(zoom, zoom); s.translate(-x, -z); if (z * 10 < z0 + 3000) { s.fillStyle = '#cfc5b0'; s.fillRect(-1500, z0 / 10 - 1600, 2200, 1602); s.strokeStyle = '#8f867b'; s.lineWidth = 2.4; for (const r of north) { s.beginPath(); for (let i = 0; i < r.length; i += 2) if (i) s.lineTo(r[i] / 10, r[i + 1] / 10); else s.moveTo(r[i] / 10, r[i + 1] / 10); s.stroke() } } // where the express trains go on
            s.drawImage(sheet, x0 / 10, z0 / 10, (x1 - x0) / 10, (z1 - z0) / 10)
            if (way.length > 1) { s.beginPath(); way.forEach((p, i) => i ? s.lineTo(p.x, p.z) : s.moveTo(p.x, p.z)); s.lineJoin = s.lineCap = 'round'; s.strokeStyle = '#1f9d55'; s.lineWidth = 5.5 / zoom; s.stroke() }
            rake(s, trains, 1, 0, 0, 5 / zoom)
            for (const a of cars) { const r = (a.here ? 4.4 : 3) / zoom; s.fillStyle = '#17181a'; s.fillRect(a.x - r, a.z - r, r * 2, r * 2); s.fillStyle = a.colour; s.fillRect(a.x - r * 0.62, a.z - r * 0.62, r * 1.24, r * 1.24) } // parked ones are larger
            const dot = (px: number, pz: number, r: number, c: string) => { s.beginPath(); s.arc(px, pz, r / zoom, 0, 7); s.fillStyle = c; s.fill(); s.strokeStyle = '#fff'; s.lineWidth = 2 / zoom; s.stroke() }
            for (const p of police) dot(p.x, p.z, 4.5, '#2a5cff')
            for (const b of blips) { const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz), f = Math.min(1, (size / 2 - 10) / zoom / (d || 1)); dot(x + dx * f, z + dz * f, 7, b.colour) } // held at the rim when further off
            s.restore(); s.save(); s.translate(size / 2, size / 2); s.rotate(look - face); arrow(s, 9); s.restore()
        },
        get closer() { return view.f > fit() },
        /** All of the map, or the streets around a point. */
        show(near?: { x: number; z: number }) { view.f = near ? Math.max(CLOSE, fit() * 1.5) : 0; if (near) { view.x = near.x * 10; view.z = near.z * 10 } },
        /** Closer or further; what is under this point of the screen stays there. */
        zoom(k: number, px: number, py: number) {
            const all = fit(), f = clamp((view.f || all) * k, all, 0.3), low = innerHeight - (innerHeight < 500 ? 44 : 70), wx = (px - laid.ox) / laid.f + x0, wz = (py - laid.oy) / laid.f + z0
            view.f = f <= all * 1.01 ? 0 : f; view.x = wx - (px - innerWidth / 2) / f; view.z = wz - (py - low / 2) / f
        },
        pan(dx: number, dy: number) { if (view.f) { view.x -= dx / view.f; view.z -= dy / view.f } },
        /** The place in the city, in metres, under this point of the screen. */
        under(px: number, py: number) { const { ox, oy, f, see } = laid; return px < see[0] || px > see[2] || py < see[1] || py > see[3] ? null : { x: ((px - ox) / f + x0) / 10, z: ((py - oy) / f + z0) / 10 } },
        whole(x: number, z: number, face: number, way: { x: number; z: number }[] = [], blips: Blip[] = [], trains: number[][] = []) {
            const w = innerWidth, h = innerHeight, c = big.getContext('2d')!; big.width = w * dpr; big.height = h * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = '#17120e'; c.fillRect(0, 0, w, h)
            const low = h - (h < 500 ? 44 : 70), all = fit(), zoomed = view.f > all, f = zoomed ? view.f : all, close = f > 0.055
            // as far as the edge of the map allows
            const lay = (size: number, room: number, off: number, at: number) => size <= room ? off + (room - size) / 2 : Math.min(off, Math.max(off + room - size, off + room / 2 - at))
            const ox = zoomed ? lay((x1 - x0) * f, w, 0, (view.x - x0) * f) : (w - (x1 - x0) * f) / 2, oy = zoomed ? lay((z1 - z0) * f, low, 0, (view.z - z0) * f) : h < 500 ? 8 : 20
            const see = [Math.max(0, ox), Math.max(0, oy), Math.min(w, ox + (x1 - x0) * f), Math.min(low, oy + (z1 - z0) * f)]; laid = { ox, oy, f, see }; if (zoomed) { view.x = (w / 2 - ox) / f + x0; view.z = (low / 2 - oy) / f + z0 } c.save(); c.beginPath(); c.rect(see[0], see[1], see[2] - see[0], see[3] - see[1]); c.clip()
            c.drawImage(sheet, ox, oy, (x1 - x0) * f, (z1 - z0) * f)
            const at = (px: number, pz: number) => [ox + (px - x0) * f, oy + (pz - z0) * f]; c.font = `700 ${w < 900 || h < 500 ? 11 : 14}px system-ui`; c.textBaseline = 'middle'; c.lineJoin = 'round'
            if (way.length > 1) { c.beginPath(); way.forEach((p, i) => { const [a, b] = at(p.x * 10, p.z * 10); if (i) c.lineTo(a, b); else c.moveTo(a, b) }); c.lineJoin = c.lineCap = 'round'; c.strokeStyle = '#1f9d55'; c.lineWidth = 4; c.stroke() }
            rake(c, trains, f * 10, ox - x0 * f, oy - z0 * f, 5); const boxes: number[][] = []
            // each name beside its dot, on whichever side is free; where there is no room at all it is left out
            const line = w < 900 || h < 500 ? 13 : 17, name = (text: string, a: number, b: number) => {
                const tw = c.measureText(text).width, spot = [[a + 8, b], [a - tw - 8, b], [a - tw / 2, b - line * 0.8], [a - tw / 2, b + line * 0.8], [a + 8, b - line * 0.8], [a + 8, b + line * 0.8], [a - tw - 8, b - line * 0.8], [a - tw - 8, b + line * 0.8]].find(([x, y]) => x > 4 && x + tw < see[2] - 4 && y > see[1] + 6 && y < see[3] - 6 && !boxes.some((q) => x < q[0] + q[2] && q[0] < x + tw && Math.abs(q[1] - y) < line))
                if (!spot) return; boxes.push([spot[0], spot[1], tw]); c.strokeStyle = '#fffaf0e0'; c.lineWidth = 4; c.strokeText(text, spot[0], spot[1]); c.fillStyle = '#17181a'; c.fillText(text, spot[0], spot[1])
            }
            for (const p of blips) { const [a, b] = at(p.x * 10, p.z * 10); if (p.name && a > see[0] && a < see[2] && b > see[1] && b < see[3]) name(p.name, a, b) }
            for (const p of data.places) { const [a, b] = at(p.x, p.z); if (a < see[0] || a > see[2] || b < see[1] || b > see[3]) continue; c.fillStyle = '#17181a'; c.beginPath(); c.arc(a, b, 3.5, 0, 7); c.fill(); name(p.name, a, b) }
            along(c, f, ox, oy, w < 900 || h < 500 ? 9 : close ? 12 : 11, line, boxes, see, close)
            for (const p of blips) { const [a, b] = at(p.x * 10, p.z * 10); c.beginPath(); c.arc(a, b, p.name ? 5 : 8, 0, 7); c.fillStyle = p.colour; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.stroke(); }
            const [a, b] = at(x * 10, z * 10); c.save(); c.translate(a, b); c.rotate(Math.PI - face); arrow(c, 12); c.restore(); c.restore()
        },
    }
}
