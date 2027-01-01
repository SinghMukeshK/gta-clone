import type { Game } from './game.ts'
import type { Order } from './vehicle.ts'

/** Codes for the phone. The letters are on the keys, as on an old mobile: CASH is 2274. */
export type Cheat = { word: string; title: string; /** stays on until dialled again */ lasts?: true; run(game: Game): string | { say: string; hour: number } }
const KEYS = ['', '', 'ABC', 'DEF', 'GHI', 'JKL', 'MNO', 'PQRS', 'TUV', 'WXYZ']
export const letters = (digit: number) => KEYS[digit] || ''
export const digits = (word: string) => [...word].map((c) => KEYS.findIndex((k) => k.includes(c))).join('')

/** Switches one that lasts on or off. */
const flip = (word: string, on: string, off: string) => (g: Game) => { if (g.perks.delete(word)) return off; g.perks.add(word); return on }
const send = (kind: Order, name: string) => (g: Game) => g.deliver(kind) ? `${name} is waiting at the kerb near you` : `No room for ${name.toLowerCase()} here: try from another street`

export const CHEATS: Cheat[] = [
    { word: 'CASH', title: '₹10,000', run: (g) => { g.paid(10000, 'Cheat code CASH'); g.noise('cash', g.me.centre()); return '₹10,000 in your pocket' } },
    { word: 'CALM', title: 'Police go home', run: (g) => { g.police?.clear(); return 'The police have forgotten you' } },
    { word: 'SAFE', title: 'Police ignore you', lasts: true, run: (g) => { if (!g.perks.has('SAFE')) g.police?.clear(); return flip('SAFE', 'The police look the other way', 'The police are watching again')(g) } },
    { word: 'COPS', title: 'One more star', run: (g) => { if (!g.rules.police) return 'The police have the evening off'; g.perks.delete('SAFE'); return g.police?.raise() ? 'Now they are really after you' : 'All the police of Mumbai are after you already' } },
    { word: 'MEND', title: 'Repair the vehicle', run: (g) => { if (!g.driving) return 'Get into a vehicle first'; g.car.mend(); return 'As good as new' } },
    { word: 'TANK', title: 'No damage to your vehicle', lasts: true, run: flip('TANK', 'Nothing can dent your vehicle', 'Your vehicle can be damaged again') },
    { word: 'FAST', title: 'Faster vehicles', lasts: true, run: flip('FAST', 'Your vehicle is much faster', 'Your vehicle has its usual speed') },
    { word: 'RUSH', title: 'Run faster', lasts: true, run: flip('RUSH', 'You run like the wind', 'You run as usual') },
    { word: 'JUMP', title: 'Jump higher', lasts: true, run: flip('JUMP', 'You jump as high as a house', 'You jump as usual') },
    { word: 'FIST', title: 'Super punch, also on vehicles', lasts: true, run: flip('FIST', 'Your punch throws people and vehicles', 'Your punch is as usual') },
    { word: 'HELI', title: 'Helicopter', run: send('heli', 'The helicopter') },
    { word: 'TAXI', title: 'Taxi', run: send('taxi', 'A taxi') },
    { word: 'AUTO', title: 'Auto', run: send('auto', 'An auto') },
    { word: 'BUS', title: 'Bus', run: send('bus', 'A bus') },
    { word: 'SUV', title: 'Green off-roader', run: send('suv', 'The off-roader') },
    { word: 'RACE', title: 'Sports car', run: send('sport', 'The sports car') },
    { word: 'CHASE', title: 'Police car', run: send('cop', 'The police car') },
    { word: 'HELP', title: 'Ambulance', run: send('ambulance', 'The ambulance') },
    { word: 'TRUCK', title: 'Truck', run: send('truck', 'The truck') },
    { word: 'BIKE', title: 'Bike', run: send('bike', 'The bike') },
    { word: 'BOOM', title: 'Blow up vehicles nearby', run: (g) => g.boom() ? 'Stand back!' : 'No vehicle near enough' },
    { word: 'HEAD', title: 'Big heads', lasts: true, run: flip('HEAD', 'Everybody has a big head', 'Heads are back to size') },
    { word: 'COWS', title: 'The cows come to you', run: (g) => { g.herd(); return 'Moo' } },
    { word: 'NIGHT', title: 'Night', run: () => ({ say: 'Good night, Mumbai', hour: 21 }) },
    { word: 'DAY', title: 'Morning', run: () => ({ say: 'Good morning, Mumbai', hour: 9 }) },
]
export const cheat = (number: string) => CHEATS.find((c) => digits(c.word) === number) || null
