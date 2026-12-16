// The Scriptorium: a research tree that no reset touches. Insight builds up
// while the player lives (engine.ts, getInsightRate), and scribes put it into
// studies, one study each. A study can have volumes, studied one after
// another, each dearer than the last. A finished volume's effect lasts for
// good. When a volume is finished its scribe waits for the player to choose
// the next study: there is no queue.
//
// Only reads data.ts and state.ts, so rules.ts can use it for study boosts.

import { studies, studyBranches, namesById, trials } from "./data.ts"
import { gameData } from "./state.ts"
import type { GlobalStat, StudyBranch, StudyDefinition, StudyRequirement, StudyReset } from "./types.ts"

// The studies that each add a scribe to the one the Scriptorium starts with
export const SCRIBE_STUDIES = ["second_scribe", "third_scribe"]

// Each volume of a study costs this many times the one before. Low enough
// that the early studies' last volumes still come in the Pact's lives
// (GAME-136).
export const VOLUME_COST_GROWTH = 1.3

const studyResets: readonly StudyReset[] = ["rebirthOneCount", "rebirthTwoCount", "pactCount", "unmakeCount", "apotheosisCount"]
const extraCurrencies = ["evil", "souls", "echoes"]

// Throws unless the studies fit together: unique ids, known branches, costs
// that are whole and not negative, requirements that name studies or resets
// that exist and Trial tiers that could be kept, and no study that needs
// itself, however indirectly
export function checkStudies(definitions: readonly StudyDefinition[]): void {
    const byId = new Map<string, StudyDefinition>()
    for (const study of definitions) {
        if (byId.has(study.id)) throw new Error("Study " + study.id + " is defined twice")
        byId.set(study.id, study)
        if (!(study.branch in studyBranches)) throw new Error("Study " + study.id + " is in unknown branch " + study.branch)
        if (!isAmount(study.cost) || study.cost == 0) throw new Error("Study " + study.id + " has an invalid cost")
        const volumes = study.volumes ?? 1
        if (!Number.isInteger(volumes) || volumes < 1 || (volumes > 1 && !study.effect.boost)) {
            throw new Error("Study " + study.id + " has an invalid number of volumes")
        }
        if (study.extraCost && (!extraCurrencies.includes(study.extraCost.currency) || !isAmount(study.extraCost.amount))) {
            throw new Error("Study " + study.id + " has an invalid extra cost")
        }
    }
    for (const study of definitions) {
        for (const requirement of study.requires) {
            if (requirement.study !== undefined) {
                if (!byId.has(requirement.study)) throw new Error("Study " + study.id + " requires unknown study " + requirement.study)
            } else if (requirement.trial !== undefined) {
                // data.ts checks the Trial ids as it compiles. A Trial missing
                // here (tests swap in their own) leaves the study closed.
                const trial = trials.find(trial => trial.id == requirement.trial)
                if (!Number.isInteger(requirement.tiers) || requirement.tiers < 1 || (trial && requirement.tiers > trial.tiers.length)) {
                    throw new Error("Study " + study.id + " requires a tier Trial " + requirement.trial + " doesn't have")
                }
            } else if (requirement.tiersKept !== undefined) {
                if (!Number.isInteger(requirement.tiersKept) || requirement.tiersKept < 1) {
                    throw new Error("Study " + study.id + " has an invalid tiers kept requirement")
                }
            } else if (!studyResets.includes(requirement.resets) || !isAmount(requirement.count)) {
                throw new Error("Study " + study.id + " has an invalid reset requirement")
            }
        }
    }
    // Depth-first, so a study met again while its own requirements are
    // still being followed closes a cycle
    const state = new Map<string, "visiting" | "done">()
    const visit = (study: StudyDefinition) => {
        if (state.get(study.id) == "done") return
        if (state.get(study.id) == "visiting") throw new Error("Study " + study.id + " requires itself")
        state.set(study.id, "visiting")
        for (const requirement of study.requires) {
            if (requirement.study !== undefined) visit(byId.get(requirement.study) as StudyDefinition)
        }
        state.set(study.id, "done")
    }
    definitions.forEach(visit)
}

function isAmount(value: unknown): value is number {
    return typeof value === "number" && isFinite(value) && value >= 0
}

checkStudies(studies)

const studiesById: Record<string, StudyDefinition> = Object.create(null)
for (const study of studies) studiesById[study.id] = study

// undefined for an id no study has (e.g. from an old save)
export function getStudy(id: string): StudyDefinition | undefined {
    return studiesById[id]
}

// A branch's studies, in definition order
export function getBranchStudies(branch: StudyBranch): StudyDefinition[] {
    return studies.filter(study => study.branch == branch)
}

// The Scriptorium opens at the Arcane glimpse, a permanent unlock, and
// stays open
export function isScriptoriumOpen(): boolean {
    return gameData.requirements[namesById["arcane_glimpse"]].completed
}

// The volumes of a study finished so far
export function getVolumes(id: string): number {
    return gameData.scriptorium.volumes[id] ?? 0
}

export function getMaxVolumes(study: StudyDefinition): number {
    return study.volumes ?? 1
}

// Whether at least one volume of a study is finished: what other studies
// that need it, and the features, ask for
export function isStudied(id: string): boolean {
    return getVolumes(id) > 0
}

// Whether every volume of a study is finished, so there is nothing left to study
export function isStudyComplete(study: StudyDefinition): boolean {
    return getVolumes(study.id) >= getMaxVolumes(study)
}

// The Insight a volume (from 1) of a study costs
export function getVolumeCost(study: StudyDefinition, volume: number): number {
    return study.cost * VOLUME_COST_GROWTH ** (volume - 1)
}

// The Insight the next volume of a study costs (the last one's, once complete)
export function getStudyCost(study: StudyDefinition): number {
    return getVolumeCost(study, Math.min(getVolumes(study.id) + 1, getMaxVolumes(study)))
}

// Whether a study's requirement is met. Finished studies, resets and Trial
// tiers kept never go back, so once met it stays met.
export function isStudyRequirementMet(requirement: StudyRequirement): boolean {
    if (requirement.study !== undefined) return isStudied(requirement.study)
    if (requirement.trial !== undefined) return (gameData.trialTiersKept[requirement.trial] ?? 0) >= requirement.tiers
    if (requirement.tiersKept !== undefined) return getAllTiersKept() >= requirement.tiersKept
    return gameData[requirement.resets] >= requirement.count
}

// Every tier kept, of every Trial
export function getAllTiersKept(): number {
    return Object.values(gameData.trialTiersKept).reduce((sum, kept) => sum + kept, 0)
}

export function meetsStudyRequirements(study: StudyDefinition): boolean {
    return study.requires.every(isStudyRequirementMet)
}

// The scribes: one to start with, and one more for each scribe study finished
export function getScribeCount(): number {
    return 1 + SCRIBE_STUDIES.filter(isStudied).length
}

// The study each scribe works on (by id), or null for a free one, one entry
// per scribe
export function getScribes(): (string | null)[] {
    const scribes: (string | null)[] = []
    for (let scribe = 0; scribe < getScribeCount(); scribe++) scribes.push(gameData.scriptorium.scribes[scribe] ?? null)
    return scribes
}

export function getFreeScribeCount(): number {
    return getScribes().filter(study => study === null).length
}

// The studies being worked on now (ids), in scribe order
export function getActiveStudies(): string[] {
    return getScribes().filter((study): study is string => study !== null)
}

export function isStudyActive(id: string): boolean {
    return getActiveStudies().includes(id)
}

// The Insight put into a study's next volume so far: all of its cost once
// the study is complete
export function getStudyProgress(id: string): number {
    const study = getStudy(id)
    if (!study) return 0
    return isStudyComplete(study) ? getStudyCost(study) : gameData.scriptorium.progress[id] ?? 0
}

// Whether a study's extra cost still has to be paid: not once its next
// volume is started
function owesExtraCost(study: StudyDefinition): boolean {
    return study.extraCost !== undefined && !(study.id in gameData.scriptorium.progress)
}

// Whether a scribe is free and there is a study it can start, so the
// player has a study to choose
export function isScribeWaiting(): boolean {
    return studies.some(study => canStartStudy(study.id))
}

// Whether a free scribe can start on a study now: the Scriptorium is open,
// the study's requirements are met, it has a volume left and isn't being
// worked on, and its extra cost, if still owed, can be paid
export function canStartStudy(id: string): boolean {
    const study = getStudy(id)
    if (!study || !isScriptoriumOpen() || isStudyComplete(study) || isStudyActive(id) || !meetsStudyRequirements(study)) return false
    if (getFreeScribeCount() == 0) return false
    if (owesExtraCost(study)) {
        const extraCost = study.extraCost as NonNullable<StudyDefinition["extraCost"]>
        if (gameData[extraCost.currency] < extraCost.amount) return false
    }
    return true
}

// Sets the first free scribe to work on a study's next volume, paying its
// extra cost the first time. Returns whether it was started.
export function startStudy(id: string): boolean {
    if (!canStartStudy(id)) return false
    const study = getStudy(id) as StudyDefinition
    if (owesExtraCost(study)) {
        const extraCost = study.extraCost as NonNullable<StudyDefinition["extraCost"]>
        gameData[extraCost.currency] -= extraCost.amount
    }
    if (!(id in gameData.scriptorium.progress)) gameData.scriptorium.progress[id] = 0
    const scribes = getScribes()
    scribes[scribes.indexOf(null)] = id
    gameData.scriptorium.scribes = scribes
    return true
}

// Frees the scribe working on a study. The study keeps its progress, and
// its extra cost isn't owed again.
export function stopStudy(id: string): void {
    gameData.scriptorium.scribes = getScribes().map(study => study == id ? null : study)
}

// Adds Insight to what is held, then shares what is held evenly between the
// studies being worked on. A study takes no more than it still needs; what
// it leaves is shared between the others, and what no study needs is held.
// A finished volume frees its scribe.
export function progressStudies(insight: number): void {
    const scriptorium = gameData.scriptorium
    scriptorium.insight += insight
    let active = getActiveStudies()
    while (active.length > 0 && scriptorium.insight > 0) {
        const share = scriptorium.insight / active.length
        for (const id of active) {
            const cost = getStudyCost(getStudy(id) as StudyDefinition)
            const taken = Math.min(share, cost - scriptorium.progress[id])
            scriptorium.progress[id] += taken
            scriptorium.insight -= taken
            if (scriptorium.progress[id] >= cost) finishVolume(id)
        }
        const stillActive = getActiveStudies()
        // Every study took its whole share, so nothing is left over
        if (stillActive.length == active.length) break
        active = stillActive
    }
    // Floating point leaves crumbs below zero
    if (scriptorium.insight < 0) scriptorium.insight = 0
}

function finishVolume(id: string): void {
    stopStudy(id)
    delete gameData.scriptorium.progress[id]
    gameData.scriptorium.volumes[id] = getVolumes(id) + 1
}

// The studies that boost stats, in definition order
export const boostingStudies = studies.filter(study => study.effect.boost)

// A study's boost with this many volumes finished (its own by default): 1
// with none. Each volume adds the first one's boost again, so ×1.5 becomes
// ×2 with two; a reduction multiplies again, so ×0.9 becomes ×0.81.
export function getVolumeMultiplier(study: StudyDefinition, volumes = getVolumes(study.id)): number {
    const multiplier = study.effect.multiplier as number
    return multiplier < 1 ? multiplier ** volumes : 1 + (multiplier - 1) * volumes
}

// A study's boost multiplier, for the stat it boosts
export function getStudyEffect(study: StudyDefinition): () => number {
    return () => getVolumeMultiplier(study)
}

// The product of every finished study's boost to a global stat
export function getStudyStatMultiplier(stat: GlobalStat): number {
    let multiplier = 1
    for (const study of boostingStudies) {
        if (study.effect.boost?.stat == stat) multiplier *= getStudyEffect(study)()
    }
    return multiplier
}
