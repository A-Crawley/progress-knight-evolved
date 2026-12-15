// The milestone summary at the end of a bot run: for each amount of evil,
// souls and echoes, each age, each Pact and each Unmake Time, the first life
// to reach it and the real time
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
export const AGE_MILESTONES = [70, 100, 150, 200, 250, 300, 400, 450, 500, 600, 750, 1_000]
// The Infernal arts' and Contracts' openings, Unmake Time's gate and the
// Vessels that open by souls held
export const SOUL_MILESTONES = [1, 10, 20, 25, 40, 50, 75, 100, 150, 250, 300, 500]
// The Contracts that open by Pacts, and beyond
export const PACT_MILESTONES = [1, 2, 3, 5, 8, 10, 15]
// Times unmade, for balancing Unmake Time and setting Apotheosis's gate
// (the Vessels that open by Unmake Times among them)
export const UNMAKE_MILESTONES = [1, 2, 3, 5, 8, 10]
// The Hourwardens (1 echo), Hourglass spire (10), and Apotheosis's gate
export const ECHO_MILESTONES = [1, 10, 25, 50, 100]

// The parts of a LifeReport (strategy.ts) a milestone needs
export interface LifeSummary {
    life: number
    age: number // years, at the end
    seconds: number // real time, with time warping
    evilAfter: number // evil held once the life had ended
    soulsAfter?: number // souls held once the life had ended
    echoesAfter?: number // echoes held once the life had ended
    ended?: string // "pact" or "unmake" when the life ended by signing it or unmaking time
}

export interface Milestone {
    kind: "evil" | "age" | "souls" | "echoes" | "pact" | "unmake"
    amount: number
    // The first life to reach it and the real time to its end, or null if
    // no life in the run did
    life: number | null
    seconds: number | null
}

export function milestones(lives: readonly LifeSummary[], evil = EVIL_MILESTONES, ages = AGE_MILESTONES,
    souls = SOUL_MILESTONES, pacts = PACT_MILESTONES, unmakes = UNMAKE_MILESTONES,
    echoes = ECHO_MILESTONES): Milestone[] {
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
        ...echoes.map(amount => reached("echoes", amount, life => life.echoesAfter ?? 0)),
    ]
}

// The Scriptorium's milestones: the 10th, 50th, 100th and 200th volume
// finished, and each scribe after the first
export const STUDY_MILESTONES = [10, 50, 100, 200]
export const SCRIBE_MILESTONES = [2, 3]

// The parts of a LifeReport the Scriptorium's milestones need
export interface StudySummary {
    life: number
    seconds: number
    studied: number // volumes finished by the end of the life
    scribes: number // scribes by the end of the life
}

export interface StudyMilestone {
    kind: "volumes" | "scribes"
    amount: number
    life: number | null
    seconds: number | null
}

export function studyMilestones(lives: readonly StudySummary[], studies = STUDY_MILESTONES, scribes = SCRIBE_MILESTONES): StudyMilestone[] {
    const reached = (kind: StudyMilestone["kind"], amount: number, value: (life: StudySummary) => number): StudyMilestone => {
        let seconds = 0
        for (const life of lives) {
            seconds += life.seconds
            if (value(life) >= amount) return {kind, amount, life: life.life, seconds}
        }
        return {kind, amount, life: null, seconds: null}
    }
    return [
        ...studies.map(amount => reached("volumes", amount, life => life.studied)),
        ...scribes.map(amount => reached("scribes", amount, life => life.scribes)),
    ]
}

// One cycle of a run: the lives from one Unmake Time to the next
export interface Cycle {
    cycle: number // 1 for the lives before the first Unmake Time
    lives: number
    seconds: number // real time, with time warping
    oldest: number // the oldest age a life reached, in years
    pacts: number
    echoesAfter: number // echoes held once the cycle had ended
    unmade: boolean // whether it ended by unmaking time, not with the run
}

// The run cut into cycles at each Unmake Time
export function cycles(lives: readonly LifeSummary[]): Cycle[] {
    const list: Cycle[] = []
    let current: Cycle | null = null
    for (const life of lives) {
        current ??= {cycle: list.length + 1, lives: 0, seconds: 0, oldest: 0, pacts: 0, echoesAfter: 0, unmade: false}
        current.lives += 1
        current.seconds += life.seconds
        current.oldest = Math.max(current.oldest, life.age)
        if (life.ended == "pact") current.pacts += 1
        current.echoesAfter = life.echoesAfter ?? 0
        if (life.ended == "unmake") {
            current.unmade = true
            list.push(current)
            current = null
        }
    }
    if (current) list.push(current)
    return list
}

// Trials of the Eye: each tier kept, in the order the bot kept them, with
// the first life and real time, and how many lives were lived under it
export interface VowMilestone {
    tier: string // "ascetic I"
    life: number
    seconds: number
    attempts: number
}

// The parts of a LifeReport the Trials' milestones need
export interface VowSummary {
    life: number
    seconds: number
    vow?: string // "ascetic I kept" or "ascetic I lapsed"
}

export function vowMilestones(lives: readonly VowSummary[]): VowMilestone[] {
    const list: VowMilestone[] = []
    const attempts = new Map<string, number>()
    let seconds = 0
    for (const life of lives) {
        seconds += life.seconds
        if (!life.vow) continue
        const tier = life.vow.replace(/ (kept|lapsed)$/, "")
        attempts.set(tier, (attempts.get(tier) ?? 0) + 1)
        if (life.vow.endsWith(" kept")) list.push({tier, life: life.life, seconds, attempts: attempts.get(tier) as number})
    }
    return list
}
