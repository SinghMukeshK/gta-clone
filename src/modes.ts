/** Four ways to spend the day in the same city, with the same money. A mode is a set of switches, nothing more. */
export const MODES = {
    roam: { name: 'Free roam', text: 'Go anywhere, take anything. Nobody tells you what to do.', police: true, damage: true, jobs: 'ask', fares: false, hour: null },
    missions: { name: 'Missions', text: 'Save the family’s house, work for Shanti Kaki, and earn money.', police: true, damage: true, jobs: 'lead', fares: true, hour: null },
    drive: { name: 'Drive', text: 'Pick a vehicle and start at the wheel. In a taxi, people at the kerb want a ride.', police: true, damage: true, jobs: 'none', fares: true, hour: null },
    relax: { name: 'Relax', text: 'An evening by the sea. No police, no jobs, no damage.', police: false, damage: false, jobs: 'none', fares: false, hour: 17.5 },
} satisfies Record<string, Rules>
/** jobs: shown the way to (lead), only when Kaki is asked (ask), or none. hour: this mode has its own time of day, and the real day waits meanwhile. */
export type Rules = { name: string; text: string; police: boolean; damage: boolean; jobs: 'lead' | 'ask' | 'none'; fares: boolean; hour: number | null }
export type Mode = keyof typeof MODES
export const isMode = (m: unknown): m is Mode => typeof m === 'string' && Object.hasOwn(MODES, m)
export const GOOD_SLEEP = 50 // what the next taxi fare pays more after a night's sleep
