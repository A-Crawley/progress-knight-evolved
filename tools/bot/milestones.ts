// The milestone summary at the end of a bot run: for each amount of evil and
// each age, the first life to reach it and the real time a player would have
// spent getting there. The prestige layers set their gates from these.
//
// Evil is only gained when a life ends in evil, so an evil milestone is timed
// at the end of the life that earned it. An age milestone is timed at the end
// of the first life to reach that age too, so it overstates the time by
// whatever was left of that life.

// Today's Dark magic gates, the gates planned for the next ones, and beyond
export const EVIL_MILESTONES = [1, 25, 50, 75, 150, 250, 500, 1_000, 2_500, 5_000, 10_000]
export const AGE_MILESTONES = [70, 100, 150, 200, 250, 300, 400, 500]

// The parts of a LifeReport (strategy.ts) a milestone needs
export interface LifeSummary {
    life: number
    age: number // years, at the end
    seconds: number // real time, with time warping
    evilAfter: number // evil held once the life had ended
}

export interface Milestone {
    kind: "evil" | "age"
    amount: number
    // The first life to reach it and the real time to its end, or null if
    // no life in the run did
    life: number | null
    seconds: number | null
}

export function milestones(lives: readonly LifeSummary[], evil = EVIL_MILESTONES, ages = AGE_MILESTONES): Milestone[] {
    const reached = (kind: Milestone["kind"], amount: number, value: (life: LifeSummary) => number): Milestone => {
        let seconds = 0
        for (const life of lives) {
            seconds += life.seconds
            if (value(life) >= amount) return {kind, amount, life: life.life, seconds}
        }
        return {kind, amount, life: null, seconds: null}
    }
    return [
        ...evil.map(amount => reached("evil", amount, life => life.evilAfter)),
        ...ages.map(amount => reached("age", amount, life => life.age)),
    ]
}
