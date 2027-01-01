import type { Look } from './body.ts'

export type Who = 'dev' | 'arjun' | 'kabir' | 'meera' | 'riya'
/** Who one can play as. Only the face and the clothes differ. */
export const CAST: Record<Who, { name: string; look: Look }> = {
    dev: { name: 'Dev', look: { skin: 0xb98562, hair: 0x17110d, jacket: 0x5f2430, collar: 0xa9aeaa, shirt: 0xf4f6f6, trousers: 0xc4b7a4, shoes: 0x541a24, beard: 0.75 } },
    arjun: { name: 'Arjun', look: { skin: 0xc4926c, hair: 0x1d1512, shirt: 0x1f8a86, trousers: 0x2b3a5c, shoes: 0xe8e6e0, beard: 0, glasses: 0x17181a, face: { wide: 0.94, jaw: 0.92, nose: 0.9, brow: 0.9 } } },
    kabir: { name: 'Kabir', look: { skin: 0x8f5f3e, hair: 0x120d0b, style: 'curly', jacket: 0x3d5f8c, collar: 0x2c4568, shirt: 0xe8b23a, trousers: 0x25272c, shoes: 0x8a4a2a, beard: 0.3, moustache: true, face: { wide: 1.07, jaw: 1.09, nose: 1.25, brow: 1.45 } } },
    meera: { name: 'Meera', look: { skin: 0xc08a64, hair: 0x15100e, girl: true, style: 'long', kurta: true, trim: 0xe0b040, shirt: 0xd23f7c, trousers: 0xf3efe6, shoes: 0xb5793a, dupatta: 0xf0a93a, bindi: true, bangles: true, face: { wide: 0.98, jaw: 0.94, nose: 0.9, brow: 1 } } },
    riya: { name: 'Riya', look: { skin: 0xa97250, hair: 0x3a2217, girl: true, style: 'tail', shirt: 0xc62a2f, trousers: 0x3c5a86, shoes: 0xf0eeea, face: { wide: 1.04, jaw: 1.02, nose: 1.08, brow: 1.35 } } },
}
export const isWho = (v: unknown): v is Who => typeof v === 'string' && Object.hasOwn(CAST, v)

/** What hangs in the wardrobes at home; empty: the usual clothes. */
type Outfit = { name: string; look: Partial<Look> }
const KEYS = ['', 'festive', 'casual', 'office', 'winter', 'party'] as const
export type Wear = typeof KEYS[number]
const HIS: Record<Wear, Outfit> = {
    '': { name: 'Usual clothes', look: {} }, festive: { name: 'Kurta pyjama', look: { kurta: true, shirt: 0xf3e6c4, trousers: 0xf7f5ee, shoes: 0x8a5a34 } }, casual: { name: 'T-shirt and jeans', look: { shirt: 0x2f7fc0, trousers: 0x33476b, shoes: 0xf0eeea } },
    office: { name: 'Office shirt', look: { long: true, shirt: 0xdbe7f3, trousers: 0x24262a, shoes: 0x1c1a18 } }, winter: { name: 'Black jacket', look: { jacket: 0x1f2226, collar: 0x3a3d42, shirt: 0xc9302c, trousers: 0x4a5260, shoes: 0x2a2320 } }, party: { name: 'Sherwani', look: { kurta: true, shirt: 0x7a1f3c, trousers: 0xe9dcc0, shoes: 0xc9992e } },
}
const HERS: Record<Wear, Outfit> = {
    ...HIS, festive: { name: 'Salwar kameez', look: { kurta: true, shirt: 0x1f8f74, trim: 0xe0b040, trousers: 0xf3efe6, dupatta: 0xf2c84b, shoes: 0xb5793a } }, party: { name: 'Saree', look: { saree: true, shirt: 0x8a1f2f, trousers: 0xc8305a, trim: 0xe0b040, shoes: 0xc9992e } },
}
export const isWear = (v: unknown): v is Wear => KEYS.includes(v as Wear)
export const outfits = (who: Who) => KEYS.map((key) => ({ key, name: (CAST[who].look.girl ? HERS : HIS)[key].name }))
/** Somebody in other clothes: the face and the hair stay. */
export function dressed(who: Who, wear: Wear): Look {
    const own = CAST[who].look; if (!wear) return own
    const { skin, hair, girl, style, beard, moustache, glasses, bindi, bangles, face, shirt, trousers } = own, o = { skin, hair, girl, style, beard, moustache, glasses, bindi, bangles, face, shirt, trousers, ...(girl ? HERS : HIS)[wear].look } as Look
    for (const k of Object.keys(o) as (keyof Look)[]) if (o[k] === undefined) delete o[k]
    return o
}
