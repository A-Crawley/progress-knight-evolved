// A bot that plays Progress Knight the way a good player would, using the
// game's own engine and nothing else: no page, no timers. tools/bot/run.ts
// plays it life after life and reports how far each life got; the tests use
// it to check that the game can still be played past its walls.
//
// The route, which is what gets past Immortality's wall (Apprentice mage 10
// needs Mana control 400, out of reach on a Merchant's happiness):
//
// - Spend up to 90% of income on the best property, then misc items. Once
//   shop auto-purchase is available, switch it on and leave items to it.
// - Level skills evenly, by weight: always the unlocked skill with the
//   lowest level / weight (SKILL_WEIGHTS, 1 for most).
// - Jobs: the best Common job until Squire opens, then up the Military line
//   to Elite knight. Only with Elite knight reached in this life, the Arcane
//   Association: each Arcane job up to the level the next one needs, and
//   otherwise whichever unlocked job pays most right now.
// - Buy every open Tithe, Contract and Vessel it can afford, cheapest first, as long
//   as it still holds enough evil and souls for every skill it has opened
//   (reserveOf) and, once its lives reach 300, the Pact's 2,500 evil, and
//   once they reach 500, Unmake Time's 100 souls; and
//   bind Magic, then Dark magic, then the Arcane Association (Mana control,
//   Immortality and the lifespan skills carry its route). Fill the Vessels
//   with the jobs slowest to regrow (VESSEL_TASKS) and raise the lowest one
//   a level at a time while it keeps the soul reserve, and bind the dearest
//   Contracts to survive Unmake Time (BOUND_CONTRACTS).
// - In the Scriptorium, whenever a scribe is free, start the open study
//   that would finish soonest (the least Insight left), as long as its
//   extra cost keeps the evil and soul reserves (chooseStudies).
// - At the end of a life, unmake time if it's ready (100 souls at 500) and
//   lifespan has levelled off, first spending every soul on Vessels (souls
//   past the gate add no echoes, and the unmaking takes them); else sign
//   the Pact if it's ready (2,500 evil
//   at 300), the first time and then whenever lifespan has levelled off;
//   else embrace evil if it reached 200, the same way; else touch the eye.
// - Trials of the Eye: a life that would end by touching the eye ends under
//   a vow instead while a Trial has a tier open, taking the one whose goal
//   looks cheapest (chooseVow). Under a vow, leave whatever it forswears
//   alone, fulfil the vow as soon as its goal is met, and otherwise let it
//   lapse with the life, by touching the eye.

import { itemCategories, jobs, namesById, skills, unlocks } from "../../src/game/data.ts"
import { gameData } from "../../src/game/state.ts"
import { getOpenOffers, buyOffer, ownsOffer } from "../../src/game/prestige.ts"
import { bindVessel, getVesselLevelCost, getVessels, raiseVessel, setBoundContracts } from "../../src/game/engine.ts"
import { fulfilVow, getTaskById, isVowFulfillable, touchTheEyeUnderVow } from "../../src/game/engine.ts"
import { getNextTier, getTrial, isForsworn, isTrialOpen } from "../../src/game/trials.ts"
import { goalProgress } from "../../src/ui/vowText.ts"
import { trials } from "../../src/game/data.ts"
import { getIncome, getLifeNumber, setBoundCategories, isAutoPurchaseAvailable, isPactReady, isUnlocked, isUnmakeReady, rebirthOne, rebirthTwo, setAutoPurchase, signPact, unmakeTime, update } from "../../src/game/engine.ts"
import { applyStatBoosts, getLifespan, isAlive, updateSpeed } from "../../src/game/rules.ts"
import { canStartStudy, getFreeScribeCount, getScribeCount, getStudyCost, getStudyProgress, getStudyStatMultiplier, startStudy } from "../../src/game/scriptorium.ts"
import { studies } from "../../src/game/data.ts"
import type { StudyDefinition, TrialDefinition, TrialGoal } from "../../src/game/types.ts"
import type { Job, Skill } from "../../src/game/classes.ts"
import type { JobDefinition } from "../../src/game/types.ts"

// Share of income spent on property and misc items
const BUDGET = 0.9

// How often, in game steps, the bot shops and picks its job and skill
const SHOP_EVERY = 100
const CHOOSE_EVERY = 20

const ARCANE = "The Arcane Association"

function unlocked(name: string): boolean {
    return gameData.requirements[name].isCompleted()
}

// Unlocked, and not forsworn under this life's vow
function usable(name: string): boolean {
    return unlocked(name) && !isForsworn(name)
}

function task(definition: JobDefinition): Job {
    return gameData.taskData[definition.name] as Job
}

// A job or skill's level this life, by id
export function levelOf(id: string): number {
    return gameData.taskData[namesById[id]]?.level ?? 0
}

// The best property within budget, then every misc item that still fits
export function shop(): void {
    const budget = getIncome() * BUDGET
    let property = gameData.itemData["Homeless"]
    for (const name of itemCategories["Properties"]) {
        const item = gameData.itemData[name]
        if (usable(name) && item.getExpense() <= budget && item.getExpense() >= property.getExpense()) property = item
    }
    gameData.currentProperty = property
    gameData.currentMisc = []
    let spent = property.getExpense()
    for (const name of itemCategories["Misc"]) {
        const item = gameData.itemData[name]
        if (usable(name) && spent + item.getExpense() <= budget) {
            gameData.currentMisc.push(item)
            spent += item.getExpense()
        }
    }
}

// The highest unlocked job in a category, or null
function topOf(category: string): Job | null {
    let top: Job | null = null
    for (const job of jobs) {
        if (job.category == category && usable(job.name)) top = task(job)
    }
    return top
}

// The unlocked job that pays most per day right now
function bestPaid(): Job {
    let best = gameData.currentJob
    for (const job of jobs) {
        if (usable(job.name) && task(job).getIncome() > best.getIncome()) best = task(job)
    }
    return best
}

// Under a vow whose goal is a job's level, or reaching a job, that job,
// while the goal is still to meet
function vowGoalJob(): JobDefinition | undefined {
    const trial = gameData.vow ? getTrial(gameData.vow.trial) : undefined
    if (!trial || !gameData.vow) return undefined
    for (const condition of trial.tiers[gameData.vow.tier].goal) {
        const id = "reached" in condition ? condition.reached : condition.task
        const job = jobs.find(job => job.id == id)
        if (!job) continue
        const level = "reached" in condition ? 1 : condition.level as number
        if (task(job).level < level) return job
    }
    return undefined
}

export function chooseJob(): void {
    // Work the vow's goal job once it opens; until then the usual route
    // leads there
    const goal = vowGoalJob()
    if (goal && usable(goal.name)) {
        gameData.currentJob = task(goal)
        return
    }
    if (!unlocked("Elite knight")) {
        gameData.currentJob = topOf("Military") ?? topOf("Common work") ?? gameData.currentJob
        return
    }
    // An Arcane job the next one is waiting on
    const arcane = jobs.filter(job => job.category == ARCANE)
    for (let i = 0; i < arcane.length - 1; i++) {
        const current = arcane[i], next = arcane[i + 1]
        if (!usable(current.name) || unlocked(next.name)) continue
        const waiting = next.requires.some(spec => spec.task == current.id && task(current).level < spec.level)
        if (waiting) {
            gameData.currentJob = task(current)
            return
        }
    }
    gameData.currentJob = bestPaid()
}

// Chairman needs Mana control 2000 and Master wizard 10. Levelled evenly
// with every other skill, Mana control stalls near 1,800, so with Master
// wizard open the bot trains Mana control alone until Chairman opens.
function chairmanSkill(): Skill | null {
    if (!unlocked("Master wizard") || unlocked("Chairman") || isForsworn("Mana control")) return null
    return gameData.taskData[namesById["mana_control"]] as Skill
}

// Skills the bot levels further than the rest: a skill with weight 2 is
// kept at twice the level of one with weight 1. The lifespan skills and
// Forbidden lore (which speeds up Immortality) are what get lives past
// 300. Favouring Dark influence and Demon training instead stalled lives at
// 70 and 198 years, so every other skill, the Fundamentals included, stays
// at 1.
export const SKILL_WEIGHTS: Record<string, number> = {
    life_drain: 2,
    undying: 2,
    forbidden_lore: 2,
    // The Infernal arts' lifespan skill, once the first Pact opens them
    hellfire_vigour: 2,
}

export function chooseSkill(): void {
    const focus = chairmanSkill()
    if (focus) {
        gameData.currentSkill = focus
        return
    }
    let lowest: Skill | null = null
    let lowestShare = Infinity
    for (const skill of skills) {
        if (!usable(skill.name)) continue
        const share = levelOf(skill.id) / (SKILL_WEIGHTS[skill.id] ?? 1)
        if (share < lowestShare) {
            lowest = gameData.taskData[skill.name] as Skill
            lowestShare = share
        }
    }
    if (lowest) gameData.currentSkill = lowest
}

// The categories the bot binds, in order, as far as its bindings go
export const BOUND_CATEGORIES = ["Magic", "Dark magic", "The Arcane Association"]

// The jobs the bot puts in its Vessels, in order: the ones slowest to
// regrow. Duke of the Pit 10 opens Timekeeper at the start of every life
// once time has been unmade, and Chairman 100 opens Cultist at once.
export const VESSEL_TASKS = ["duke_of_the_pit", "chairman", "hellbinder", "master_wizard"]

// The Contracts the bot keeps through Unmake Time: the dearest ones
export const BOUND_CONTRACTS = ["ever_burning", "deeper_pact"]

// The shops the bot buys from, and what each is paid in
const PRESTIGE_SHOPS = {tithes: "evil", contracts: "souls", vessels: "souls"} as const

// The skills' gates in each currency: Dark magic opens by evil held, the
// Infernal arts by souls held
const SKILL_GATES = {evil: [] as number[], souls: [] as number[]}
for (const skill of skills) {
    for (const spec of skill.requires) {
        if ("evil" in spec && spec.evil !== undefined) SKILL_GATES.evil.push(spec.evil)
        if ("souls" in spec && spec.souls !== undefined) SKILL_GATES.souls.push(spec.souls)
    }
}

// A rebirth's gate, from its unlock: the Pact's evil held and age, Unmake
// Time's souls held and age
function gateOf(id: string, key: "evil" | "souls" | "age"): number {
    const spec = unlocks.find(unlock => unlock.id == id)?.requires[0]
    const gate = spec && key in spec ? spec[key as keyof typeof spec] : undefined
    return typeof gate == "number" ? gate : Infinity
}
const PACT_EVIL = gateOf("pact_evil", "evil")
const PACT_AGE = gateOf("pact_age", "age")
const UNMAKE_SOULS = gateOf("unmake_souls", "souls")
const UNMAKE_AGE = gateOf("unmake_age", "age")

// What the bot keeps of a currency: the highest skill gate it holds enough
// for, so that shopping never closes a skill it's levelling (Undying needs
// 2,500 evil held). Dark magic xp is also ×evil held, and the Infernal arts'
// ×souls. Once a recent life has reached the Pact's age, it saves evil for
// the Pact, and once one has reached Unmake Time's, souls for unmaking.
export function reserveOf(currency: "evil" | "souls"): number {
    const reserve = Math.max(0, ...SKILL_GATES[currency].filter(gate => gate <= gameData[currency]))
    const [gate, age] = currency == "evil" ? [PACT_EVIL, PACT_AGE] : [UNMAKE_SOULS, UNMAKE_AGE]
    const inReach = gameData.lives.some(life => life.age >= age)
    return inReach ? Math.max(reserve, gate) : reserve
}

// Every open Tithe and Contract it can afford while keeping its reserve,
// cheapest first in each shop, then its bindings. Steward's ledger, a
// Contract, turns auto-purchase on (step).
export function buyPrestige(): void {
    for (const [shop, currency] of Object.entries(PRESTIGE_SHOPS) as [keyof typeof PRESTIGE_SHOPS, "evil" | "souls"][]) {
        const reserve = reserveOf(currency)
        // Looks again after each buy, as an offer can open another
        for (;;) {
            const offer = getOpenOffers(shop).filter(offer => !ownsOffer(offer.id)).sort((a, b) => a.cost - b.cost)[0]
            if (!offer || gameData[currency] - offer.cost < reserve || !buyOffer(offer.id)) break
        }
    }
    setBoundCategories(BOUND_CATEGORIES)
    setBoundContracts(BOUND_CONTRACTS)
    fillVessels()
}

// Binds VESSEL_TASKS to the empty Vessels, then raises the lowest Vessel a
// level at a time while the souls left keep the reserve
export function fillVessels(reserve = reserveOf("souls")): void {
    getVessels().forEach((vessel, slot) => {
        const task = VESSEL_TASKS.find(id => !getVessels().some(other => other.task == id))
        if (vessel.task === null && task) bindVessel(slot, task)
    })
    for (;;) {
        const vessels = getVessels()
        const lowest = vessels.reduce((best, vessel, slot) => vessel.level < vessels[best].level ? slot : best, 0)
        if (vessels.length == 0 || gameData.souls - getVesselLevelCost(vessels[lowest].level + 1) < reserve || !raiseVessel(lowest)) break
    }
}

// What a study's extra cost leaves of its currency, which must keep the
// reserve. Echoes have none.
function keepsReserve(study: StudyDefinition): boolean {
    const extra = study.extraCost
    if (!extra || study.id in gameData.scriptorium.progress) return true
    const reserve = extra.currency == "echoes" ? 0 : reserveOf(extra.currency)
    return gameData[extra.currency] - extra.amount >= reserve
}

// Sets every free scribe to the open study that would finish soonest: the
// one with the least Insight left, as Insight is shared evenly
export function chooseStudies(): void {
    while (getFreeScribeCount() > 0) {
        const next = studies.filter(study => canStartStudy(study.id) && keepsReserve(study))
            .sort((a, b) => (getStudyCost(a) - getStudyProgress(a.id)) - (getStudyCost(b) - getStudyProgress(b.id)))[0]
        if (!next || !startStudy(next.id)) return
    }
}

// Every volume of every study finished so far
export function volumesStudied(): number {
    let volumes = 0
    for (const id in gameData.scriptorium.volumes) volumes += gameData.scriptorium.volumes[id]
    return volumes
}

// Before unmaking time, which takes every soul: raises the Vessels as far as
// they go, then buys the cheapest open Vessel offer and raises them again,
// until the souls run out
export function spendSoulsOnVessels(): void {
    for (;;) {
        fillVessels(0)
        const next = getOpenOffers("vessels").filter(offer => !ownsOffer(offer.id)).sort((a, b) => a.cost - b.cost)[0]
        if (!next || !buyOffer(next.id)) break
    }
}

// One game step, choosing first when it's time to
export function step(steps: number): void {
    if (steps % SHOP_EVERY == 0) {
        buyPrestige()
        chooseStudies()
    }
    if (isAutoPurchaseAvailable()) setAutoPurchase(true)
    else if (steps % SHOP_EVERY == 0) shop()
    if (steps % CHOOSE_EVERY == 0) {
        chooseJob()
        chooseSkill()
    }
    update()
}

export interface LifeReport {
    life: number
    lifespan: number // years
    age: number // years, at the end
    steps: number
    seconds: number // real time, with time warping as the bot played
    secondsWithoutWarping: number
    warping: number // the time warping speed at the end
    evil: number // held while this life was lived
    evilAfter: number // held once this life had ended
    soulsAfter: number
    echoesAfter: number
    immortality: number
    superImmortality: number
    timeWarping: number
    manaControl: number
    masterWizard: number
    chairman: number
    // Every Dark magic and Infernal arts skill's level, by id
    darkMagic: Record<string, number>
    infernalArts: Record<string, number>
    // The study volumes finished by the end of this life, ever, and in this
    // life: how many, and how many in the back half of the life (by age)
    studied: number
    studiedThisLife: number
    studiedLate: number
    scribes: number
    // Each Vessel's task and level, as "chairman 10"
    vessels: string[]
    job: string
    // The unlocked job that paid most per day at the end, worked or not
    bestJob: string
    bestPay: number
    ended: "unmake" | "pact" | "evil" | "rebirth" | "vow" // vow: fulfilled
    // The vow the life was lived under, as "ascetic I kept" or "ascetic I
    // lapsed", and the one the next life is lived under ("ascetic II")
    vow?: string
    nextVow?: string
    // A lapsed vow's goal as far as it got: "Meditation 60 of 75"
    vowProgress?: string
}

// Trials: how many times the bot lets a tier lapse before it stops taking it
export const VOW_ATTEMPTS = 2

const TIER_NAMES = ["I", "II", "III"]

// The lives let lapse under a tier, the one being lived among them: it is
// only chosen for when it ends without being kept
function lapses(trial: string, tier: number): number {
    const living = gameData.vow?.trial == trial && gameData.vow.tier == tier ? 1 : 0
    return living + gameData.lives.filter(life => life.vow?.trial == trial && life.vow.tier == tier && !life.vow.kept).length
}

// How far a goal looks from what the bot has done: the share of a task's
// best level the goal asks for, of the lifespan for an age, and for a job to
// reach, half if it was reached before. Its dearest condition counts.
function goalCost(goal: readonly TrialGoal[], lifespan: number): number {
    return Math.max(...goal.map(condition => {
        if ("reached" in condition) return (getTaskById(condition.reached)?.maxLevel ?? 0) > 0 ? 0.5 : 1
        if (condition.task !== undefined) {
            const task = getTaskById(condition.task)
            return condition.level / Math.max(1, task?.level ?? 0, task?.maxLevel ?? 0)
        }
        if (condition.age !== undefined) return condition.age / Math.max(1, lifespan)
        return 1
    }))
}

// The open Trial whose next tier's goal looks cheapest, of those not let
// lapse VOW_ATTEMPTS times; first in the data on a tie
export function chooseVow(lifespan: number): TrialDefinition | undefined {
    let best: TrialDefinition | undefined
    let bestCost = Infinity
    for (const trial of trials) {
        if (!isTrialOpen(trial)) continue
        const tier = getNextTier(trial) as number
        if (lapses(trial.id, tier) >= VOW_ATTEMPTS) continue
        const cost = goalCost(trial.tiers[tier].goal, lifespan)
        if (cost < bestCost) [best, bestCost] = [trial, cost]
    }
    return best
}

function levelsOf(category: string): Record<string, number> {
    const levels: Record<string, number> = {}
    for (const skill of skills) {
        if (skill.category == category) levels[skill.id] = levelOf(skill.id)
    }
    return levels
}

// Embracing evil resets every max level, so after the first time a life
// reaches 200 the bot plays rebuild lives (touching the eye) for as long as
// each one outlives the last by at least this share, and embraces evil only
// once lifespan has levelled off
const REBUILD_GAIN = 0.01

// The lifespan of the last life, for rebuild lives to compare against
let lastLifespan = 0

// The lifespan of the last life lived under no vow, for an age goal's cost
let lastFreeLifespan = 0

// Lifespan without what studies add: a volume of an Annals study finishing
// in every rebuild life would otherwise keep the bot rebuilding long after
// its skills had levelled off
function rebuildLifespan(): number {
    return getLifespan() / 365 / getStudyStatMultiplier("lifespan")
}

function levelledOff(lifespan: number): boolean {
    return lifespan < lastLifespan * (1 + REBUILD_GAIN)
}

function shouldEmbraceEvil(lifespan: number): boolean {
    if (!isUnlocked("rebirth_note_3")) return false
    if (gameData.evil == 0) return true
    return levelledOff(lifespan)
}

// The Pact, like evil: at once the first time, then only once rebuilding
// has levelled off
function shouldSignPact(lifespan: number): boolean {
    if (!isPactReady()) return false
    return gameData.pactCount == 0 || levelledOff(lifespan)
}

// Unmake Time once it's ready and rebuilding has levelled off, every time:
// unmaking loses the souls that carry lifespan, so it waits for the most
// a life can give
function shouldUnmakeTime(lifespan: number): boolean {
    return isUnmakeReady() && levelledOff(lifespan)
}

// Plays the life being lived to its end, then ends it: by unmaking time or
// signing the Pact if ready, in evil if it reached 200, each once rebuilding
// has levelled off (the first Pact and evil at once), else by touching the
// eye. A life under a vow ends as soon as the vow can be fulfilled, by
// fulfilling it. A life is cut short after maxSteps. onStep, if given, is called after every step,
// before the life is ended (the playthrough analysis watches the bot's
// unlocks with it); it mustn't change the game.
export function playLife(maxSteps = Infinity, onStep?: () => void): LifeReport {
    gameData.timeWarpingEnabled = true
    const life = getLifeNumber()
    const evil = gameData.evil
    const studiedBefore = volumesStudied()
    let studiedLate = 0
    let steps = 0
    while (isAlive() && steps < maxSteps && !isVowFulfillable()) {
        const studied = volumesStudied()
        step(steps)
        steps++
        if (gameData.days > getLifespan() / 2) studiedLate += volumesStudied() - studied
        onStep?.()
    }
    const age = gameData.days / 365
    const lifespan = getLifespan() / 365
    const rebuilt = rebuildLifespan()
    const best = bestPaid()
    // A vow not met lapses with the life, which only touches the eye
    const vow = gameData.vow
    const ended = isVowFulfillable() ? "vow" : vow !== null ? "rebirth" : shouldUnmakeTime(rebuilt) ? "unmake"
        : shouldSignPact(rebuilt) ? "pact" : shouldEmbraceEvil(rebuilt) ? "evil" : "rebirth"
    // A Trial life is cut short (or forswears much), so it isn't a rebuild
    // life to compare the next one with
    if (gameData.vow === null) lastLifespan = ended == "rebirth" ? rebuilt : 0
    const report: LifeReport = {
        life,
        lifespan,
        age,
        steps,
        seconds: steps / updateSpeed,
        // The game runs 4 days a second before time warping
        secondsWithoutWarping: (age - 14) * 365 / 4,
        warping: applyStatBoosts("gameSpeed", 1),
        evil,
        immortality: levelOf("immortality"),
        superImmortality: levelOf("super_immortality"),
        timeWarping: levelOf("time_warping"),
        manaControl: levelOf("mana_control"),
        masterWizard: levelOf("master_wizard"),
        chairman: levelOf("chairman"),
        darkMagic: levelsOf("Dark magic"),
        infernalArts: levelsOf("Infernal arts"),
        studied: volumesStudied(),
        studiedThisLife: volumesStudied() - studiedBefore,
        studiedLate,
        scribes: getScribeCount(),
        vessels: getVessels().map(vessel => (vessel.task ?? "empty") + " " + vessel.level),
        job: gameData.currentJob.name,
        bestJob: best.name,
        bestPay: best.getIncome(),
        ended,
        evilAfter: evil,
        soulsAfter: gameData.souls,
        echoesAfter: gameData.echoes,
    }
    if (vow !== null) {
        report.vow = vow.trial + " " + TIER_NAMES[vow.tier] + (ended == "vow" ? " kept" : " lapsed")
        if (ended != "vow") report.vowProgress = goalProgress((getTrial(vow.trial) as TrialDefinition).tiers[vow.tier].goal)
    }
    if (vow === null) lastFreeLifespan = lifespan
    const nextVow = ended == "rebirth" ? chooseVow(lastFreeLifespan) : undefined
    if (ended == "vow") fulfilVow()
    else if (ended == "unmake") {
        spendSoulsOnVessels()
        unmakeTime()
    }
    else if (ended == "pact") signPact()
    else if (ended == "evil") rebirthTwo()
    else if (nextVow) {
        touchTheEyeUnderVow(nextVow.id)
        report.nextVow = nextVow.id + " " + TIER_NAMES[gameData.vow?.tier ?? 0]
    }
    else rebirthOne()
    report.evilAfter = gameData.evil
    report.soulsAfter = gameData.souls
    report.echoesAfter = gameData.echoes
    return report
}
