// The game state: one object that the game steps change and saves record.

import type { Job, Skill, Item, Requirement } from "./classes.ts"

// How a life ended: by touching the eye (Rebirth I), embracing evil (Rebirth
// II), signing the Pact, unmaking time or apotheosis
export type LifeEnd = "rebirth" | "evil" | "pact" | "unmake" | "apotheosis"
export const lifeEnds: readonly LifeEnd[] = ["rebirth", "evil", "pact", "unmake", "apotheosis"]

// The highest level a job or skill reached in a life. The id is kept rather
// than the name so a renamed task still resolves (unknown ids show as such).
// The currencies the prestige layers gain, lowest layer first
export type Currency = "evil" | "souls" | "echoes" | "divinity"
export const currencies: readonly Currency[] = ["evil", "souls", "echoes", "divinity"]

// A Vessel (a prestige offer, engine.ts): the job or skill bound to it, by
// id, or null while it is empty, and the level that task starts every life at
export interface Vessel {
    task: string | null
    level: number
}

// A Trial being lived (trials.ts): its id and tier, 0 for Tier I
export interface Vow {
    trial: string
    tier: number
}

// The Scriptorium (scriptorium.ts). Nothing in it is ever reset.
export interface Scriptorium {
    insight: number // held: what no scribe has put into a study yet
    // The volumes finished of each study (by id) with at least one
    volumes: Record<string, number>
    // The Insight put into the next volume of each study started, by id. A
    // study is here from when a scribe first starts the volume, so its
    // extra cost is only paid once a volume.
    progress: Record<string, number>
    // The study (by id) each scribe works on, or null while one is free.
    // There may be fewer entries than scribes (getScribes, scriptorium.ts).
    scribes: (string | null)[]
}

export interface LifeBest {
    id: string
    level: number
}

// One finished life
export interface Life {
    life: number // 1-based across the whole save, counting every kind of reset
    end: LifeEnd
    age: number // years
    job: LifeBest
    skill: LifeBest
    peakCoins: number
    evil: number // the evil gained, 0 unless the life ended in evil
    souls: number // the souls gained, 0 unless the life ended in the Pact
    echoes: number // the echoes gained, 0 unless the life ended by unmaking time
    vow?: Vow & {kept: boolean} // the Trial it was lived under, if any
}

// Past lives kept; older ones are dropped
export const MAX_LIVES = 50

export interface GameData {
    taskData: Record<string, Job | Skill> // by name
    itemData: Record<string, Item> // by name

    coins: number
    days: number
    evil: number
    paused: boolean
    timeWarpingEnabled: boolean

    rebirthOneCount: number
    rebirthTwoCount: number

    // The prestige layers above evil, and how often each was reset
    souls: number
    echoes: number
    divinity: number
    pactCount: number
    unmakeCount: number
    apotheosisCount: number

    // The most of each prestige currency ever held. Never cleared; prestige
    // shop offers can open on it (prestige.ts).
    mostHeld: Record<Currency, number>

    // The prestige shop offers owned (ids, see prestige.ts)
    ownedOffers: Set<string>

    // Job or skill categories whose max levels survive Embrace evil, one per
    // binding Tithe owned (engine.ts, getBoundCategories)
    boundCategories: string[]

    // The Vessels bought, one per slot owned (engine.ts, getVessels), and the
    // Contracts that survive Unmake Time, one per bound contract owned
    // (getBoundContracts). Both are lost at Apotheosis.
    vessels: Vessel[]
    boundContracts: string[] // offer ids

    // The achievements earned (ids, see data.ts). Never cleared: they are
    // kept through every reset.
    achievements: Set<string>

    scriptorium: Scriptorium

    // Trials of the Eye (trials.ts): how many tiers of each Trial (by id)
    // were kept, and the vow this life is lived under, if any. Never cleared.
    trialTiersKept: Record<string, number>
    vow: Vow | null

    lives: Life[] // finished lives, newest last
    lifePeakCoins: number // the most coins held in this life so far
    // The oldest age, in years, that a finished life reached since time was
    // last unmade (engine.ts, getLongestLife counts the life being lived)
    longestLife: number

    currentJob: Job
    currentSkill: Skill
    currentProperty: Item
    currentMisc: Item[]

    requirements: Record<string, Requirement> // by name

    automation: {
        autoPromote: boolean
        autoLearn: boolean
        // Only acts while it is available (isAutoPurchaseAvailable, engine.ts)
        autoPurchase: boolean
        skippedSkills: Set<string> // skill ids
    }
}

// An empty Scriptorium, as a new game has
export function newScriptorium(): Scriptorium {
    return {insight: 0, volumes: Object.create(null), progress: Object.create(null), scribes: []}
}

// The current job, skill, items and the requirements only exist once
// initGameData() has built the jobs, skills and items, which happens before
// anything reads them. Until then they hold these placeholders.
const notBuiltYet = null as unknown as never

export const gameData: GameData = {
    taskData: {},
    itemData: {},

    coins: 0,
    days: 365 * 14,
    evil: 0,
    paused: false,
    timeWarpingEnabled: true,

    rebirthOneCount: 0,
    rebirthTwoCount: 0,

    souls: 0,
    echoes: 0,
    divinity: 0,
    pactCount: 0,
    unmakeCount: 0,
    apotheosisCount: 0,
    mostHeld: {evil: 0, souls: 0, echoes: 0, divinity: 0},
    ownedOffers: new Set<string>(),
    // Saved since save version 11
    boundCategories: [],
    // Saved since save version 13
    vessels: [],
    boundContracts: [],

    // Saved since save version 14
    achievements: new Set<string>(),

    // Saved since save version 15
    scriptorium: newScriptorium(),

    // Saved since save version 16
    trialTiersKept: {},
    vow: null,

    // Saved since save version 5
    lives: [],
    lifePeakCoins: 0,
    // Saved since save version 12
    longestLife: 0,

    currentJob: notBuiltYet,
    currentSkill: notBuiltYet,
    currentProperty: notBuiltYet,
    currentMisc: notBuiltYet,

    requirements: notBuiltYet,

    // Saved since save version 4
    automation: {
        autoPromote: false,
        autoLearn: false,
        autoPurchase: false,
        skippedSkills: new Set<string>(), // skill ids
    },
}
