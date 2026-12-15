// Trials of the Eye: a life lived under a vow. The vow forswears part of the
// game for that life (a restriction) and sets a goal. Reaching the goal lets
// the player fulfil the vow, which ends the life as a Touch the eye, keeps
// the tier and grants its boon for good. A life that ends any other way
// lets the vow lapse, and costs nothing but that life.
//
// Each Trial has up to three tiers, kept in order. A tier opens once a reset
// has happened enough times, each tier a prestige layer after the last.
// What was kept is never reset (state.ts, trialTiersKept).
//
// Only reads data.ts and state.ts, like prestige.ts, so rules.ts can use it
// for boons and restrictions. The vow's start and end are in engine.ts.

import { trials, jobs, skills, items, startingItems, jobCategories, skillCategories, itemCategories } from "./data.ts"
import { gameData } from "./state.ts"
import type { Boost, GlobalStat, TrialDefinition, TrialGoal, TrialRestriction, TrialOpening } from "./types.ts"

// Most tiers a Trial has
export const MAX_TRIAL_TIERS = 3

// The resets a tier can open on, lowest layer first
const openingResets: readonly TrialOpening["resets"][] = ["rebirthTwoCount", "pactCount", "unmakeCount", "apotheosisCount"]

// Every job, skill and item, by id and by name
const definitions = [...jobs, ...skills, ...items]
const definitionsById: Record<string, {id: string, category: string}> = Object.create(null)
const definitionsByName: Record<string, {id: string, category: string}> = Object.create(null)
for (const definition of definitions) {
    definitionsById[definition.id] = definition
    definitionsByName[definition.name] = definition
}

// The ids and categories a vow can forswear
const forswearable = new Set<string>([
    ...definitions.map(definition => definition.id),
    ...Object.keys(jobCategories), ...Object.keys(skillCategories), ...Object.keys(itemCategories),
])

// What a goal condition asks, and how much: its kind (with the task, for a
// task level) and an amount that grows as the goal gets harder. A job to
// reach counts by its place in the job list, so a later job is harder.
function goalMeasure(goal: TrialGoal): {kind: string, amount: number} {
    if ("reached" in goal) return {kind: "reached", amount: jobs.findIndex(job => job.id == goal.reached)}
    if (goal.task !== undefined) return {kind: "task " + goal.task, amount: goal.level}
    const [kind, amount] = Object.entries(goal)[0] as [string, number]
    return {kind, amount}
}

// Whether a tier's goal asks the same things as the one before, each for more
function isHarder(goal: readonly TrialGoal[], before: readonly TrialGoal[]): boolean {
    return goal.length == before.length && goal.every((condition, index) => {
        const now = goalMeasure(condition), then = goalMeasure(before[index])
        return now.kind == then.kind && now.amount > then.amount
    })
}

// Throws unless the Trials fit the rules above: unique ids, one to three
// tiers, each opening on a later layer than the last with a harder goal,
// goals that aren't empty, boons that raise what they boost, and
// restrictions that leave a life something to start with. (Goals'
// requirements are checked when the engine builds them.)
export function checkTrials(definitions: readonly TrialDefinition[]): void {
    const ids = new Set<string>()
    const features = new Set<string>()
    for (const trial of definitions) {
        const fail = (problem: string) => { throw new Error("Trial " + trial.id + " " + problem) }
        if (ids.has(trial.id)) fail("is defined twice")
        ids.add(trial.id)
        if (trial.tiers.length < 1 || trial.tiers.length > MAX_TRIAL_TIERS) fail("needs one to " + MAX_TRIAL_TIERS + " tiers")

        let lastLayer = -1
        trial.tiers.forEach((tier, index) => {
            const layer = openingResets.indexOf(tier.opensAt.resets)
            if (layer < 0) fail("opens on an unknown reset")
            if (!Number.isInteger(tier.opensAt.count) || tier.opensAt.count < 1) fail("has an invalid opening")
            if (layer <= lastLayer) fail("has a tier that opens no later than the one before it")
            lastLayer = layer
            if (tier.goal.length == 0) fail("has a tier with no goal")
            for (const goal of tier.goal) {
                if ("reached" in goal && !jobs.some(job => job.id == goal.reached)) fail("asks to reach unknown job " + goal.reached)
            }
            if (index > 0 && !isHarder(tier.goal, trial.tiers[index - 1].goal)) fail("has a tier no harder than the one before it")
            const boon = tier.boon
            if (boon.feature !== undefined) {
                if (features.has(boon.feature)) fail("repeats the boon " + boon.feature)
                features.add(boon.feature)
                return
            }
            if (!(isFinite(boon.multiplier) && boon.multiplier > 1)) fail("has a boon that doesn't raise what it boosts")
            if (boon.boosts !== undefined && boon.boosts.length == 0) fail("has a boon that boosts nothing")
            if (boon.beforeAge !== undefined && !(boon.beforeAge > 14)) fail("has a boon that ends before the life starts")
            for (const id of boon.effectOf ?? []) {
                if (!skills.some(skill => skill.id == id)) fail("boosts the effect of unknown skill " + id)
            }
        })

        const restriction = trial.restriction
        for (const name of restriction.forsworn ?? []) {
            if (!forswearable.has(name)) fail("forswears unknown " + name)
        }
        if (restriction.lifespan !== undefined && !(isFinite(restriction.lifespan) && restriction.lifespan > 14)) {
            fail("has a lifespan that ends before the life starts")
        }
        if (isForswornBy(restriction, startingItems.job)) fail("forswears the starting job")
        if (!skills.some(skill => skill.requires.length == 0 && !isForswornBy(restriction, skill.id))) fail("leaves no skill to start with")
    }
}

checkTrials(trials)

const trialsById: Record<string, TrialDefinition> = Object.create(null)
for (const trial of trials) trialsById[trial.id] = trial

// undefined for an id no Trial has (e.g. from an old save)
export function getTrial(id: string): TrialDefinition | undefined {
    return trialsById[id]
}

// How many of a Trial's tiers were kept, from Tier I up
export function getTiersKept(id: string): number {
    return gameData.trialTiersKept[id] ?? 0
}

// The tier (0 for Tier I) a vow would be taken at next, or null once every
// tier is kept
export function getNextTier(trial: TrialDefinition): number | null {
    const kept = getTiersKept(trial.id)
    return kept < trial.tiers.length ? kept : null
}

export function isTierOpen(trial: TrialDefinition, tier: number): boolean {
    const opensAt = trial.tiers[tier].opensAt
    return gameData[opensAt.resets] >= opensAt.count
}

// Whether a vow can be taken: its next tier is open and not yet kept
export function isTrialOpen(trial: TrialDefinition): boolean {
    const tier = getNextTier(trial)
    return tier !== null && isTierOpen(trial, tier)
}

// The Trial this life is lived under, if any
export function getVowTrial(): TrialDefinition | undefined {
    return gameData.vow ? getTrial(gameData.vow.trial) : undefined
}

// What the vow this life is lived under rules out; nothing without one
export function getRestriction(): TrialRestriction {
    return getVowTrial()?.restriction ?? {}
}

function isForswornBy(restriction: TrialRestriction, id: string): boolean {
    const forsworn = restriction.forsworn
    const definition = definitionsById[id]
    if (!forsworn || !definition || id == startingItems.property) return false
    return forsworn.includes(id) || forsworn.includes(definition.category)
}

// Whether a job, skill or item (by name) is forsworn under this life's vow
export function isForsworn(name: string): boolean {
    const definition = definitionsByName[name]
    return definition !== undefined && isForswornBy(getRestriction(), definition.id)
}

// Every boost of a tier's boon, in definition order, with its multiplier
// while the tier is kept (and, for a boon with beforeAge, while the life is
// that young), and 1 otherwise
export const boostingBoons: readonly {boost: Boost, effect: () => number}[] = trials.flatMap(trial =>
    trial.tiers.flatMap((tier, index) => (tier.boon.boosts ?? []).map(boost => ({
        boost,
        effect: () => getTiersKept(trial.id) > index && (tier.boon.beforeAge === undefined || gameData.days < tier.boon.beforeAge * 365)
            ? tier.boon.multiplier as number : 1,
    }))))

// The boons that boost skills' effects, by skill id: the Trial, the tier
// and the multiplier
const effectBoons: Record<string, {trial: string, tier: number, multiplier: number}[]> = Object.create(null)
for (const trial of trials) {
    trial.tiers.forEach((tier, index) => {
        for (const id of tier.boon.effectOf ?? []) {
            effectBoons[id] = [...effectBoons[id] ?? [], {trial: trial.id, tier: index, multiplier: tier.boon.multiplier as number}]
        }
    })
}

// What kept boons multiply a skill's (by id) effect past ×1 by, 1 for none
export function getBoonEffectMultiplier(skillId: string): number {
    let multiplier = 1
    for (const boon of effectBoons[skillId] ?? []) {
        if (getTiersKept(boon.trial) > boon.tier) multiplier *= boon.multiplier
    }
    return multiplier
}

// The product of every kept boon's boost to a global stat
export function getBoonStatMultiplier(stat: GlobalStat): number {
    let multiplier = 1
    for (const boon of boostingBoons) {
        if (boon.boost.stat == stat) multiplier *= boon.effect()
    }
    return multiplier
}

// Whether a kept tier's boon switches on this feature
export function hasBoon(feature: string): boolean {
    return trials.some(trial => trial.tiers.some((tier, index) => tier.boon.feature == feature && getTiersKept(trial.id) > index))
}
