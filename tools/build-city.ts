/**
 * Turns the OpenStreetMap download (data/osm.json, made with data/q.txt) into public/city.json. Run: npm run city
 * On the ground 1 unit is 1 m, x is east and z is south. In the file every number is in tenths of a metre.
 */
import fs from 'node:fs'
import Clipper from 'clipper-lib'

type P = { X: number; Y: number }; type Poly = P[]; type Shape = { outer: Poly; holes: Poly[] }
const LAT = 18.9345, LON = 72.82875, CM = 100, TILE = 140
const kx = 111320 * Math.cos(LAT * Math.PI / 180) * CM, kz = 110700 * CM
const at = (g: { lat: number; lon: number }): P => ({ X: Math.round((g.lon - LON) * kx), Y: Math.round(-(g.lat - LAT) * kz) })
const els: any[] = JSON.parse(fs.readFileSync(new URL('../data/osm.json', import.meta.url), 'utf8')).elements
const [S, W, N, E] = [18.9275, 72.8205, 18.9415, 72.8370], nw = at({ lat: N, lon: W }), se = at({ lat: S, lon: E })
const FRAME: Poly = [nw, { X: se.X, Y: nw.Y }, se, { X: nw.X, Y: se.Y }]
const { ctUnion, ctDifference, ctIntersection } = Clipper.ClipType as any, { ptSubject, ptClip } = Clipper.PolyType as any, { pftNonZero } = Clipper.PolyFillType as any

const op = (type: number, a: Poly[], b: Poly[] = []): Poly[] => { const c = new Clipper.Clipper(), out: any = new Clipper.Paths(); c.AddPaths(a as any, ptSubject, true); if (b.length) c.AddPaths(b as any, ptClip, true); c.Execute(type, out, pftNonZero, pftNonZero); return out }
const shapes = (a: Poly[], b: Poly[]): Shape[] => { const c = new Clipper.Clipper(), t = new Clipper.PolyTree(); c.AddPaths(a as any, ptSubject, true); c.AddPaths(b as any, ptClip, true); c.Execute(ctIntersection, t, pftNonZero, pftNonZero); return (Clipper.JS.PolyTreeToExPolygons(t) as any[]) }
const grow = (ps: Poly[], by: number, open = false): Poly[] => { const o = new Clipper.ClipperOffset(2, 12), out: any = new Clipper.Paths(); o.AddPaths(ps as any, open ? Clipper.JoinType.jtRound : Clipper.JoinType.jtMiter, open ? Clipper.EndType.etOpenRound : Clipper.EndType.etClosedPolygon); o.Execute(out, by * CM); return out }
const area = (p: Poly) => Clipper.Clipper.Area(p as any) / CM / CM
const ccw = (p: Poly) => area(p) < 0 ? p.slice().reverse() : p
const clean = (p: Poly, d = 12) => Clipper.Clipper.CleanPolygon(p as any, d) as unknown as Poly
const mid = (p: Poly): P => ({ X: p.reduce((s, q) => s + q.X, 0) / p.length, Y: p.reduce((s, q) => s + q.Y, 0) / p.length })
const inside = (q: P, ps: Poly[]) => { let n = 0; for (const p of ps) if (Clipper.Clipper.PointInPolygon(q as any, p as any) !== 0) n += Clipper.Clipper.Orientation(p as any) ? 1 : -1; return n > 0 }
/** The part of the shapes around a point: looking through the whole map each time takes a minute. */
const nearby = (ps: Poly[]) => { const seen = new Map<string, Poly[]>(), C = 10000; return (q: P) => { const i = Math.floor(q.X / C), j = Math.floor(q.Y / C), k = i + ',' + j; let got = seen.get(k); if (!got) seen.set(k, got = op(ctIntersection, ps, [ccw([{ X: i * C - 3000, Y: j * C - 3000 }, { X: (i + 1) * C + 3000, Y: j * C - 3000 }, { X: (i + 1) * C + 3000, Y: (j + 1) * C + 3000 }, { X: i * C - 3000, Y: (j + 1) * C + 3000 }])])); return got } }
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const dm = (v: number) => Math.round(v / 10), flat = (p: Poly) => p.flatMap((q) => [dm(q.X), dm(q.Y)])

/** Joins the ways of a relation into closed rings. */
function rings(ways: Poly[]): Poly[] {
    const left = ways.map((w) => w.slice()), out: Poly[] = [], same = (a: P, b: P) => a.X === b.X && a.Y === b.Y
    while (left.length) {
        const r = left.pop()!
        for (let go = true; go && !same(r[0], r.at(-1)!);) { go = false; for (let i = 0; i < left.length; i++) { const w = left[i]; if (same(w[0], r.at(-1)!)) r.push(...w.slice(1)); else if (same(w.at(-1)!, r.at(-1)!)) r.push(...w.slice(0, -1).reverse()); else continue; left.splice(i, 1); go = true; break } }
        if (r.length > 3 && same(r[0], r.at(-1)!)) out.push(ccw(r.slice(0, -1)))
    }
    return out
}
const outline = (e: any): Poly[] => e.type === 'relation' ? rings(e.members.filter((m: any) => m.role !== 'inner' && m.geometry).map((m: any) => m.geometry.map(at))) : e.geometry?.length > 3 ? rings([e.geometry.map(at)]) : []
const under = (t: any) => t.tunnel && t.tunnel !== 'no' || +t.layer < 0 || t.location === 'underground'

// Sea: everything west of the coast
const coast = els.filter((e) => e.tags?.natural === 'coastline' && e.geometry[0].lon < 72.83) // the docks in the east lie outside the map
    .map((e) => e.geometry.map(at) as Poly)
let shore = coast.shift()!
for (let go = true; go;) { go = false; coast.forEach((w, i) => { const a = shore[0], b = shore.at(-1)!; if (w[0].X === b.X && w[0].Y === b.Y) shore = shore.concat(w.slice(1)); else if (w.at(-1)!.X === a.X && w.at(-1)!.Y === a.Y) shore = w.concat(shore.slice(1)); else return; coast.splice(i, 1); go = true }) }
if (shore[0].Y > shore.at(-1)!.Y) shore.reverse() // north to south
const FAR = 400000, sea = op(ctUnion, [ccw([{ X: -FAR, Y: shore[0].Y }, ...shore, { X: -FAR, Y: shore.at(-1)!.Y }])])
const land = op(ctDifference, [FRAME], sea)

// Buildings
const FLAT = new Set(['roof', 'canopy', 'carport', 'construction', 'ruins'])
const near = (p: P, line: Poly) => { let d = Infinity; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], vx = b.X - a.X, vy = b.Y - a.Y, t = Math.max(0, Math.min(1, ((p.X - a.X) * vx + (p.Y - a.Y) * vy) / (vx * vx + vy * vy || 1))); d = Math.min(d, Math.hypot(p.X - a.X - t * vx, p.Y - a.Y - t * vy)) } return d / CM }
const TINT = [['d9c7a0', 'c9b188', 'b9a37e', 'd3bfa3', 'a8957a'], ['f0e4c8', 'e8d9b5', 'f3ead8', 'e3cfae', 'd9dcd0'], ['c98f6f', '8fae9f', 'd1b06c', 'b87f7a', '9fb0bd', 'd8c6a0'], ['aeb6ba', 'c4c0b6', '9da9af', 'd0ccc2'], ['d8c9ad', 'c7a58c', 'b9c0b2', 'e0cfa6', 'c4b5a6']]
/** Buildings everybody knows: floors, style. */
const OWN: [RegExp, number, number][] = [[/^Bombay Stock Exchange/, 28, 3], [/^Chhatrapati Shivaji Maharaj Terminus|^Mumbai CSMT/, 4, 0], [/Rajabai/, 1, 0], [/^Mantralaya/, 7, 4], [/^Churchgate railway/, 3, 4]]
const homes: { p: Poly; floors: number; style: number; tint: string; name?: string; grand?: boolean }[] = []
for (const e of els) {
    if (!e.tags?.building || FLAT.has(e.tags.building) || under(e.tags)) continue
    for (const ring of outline(e)) {
        const p = clean(ring, 20), a = Math.abs(area(p)); if (p.length < 3 || a < 9 || !inside(mid(p), [ccw(FRAME)])) continue
        const c = mid(p), toSea = near(c, shore), given = parseFloat(e.tags['building:levels']) || parseFloat(e.tags.height) / 3.4
        const floors = Math.max(1, Math.min(45, Math.round(given || (a < 35 ? 1 : a < 90 ? 1 + rnd() * 2 : toSea < 130 ? 5 + rnd() : 3 + rnd() * 3))))
        const style = floors > 9 ? 3 : toSea < 170 ? 1 : a > 700 ? (rnd() < 0.8 ? 0 : 3) : c.X > 10000 ? [0, 2, 2, 4, 0][Math.floor(rnd() * 5)] : [4, 1, 4, 0][Math.floor(rnd() * 4)]
        const name: string = e.tags['name:en'] || e.tags.name || '', old = /Terminus|Post Office|Court|University|Railway|railway|Asiatic|Cathedral|High School|Museum|Municipal/.test(name)
        const own = OWN.find(([n]) => n.test(name)); if (own) console.log('own', name, own[1])
        homes.push({ p: ccw(p), floors: own?.[1] ?? (e.tags.building === 'stadium' ? 4 : old ? Math.min(floors, 4) : floors), style: own?.[2] ?? (e.tags.building === 'stadium' ? 4 : old ? 0 : style), tint: TINT[old ? 0 : style][Math.floor(rnd() * TINT[old ? 0 : style].length) % 4], name, grand: old || !!own || e.tags.building === 'stadium' })
    }
}

// Roads
const WIDE: Record<string, number> = { trunk: 13, primary: 11, secondary: 9.5, tertiary: 8, unclassified: 7, residential: 6.5, living_street: 5.5, service: 4.5, primary_link: 7, secondary_link: 6.5, tertiary_link: 6 }
const ways = els.filter((e) => e.type === 'way' && WIDE[e.tags?.highway] && !under(e.tags) && e.geometry.length > 1)
const uses = new Map<number, number>(); for (const w of ways) w.nodes.forEach((n: number, i: number) => uses.set(n, (uses.get(n) || 0) + (i === 0 || i === w.nodes.length - 1 ? 1 : 2)))
const roads = ways.map((w) => { const l = parseInt(w.tags.lanes), two = w.tags.oneway !== 'yes'; return { p: w.geometry.map(at) as Poly, w: l ? Math.max(5, l * 3.3) : WIDE[w.tags.highway], name: w.tags['name:en'] || w.tags.name || '', kind: w.tags.highway as string, two, joints: w.nodes.map((n: number) => uses.get(n)! > 2) as boolean[] } })
const big = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link'])
const buffer = (rs: typeof roads) => op(ctUnion, rs.flatMap((r) => grow([r.p], r.w / 2, true)))
const pick = (f: (t: any) => boolean) => op(ctUnion, els.filter((e) => e.tags && f(e.tags) && !e.tags.building).flatMap(outline))
const rails = els.filter((e) => e.type === 'way' && e.tags?.railway === 'rail' && !under(e.tags)).map((e) => e.geometry.map(at) as Poly)
const pitches = pick((t) => t.leisure === 'pitch' && t.sport !== 'swimming')
// Azad Maidan is not in the download: its rough outline, read off the empty space between the streets
const AZAD: Poly = ccw([[925, 45], [1080, 60], [1230, 175], [1120, 280], [980, 285], [950, 180]].map(([x, y]) => ({ X: nw.X + x * 108.6, Y: nw.Y + y * 108.6 })).map((p) => ({ X: Math.round(p.X), Y: Math.round(p.Y) })))
const greens = op(ctUnion, [AZAD, ...grow(grow(pitches, 14), -9), ...pick((t) => ['garden', 'park', 'track', 'sports_centre', 'stadium'].includes(t.leisure) || ['grass', 'recreation_ground'].includes(t.landuse) || ['grassland', 'scrub', 'wood'].includes(t.natural))])

// OpenStreetMap has few of the houses in the old lanes: fill the gaps along the streets.
const mapped = homes.length, hall = [...homes.map((h) => h.p)]
{
    const shut = [...grow(op(ctUnion, hall), 1.2), ...grow(greens, 6), ...grow(op(ctUnion, rails.flatMap((r) => grow([r], 2.4, true))), 5), ...grow(pick((t) => t.amenity === 'parking' || t.landuse === 'railway' || t.leisure === 'swimming_pool' || t.landuse === 'military'), 1), ...grow(buffer(roads), 1.7), ...grow(sea, 14)]
    const grid = new Map<string, Poly[]>(), cells = (p: Poly) => { const c = Clipper.Clipper.GetBounds([p] as any) as any, out: string[] = []; for (let i = Math.floor(c.left / 4000); i <= Math.floor(c.right / 4000); i++) for (let j = Math.floor(c.top / 4000); j <= Math.floor(c.bottom / 4000); j++) out.push(i + ',' + j); return out }
    const closed = nearby(op(ctUnion, shut))
    const fits = (p: Poly) => { if (!p.every((q) => inside(q, [ccw(FRAME)]) && !inside(q, closed(q))) || op(ctIntersection, [p], closed(p[0])).length) return false; const wide = grow([p], 0.4), others = [...new Set(cells(p).flatMap((c) => grid.get(c) || []))]; return !others.length || !op(ctIntersection, wide, others).length }
    for (const r of roads) {
        if (r.kind === 'service' && !r.name || r.kind.endsWith('link')) continue
        for (const s of [-1, 1]) along(r.p, 5, (q, nx, ny) => {
            for (const [w, d] of [[17, 15], [12, 12], [8, 9]]) {
                const near0 = r.w / 2 + 2.6, ux = ny, uy = -nx, c = (a: number, b: number): P => ({ X: Math.round(q.X + (nx * s * b + ux * a) * CM), Y: Math.round(q.Y + (ny * s * b + uy * a) * CM) })
                const p = ccw([c(-w / 2, near0), c(w / 2, near0), c(w / 2, near0 + d), c(-w / 2, near0 + d)])
                if (!fits(p)) continue
                for (const k of cells(p)) grid.set(k, [...(grid.get(k) || []), p])
                const style = [0, 2, 2, 4, 4][Math.floor(rnd() * 5)]; homes.push({ p, floors: 3 + Math.floor(rnd() * 3), style, tint: TINT[style][Math.floor(rnd() * TINT[style].length)] }); break
            }
        })
    }
}
const walls = op(ctUnion, homes.map((h) => h.p)), keepOff = grow(walls, 0.9)
// Small lanes make room for houses; main roads only when that leaves them open.
const road = op(ctIntersection, op(ctUnion, op(ctDifference, buffer(roads), keepOff), op(ctDifference, buffer(roads.filter((r) => big.has(r.kind)).map((r) => ({ ...r, w: Math.min(r.w, 6) }))), walls)), land)

// Ground
const floor = op(ctDifference, land, road)
const ballast = op(ctIntersection, op(ctUnion, rails.flatMap((r) => grow([r], 2.4, true))), floor)
let rest = op(ctDifference, floor, ballast)
const worn = op(ctUnion, [...pitches.filter((p) => Math.abs(area(p)) < 1500).flatMap((p) => grow([p], -1.5)), ...grow([[mid(AZAD), { X: mid(AZAD).X + 500, Y: mid(AZAD).Y + 2200 }]], 1.6, true), ...els.filter((e) => e.type === 'way' && ['footway', 'path', 'pedestrian'].includes(e.tags?.highway) && !under(e.tags)).flatMap((e) => grow([e.geometry.map(at)], 1.3, true))])
const dirt = op(ctIntersection, op(ctIntersection, worn, greens), rest), green = op(ctDifference, op(ctIntersection, greens, rest), dirt)
const paved = op(ctDifference, op(ctDifference, rest, greens), [])

// Trees, lamps
const things: number[][] = [], taken = new Map<string, P[]>()
const free = (q: P, gap: number) => { const k = (i: number, j: number) => `${Math.floor(q.X / 1000) + i},${Math.floor(q.Y / 1000) + j}`; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const o of taken.get(k(i, j)) || []) if (Math.hypot(o.X - q.X, o.Y - q.Y) < gap * CM) return false; const own = k(0, 0); taken.set(own, [...(taken.get(own) || []), q]); return true }
const wideWalls = nearby(grow(walls, 1.6)), wideRoad = nearby(grow(road, 0.45)), floors = nearby(floor), gravel = nearby(ballast)
const put = (q: P, kind: number, gap: number, turn = 0) => { if (inside(q, floors(q)) && !inside(q, wideWalls(q)) && !inside(q, wideRoad(q)) && !inside(q, gravel(q)) && free(q, gap)) things.push([dm(q.X), dm(q.Y), kind, Math.round(turn * 100)]) }
function along(p: Poly, every: number, f: (q: P, nx: number, ny: number, i: number) => void) { let left = every / 2, n = 0; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], len = Math.hypot(b.X - a.X, b.Y - a.Y) / CM, ux = (b.X - a.X) / len / CM, uy = (b.Y - a.Y) / len / CM; while (left < len) { f({ X: a.X + ux * left * CM, Y: a.Y + uy * left * CM }, -uy, ux, n++); left += every } left -= len } }
for (const e of els) if (e.type === 'node' && e.tags?.natural === 'tree') put(at(e), 0, 3)
for (const r of roads) {
    if (r.kind === 'service' || r.kind.endsWith('link')) continue
    const side = (d: number, kind: number, every: number, chance: number, gap: number) => along(r.p, every, (q, nx, ny) => { for (const s of [-1, 1]) if (rnd() < chance) put({ X: Math.round(q.X + nx * s * d * CM), Y: Math.round(q.Y + ny * s * d * CM) }, kind, gap, Math.atan2(-nx * s, -ny * s)) })
    side(r.w / 2 + 0.95, 1, 32, 0.9, 14); side(r.w / 2 + 1.35, near(r.p[0], shore) < 60 ? 2 : 0, 13, big.has(r.kind) ? 0.6 : 0.35, 6)
}
for (const g of green) along(g, 9, (q, nx, ny) => { if (rnd() < 0.5) put({ X: Math.round(q.X - nx * 200), Y: Math.round(q.Y - ny * 200) }, 0, 6) })

// Tiles
const tiles = []
for (let x = Math.floor(nw.X / CM / TILE); x * TILE * CM < se.X; x++) for (let z = Math.floor(nw.Y / CM / TILE); z * TILE * CM < se.Y; z++) {
    const s = TILE * CM, box: Poly[] = [ccw([{ X: x * s, Y: z * s }, { X: (x + 1) * s, Y: z * s }, { X: (x + 1) * s, Y: (z + 1) * s }, { X: x * s, Y: (z + 1) * s }])], here = (X: number, Y: number) => Math.floor(X / s) === x && Math.floor(Y / s) === z
    const cut = (ps: Poly[]) => shapes(ps, box).map((e: any) => [clean(e.outer, 5), ...(e.holes || []).map((h: Poly) => clean(h, 5))].filter((r) => r.length > 2).map(flat)).filter((r) => r.length && r[0].length > 5)
    const t = { x, z, road: cut(road), paved: cut(paved), green: cut(green), dirt: cut(dirt), ballast: cut(ballast), homes: homes.filter((h) => { const c = mid(h.p); return here(c.X, c.Y) }).map((h) => ({ p: flat(h.p), f: h.floors, s: h.style, c: h.tint, ...(h.grand && { g: 1 }) })), things: things.filter((o) => here(o[0] * 10, o[1] * 10)) }
    if (t.road.length + t.paved.length + t.green.length + t.homes.length) tiles.push(t)
}
const PLACES: [string, string | RegExp][] = [['Churchgate Station', 'Churchgate railway station'], ['GPO', /General Post Office/], ['Town Hall', /Asiatic Society/], ['Oval Maidan', 'Oval Maidan'], ['Cross Maidan', /^Cross Maidan/], ['Horniman Circle', /Horniman Circle/], ['Brabourne Stadium', /Brabourne/], ['Wankhede Stadium', /Wankhede/], ['Hutatma Chowk', 'Hutatma Chowk'], ['Rajabai Tower', /Rajabai/], ['St Thomas Cathedral', /St Thomas Cathedral/]]
const places = [{ name: 'CSMT', x: 7180, z: -5880 }, /* the front with the garden: in the download it is one piece with the train shed */ { name: 'Azad Maidan', x: dm(mid(AZAD).X), z: dm(mid(AZAD).Y) }, { name: 'Marine Drive', x: dm(shore[Math.floor(shore.length / 2)].X), z: dm(shore[Math.floor(shore.length / 2)].Y) }, ...PLACES.flatMap(([label, name]) => { const e = [...els].sort((a, b) => +!!b.tags?.building - +!!a.tags?.building).find((x) => x.tags?.name && (typeof name === 'string' ? x.tags.name === name || x.tags['name:en'] === name : name.test(x.tags['name:en'] || x.tags.name))); if (!e) { console.log('no', label); return [] } const c = e.type === 'node' ? at(e) : e.type === 'relation' ? mid(outline(e).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0]) : mid(e.geometry.map(at)); return [{ name: label, x: dm(c.X), z: dm(c.Y) }] })]
    .filter((p) => p.x > dm(nw.X) && p.x < dm(se.X) && p.z > dm(nw.Y) && p.z < dm(se.Y))
const signals = els.filter((e) => e.type === 'node' && e.tags?.highway === 'traffic_signals').map((e) => at(e)).map((p) => [dm(p.X), dm(p.Y)])
const city = { credit: '© OpenStreetMap contributors', tile: TILE, frame: [dm(nw.X), dm(nw.Y), dm(se.X), dm(se.Y)], shore: flat(shore.filter((p) => p.Y > nw.Y - 60000 && p.Y < se.Y + 60000)), rails: rails.map(flat), signals, places, roads: roads.map((r) => ({ p: flat(r.p), w: Math.round(r.w * 10), n: r.name, k: r.kind, two: r.two ? 1 : 0, j: r.joints.map(Number) })), tiles }
fs.writeFileSync(new URL('../public/city.json', import.meta.url), JSON.stringify(city))
const openRoad = nearby(road)
const blocked = roads.filter((r) => big.has(r.kind)).map((r) => { let n = 0, bad = 0; along(r.p, 4, (q) => { n++; if (inside(q, land) && !inside(q, openRoad(q))) bad++ }); return [bad, r.name] as const }).filter((r) => r[0])
console.log({ mapped, homes: homes.length, sqkm: land.reduce((s, p) => s + area(p), 0) / 1e6, roads: roads.length, tiles: tiles.length, things: things.length, places: places.map((p) => p.name).join(', '), km: Math.round(roads.reduce((s, r) => s + r.p.slice(1).reduce((t, p, i) => t + Math.hypot(p.X - r.p[i].X, p.Y - r.p[i].Y), 0), 0) / CM / 100) / 10, blocked, MB: fs.statSync(new URL('../public/city.json', import.meta.url)).size / 1e6 })
