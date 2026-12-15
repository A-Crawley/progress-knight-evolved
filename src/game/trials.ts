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
import type { Boost, GlobalStat, TrialDefinition, TrialRestriction, TrialOpening } from "./types.ts"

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

// Throws unless the Trials fit the rules above: unique ids, one to three
// tiers, each opening on a later layer than the last, goals that aren't
// empty, boons that raise their stat, and restrictions that leave a life
// something to start with. (Goals' requirements are checked when the engine
// builds them.)
export function checkTrials(definitions: readonly TrialDefinition[]): void {
    const ids = new Set<string>()
    const features = new Set<string>()
    for (const trial of definitions) {
        const fail = (problem: string) => { throw new Error("Trial " + trial.id + " " + problem) }
        if (ids.has(trial.id)) fail("is defined twice")
        ids.add(trial.id)
        if (trial.tiers.length < 1 || trial.tiers.length > MAX_TRIAL_TIERS) fail("needs one to " + MAX_TRIAL_TIERS + " tiers")

        let lastLayer = -1
        for (const tier of trial.tiers) {
            const layer = openingResets.indexOf(tier.opensAt.resets)
            if (layer < 0) fail("opens on an unknown reset")
            if (!Number.isInteger(tier.opensAt.count) || tier.opensAt.count < 1) fail("has an invalid opening")
            if (layer <= lastLayer) fail("has a tier that opens no later than the one before it")
            lastLayer = layer
            if (tier.goal.length == 0) fail("has a tier with no goal")
            if (tier.boon.feature !== undefined) {
                if (features.has(tier.boon.feature)) fail("repeats the boon " + tier.boon.feature)
                features.add(tier.boon.feature)
            } else if (!(isFinite(tier.boon.multiplier) && tier.boon.multiplier > 1)) {
                fail("has a boon that doesn't raise its stat")
            }
        }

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

// Every tier whose boon boosts a stat, in definition order, with its boost
// and multiplier while kept (1 until then)
export const boostingBoons: readonly {boost: Boost, effect: () => number}[] = trials.flatMap(trial =>
    trial.tiers.flatMap((tier, index) => tier.boon.boost ? [{
        boost: tier.boon.boost,
        effect: () => getTiersKept(trial.id) > index ? tier.boon.multiplier as number : 1,
    }] : []))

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
