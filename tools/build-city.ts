/**
 * Turns the OpenStreetMap downloads (data/osm.json and osm-north.json, made with data/q.txt and q-north.txt) into public/city.json. Run: npm run city
 * On the ground 1 unit is 1 m, x is east and z is south. In the file every number is in tenths of a metre.
 */
import fs from 'node:fs'
import Clipper from 'clipper-lib'

type P = { X: number; Y: number }; type Poly = P[]; type Shape = { outer: Poly; holes: Poly[] }
const LAT = 18.9345, LON = 72.82875, CM = 100, TILE = 140
const kx = 111320 * Math.cos(LAT * Math.PI / 180) * CM, kz = 110700 * CM
const at = (g: { lat: number; lon: number }): P => ({ X: Math.round((g.lon - LON) * kx), Y: Math.round(-(g.lat - LAT) * kz) })
const els: any[] = [], had = new Set<string>()
for (const f of ['osm', 'osm-north']) for (const e of JSON.parse(fs.readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8')).elements) { const k = e.type + e.id; if (!had.has(k)) { had.add(k); els.push(e) } }
/** The map is two boxes: Marine Drive to CSMT, and from there along the railway to Mumbai Central. They overlap a little. */
const BOXES = [[18.9275, 72.8205, 18.9415, 72.8370], [18.9385, 72.8120, 18.9735, 72.8262]].map(([S, W, N, E]) => ({ nw: at({ lat: N, lon: W }), se: at({ lat: S, lon: E }) }))
const nw: P = { X: Math.min(...BOXES.map((b) => b.nw.X)), Y: Math.min(...BOXES.map((b) => b.nw.Y)) }, se: P = { X: Math.max(...BOXES.map((b) => b.se.X)), Y: Math.max(...BOXES.map((b) => b.se.Y)) }
const { ctUnion, ctDifference, ctIntersection } = Clipper.ClipType as any, { ptSubject, ptClip } = Clipper.PolyType as any, { pftNonZero } = Clipper.PolyFillType as any

const FRAME_OF = (b: { nw: P; se: P }): Poly => [b.nw, { X: b.se.X, Y: b.nw.Y }, b.se, { X: b.nw.X, Y: b.se.Y }]
const op = (type: number, a: Poly[], b: Poly[] = []): Poly[] => { const c = new Clipper.Clipper(), out: any = new Clipper.Paths(); c.AddPaths(a as any, ptSubject, true); if (b.length) c.AddPaths(b as any, ptClip, true); c.Execute(type, out, pftNonZero, pftNonZero); return out }
const shapes = (a: Poly[], b: Poly[]): Shape[] => { const c = new Clipper.Clipper(), t = new Clipper.PolyTree(); c.AddPaths(a as any, ptSubject, true); c.AddPaths(b as any, ptClip, true); c.Execute(ctIntersection, t, pftNonZero, pftNonZero); return (Clipper.JS.PolyTreeToExPolygons(t) as any[]) }
const grow = (ps: Poly[], by: number, open = false): Poly[] => { const o = new Clipper.ClipperOffset(2, 12), out: any = new Clipper.Paths(); o.AddPaths(ps as any, open ? Clipper.JoinType.jtRound : Clipper.JoinType.jtMiter, open ? Clipper.EndType.etOpenRound : Clipper.EndType.etClosedPolygon); o.Execute(out, by * CM); return out }
const area = (p: Poly) => Clipper.Clipper.Area(p as any) / CM / CM
const ccw = (p: Poly) => area(p) < 0 ? p.slice().reverse() : p
const clean = (p: Poly, d = 12) => Clipper.Clipper.CleanPolygon(p as any, d) as unknown as Poly
const mid = (p: Poly): P => ({ X: p.reduce((s, q) => s + q.X, 0) / p.length, Y: p.reduce((s, q) => s + q.Y, 0) / p.length })
const inside = (q: P, ps: Poly[]) => { let n = 0; for (const p of ps) if (Clipper.Clipper.PointInPolygon(q as any, p as any) !== 0) n += Clipper.Clipper.Orientation(p as any) ? 1 : -1; return n > 0 }
/** The part of the shapes around a point: looking through the whole map each time takes a minute. */
const nearby = (ps: Poly[]) => {
    const cell = (from: (i: number, j: number) => Poly[], C: number, rim: number) => { const seen = new Map<string, Poly[]>(); return (i: number, j: number) => { const k = i + ',' + j; let got = seen.get(k); if (!got) seen.set(k, got = op(ctIntersection, from(i, j), [ccw([{ X: i * C - rim, Y: j * C - rim }, { X: (i + 1) * C + rim, Y: j * C - rim }, { X: (i + 1) * C + rim, Y: (j + 1) * C + rim }, { X: i * C - rim, Y: (j + 1) * C + rim }])])); return got } }
    const wide = cell(() => ps, 80000, 4000), fine = cell((i, j) => wide(Math.floor(i / 8), Math.floor(j / 8)), 10000, 3000); return (q: P) => fine(Math.floor(q.X / 10000), Math.floor(q.Y / 10000)) // first large pieces, then small ones out of those
}
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const FRAMES = op(ctUnion, BOXES.map((b) => ccw(FRAME_OF(b))))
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
const coast = els.filter((e) => e.tags?.natural === 'coastline' && e.geometry[0].lon < 72.829) // the docks in the east lie outside the map
    .map((e) => e.geometry.map(at) as Poly)
let shore = coast.shift()!
for (let go = true; go;) { go = false; coast.forEach((w, i) => { const a = shore[0], b = shore.at(-1)!; if (w[0].X === b.X && w[0].Y === b.Y) shore = shore.concat(w.slice(1)); else if (w.at(-1)!.X === a.X && w.at(-1)!.Y === a.Y) shore = w.concat(shore.slice(1)); else return; coast.splice(i, 1); go = true }) }
if (shore[0].Y > shore.at(-1)!.Y) shore.reverse() // north to south
const FAR = 400000, sea = op(ctUnion, [ccw([{ X: -FAR, Y: shore[0].Y }, ...shore, { X: -FAR, Y: shore.at(-1)!.Y }])])
const land = op(ctDifference, FRAMES, sea)

// Mumbai Central: the game builds the hall itself, where it really stands, and keeps the forecourt open
const HALL = els.find((e) => e.tags?.name === 'Mumbai Central Ticket Hall').geometry.map(at) as Poly
const front = HALL.slice(1).map((b, i) => [HALL[i], b]).filter(([a, b]) => Math.hypot(b.X - a.X, b.Y - a.Y) > 6000).sort((a, b) => b[0].Y + b[1].Y - a[0].Y - a[1].Y)[0].sort((a, b) => a.X - b.X) // its long side in the south
const fx = (front[1].X - front[0].X), fy = (front[1].Y - front[0].Y), fl = Math.hypot(fx, fy), spot = (along: number, out: number): P => ({ X: Math.round(front[0].X + fx / fl * along * CM - fy / fl * out * CM), Y: Math.round(front[0].Y + fy / fl * along * CM + fx / fl * out * CM) }), wideFront = fl / CM
const PLAZA = ccw([spot(-6, -66), spot(wideFront + 16, -66), spot(wideFront + 22, 30), spot(-6, 30)])
const rails = els.filter((e) => e.type === 'way' && e.tags?.railway === 'rail' && !under(e.tags)).map((e) => e.geometry.map(at) as Poly)
const northRails = op(ctUnion, rails.filter((r) => r[0].Y < BOXES[0].nw.Y + 9000).flatMap((r) => grow([r], 2, true)))
const platforms = els.filter((e) => e.tags?.railway === 'platform' && e.type === 'way' && e.geometry.length > 3).map((e) => ccw(clean(e.geometry.map(at), 20))).filter((p) => p.length > 2)
const lineGround = [...northRails, ...platforms, PLAZA]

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
        const p = clean(ring, 20), a = Math.abs(area(p)); if (p.length < 3 || a < 9 || !inside(mid(p), FRAMES)) continue
        if (mid(p).Y < BOXES[0].nw.Y && op(ctIntersection, [ccw(p)], lineGround).some((q) => Math.abs(area(q)) > 4)) continue // sheds over the tracks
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
const beach = op(ctUnion, els.filter((e) => e.tags?.natural === 'beach' || e.tags?.natural === 'sand').flatMap(outline))
const pitches = pick((t) => t.leisure === 'pitch' && t.sport !== 'swimming')
// Azad Maidan is not in the download: its rough outline, read off the empty space between the streets
const AZAD: Poly = ccw([[925, 45], [1080, 60], [1230, 175], [1120, 280], [980, 285], [950, 180]].map(([x, y]) => ({ X: BOXES[0].nw.X + x * 108.6, Y: BOXES[0].nw.Y + y * 108.6 })).map((p) => ({ X: Math.round(p.X), Y: Math.round(p.Y) })))
const greens = op(ctDifference, op(ctUnion, [AZAD, ...beach, ...grow(grow(pitches, 14), -9), ...pick((t) => ['garden', 'park', 'track', 'sports_centre', 'stadium'].includes(t.leisure) || ['grass', 'recreation_ground'].includes(t.landuse) || ['grassland', 'scrub', 'wood'].includes(t.natural))]), [PLAZA])

// OpenStreetMap has few of the houses in the old lanes: fill the gaps along the streets.
const mapped = homes.length, hall = [...homes.map((h) => h.p)]
{
    const shut = [PLAZA, ...grow(platforms, 3), ...grow(op(ctUnion, hall), 1.2), ...grow(greens, 6), ...grow(op(ctUnion, rails.flatMap((r) => grow([r], 2.4, true))), 5), ...grow(pick((t) => t.amenity === 'parking' || t.landuse === 'railway' || t.leisure === 'swimming_pool' || t.landuse === 'military'), 1), ...grow(buffer(roads), 1.7), ...grow(sea, 14)]
    const grid = new Map<string, Poly[]>(), cells = (p: Poly) => { const c = Clipper.Clipper.GetBounds([p] as any) as any, out: string[] = []; for (let i = Math.floor(c.left / 4000); i <= Math.floor(c.right / 4000); i++) for (let j = Math.floor(c.top / 4000); j <= Math.floor(c.bottom / 4000); j++) out.push(i + ',' + j); return out }
    const closed = nearby(op(ctUnion, shut))
    const fits = (p: Poly) => { if (!p.every((q) => inside(q, FRAMES) && !inside(q, closed(q))) || op(ctIntersection, [p], closed(p[0])).length) return false; const wide = grow([p], 0.4), others = [...new Set(cells(p).flatMap((c) => grid.get(c) || []))]; return !others.length || !op(ctIntersection, wide, others).length }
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
const worn = op(ctUnion, [...beach, ...pitches.filter((p) => Math.abs(area(p)) < 1500).flatMap((p) => grow([p], -1.5)), ...grow([[mid(AZAD), { X: mid(AZAD).X + 500, Y: mid(AZAD).Y + 2200 }]], 1.6, true), ...els.filter((e) => e.type === 'way' && ['footway', 'path', 'pedestrian'].includes(e.tags?.highway) && !under(e.tags)).flatMap((e) => grow([e.geometry.map(at)], 1.3, true))])
const dirt = op(ctIntersection, op(ctIntersection, worn, greens), rest), green = op(ctDifference, op(ctIntersection, greens, rest), dirt)
const paved = op(ctDifference, op(ctDifference, rest, greens), [])

// Trees, lamps
const things: number[][] = [], taken = new Map<string, P[]>()
const free = (q: P, gap: number) => { const k = (i: number, j: number) => `${Math.floor(q.X / 1000) + i},${Math.floor(q.Y / 1000) + j}`; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const o of taken.get(k(i, j)) || []) if (Math.hypot(o.X - q.X, o.Y - q.Y) < gap * CM) return false; const own = k(0, 0); taken.set(own, [...(taken.get(own) || []), q]); return true }
const wideWalls = nearby(grow(walls, 1.6)), wideRoad = nearby(grow(road, 0.45)), floors = nearby(floor), gravel = nearby(ballast)
const quiet = op(ctUnion, [PLAZA, ...grow(platforms, 1.2)])
const put = (q: P, kind: number, gap: number, turn = 0) => { if (inside(q, floors(q)) && !inside(q, wideWalls(q)) && !inside(q, wideRoad(q)) && !inside(q, gravel(q)) && !inside(q, quiet) && free(q, gap)) things.push([dm(q.X), dm(q.Y), kind, Math.round(turn * 100)]) }
function along(p: Poly, every: number, f: (q: P, nx: number, ny: number, i: number) => void) { let left = every / 2, n = 0; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], len = Math.hypot(b.X - a.X, b.Y - a.Y) / CM, ux = (b.X - a.X) / len / CM, uy = (b.Y - a.Y) / len / CM; while (left < len) { f({ X: a.X + ux * left * CM, Y: a.Y + uy * left * CM }, -uy, ux, n++); left += every } left -= len } }
for (const e of els) if (e.type === 'node' && e.tags?.natural === 'tree') put(at(e), 0, 3)
for (const r of roads) {
    if (r.kind === 'service' || r.kind.endsWith('link')) continue
    const side = (d: number, kind: number, every: number, chance: number, gap: number) => along(r.p, every, (q, nx, ny) => { for (const s of [-1, 1]) if (rnd() < chance) put({ X: Math.round(q.X + nx * s * d * CM), Y: Math.round(q.Y + ny * s * d * CM) }, kind, gap, Math.atan2(-nx * s, -ny * s)) })
    side(r.w / 2 + 0.95, 1, 32, 0.9, 14); side(r.w / 2 + 1.35, near(r.p[0], shore) < 60 ? 2 : 0, 13, big.has(r.kind) ? 0.6 : 0.35, 6)
}
for (const g of green) along(g, 9, (q, nx, ny) => { if (rnd() < 0.5) put({ X: Math.round(q.X - nx * 200), Y: Math.round(q.Y - ny * 200) }, 0, 6) })

// Tiles
const tiles = [], columns = new Map<Poly[], { x: number; part: Poly[] }>()
/** One column of tiles out of the map, kept while that column is being cut. */
const column = (ps: Poly[], x: number) => { let c = columns.get(ps); if (c?.x !== x) { const s = TILE * CM; columns.set(ps, c = { x, part: op(ctIntersection, ps, [ccw([{ X: x * s, Y: nw.Y - s }, { X: (x + 1) * s, Y: nw.Y - s }, { X: (x + 1) * s, Y: se.Y + s }, { X: x * s, Y: se.Y + s }])]) }) } return c!.part }
for (let x = Math.floor(nw.X / CM / TILE); x * TILE * CM < se.X; x++) for (let z = Math.floor(nw.Y / CM / TILE); z * TILE * CM < se.Y; z++) {
    const s = TILE * CM, box: Poly[] = [ccw([{ X: x * s, Y: z * s }, { X: (x + 1) * s, Y: z * s }, { X: (x + 1) * s, Y: (z + 1) * s }, { X: x * s, Y: (z + 1) * s }])], here = (X: number, Y: number) => Math.floor(X / s) === x && Math.floor(Y / s) === z
    const cut = (ps: Poly[]) => shapes(column(ps, x), box).map((e: any) => [clean(e.outer, 5), ...(e.holes || []).map((h: Poly) => clean(h, 5))].filter((r) => r.length > 2).map(flat)).filter((r) => r.length && r[0].length > 5)
    const t = { x, z, road: cut(road), paved: cut(paved), green: cut(green), dirt: cut(dirt), ballast: cut(ballast), homes: homes.filter((h) => { const c = mid(h.p); return here(c.X, c.Y) }).map((h) => ({ p: flat(h.p), f: h.floors, s: h.style, c: h.tint, ...(h.grand && { g: 1 }) })), things: things.filter((o) => here(o[0] * 10, o[1] * 10)) }
    if (t.road.length + t.paved.length + t.green.length + t.dirt.length + t.homes.length) tiles.push(t)
}
const PLACES: [string, string | RegExp][] = [['Churchgate Station', 'Churchgate railway station'], ['GPO', /General Post Office/], ['Town Hall', /Asiatic Society/], ['Oval Maidan', 'Oval Maidan'], ['Cross Maidan', /^Cross Maidan/], ['Horniman Circle', /Horniman Circle/], ['Brabourne Stadium', /Brabourne/], ['Wankhede Stadium', /Wankhede/], ['Hutatma Chowk', 'Hutatma Chowk'], ['Rajabai Tower', /Rajabai/], ['St Thomas Cathedral', /St Thomas Cathedral/], ['Marine Lines', 'Marine Lines'], ['Charni Road', 'Charni Road'], ['Grant Road', 'Grant Road'], ['Taraporewala Aquarium', /Taraporewala/], ['August Kranti Maidan', /August Kranti/]]
const places = [{ name: 'Mumbai Central', x: dm(spot(wideFront / 2, 14).X), z: dm(spot(wideFront / 2, 14).Y) }, { name: 'CSMT', x: 7180, z: -5880 }, /* the front with the garden: in the download it is one piece with the train shed */ { name: 'Azad Maidan', x: dm(mid(AZAD).X), z: dm(mid(AZAD).Y) }, { name: 'Marine Drive', x: -5295, z: -1007 }, { name: 'Girgaon Chowpatty', x: -15900, z: -21750 }, ...PLACES.flatMap(([label, name]) => { const e = [...els].sort((a, b) => +!!b.tags?.building - +!!a.tags?.building).find((x) => x.tags?.name && (typeof name === 'string' ? x.tags.name === name || x.tags['name:en'] === name : name.test(x.tags['name:en'] || x.tags.name))); if (!e) { console.log('no', label); return [] } const c = e.type === 'node' ? at(e) : e.type === 'relation' ? mid(outline(e).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0]) : mid(e.geometry.map(at)); return [{ name: label, x: dm(c.X), z: dm(c.Y) }] })]
    .filter((p) => inside({ X: p.x * 10, Y: p.z * 10 }, FRAMES))

// The Western line: two tracks from Churchgate northwards, found in the net of rails
const lines = (() => {
    type N = { p: P; out: Map<number, number> }; const net = new Map<number, N>(), banned = new Set<number>()
    for (const e of els) if (e.type === 'way' && e.tags?.railway === 'rail' && (!under(e.tags) || e.tags.tunnel === 'building_passage')) e.nodes.forEach((n: number, i: number) => { const p = at(e.geometry[i]); if (!net.has(n)) net.set(n, { p, out: new Map() }); if (i) { const m = e.nodes[i - 1], a = net.get(m)!, d = Math.hypot(a.p.X - p.X, a.p.Y - p.Y) * (e.tags.service ? 1.6 : 1); a.out.set(n, d); net.get(n)!.out.set(m, d) } })
    const C = at({ lat: 18.9345, lon: 72.8273 }), ends = [...net].filter(([, n]) => n.out.size === 1)
    const starts = ends.filter(([, n]) => Math.hypot(n.p.X - C.X, n.p.Y - C.Y) < 15000).map(([k]) => k), goals = new Set(ends.filter(([, n]) => n.p.Y < at({ lat: 18.9835, lon: 0 }).Y).map(([k]) => k)); console.log('track ends', starts.length, goals.size)
    const find = () => { // by pieces of track, so that a train never turns back on itself at the points
        const cost = new Map<string, number>(), came = new Map<string, string>(), open: [number, string][] = []; for (const s of starts) if (!banned.has(s)) for (const n of net.get(s)!.out.keys()) { const k = s + '>' + n; cost.set(k, 0); open.push([0, k]) }
        while (open.length) {
            let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i; const [c, k] = open.splice(bi, 1)[0]; if (c > cost.get(k)!) continue; const [a, b] = k.split('>').map(Number), A = net.get(a)!.p, B = net.get(b)!
            if (goals.has(b)) { const out = [b]; let q: string | undefined = k; while (q) { out.unshift(+q.split('>')[0]); q = came.get(q) } return out }
            for (const [n, d] of B.out) { if (n === a || banned.has(n)) continue; const D = net.get(n)!.p, dot = ((B.p.X - A.X) * (D.X - B.p.X) + (B.p.Y - A.Y) * (D.Y - B.p.Y)) / (Math.hypot(B.p.X - A.X, B.p.Y - A.Y) * Math.hypot(D.X - B.p.X, D.Y - B.p.Y) || 1); if (dot < 0.9) continue; const to = b + '>' + n, t = c + d; if (t < (cost.get(to) ?? Infinity)) { cost.set(to, t); came.set(to, k); open.push([t, to]) } }
        }
        return null
    }
    const out: Poly[] = []; for (let i = 0; i < 2; i++) { const way = find(); if (!way) { console.log('no track', i); break } way.forEach((n) => banned.add(n)); out.push(way.map((n) => net.get(n)!.p)) } return out
})()
const STATIONS = ['Churchgate', 'Marine Lines', 'Charni Road', 'Grant Road', 'Mumbai Central'], stationAt = STATIONS.map((n) => { const c = els.filter((e) => e.type === 'node' && e.tags?.railway === 'station' && e.tags.name === n && e.tags.station !== 'subway').map(at); return { n, c } })
const clear = op(ctUnion, lines.flatMap((l) => grow([l], 1.9, true)))
const decks = platforms.filter((p) => inside(mid(p), FRAMES) && !inside(mid(HALL), [p])).flatMap((p) => op(ctDifference, [p], clear).filter((q) => Math.abs(area(q)) > 60)).map((p) => { const c = mid(p); let n = '', d = Infinity; for (const s of stationAt) for (const q of s.c) { const f = Math.hypot(q.X - c.X, q.Y - c.Y); if (f < d) { d = f; n = s.n } } return { p: flat(p), n: d < 50000 ? n : '' } })
for (const t of tiles) t.homes = t.homes.filter((h: { p: number[]; f: number }) => h.f > 3 || ![h.p].some((r) => { const q: Poly = []; for (let i = 0; i < r.length; i += 2) q.push({ X: r[i] * 10, Y: r[i + 1] * 10 }); return op(ctIntersection, [ccw(q)], clear).length }))
const crossings = roads.filter((r) => r.kind !== 'service' && r.w >= 5.5).flatMap((r) => r.p.slice(1).flatMap((b, i) => { const a = r.p[i]; return lines.flatMap((l, track) => l.slice(1).flatMap((d, k) => { const c = l[k], ex = b.X - a.X, ey = b.Y - a.Y, gx = d.X - c.X, gy = d.Y - c.Y, den = ex * gy - ey * gx; if (!den) return []; const t = ((c.X - a.X) * gy - (c.Y - a.Y) * gx) / den, u = ((c.X - a.X) * ey - (c.Y - a.Y) * ex) / den; if (t < 0 || t >= 1 || u < 0 || u >= 1) return []; const q = { X: a.X + ex * t, Y: a.Y + ey * t }; return inside(q, land) ? [[dm(q.X), dm(q.Y), Math.round(Math.atan2(ex, ey) * 100), Math.round(r.w * 10), track, r.two ? 1 : 0]] : [] })) }))
const sandy = (a: P, b: P) => beach.some((p) => near({ X: (a.X + b.X) / 2, Y: (a.Y + b.Y) / 2 }, [...p, p[0]]) < 14) ? 1 : 0
/** The piece of coast along the map. */
const bay = (() => { let i = shore.findIndex((p) => p.Y > -12000); let a = i, b = i; const on = (p?: P) => !!p && p.X > nw.X - 60000 && p.Y > nw.Y - 60000 && p.Y < se.Y + 60000; while (on(shore[a - 1])) a--; while (on(shore[b + 1])) b++; return shore.slice(a, b + 1) })()
const signals = els.filter((e) => e.type === 'node' && e.tags?.highway === 'traffic_signals').map((e) => at(e)).map((p) => [dm(p.X), dm(p.Y)])
const city = { credit: '© OpenStreetMap contributors', tile: TILE, frame: [dm(nw.X), dm(nw.Y), dm(se.X), dm(se.Y)], boxes: BOXES.map((b) => [dm(b.nw.X), dm(b.nw.Y), dm(b.se.X), dm(b.se.Y)]), shore: flat(bay), beach: bay.slice(1).map((b, i) => sandy(bay[i], b)), lines: lines.map(flat), platforms: decks, crossings, central: [dm(front[0].X), dm(front[0].Y), dm(front[1].X), dm(front[1].Y)], rails: rails.map(flat), signals, places, roads: roads.map((r) => ({ p: flat(r.p), w: Math.round(r.w * 10), n: r.name, k: r.kind, two: r.two ? 1 : 0, j: r.joints.map(Number) })), tiles }
fs.writeFileSync(new URL('../public/city.json', import.meta.url), JSON.stringify(city))
const openRoad = nearby(road)
console.log({ lines: lines.map((l) => l.length), decks: decks.map((d) => d.n).join(), crossings: crossings.length, bay: bay.length, sand: bay.slice(1).filter((b, i) => sandy(bay[i], b)).length, hall: wideFront })
const blocked = roads.filter((r) => big.has(r.kind)).map((r) => { let n = 0, bad = 0; along(r.p, 4, (q) => { n++; if (inside(q, land) && !inside(q, openRoad(q))) bad++ }); return [bad, r.name] as const }).filter((r) => r[0])
console.log({ mapped, homes: homes.length, sqkm: land.reduce((s, p) => s + area(p), 0) / 1e6, roads: roads.length, tiles: tiles.length, things: things.length, places: places.map((p) => p.name).join(', '), km: Math.round(roads.reduce((s, r) => s + r.p.slice(1).reduce((t, p, i) => t + Math.hypot(p.X - r.p[i].X, p.Y - r.p[i].Y), 0), 0) / CM / 100) / 10, blocked, MB: fs.statSync(new URL('../public/city.json', import.meta.url)).size / 1e6 })
