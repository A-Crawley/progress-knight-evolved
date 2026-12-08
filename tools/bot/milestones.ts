// The milestone summary at the end of a bot run: for each amount of evil and
// souls, each age, each Pact and each Unmake Time, the first life to reach it and the real time
// a player would have spent getting there. The prestige layers set their
// gates from these.
//
// Evil and souls are only gained when a life ends (in evil, or by signing
// the Pact), so their milestones are timed at the end of the life that
// earned them. An age milestone is timed at the end of the first life to
// reach that age too, so it overstates the time by whatever was left of
// that life.

// Today's Dark magic gates, the gates planned for the next ones, and beyond
export const EVIL_MILESTONES = [1, 25, 50, 75, 150, 250, 500, 1_000, 2_500, 5_000, 10_000]
export const AGE_MILESTONES = [70, 100, 150, 200, 250, 300, 400, 450, 500]
// The Infernal arts' and Contracts' openings, and Unmake Time's gate
export const SOUL_MILESTONES = [1, 10, 20, 25, 40, 50, 75, 100, 150, 250, 300]
// The Contracts that open by Pacts, and beyond
export const PACT_MILESTONES = [1, 2, 3, 5, 8, 10, 15]
// Times unmade, for balancing Unmake Time and setting Apotheosis's gate
export const UNMAKE_MILESTONES = [1, 2, 3, 5]

// The parts of a LifeReport (strategy.ts) a milestone needs
export interface LifeSummary {
    life: number
    age: number // years, at the end
    seconds: number // real time, with time warping
    evilAfter: number // evil held once the life had ended
    soulsAfter?: number // souls held once the life had ended
    ended?: string // "pact" or "unmake" when the life ended by signing it or unmaking time
}

export interface Milestone {
    kind: "evil" | "age" | "souls" | "pact" | "unmake"
    amount: number
    // The first life to reach it and the real time to its end, or null if
    // no life in the run did
    life: number | null
    seconds: number | null
}

export function milestones(lives: readonly LifeSummary[], evil = EVIL_MILESTONES, ages = AGE_MILESTONES,
    souls = SOUL_MILESTONES, pacts = PACT_MILESTONES, unmakes = UNMAKE_MILESTONES): Milestone[] {
    const reached = (kind: Milestone["kind"], amount: number, value: (life: LifeSummary, index: number) => number): Milestone => {
        let seconds = 0
        for (const [index, life] of lives.entries()) {
            seconds += life.seconds
            if (value(life, index) >= amount) return {kind, amount, life: life.life, seconds}
        }
        return {kind, amount, life: null, seconds: null}
    }
    // The lives that ended a given way up to and including each one
    const counted = (end: string): number[] => {
        const counts: number[] = []
        for (const life of lives) counts.push((counts.at(-1) ?? 0) + (life.ended == end ? 1 : 0))
        return counts
    }
    const pactsSigned = counted("pact")
    const timesUnmade = counted("unmake")
    return [
        ...evil.map(amount => reached("evil", amount, life => life.evilAfter)),
        ...ages.map(amount => reached("age", amount, life => life.age)),
        ...souls.map(amount => reached("souls", amount, life => life.soulsAfter ?? 0)),
        ...pacts.map(amount => reached("pact", amount, (_, index) => pactsSigned[index])),
        ...unmakes.map(amount => reached("unmake", amount, (_, index) => timesUnmade[index])),
    ]
}
