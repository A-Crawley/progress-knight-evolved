// How the Trials of the Eye (trials.ts) are written on the page: goals, the
// progress made on them, tiers and when they open.

import { namesById, jobBaseData } from "../game/data.ts"
import { gameData } from "../game/state.ts"
import { daysToYears } from "../game/rules.ts"
import type { RequirementSpec, TrialGoal, TrialOpening } from "../game/types.ts"
import { format } from "./format.ts"

export const tierNames = ["I", "II", "III"]

const resetNames: Record<TrialOpening["resets"], string> = {
    rebirthTwoCount: "Embrace evil",
    pactCount: "Pact",
    unmakeCount: "Unmake Time",
    apotheosisCount: "Apotheosis",
}

// 1st, 2nd, 3rd, 4th ... 11th, 12th, 13th ... 21st
export function ordinal(count: number): string {
    const tens = count % 100
    const suffix = tens >= 11 && tens <= 13 ? "th" : ({1: "st", 2: "nd", 3: "rd"} as Record<number, string>)[count % 10] ?? "th"
    return count + suffix
}

// "the 3rd Embrace evil"
export function openingText(opensAt: TrialOpening): string {
    return "the " + ordinal(opensAt.count) + " " + resetNames[opensAt.resets]
}

// What reaching a job at level 1 means: taking it up
function isJobReached(spec: RequirementSpec): boolean {
    return spec.task !== undefined && spec.level <= 1 && namesById[spec.task] in jobBaseData
}

// "Merchant level 50", "Reach Knight", "Live to 100", "Hold 2.5k evil"
function conditionText(spec: TrialGoal): string {
    if ("reached" in spec) return "Reach " + namesById[spec.reached]
    if (spec.task !== undefined) {
        const name = namesById[spec.task]
        return isJobReached(spec) ? "Reach " + name : name + " level " + spec.level
    }
    if (spec.age !== undefined) return "Live to " + spec.age
    if (spec.coins !== undefined) return "Hold " + format(spec.coins) + " coins"
    const [currency, amount] = Object.entries(spec)[0] as [string, number]
    return "Hold " + format(amount) + " " + currency
}

export function goalText(goal: readonly TrialGoal[]): string {
    return goal.map(conditionText).join(" and ")
}

// How far this life is towards a goal: "Merchant 32 of 50", "Age 64 of 100"
function conditionProgress(spec: TrialGoal): string {
    if ("reached" in spec) {
        const name = namesById[spec.reached]
        return gameData.requirements[name].completed ? name + " reached" : "Reach " + name
    }
    if (spec.task !== undefined) {
        const name = namesById[spec.task]
        const level = gameData.taskData[name].level
        if (isJobReached(spec)) return level >= 1 ? name + " reached" : "Reach " + name
        return name + " " + Math.min(level, spec.level) + " of " + spec.level
    }
    if (spec.age !== undefined) return "Age " + Math.min(daysToYears(gameData.days), spec.age) + " of " + spec.age
    if (spec.coins !== undefined) return format(Math.floor(Math.min(gameData.coins, spec.coins))) + " of " + format(spec.coins) + " coins"
    const [currency, amount] = Object.entries(spec)[0] as ["evil" | "souls" | "echoes" | "divinity", number]
    return format(Math.floor(Math.min(gameData[currency], amount))) + " of " + format(amount) + " " + currency
}

export function goalProgress(goal: readonly TrialGoal[]): string {
    return goal.map(conditionProgress).join(" · ")
}
