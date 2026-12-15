// The game itself: game steps, unlocks, rebirths and automation. The state
// is in state.ts and the formulas the classes share are in rules.ts.
// Nothing here touches the page (no document or window), so the game can
// also run without a browser. ui.js shows this state on the page.

import { jobs, skills, items, unlocks, achievements, trials, startingItems, namesById, idsByName, jobBaseData, jobCategories, skillBaseData, skillCategories, itemBaseData, itemCategories } from "./data.ts"
import { gameData, MAX_LIVES, currencies } from "./state.ts"
import type { LifeBest, LifeEnd, Currency, Vessel, Life } from "./state.ts"
import { boostingOffers, getOfferEffect, clearShop, ownsOffer, getOffer, getShopOffers, AUTO_PURCHASE_OFFER } from "./prestige.ts"
import { boostingStudies, getActiveStudies, getStudy, getStudyCost, getStudyEffect, getStudyProgress, isScriptoriumOpen, isStudied, progressStudies } from "./scriptorium.ts"
import { boostingBoons, getTrial, getVowTrial, getRestriction, isForsworn, isTrialOpen, getNextTier } from "./trials.ts"
import { updateSpeed, getSourceEffect, applyStatBoosts, applySpeed, daysToYears, getLifespan } from "./rules.ts"
import { Job, Skill, Item, TaskRequirement, CoinRequirement, AgeRequirement, CurrencyRequirement } from "./classes.ts"
import type { Requirement } from "./classes.ts"
import type { AchievementDefinition, AnyDefinition, TrialDefinition, TrialGoal, Boost, JobDefinition, SkillDefinition, ItemDefinition, TargetedStat,
    TaskRequirementSpec, CoinRequirementSpec, AgeRequirementSpec } from "./types.ts"

export let skillWithLowestMaxXp: Skill | null = null

// Unlocks that stay unlocked through rebirths
const permanentUnlocks = unlocks.filter(unlock => unlock.permanent).map(unlock => unlock.name)

// undefined for an id that doesn't exist or is missing (e.g. in an old save).
// A missing id (undefined) names nothing, so finds nothing.
export function getTaskById(id: string | undefined): Job | Skill | undefined {
    return gameData.taskData[namesById[id as string]]
}

export function getItemById(id: string | undefined): Item | undefined {
    return gameData.itemData[namesById[id as string]]
}

// Wires up every xp, income and expense multiplier from the boosts declared
// in data.ts. Multipliers are applied from the broadest to the most specific
// ("all", then "jobs"/"skills"/"items", then a category or a single task),
// each group in definition order with skills before items.
function addMultipliers() {
    for (const taskName in gameData.taskData) {
        const task = gameData.taskData[taskName]

        task.xpMultipliers = [task.getMaxLevelMultiplier.bind(task), getHappiness]
        task.xpMultipliers.push(...getBoostEffects("xp", task))
        // Dark magic is fuelled by evil, and the Infernal arts by souls
        if (task.baseData.category == "Dark magic") task.xpMultipliers.push(getEvil)
        if (task.baseData.category == "Infernal arts") task.xpMultipliers.push(getSouls)

        if (task instanceof Job) {
            task.incomeMultipliers = [task.getLevelMultiplier.bind(task)]
            task.incomeMultipliers.push(...getBoostEffects("income", task))
        }
    }

    for (const itemName in gameData.itemData) {
        const item = gameData.itemData[itemName]
        item.expenseMultipliers = getBoostEffects("expense", item)
    }
}

const boostScopes = ["broad", "kind", "specific"]

function getBoostScope(target: string): string {
    if (target == "all") return "broad"
    if (["jobs", "skills", "items"].includes(target)) return "kind"
    return "specific"
}

function boostApplies(target: string, entity: Job | Skill | Item): boolean {
    if (target == "all") return true
    if (target == "jobs") return entity instanceof Job
    if (target == "skills") return entity instanceof Skill
    if (target == "items") return entity instanceof Item
    return entity.baseData.category == target || entity.baseData.id == target
}

// Effect functions of every skill, item, prestige offer and study that
// boosts stat for entity. An offer's effect is 1 until it is owned, and a
// study's until it is finished.
function getBoostEffects(stat: TargetedStat, entity: Job | Skill | Item): (() => number)[] {
    // Only xp, income and expense boosts can match stat, and they always
    // have a target (types.ts)
    const matches = (boost: Boost, scope: string) =>
        boost.stat == stat && getBoostScope(boost.of as string) == scope && boostApplies(boost.of as string, entity)
    const effects: (() => number)[] = []
    for (const scope of boostScopes) {
        for (const source of [...skills, ...items]) {
            for (const boost of source.boosts || []) {
                if (matches(boost, scope)) effects.push(getSourceEffect(source))
            }
        }
        for (const offer of boostingOffers) {
            if (matches(offer.effect.boost as Boost, scope)) effects.push(getOfferEffect(offer))
        }
        for (const study of boostingStudies) {
            if (matches(study.effect.boost as Boost, scope)) effects.push(getStudyEffect(study))
        }
        for (const boon of boostingBoons) {
            if (matches(boon.boost, scope)) effects.push(boon.effect)
        }
    }
    return effects
}

// A property's effect is always happiness, applied after other boosts
export function getHappiness() {
    return applyStatBoosts("happiness", 1) * gameData.currentProperty.getEffect()
}

function getEvil() {
    return gameData.evil
}

function getSouls() {
    return gameData.souls
}

// Souls multiply the evil gained, 1 + souls / 10, unless a vow forswears it
export function getEvilGain() {
    const soulsPassive = getRestriction().noSoulsPassive ? 1 : 1 + gameData.souls / 10
    return applyStatBoosts("evilGain", 1) * soulsPassive
}

// What signing the Pact gains: the square root of a tenth of the evil held,
// times whatever boosts soulGain, rounded down. 15 souls at the gate.
export function getSoulGain(evil = gameData.evil) {
    return Math.floor(Math.sqrt(evil / 10) * applyStatBoosts("soulGain", 1))
}

// The evil to hold for signing to gain this many souls, with soulGain as
// boosted now
export function getSoulEvil(souls: number): number {
    return Math.ceil((souls / applyStatBoosts("soulGain", 1)) ** 2 * 10)
}

// The evil where the next soul comes, beyond what signing now gains
export function getNextSoulEvil(): number {
    return getSoulEvil(getSoulGain() + 1)
}

// The Pact's gate: 2,500 evil held and age 300, both reached in this life
export function isPactReady(): boolean {
    return isUnlocked("pact_evil") && isUnlocked("pact_age")
}

// The longest life this cycle, in years: the oldest age reached since time
// was last unmade, this life included
export function getLongestLife(): number {
    return Math.max(gameData.longestLife, daysToYears(gameData.days))
}

// What unmaking time gains (decision P24, as GAME-132 tuned it):
// ⌊(longest life ÷ 100) × 2 × echoGain⌋. Souls only open the gate: past it
// they add nothing, so they can go into Vessels, which outlast the
// unmaking, instead. 10 echoes with a 500-year life, 15 with a 750-year one.
export function getEchoGain(longestLife = getLongestLife()): number {
    return Math.floor(longestLife / 100 * 2 * applyStatBoosts("echoGain", 1))
}

// Unmake Time's gate: 100 souls held and age 500, both reached in this life
export function isUnmakeReady(): boolean {
    return isUnlocked("unmake_souls") && isUnlocked("unmake_age")
}

// The Insight a day of life adds for each power of ten that the skill
// levels add up to (getInsightRate). Study costs are tuned against it
// (GAME-136).
export const INSIGHT_PER_DAY = 1

// The sum of every skill's level in this life
export function getSkillLevelSum(): number {
    let sum = 0
    for (const taskName in gameData.taskData) {
        const task = gameData.taskData[taskName]
        if (task instanceof Skill) sum += task.level
    }
    return sum
}

// The Insight each day of life adds, once the Scriptorium is open:
// INSIGHT_PER_DAY × log₁₀(1 + the sum of skill levels) × insightGain. The
// log keeps it growing through a life without running away late on. 0
// before the Scriptorium opens.
export function getInsightRate(): number {
    if (!isScriptoriumOpen()) return 0
    return INSIGHT_PER_DAY * Math.log10(1 + getSkillLevelSum()) * applyStatBoosts("insightGain", 1)
}

// The game days a study being worked on needs to finish at today's rate,
// with Insight shared between the studies being worked on. Infinity while
// no Insight comes in.
export function getStudyDaysLeft(id: string): number {
    const study = getStudy(id)
    if (!study) return Infinity
    const left = getStudyCost(study) - getStudyProgress(id)
    if (left <= 0) return 0
    const share = getInsightRate() / Math.max(1, getActiveStudies().length)
    return share > 0 ? left / share : Infinity
}

// Adds the Insight of this step's days. Like the days, nothing is added
// while paused or once the life is over.
function increaseInsight(): void {
    progressStudies(getInsightRate() * applySpeed(1))
}

// Raises the most of each currency ever held to what is held now
function updateMostHeld(): void {
    for (const currency of currencies) {
        if (gameData[currency] > gameData.mostHeld[currency]) gameData.mostHeld[currency] = gameData[currency]
    }
}

function applyExpenses() {
    const coins = applySpeed(getExpense())
    gameData.coins -= coins
    if (gameData.coins < 0) {    
        goBankrupt()
    }
}

export function getExpense() {
    let expense = 0
    expense += gameData.currentProperty.getExpense()
    for (const misc of gameData.currentMisc) {
        expense += misc.getExpense()
    }
    return expense
}

function goBankrupt() {
    gameData.coins = 0
    // The starting property (checked in data.ts)
    gameData.currentProperty = getItemById(startingItems.property) as Item
    gameData.currentMisc = []
}

export function setPause() {
    gameData.paused = !gameData.paused
}

export function setTimeWarping() {
    gameData.timeWarpingEnabled = !gameData.timeWarpingEnabled
}

export function setAutoPromote(enabled: boolean): void {
    gameData.automation.autoPromote = enabled
}

export function setAutoLearn(enabled: boolean): void {
    gameData.automation.autoLearn = enabled
}

export function setAutoPurchase(enabled: boolean): void {
    gameData.automation.autoPurchase = enabled
}

// The Tithes that each let one category keep its max levels through Embrace
// evil (data.ts)
const BINDING_OFFERS = ["bound_memories", "second_binding", "third_binding"]

// Every job and skill category, the ones a binding can hold
export const bindableCategories: readonly string[] = [...Object.keys(jobCategories), ...Object.keys(skillCategories)]

// How many categories can be bound: one per binding Tithe owned
export function getBindingCount(): number {
    return BINDING_OFFERS.filter(ownsOffer).length
}

// The categories bound now, as many as the bindings owned allow
export function getBoundCategories(): string[] {
    return gameData.boundCategories.slice(0, getBindingCount())
}

// Chooses the bound categories, in order. Unknown or repeated categories are
// left out, and only as many as the bindings owned allow are kept. The
// choice only counts when evil is embraced, so it can change at any time.
export function setBoundCategories(categories: readonly string[]): void {
    const chosen = categories.filter((category, index) => bindableCategories.includes(category) && categories.indexOf(category) == index)
    gameData.boundCategories = chosen.slice(0, getBindingCount())
}

// The Vessels (data.ts): each slot offer owned is one Vessel, and the
// highest cap offer owned is the most levels a Vessel can hold
const VESSEL_SLOT_OFFERS = ["first_vessel", "second_vessel", "third_vessel", "fourth_vessel"]
const VESSEL_CAPS: Record<string, number> = {first_vessel: 10, deeper_vessel: 25, wider_vessel: 50, brimmed_vessel: 100}

// Every job and skill id, the tasks a Vessel can hold
export const vesselTasks: readonly string[] = [...jobs, ...skills].map(task => task.id)

export function getVesselSlotCount(): number {
    return VESSEL_SLOT_OFFERS.filter(ownsOffer).length
}

// The most levels a Vessel can hold, 0 before the first Vessel
export function getVesselCap(): number {
    return Math.max(0, ...Object.keys(VESSEL_CAPS).filter(ownsOffer).map(id => VESSEL_CAPS[id]))
}

// One Vessel per slot owned, empty ones included
export function getVessels(): Vessel[] {
    const vessels: Vessel[] = []
    for (let slot = 0; slot < getVesselSlotCount(); slot++) vessels.push(gameData.vessels[slot] ?? {task: null, level: 0})
    return vessels
}

// The souls the level-th level of a Vessel costs: each level one more than
// the last, so filling a Vessel to 10 costs 55 and to 100 costs 5,050. A
// placeholder for balancing (GAME-132).
export function getVesselLevelCost(level: number): number {
    return level
}

function isVesselSlot(slot: number): boolean {
    return Number.isInteger(slot) && slot >= 0 && slot < getVesselSlotCount()
}

// Binds a job or skill (by id) to a Vessel. A Vessel that held another task
// loses its level; a task already in another Vessel can't be bound twice.
// Returns whether it was bound.
export function bindVessel(slot: number, taskId: string): boolean {
    if (!isVesselSlot(slot) || !vesselTasks.includes(taskId)) return false
    const vessels = getVessels()
    if (vessels[slot].task == taskId) return true
    if (vessels.some(vessel => vessel.task == taskId)) return false
    vessels[slot] = {task: taskId, level: 0}
    gameData.vessels = vessels
    return true
}

// Empties a Vessel. Its souls are not given back.
export function releaseVessel(slot: number): void {
    if (!isVesselSlot(slot)) return
    const vessels = getVessels()
    vessels[slot] = {task: null, level: 0}
    gameData.vessels = vessels
}

// Whether a Vessel's next level can be bought now: it holds a task, is
// below the cap, and the souls are there
export function canRaiseVessel(slot: number): boolean {
    if (!isVesselSlot(slot)) return false
    const vessel = getVessels()[slot]
    return vessel.task !== null && vessel.level < getVesselCap() && gameData.souls >= getVesselLevelCost(vessel.level + 1)
}

// Pays souls for a Vessel's next level. Returns whether it was raised.
export function raiseVessel(slot: number): boolean {
    if (!canRaiseVessel(slot)) return false
    const vessels = getVessels()
    const vessel = vessels[slot]
    gameData.souls -= getVesselLevelCost(vessel.level + 1)
    vessels[slot] = {task: vessel.task, level: vessel.level + 1}
    gameData.vessels = vessels
    return true
}

// The Vessels that let Contracts survive Unmake Time, one Contract each
const BOUND_CONTRACT_OFFERS = ["bound_contract", "second_bound_contract"]

export function getBoundContractCount(): number {
    return BOUND_CONTRACT_OFFERS.filter(ownsOffer).length
}

// The Contracts (offer ids) bound now, as many as the bound contracts owned allow
export function getBoundContracts(): string[] {
    return gameData.boundContracts.slice(0, getBoundContractCount())
}

// Chooses the bound Contracts, in order, like setBoundCategories. Only those
// owned when time is unmade survive, so the choice can change at any time.
export function setBoundContracts(ids: readonly string[]): void {
    const chosen = ids.filter((id, index) => getOffer(id)?.layer == "contracts" && ids.indexOf(id) == index)
    gameData.boundContracts = chosen.slice(0, getBoundContractCount())
}

export function setSkillSkipped(skillName: string, skipped: boolean): void {
    const id = idsByName[skillName]
    skipped ? gameData.automation.skippedSkills.add(id) : gameData.automation.skippedSkills.delete(id)
}

// Jobs, skills and items forsworn under this life's vow can't be taken up
export function setTask(taskName: string): void {
    if (isForsworn(taskName)) return
    const task = gameData.taskData[taskName]
    task instanceof Job ? gameData.currentJob = task : gameData.currentSkill = task
}

export function setProperty(propertyName: string): void {
    if (isForsworn(propertyName)) return
    const property = gameData.itemData[propertyName]
    gameData.currentProperty = property
}

export function setMisc(miscName: string): void {
    const misc = gameData.itemData[miscName]
    if (gameData.currentMisc.includes(misc)) {
        for (let i = 0; i < gameData.currentMisc.length; i++) {
            if (gameData.currentMisc[i] == misc) {
                gameData.currentMisc.splice(i, 1)
            }
        }
    } else if (!isForsworn(miscName)) {
        gameData.currentMisc.push(misc)
    }
}

function createData(data: Record<string, Job | Skill | Item>, baseData: Record<string, JobDefinition | SkillDefinition | ItemDefinition>): void {
    for (const key in baseData) {
        const entity = baseData[key]
        createEntity(data, entity)
    }
}

function createEntity(data: Record<string, Job | Skill | Item>, entity: JobDefinition | SkillDefinition | ItemDefinition): void {
    if ("income" in entity) {data[entity.name] = new Job(entity)}
    else if ("maxXp" in entity) {data[entity.name] = new Skill(entity)}
    else {data[entity.name] = new Item(entity)}
}

export function getNet() {
    const net = Math.abs(getIncome() - getExpense())
    return net
}

// Once reached, an unlock stays unlocked for the rest of the life (or for
// good, for permanent unlocks), so every requirement is checked each step.
function updateRequirements() {
    for (const key in gameData.requirements) {
        gameData.requirements[key].isCompleted()
    }
}

function doCurrentTask(task: Job | Skill): void {
    task.increaseXp()
    if (task instanceof Job) {
        increaseCoins()
    }
}

export function getIncome() {
    let income = 0
    income += gameData.currentJob.getIncome()
    return income
}

function increaseCoins() {
    const coins = applySpeed(getIncome())
    gameData.coins += coins
}

function getCategoryFromEntityName(categoryType: Record<string, string[]>, entityName: string): string[] | undefined {
    for (const categoryName in categoryType) {
        const category = categoryType[categoryName]
        if (category.includes(entityName)) {
            return category
        }
    }
}

function getNextEntity<T>(data: Record<string, T>, categoryType: Record<string, string[]>, entityName: string): T | null {
    // Every entity is in a category
    const category = getCategoryFromEntityName(categoryType, entityName) as string[]
    const nextIndex = category.indexOf(entityName) + 1
    if (nextIndex > category.length - 1) return null
    const nextEntityName = category[nextIndex]
    const nextEntity = data[nextEntityName]
    return nextEntity
}

// Scribe's notes studies (data.ts) that change the automation: auto-promote
// climbs the last life's ladder, and auto-learn trains the skill that levels
// soonest
export const REMEMBER_THE_ROUTE = "remember_the_route"
export const A_STEADY_HAND = "a_steady_hand"
export const VOW_KEEPER = "vow_keeper"

// With Remember the route, auto-promote moves to the ladder (job category)
// of the last life's best job as soon as a job on it is open, at the highest
// one open, and climbs it from there
function followLastRoute(): void {
    const lastLife = gameData.lives[gameData.lives.length - 1]
    const lastJob = getTaskById(lastLife?.job.id)
    if (!(lastJob instanceof Job)) return
    const ladder = jobCategories[lastJob.baseData.category]
    if (ladder.includes(gameData.currentJob.name)) return
    const highest = [...ladder].reverse().find(name => gameData.requirements[name].isCompleted())
    if (highest) gameData.currentJob = gameData.taskData[highest] as Job
}

export function autoPromote() {
    if (!gameData.automation.autoPromote) return
    if (isStudied(REMEMBER_THE_ROUTE)) followLastRoute()
    const nextEntity = getNextEntity(gameData.taskData, jobCategories, gameData.currentJob.name)
    if (nextEntity == null || isForsworn(nextEntity.name)) return
    const requirement = gameData.requirements[nextEntity.name]
    // The next entity in a job category is a job
    if (requirement.isCompleted()) gameData.currentJob = nextEntity as Job
}

function checkSkillSkipped(skill: Skill): boolean {
    return gameData.automation.skippedSkills.has(skill.baseData.id)
}

// The skill auto-learn trains: the lowest level, or with A steady hand the
// one that levels soonest
export function setSkillWithLowestMaxXp() {
    const xpDict: Record<string, number> = {}
    const steadyHand = isStudied(A_STEADY_HAND)

    for (const skillName in gameData.taskData) {
        const skill = gameData.taskData[skillName]
        const requirement = gameData.requirements[skillName]
        if (skill instanceof Skill && requirement.isCompleted() && !checkSkillSkipped(skill) && !isForsworn(skillName)) {
            // With A steady hand, the days to the skill's next level
            xpDict[skill.name] = steadyHand ? skill.getXpLeft() / skill.getXpGain() : skill.level
        }
    }

    if (Object.keys(xpDict).length == 0) {
        skillWithLowestMaxXp = getStartingSkill()
        return
    }

    // xpDict isn't empty, so there is a lowest key, and it's a skill
    const skillName = getKeyOfLowestValueFromDict(xpDict) as string
    skillWithLowestMaxXp = gameData.taskData[skillName] as Skill
}

function getKeyOfLowestValueFromDict(dict: Record<string, number>): string | undefined {
    const values: number[] = []
    for (const key in dict) {
        const value = dict[key]
        values.push(value)
    }

    values.sort(function(a, b){return a - b})

    for (const key in dict) {
        const value = dict[key]
        if (value == values[0]) {
            return key
        }
    }
}

export function autoLearn() {
    if (!gameData.automation.autoLearn || !skillWithLowestMaxXp) return
    gameData.currentSkill = skillWithLowestMaxXp
}

// Share of income auto-purchase may spend on upkeep; the rest is kept spare
export const AUTO_PURCHASE_BUDGET = 0.95

// Shop auto-purchase is available while Steward's ledger, a Contract, is owned
export function isAutoPurchaseAvailable(): boolean {
    return ownsOffer(AUTO_PURCHASE_OFFER)
}

// Keeps upkeep within 95% of income, so it can never bankrupt the player.
// The property is the best unlocked one whose upkeep fits on its own, so it
// follows income alone. Misc items fill what is left: the newest goes first
// when they no longer fit, and unlocked ones are switched on, cheapest
// upkeep first, while they do.
export function autoPurchase(): void {
    if (!gameData.automation.autoPurchase || !isAutoPurchaseAvailable()) return
    const budget = getIncome() * AUTO_PURCHASE_BUDGET
    const unlocked = (name: string) => gameData.requirements[name].completed && !isForsworn(name)

    // Properties are listed cheapest first; the starting one is free
    let property = getItemById(startingItems.property) as Item
    for (const name of itemCategories["Properties"]) {
        const item = gameData.itemData[name]
        if (unlocked(name) && item.getExpense() <= budget && item.getExpense() >= property.getExpense()) property = item
    }
    gameData.currentProperty = property

    while (gameData.currentMisc.length > 0 && getExpense() > budget) gameData.currentMisc.pop()

    const candidates = itemCategories["Misc"].map(name => gameData.itemData[name])
        .filter(item => unlocked(item.name) && !gameData.currentMisc.includes(item))
        .sort((a, b) => a.getExpense() - b.getExpense())
    for (const item of candidates) {
        if (getExpense() + item.getExpense() > budget) break
        gameData.currentMisc.push(item)
    }
}

export function getDay() {
    const day = Math.floor(gameData.days - daysToYears(gameData.days) * 365)
    return day
}

function increaseDays() {
    const increase = applySpeed(1)
    gameData.days += increase
}

// Builds every unlock requirement from the game data (see data.ts).
// Requirements are keyed by display name; specs in the data refer to
// other entities by id.
function createRequirements(): Record<string, Requirement> {
    const requirements: Record<string, Requirement> = {}
    for (const definition of [...unlocks, ...jobs, ...skills, ...items]) {
        requirements[definition.name] = createRequirement(definition)
    }
    return requirements
}

// The specs in one definition are all the same kind (types.ts, and checked
// below), so each branch knows which kind it has
export function createRequirement(definition: AnyDefinition): Requirement {
    const specs = definition.requires
    const types = new Set(specs.map(spec => Object.keys(spec).find(key => key != "level")))
    if (types.size > 1) throw new Error(definition.name + " mixes different kinds of requirement")

    if (specs.length == 0 || types.has("task")) {
        return new TaskRequirement((specs as readonly TaskRequirementSpec[]).map(function(spec) {
            if (!(spec.task in namesById)) throw new Error(definition.name + " requires unknown task " + spec.task)
            return {task: namesById[spec.task], requirement: spec.level}
        }))
    }
    if (types.has("coins")) return new CoinRequirement((specs as readonly CoinRequirementSpec[]).map(spec => ({requirement: spec.coins})))
    if (types.has("age")) return new AgeRequirement((specs as readonly AgeRequirementSpec[]).map(spec => ({requirement: spec.age})))
    for (const currency of currencies) {
        if (!types.has(currency)) continue
        return new CurrencyRequirement(currency, specs.map(spec => ({requirement: (spec as Partial<Record<Currency, number>>)[currency] as number})))
    }
    throw new Error(definition.name + " has an unknown kind of requirement")
}

// Builds the game state for a new game, before any save is applied
export function initGameData() {
    createData(gameData.taskData, jobBaseData)
    createData(gameData.taskData, skillBaseData)
    createData(gameData.itemData, itemBaseData) 

    // The starting ids are a job, a skill and a property (checked in data.ts)
    gameData.currentJob = getTaskById(startingItems.job) as Job
    gameData.currentSkill = getTaskById(startingItems.skill) as Skill
    gameData.currentProperty = getItemById(startingItems.property) as Item
    gameData.currentMisc = []

    gameData.requirements = createRequirements()

    addMultipliers()
}

// The highest level any job (or skill) has reached in this life. The first
// one wins a tie, and a life without levels gives the first of them.
export function getBestOfLife(kind: typeof Job | typeof Skill): LifeBest {
    let best: Job | Skill | undefined
    for (const taskName in gameData.taskData) {
        const task = gameData.taskData[taskName]
        if (task instanceof kind && (!best || task.level > best.level)) best = task
    }
    return {id: (best as Job | Skill).baseData.id, level: (best as Job | Skill).level}
}

// The most coins held in this life, counting those held right now
export function getLifePeakCoins(): number {
    return Math.max(gameData.lifePeakCoins, gameData.coins)
}

// The life being lived, 1-based: every reset of any kind starts a new one
export function getLifeNumber(): number {
    return gameData.rebirthOneCount + gameData.rebirthTwoCount + gameData.pactCount + gameData.unmakeCount + gameData.apotheosisCount + 1
}

// Writes the life that is ending into the history, before the reset. A vow
// it was lived under ends with it: kept only when it is fulfilled.
function recordLife(end: LifeEnd, gained: {evil?: number, souls?: number, echoes?: number} = {}, kept = false): void {
    gameData.longestLife = getLongestLife()
    const life: Life = {
        life: getLifeNumber(),
        end: end,
        age: daysToYears(gameData.days),
        job: getBestOfLife(Job),
        skill: getBestOfLife(Skill),
        peakCoins: getLifePeakCoins(),
        evil: gained.evil ?? 0,
        souls: gained.souls ?? 0,
        echoes: gained.echoes ?? 0,
    }
    if (gameData.vow) life.vow = {...gameData.vow, kept}
    gameData.vow = null
    gameData.lives.push(life)
    if (gameData.lives.length > MAX_LIVES) gameData.lives.splice(0, gameData.lives.length - MAX_LIVES)
}

// Each reset records the life that ends, counts itself, clears its layer and
// every layer below it, then adds what it gains.

export function rebirthOne() {
    recordLife("rebirth")
    gameData.rebirthOneCount += 1

    resetLife()
}

export function rebirthTwo() {
    const evilGain = getEvilGain()
    recordLife("evil", {evil: evilGain})
    gameData.rebirthTwoCount += 1

    resetEvilLayer()
    gameData.evil += evilGain
    updateMostHeld()
}

// Trials of the Eye (trials.ts). A vow is taken at Touch the eye, for the
// life that follows.

// A check of one condition of a Trial's goal (types.ts, TrialGoal). A
// requirement is read as it is now (getCondition), never from completed, so
// it holds nothing over from an earlier life; a job reached is its unlock,
// which every life starts without. Building a requirement checks it
// (unknown tasks).
function goalCheck(trial: TrialDefinition, goal: TrialGoal): () => boolean {
    if ("reached" in goal) {
        const name = namesById[goal.reached]
        return () => gameData.requirements[name].completed
    }
    const requirement = createRequirement({id: trial.id, name: trial.name, requires: [goal]})
    return () => requirement.requirements.every(condition => requirement.getCondition(condition))
}

// The checks of each Trial's tiers' goals, by Trial id then tier
const vowGoals: Record<string, (() => boolean)[][]> = Object.create(null)
for (const trial of trials) {
    vowGoals[trial.id] = trial.tiers.map(tier => tier.goal.map(goal => goalCheck(trial, goal)))
}

// Whether this life's vow has reached its goal, so it can be fulfilled
export function isVowFulfillable(): boolean {
    const checks = gameData.vow ? vowGoals[gameData.vow.trial]?.[gameData.vow.tier] : undefined
    return checks !== undefined && checks.every(check => check())
}

// Whether a vow can be taken on this Trial now (trials.ts, isTrialOpen)
export function canTakeVow(trialId: string): boolean {
    const trial = getTrial(trialId)
    return trial !== undefined && isTrialOpen(trial)
}

// With the Vow keeper study, the Trial to take again: the one this life is
// lived under, else the last one a life was, while it still has a tier to
// keep
export function getVowToRepeat(): TrialDefinition | undefined {
    if (!isStudied(VOW_KEEPER)) return undefined
    const lastVowed = [...gameData.lives].reverse().find(life => life.vow !== undefined)
    const id = gameData.vow?.trial ?? lastVowed?.vow?.trial
    return id !== undefined && canTakeVow(id) ? getTrial(id) : undefined
}

// Touches the eye, then lives the next life under the Trial's next tier. A
// vow already running lapses with the life it was lived under. Returns
// whether the vow was taken.
export function touchTheEyeUnderVow(trialId: string): boolean {
    if (!canTakeVow(trialId)) return false
    const trial = getTrial(trialId) as TrialDefinition
    rebirthOne()
    gameData.vow = {trial: trial.id, tier: getNextTier(trial) as number}
    keepToVow()
    return true
}

// Ends a life whose vow has reached its goal as a Touch the eye, keeps the
// tier and so grants its boon. Returns whether it was fulfilled.
export function fulfilVow(): boolean {
    if (!isVowFulfillable()) return false
    const vow = gameData.vow as {trial: string, tier: number}
    recordLife("rebirth", {}, true)
    gameData.trialTiersKept[vow.trial] = Math.max(gameData.trialTiersKept[vow.trial] ?? 0, vow.tier + 1)
    gameData.rebirthOneCount += 1

    resetLife()
    return true
}

// The job and skill a life starts with: the starting ones, unless the vow
// forswears them. Then the first job or skill that needs nothing and isn't
// forsworn (checked in trials.ts).
function getStartingJob(): Job {
    const starting = getTaskById(startingItems.job) as Job
    return isForsworn(starting.name) ? firstFreeTask(jobs) as Job : starting
}

function getStartingSkill(): Skill {
    const starting = getTaskById(startingItems.skill) as Skill
    return isForsworn(starting.name) ? firstFreeTask(skills) as Skill : starting
}

function firstFreeTask(definitions: readonly (JobDefinition | SkillDefinition)[]): Job | Skill {
    const definition = definitions.find(definition => definition.requires.length == 0 && !isForsworn(definition.name))
    return gameData.taskData[(definition as JobDefinition | SkillDefinition).name]
}

// Leaves whatever the vow forswears: the job and skill go back to the
// life's starting ones, the property to the starting one, and forsworn Misc
// items are put away
function keepToVow(): void {
    if (!getVowTrial()) return
    if (isForsworn(gameData.currentJob.name)) gameData.currentJob = getStartingJob()
    if (isForsworn(gameData.currentSkill.name)) gameData.currentSkill = getStartingSkill()
    if (isForsworn(gameData.currentProperty.name)) gameData.currentProperty = getItemById(startingItems.property) as Item
    gameData.currentMisc = gameData.currentMisc.filter(item => !isForsworn(item.name))
}

// The resets above Rebirth II. Nothing in the game calls them yet: the
// Pact opens in P4, and the layers after it later still.

export function signPact() {
    const soulGain = getSoulGain()
    recordLife("pact", {souls: soulGain})
    gameData.pactCount += 1

    resetPactLayer()
    gameData.souls += soulGain
    updateMostHeld()
}

export function unmakeTime() {
    const echoGain = getEchoGain()
    recordLife("unmake", {echoes: echoGain})
    gameData.unmakeCount += 1

    resetUnmakeLayer()
    gameData.echoes += echoGain
    updateMostHeld()
}

export function apotheosis() {
    recordLife("apotheosis")
    gameData.apotheosisCount += 1

    resetApotheosisLayer()
    gameData.divinity += 1
    updateMostHeld()
}

// Layers, lowest first. Each one calls the layer below it, then clears what
// is its own, so a higher layer can rely on the lower ones being done.

// The coins every life starts with while Inheritance, a Contract, is owned:
// enough to move past the Wooden hut at once. A placeholder for balancing.
export const INHERITANCE = 75000

// The life: coins, age, levels (their max levels kept), what is being done
// and every unlock that isn't permanent
function resetLife() {
    gameData.coins = ownsOffer("inheritance") ? INHERITANCE : 0
    gameData.lifePeakCoins = 0
    gameData.days = 365 * 14
    // The starting ids are a job, a skill and a property (checked in data.ts)
    gameData.currentJob = getTaskById(startingItems.job) as Job
    gameData.currentSkill = getTaskById(startingItems.skill) as Skill
    gameData.currentProperty = getItemById(startingItems.property) as Item
    gameData.currentMisc = []

    for (const taskName in gameData.taskData) {
        const task = gameData.taskData[taskName]
        if (task.level > task.maxLevel) task.maxLevel = task.level
        task.level = 0
        task.xp = 0
    }
    // Each Vessel's task starts the new life at the Vessel's level
    for (const vessel of getVessels()) {
        const task = getTaskById(vessel.task ?? undefined)
        if (task) task.level = vessel.level
    }

    for (const key in gameData.requirements) {
        const requirement = gameData.requirements[key]
        if (requirement.completed && permanentUnlocks.includes(key)) continue
        requirement.completed = false
    }
}

// Rebirth II's layer: the max levels the lives below it raised, except in
// the bound categories (Bound memories and the bindings, Tithes). With
// Half-remembered dark, a Contract, Dark magic keeps half of them unbound.
function resetEvilLayer() {
    resetLife()

    const bound = getBoundCategories()
    const halfDark = ownsOffer("half_remembered_dark")
    for (const taskName in gameData.taskData) {
        const task = gameData.taskData[taskName]
        const category = task.baseData.category
        if (bound.includes(category)) continue
        task.maxLevel = halfDark && category == "Dark magic" ? Math.floor(task.maxLevel / 2) : 0
    }
}

// The Pact's layer: evil and the Tithes bought with it, the bindings among
// them, so the bound categories' max levels go too
function resetPactLayer() {
    resetEvilLayer()
    for (const taskName in gameData.taskData) {
        gameData.taskData[taskName].maxLevel = 0
    }
    gameData.evil = 0
    clearShop("tithes")
    gameData.boundCategories = []
}

// Unmaking time's layer: souls and the Contracts bought with them, except
// the bound ones (Bound contract, a Vessel), and the longest life of the
// cycle. The new life has Inheritance's coins only if it was bound.
function resetUnmakeLayer() {
    resetPactLayer()
    gameData.souls = 0
    gameData.longestLife = 0
    const kept = getBoundContracts().filter(ownsOffer)
    clearShop("contracts")
    for (const id of kept) gameData.ownedOffers.add(id)
    gameData.coins = ownsOffer("inheritance") ? INHERITANCE : 0
}

// Apotheosis's layer: echoes, and the Vessels bought with souls and what
// they hold. The Vessels go before the layers below are reset, so the new
// life starts without their levels and no Contract survives. Laws, bought
// with echoes, are never lost.
function resetApotheosisLayer() {
    clearShop("vessels")
    gameData.vessels = []
    gameData.boundContracts = []
    resetUnmakeLayer()
    gameData.echoes = 0
}

// Whether an unlock (by id, see data.ts) has been reached. Only reads the
// state; game steps record unlocks as they are reached.
export function isUnlocked(unlockId: string): boolean {
    return gameData.requirements[namesById[unlockId]].completed
}

// Whether an achievement's condition (data.ts) holds now. Only reads the
// state; awardAchievements records it once it does.
export function meetsAchievement(achievement: AchievementDefinition): boolean {
    const condition = achievement.condition
    if ("resets" in condition) return gameData[condition.resets] > 0
    if ("age" in condition) return daysToYears(gameData.days) >= condition.age
    if ("reached" in condition) return gameData.requirements[namesById[condition.reached]].completed
    if ("living" in condition) return gameData.currentProperty.baseData.id == condition.living
    if ("allOffers" in condition) return getShopOffers(condition.allOffers).every(offer => ownsOffer(offer.id))
    if ("bound" in condition) {
        return condition.bound == "category" ? getBoundCategories().length > 0 : getBoundContracts().some(ownsOffer)
    }
    const cap = getVesselCap()
    return cap > 0 && getVessels().some(vessel => vessel.task !== null && vessel.level >= cap)
}

export function hasAchievement(id: string): boolean {
    return gameData.achievements.has(id)
}

// Earned achievements always show; locked ones once their layer is glimpsed
export function isAchievementShown(achievement: AchievementDefinition): boolean {
    return hasAchievement(achievement.id) || achievement.shownAfter === undefined || isUnlocked(achievement.shownAfter)
}

// Earns every achievement whose condition holds now. Each game step calls
// it, so one is earned as soon as it is met, offline catch-up included.
export function awardAchievements(): void {
    for (const achievement of achievements) {
        if (!hasAchievement(achievement.id) && meetsAchievement(achievement)) gameData.achievements.add(achievement.id)
    }
}

// Like isAlive(), but never changes the game state
export function isLifeOver() {
    return gameData.days >= getLifespan()
}

export function update() {
    increaseDays()
    autoPromote()
    autoLearn()
    autoPurchase()
    doCurrentTask(gameData.currentJob)
    doCurrentTask(gameData.currentSkill)
    applyExpenses()
    updateRequirements()
    increaseInsight()
    // Only watches the coins; it changes nothing the game uses
    gameData.lifePeakCoins = getLifePeakCoins()
    updateMostHeld()
    awardAchievements()
}

// The game always advances in fixed steps of 1 / updateSpeed seconds, however
// often it is called, so the maths of each step never changes.
const stepDuration = 1000 / updateSpeed

// After a long gap (a sleeping laptop, a throttled background tab) catch up
// at most this much game time at once and drop the rest, so the page never
// freezes.
export const MAX_CATCH_UP_MS = 20 * 1000

// Real time (ms) that hasn't been turned into game steps yet
export let unsteppedTime = 0

// Called after each step that advanceGameTime runs. Only dev tools (the
// playthrough recorder, src/dev/) watch the steps; the game never does.
let stepObserver: (() => void) | null = null

// Watches every step from now on; returns a function that stops watching
export function observeSteps(observer: () => void): () => void {
    stepObserver = observer
    return () => {
        if (stepObserver == observer) stepObserver = null
    }
}

// Runs one game step for every step's worth of real time that has passed,
// up to MAX_CATCH_UP_MS. Returns the number of steps run.
export function advanceGameTime(elapsedMs: number): number {
    unsteppedTime += Math.max(elapsedMs, 0)
    let steps = Math.floor(unsteppedTime / stepDuration)
    const maxSteps = Math.floor(MAX_CATCH_UP_MS / stepDuration)
    if (steps > maxSteps) {
        steps = maxSteps
        unsteppedTime = 0
    } else {
        unsteppedTime -= steps * stepDuration
    }
    for (let i = 0; i < steps; i++) {
        update()
        stepObserver?.()
    }
    return steps
}
