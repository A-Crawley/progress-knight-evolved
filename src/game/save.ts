// Saving, loading, importing and exporting game data.

import { namesById, idsByName, achievements } from "./data.ts"
import { gameData, MAX_LIVES, newScriptorium } from "./state.ts"
import { lifeEnds, currencies } from "./state.ts"
import type { Life, LifeEnd, Currency, Vessel, Vow } from "./state.ts"
import { Job, Skill } from "./classes.ts"
import { getTaskById, getItemById, initGameData, setAutoPromote, setAutoLearn, setAutoPurchase, setBoundCategories, setBoundContracts, setSkillSkipped, getVesselSlotCount, vesselTasks } from "./engine.ts"
import { getOffer } from "./prestige.ts"
import { getStudy, getScribeCount, getMaxVolumes, getStudyCost } from "./scriptorium.ts"
import { getTrial } from "./trials.ts"

// When the game was last saved successfully, for the Settings tab. It isn't
// part of the save.
let lastSavedAt: number | null = null

// Whole seconds since then, or null before the first save
export function secondsSinceSave(): number | null {
    return lastSavedAt === null ? null : Math.max(0, Math.floor((Date.now() - lastSavedAt) / 1000))
}

export function saveGameData() {
    localStorage.setItem("gameDataSave", JSON.stringify(serializeGameData()))
    lastSavedAt = Date.now()
}

export function loadGameData() {
    const rawSave = localStorage.getItem("gameDataSave")
    if (rawSave === null) return

    try {
        const parsedSave = JSON.parse(rawSave)
        backUpLegacySave(parsedSave, rawSave)
        applySaveData(migrateSave(parsedSave))
    } catch (error) {
        // Keep the unreadable save so progress isn't silently lost when the
        // autosave overwrites it with a fresh game.
        console.error("Could not load save:", error)
        localStorage.setItem("gameDataSave_unreadable", rawSave)
    }
}

// The first time a pre-version-2 save is loaded, keep an untouched copy so
// the player can go back to the original game if they want to.
function backUpLegacySave(parsedSave: unknown, rawSave: string): void {
    const isLegacy = parsedSave !== null && typeof parsedSave === "object" && (parsedSave as {version?: unknown}).version === undefined
    if (isLegacy && localStorage.getItem("gameDataSave_legacyBackup") === null) {
        localStorage.setItem("gameDataSave_legacyBackup", rawSave)
    }
}

// Deletes the save (and its backups). The page reloads afterwards. The
// player's display preferences are kept: this resets the game, not the settings.
export function clearSave() {
    for (const key of ["gameDataSave", "gameDataSave_unreadable", "gameDataSave_legacyBackup"]) {
        localStorage.removeItem(key)
    }
}

// Checks an export string and, if it's a save the game can load, stores it
// as the current save. Returns a message for the player if it can't be used
// (the current save is then left alone), or nothing once it's stored.
export function importSave(text: string): string | undefined {
    let data
    try {
        data = JSON.parse(atob(text.trim()))
    } catch {
        return "That doesn't look like a Progress Knight save. Paste the full text from Export."
    }

    let save
    try {
        save = migrateSave(data)
    } catch (error) {
        // migrateSave only throws Errors
        return "That save couldn't be loaded: " + (error as Error).message + "."
    }

    localStorage.setItem("gameDataSave", JSON.stringify(save))
}

// Replaces the game being played with the one in an export string, without
// a page: nothing is read from or written to localStorage. For tools that
// look back at saved moments (the playthrough analysis, src/dev/analysis/).
// The game starts from nothing first, so nothing of the old game is left.
// Throws if the text isn't a save the game can load.
export function loadSaveText(text: string): void {
    let data: unknown
    try {
        data = JSON.parse(atob(text.trim()))
    } catch {
        throw new Error("Not a Progress Knight save")
    }
    const save = migrateSave(data)
    startNewGame()
    initGameData()
    applySaveData(save)
}

// Everything initGameData() doesn't build back to a new game's values (see
// state.ts)
function startNewGame(): void {
    Object.assign(gameData, {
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
        boundCategories: [],
        vessels: [],
        boundContracts: [],
        achievements: new Set<string>(),
        scriptorium: newScriptorium(),
        trialTiersKept: {},
        vow: null,
        lives: [],
        lifePeakCoins: 0,
        longestLife: 0,
        automation: {autoPromote: false, autoLearn: false, autoPurchase: false, skippedSkills: new Set<string>()},
    })
}

// The current game as text the player can copy and import later
export function exportSave(): string {
    return btoa(JSON.stringify(serializeGameData()))
}

// ---------------------------------------------------------------------------
// Versioned save format
//
// A save only holds the state that changes during play. Static game data
// (job/skill/item definitions and requirement definitions) is rebuilt by
// initGameData() in engine.ts on every load, and the save is then applied on
// top.
//
// Version history:
//   (none) - legacy format: the whole gameData object passed to JSON.stringify
//   2      - only mutable state, referring to jobs/skills/items by name
//   3      - the same, referring to everything by id (see data.ts)
//   4      - adds automation settings (auto-promote, auto-learn, skipped skills)
//   5      - adds the history of past lives and the peak purse of this life
//   6 to 9 - used by the calendar and eras systems, since removed. No save
//            the game can load has these versions.
//   10     - adds the prestige layers above evil: souls, echoes, divinity,
//            the count of each new reset, the most of each currency ever
//            held, and the prestige shop offers owned. Lives can also end in
//            "pact", "unmake" or "apotheosis". Later, still in version 10,
//            automation.autoPurchase (saves without it load with it off)
//            and each life's souls gained (lives without it gained none).
//   11     - adds the categories bound by Bound memories and the bindings
//   12     - adds the longest life since time was last unmade, and each
//            life's echoes gained (lives without it gained none)
//   13     - adds the Vessels (each one's task and level) and the Contracts
//            bound to survive Unmake Time
//   14     - adds the achievements earned
//   15     - adds the Scriptorium: Insight held, the volumes finished of
//            each study, the progress of those started and what each
//            scribe works on
//   16     - adds the Trial tiers kept, the vow this life is lived under,
//            and each life's vow (lives without one had none)
// ---------------------------------------------------------------------------

export const SAVE_VERSION = 16

// What each version of a save looks like, as the game wrote it. A save read
// from storage or imported by the player is only checked as far as
// migrateSave() and applySaveData() check it, which is why applySaveData()
// checks every value before using it.

// A saved level, max level and xp; missing values keep their defaults
export interface SavedTask {
    level?: number
    maxLevel?: number
    xp?: number
}

// A reference to a job, skill, item or unlock: a display name in version 2,
// an id from version 3. Missing or unknown ones are skipped when loading.
type SavedRef = string | undefined

interface SaveFields<Version> {
    version: Version
    coins: number
    days: number
    evil: number
    paused: boolean
    timeWarpingEnabled: boolean
    rebirthOneCount: number
    rebirthTwoCount: number
    currentJob: SavedRef
    currentSkill: SavedRef
    currentProperty: SavedRef
    currentMisc: SavedRef[]
    tasks: Record<string, SavedTask> // by name in version 2, by id from 3
    completedRequirements: SavedRef[]
}

// The original game saved its whole gameData object
export interface LegacySave {
    version?: undefined
    coins: number
    days: number
    evil: number
    paused: boolean
    timeWarpingEnabled: boolean
    rebirthOneCount: number
    rebirthTwoCount: number
    currentJob: {name: string} | null
    currentSkill: {name: string} | null
    currentProperty: {name: string} | null
    currentMisc: ({name: string} | null)[]
    taskData: Record<string, SavedTask | null>
    requirements?: Record<string, {completed?: boolean} | null>
}
export type SaveV2 = SaveFields<2>
export type SaveV3 = SaveFields<3>
export interface SaveV4 extends SaveFields<4> {
    automation: {
        autoPromote: boolean
        autoLearn: boolean
        skippedSkills: string[] // skill ids
    }
}
export interface SaveV5 extends Omit<SaveV4, "version"> {
    version: 5
    lives: Life[] // jobs and skills by id, so renamed tasks still resolve
    lifePeakCoins: number
}
export interface SaveV10 extends Omit<SaveV5, "version" | "automation"> {
    version: 10
    automation: SaveV5["automation"] & {
        autoPurchase?: boolean // missing in version 10 saves written before it
    }
    souls: number
    echoes: number
    divinity: number
    pactCount: number
    unmakeCount: number
    apotheosisCount: number
    mostHeld: Record<Currency, number>
    ownedOffers: string[] // offer ids (prestige.ts)
}
export interface SaveV11 extends Omit<SaveV10, "version"> {
    version: 11
    boundCategories: string[] // category names
}
export interface SaveV12 extends Omit<SaveV11, "version"> {
    version: 12
    longestLife: number // years
}
export interface SaveV13 extends Omit<SaveV12, "version"> {
    version: 13
    vessels: Vessel[] // tasks by id
    boundContracts: string[] // offer ids
}
export interface SaveV14 extends Omit<SaveV13, "version"> {
    version: 14
    achievements: string[] // ids (data.ts)
}
export interface SaveV15 extends Omit<SaveV14, "version"> {
    version: 15
    scriptorium: {
        insight: number
        volumes: Record<string, number> // volumes finished, by study id (data.ts)
        progress: Record<string, number> // Insight put into the next volume, by study id
        scribes: (string | null)[] // study ids
    }
}
export interface SaveV16 extends Omit<SaveV15, "version"> {
    version: 16
    trialTiersKept: Record<string, number> // by Trial id (data.ts)
    vow: Vow | null
}
type AnySave = LegacySave | SaveV2 | SaveV3 | SaveV4 | SaveV5 | SaveV10 | SaveV11 | SaveV12 | SaveV13 | SaveV14 | SaveV15 | SaveV16

export function serializeGameData(): SaveV16 {
    const tasks: Record<string, SavedTask> = {}
    for (const name in gameData.taskData) {
        const task = gameData.taskData[name]
        tasks[task.baseData.id] = {level: task.level, maxLevel: task.maxLevel, xp: task.xp}
    }

    const completedRequirements: string[] = []
    for (const key in gameData.requirements) {
        if (gameData.requirements[key].completed) completedRequirements.push(idsByName[key])
    }

    return {
        version: SAVE_VERSION,
        coins: gameData.coins,
        days: gameData.days,
        evil: gameData.evil,
        paused: gameData.paused,
        timeWarpingEnabled: gameData.timeWarpingEnabled,
        rebirthOneCount: gameData.rebirthOneCount,
        rebirthTwoCount: gameData.rebirthTwoCount,
        currentJob: gameData.currentJob.baseData.id,
        currentSkill: gameData.currentSkill.baseData.id,
        currentProperty: gameData.currentProperty.baseData.id,
        currentMisc: gameData.currentMisc.map(function(item) {return item.baseData.id}),
        tasks: tasks,
        completedRequirements: completedRequirements,
        automation: {
            autoPromote: gameData.automation.autoPromote,
            autoLearn: gameData.automation.autoLearn,
            autoPurchase: gameData.automation.autoPurchase,
            skippedSkills: Array.from(gameData.automation.skippedSkills),
        },
        lives: gameData.lives.map(life => ({...life, job: {...life.job}, skill: {...life.skill}, ...(life.vow ? {vow: {...life.vow}} : {})})),
        lifePeakCoins: gameData.lifePeakCoins,
        souls: gameData.souls,
        echoes: gameData.echoes,
        divinity: gameData.divinity,
        pactCount: gameData.pactCount,
        unmakeCount: gameData.unmakeCount,
        apotheosisCount: gameData.apotheosisCount,
        mostHeld: {...gameData.mostHeld},
        ownedOffers: Array.from(gameData.ownedOffers),
        boundCategories: [...gameData.boundCategories],
        longestLife: gameData.longestLife,
        vessels: gameData.vessels.map(vessel => ({...vessel})),
        boundContracts: [...gameData.boundContracts],
        achievements: Array.from(gameData.achievements),
        scriptorium: {
            insight: gameData.scriptorium.insight,
            volumes: {...gameData.scriptorium.volumes},
            progress: {...gameData.scriptorium.progress},
            scribes: [...gameData.scriptorium.scribes],
        },
        trialTiersKept: {...gameData.trialTiersKept},
        vow: gameData.vow ? {...gameData.vow} : null,
    }
}

// Converts any supported save into the current format. Throws if the save
// can't be understood.
export function migrateSave(input: unknown): SaveV16 {
    if (input === null || typeof input !== "object" || Array.isArray(input)) {
        throw new Error("Save is not an object")
    }
    // Its version says which of the formats it is; versions this game doesn't
    // know are rejected below
    let save = input as AnySave

    if (save.version === undefined) save = migrateLegacySave(save)
    if (save.version === 2) save = migrateV2ToV3(save)
    if (save.version === 3) save = migrateV3ToV4(save)
    if (save.version === 4) save = migrateV4ToV5(save)
    if (save.version === 5) save = migrateV5ToV10(save)
    if (save.version === 10) save = migrateV10ToV11(save)
    if (save.version === 11) save = migrateV11ToV12(save)
    if (save.version === 12) save = migrateV12ToV13(save)
    if (save.version === 13) save = migrateV13ToV14(save)
    if (save.version === 14) save = migrateV14ToV15(save)
    if (save.version === 15) save = migrateV15ToV16(save)

    if (save.version > SAVE_VERSION) {
        throw new Error("Save is from a newer version of the game")
    }
    if (save.version !== SAVE_VERSION) {
        // A version none of the types above describe
        throw new Error("Unknown save version " + (save as {version: unknown}).version)
    }

    validateSave(save)
    return save
}

function migrateLegacySave(legacy: LegacySave): SaveV2 {
    if (typeof legacy.taskData !== "object" || legacy.taskData === null) {
        throw new Error("Legacy save has no task data")
    }

    const tasks: Record<string, SavedTask> = {}
    for (const name in legacy.taskData) {
        const task: SavedTask = legacy.taskData[name] || {}
        tasks[name] = {level: task.level, maxLevel: task.maxLevel, xp: task.xp}
    }

    const completedRequirements: string[] = []
    const requirements = legacy.requirements || {}
    for (const key in requirements) {
        const requirement = requirements[key]
        if (requirement && requirement.completed) completedRequirements.push(key)
    }

    const nameOf = function(entity: {name: string} | null): SavedRef {return entity ? entity.name : undefined}

    return {
        version: 2,
        coins: legacy.coins,
        days: legacy.days,
        evil: legacy.evil,
        paused: legacy.paused,
        timeWarpingEnabled: legacy.timeWarpingEnabled,
        rebirthOneCount: legacy.rebirthOneCount,
        rebirthTwoCount: legacy.rebirthTwoCount,
        currentJob: nameOf(legacy.currentJob),
        currentSkill: nameOf(legacy.currentSkill),
        currentProperty: nameOf(legacy.currentProperty),
        currentMisc: Array.isArray(legacy.currentMisc) ? legacy.currentMisc.map(nameOf) : [],
        tasks: tasks,
        completedRequirements: completedRequirements,
    }
}

// Version 2 referred to jobs, skills, items and unlocks by display name.
// Names the game no longer has are dropped.
function migrateV2ToV3(save: SaveV2): SaveV3 {
    const toId = (name: unknown): SavedRef => typeof name === "string" ? idsByName[name] : undefined
    const migrated: SaveV3 = Object.assign({}, save, {version: 3 as const})

    if (save.tasks && typeof save.tasks === "object") {
        const tasks: Record<string, SavedTask> = {}
        migrated.tasks = tasks
        for (const name in save.tasks) {
            const id = toId(name)
            if (id) tasks[id] = save.tasks[name]
        }
    }
    migrated.currentJob = toId(save.currentJob)
    migrated.currentSkill = toId(save.currentSkill)
    migrated.currentProperty = toId(save.currentProperty)
    for (const key of ["currentMisc", "completedRequirements"] as const) {
        if (Array.isArray(save[key])) migrated[key] = save[key].map(toId).filter(Boolean)
    }
    return migrated
}

// Version 3 didn't save automation settings, so they start switched off
function migrateV3ToV4(save: SaveV3): SaveV4 {
    return Object.assign({}, save, {
        version: 4 as const,
        automation: {autoPromote: false, autoLearn: false, skippedSkills: []},
    })
}

// Version 4 didn't keep a history, so it starts empty; the life in progress
// takes the coins held now as its peak so far
function migrateV4ToV5(save: SaveV4): SaveV5 {
    return Object.assign({}, save, {
        version: 5 as const,
        lives: [],
        lifePeakCoins: save.coins,
    })
}

// Version 5 had no layers above evil, so they start empty. The most evil
// ever held starts from the evil held now.
function migrateV5ToV10(save: SaveV5): SaveV10 {
    return Object.assign({}, save, {
        version: 10 as const,
        souls: 0,
        echoes: 0,
        divinity: 0,
        pactCount: 0,
        unmakeCount: 0,
        apotheosisCount: 0,
        mostHeld: {evil: isCount(save.evil) ? save.evil : 0, souls: 0, echoes: 0, divinity: 0},
        ownedOffers: [],
    })
}

// Version 10 had no bindings
function migrateV10ToV11(save: SaveV10): SaveV11 {
    return Object.assign({}, save, {version: 11 as const, boundCategories: []})
}

// Version 11 didn't keep the longest life since time was last unmade, so it
// is the oldest age in the past lives kept since the last life that unmade
// time or ascended (the history keeps the last 50 lives, so an older one
// may be missed)
function migrateV11ToV12(save: SaveV11): SaveV12 {
    let longestLife = 0
    if (Array.isArray(save.lives)) {
        for (const life of save.lives as unknown[]) {
            if (life === null || typeof life !== "object") continue
            const {end, age} = life as Record<string, unknown>
            if (end == "unmake" || end == "apotheosis") longestLife = 0
            else if (isCount(age) && age > longestLife) longestLife = age
        }
    }
    return Object.assign({}, save, {version: 12 as const, longestLife})
}

// Version 12 had no Vessels
function migrateV12ToV13(save: SaveV12): SaveV13 {
    return Object.assign({}, save, {version: 13 as const, vessels: [], boundContracts: []})
}

// Version 13 had no achievements. The first game step earns those the
// state already meets.
function migrateV13ToV14(save: SaveV13): SaveV14 {
    return Object.assign({}, save, {version: 14 as const, achievements: []})
}

// Version 14 had no Scriptorium, so it starts empty
function migrateV14ToV15(save: SaveV14): SaveV15 {
    return Object.assign({}, save, {version: 15 as const, scriptorium: {insight: 0, volumes: {}, progress: {}, scribes: []}})
}

// Version 15 had no Trials
function migrateV15ToV16(save: SaveV15): SaveV16 {
    return Object.assign({}, save, {version: 16 as const, trialTiersKept: {}, vow: null})
}

function validateSave(save: SaveV16): void {
    for (const key of ["coins", "days"] as const) {
        if (!isFiniteNumber(save[key])) throw new Error("Save has an invalid " + key)
    }
    if (typeof save.tasks !== "object" || save.tasks === null) {
        throw new Error("Save has no task data")
    }
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === "number" && isFinite(value)
}

// Applies a current-format save on top of freshly initialised gameData.
// Anything the save doesn't have, or that no longer exists in the game,
// keeps its default value.
function applySaveData(save: SaveV16): void {
    for (const key of ["coins", "days", "evil", "rebirthOneCount", "rebirthTwoCount"] as const) {
        const value: unknown = save[key]
        if (isFiniteNumber(value)) gameData[key] = value
    }
    // A save that lacks it (or has nonsense) starts the peak from the coins held
    gameData.lifePeakCoins = isFiniteNumber(save.lifePeakCoins) && save.lifePeakCoins >= gameData.coins ? save.lifePeakCoins : gameData.coins
    if (Array.isArray(save.lives)) {
        gameData.lives = save.lives.map(readLife).filter((life): life is Life => life !== undefined).slice(-MAX_LIVES)
    }
    if (isCount(save.longestLife)) gameData.longestLife = save.longestLife
    for (const key of ["paused", "timeWarpingEnabled"] as const) {
        const value: unknown = save[key]
        if (typeof value === "boolean") gameData[key] = value
    }

    for (const id in save.tasks) {
        const task = getTaskById(id)
        const savedTask = save.tasks[id]
        if (!task || !savedTask) continue
        for (const key of ["level", "maxLevel", "xp"] as const) {
            const value: unknown = savedTask[key]
            if (isFiniteNumber(value)) task[key] = value
        }
    }

    const job = getTaskById(save.currentJob)
    if (job instanceof Job) gameData.currentJob = job

    const skill = getTaskById(save.currentSkill)
    if (skill instanceof Skill) gameData.currentSkill = skill

    const property = getItemById(save.currentProperty)
    if (property && property.baseData.category == "Properties") gameData.currentProperty = property

    if (Array.isArray(save.currentMisc)) {
        gameData.currentMisc = []
        for (const id of save.currentMisc) {
            const item = getItemById(id)
            if (item && item.baseData.category == "Misc" && !gameData.currentMisc.includes(item)) {
                gameData.currentMisc.push(item)
            }
        }
    }

    if (Array.isArray(save.completedRequirements)) {
        for (const id of save.completedRequirements) {
            // A missing id (undefined) names nothing, so finds no requirement
            const requirement = gameData.requirements[namesById[id as string]]
            if (requirement) requirement.completed = true
        }
    }

    for (const key of ["souls", "echoes", "divinity", "pactCount", "unmakeCount", "apotheosisCount"] as const) {
        const value: unknown = save[key]
        if (isCount(value)) gameData[key] = value
    }
    // The most ever held is never below what is held now
    const mostHeld: unknown = save.mostHeld
    for (const currency of currencies) {
        const saved = mostHeld && typeof mostHeld === "object" ? (mostHeld as Record<string, unknown>)[currency] : undefined
        gameData.mostHeld[currency] = Math.max(isCount(saved) ? saved : 0, gameData[currency])
    }
    // Offers the game no longer has are dropped
    if (Array.isArray(save.ownedOffers)) {
        for (const id of save.ownedOffers) {
            if (typeof id === "string" && getOffer(id)) gameData.ownedOffers.add(id)
        }
    }
    // After the offers, as the bindings owned say how many count
    if (Array.isArray(save.boundCategories)) {
        setBoundCategories(save.boundCategories.filter((category): category is string => typeof category === "string"))
    }
    if (Array.isArray(save.boundContracts)) {
        setBoundContracts(save.boundContracts.filter((id): id is string => typeof id === "string"))
    }
    // As many Vessels as the slots owned. One whose task the game no longer
    // has, or that repeats another's, is kept empty; a level that isn't a
    // whole count is 0.
    if (Array.isArray(save.vessels)) {
        gameData.vessels = save.vessels.slice(0, getVesselSlotCount()).map(readVessel)
        gameData.vessels.forEach((vessel, slot) => {
            if (gameData.vessels.findIndex(other => other.task == vessel.task) != slot) gameData.vessels[slot] = {task: null, level: 0}
        })
    }

    // Achievements the game no longer has are dropped
    if (Array.isArray(save.achievements)) {
        for (const id of save.achievements) {
            if (achievements.some(achievement => achievement.id === id)) gameData.achievements.add(id as string)
        }
    }

    applyScriptorium(save.scriptorium)
    // Trials the game no longer has are dropped, and no more tiers are kept
    // than a Trial has
    const tiersKept: unknown = save.trialTiersKept
    if (tiersKept && typeof tiersKept === "object") {
        for (const [id, kept] of Object.entries(tiersKept)) {
            const trial = getTrial(id)
            if (trial && isCount(kept) && Number.isInteger(kept) && kept > 0) gameData.trialTiersKept[id] = Math.min(kept, trial.tiers.length)
        }
    }
    // A vow on a Trial the game no longer has, or on a tier it doesn't have,
    // is dropped: the life goes on without it
    const vow = readVow(save.vow)
    if (vow && vow.tier < (getTrial(vow.trial)?.tiers.length ?? 0)) gameData.vow = vow

    const automation = save.automation
    if (automation && typeof automation === "object") {
        if (typeof automation.autoPromote === "boolean") setAutoPromote(automation.autoPromote)
        if (typeof automation.autoLearn === "boolean") setAutoLearn(automation.autoLearn)
        if (typeof automation.autoPurchase === "boolean") setAutoPurchase(automation.autoPurchase)
        if (Array.isArray(automation.skippedSkills)) {
            for (const id of automation.skippedSkills) {
                if (getTaskById(id) instanceof Skill) setSkillSkipped(namesById[id], true)
            }
        }
    }
}

// Studies the game no longer has are dropped, volumes are whole and no
// more than the study has, and a complete study has no progress. The
// volumes go first, as they say how many scribes there are. A scribe keeps
// its study only if the study was started and isn't complete or another
// scribe's.
function applyScriptorium(saved: unknown): void {
    if (saved === null || typeof saved !== "object") return
    const {insight, volumes, progress, scribes} = saved as Record<string, unknown>
    const scriptorium = gameData.scriptorium
    if (isCount(insight)) scriptorium.insight = insight
    if (isRecord(volumes)) {
        for (const [id, value] of Object.entries(volumes)) {
            const study = getStudy(id)
            if (study && isCount(value) && Number.isInteger(value) && value > 0) scriptorium.volumes[id] = Math.min(value, getMaxVolumes(study))
        }
    }
    if (isRecord(progress)) {
        for (const [id, value] of Object.entries(progress)) {
            const study = getStudy(id)
            if (study && (scriptorium.volumes[id] ?? 0) < getMaxVolumes(study) && isCount(value)) {
                scriptorium.progress[id] = Math.min(value, getStudyCost(study))
            }
        }
    }
    if (Array.isArray(scribes)) {
        scriptorium.scribes = scribes.slice(0, getScribeCount()).map((id: unknown, scribe) =>
            typeof id === "string" && id in scriptorium.progress && scribes.indexOf(id) == scribe ? id : null)
    }
}

// One saved life, or nothing if it is malformed. Ids are only checked to be
// text: a task the game no longer has is shown as unknown, not dropped.
function readLife(value: unknown): Life | undefined {
    if (value === null || typeof value !== "object") return undefined
    const life = value as Record<string, unknown>
    const job = readBest(life.job)
    const skill = readBest(life.skill)
    if (!job || !skill) return undefined
    if (!isCount(life.life) || life.life < 1 || !isCount(life.age) || !isCount(life.peakCoins) || !isCount(life.evil)) return undefined
    if (!lifeEnds.includes(life.end as LifeEnd)) return undefined
    // Souls gained came later in save version 10; lives without them gained none
    const souls = life.souls === undefined ? 0 : life.souls
    if (!isCount(souls)) return undefined
    // Echoes gained came in save version 12; lives without them gained none
    const echoes = life.echoes === undefined ? 0 : life.echoes
    if (!isCount(echoes)) return undefined
    const read: Life = {life: life.life, end: life.end as LifeEnd, age: life.age, job, skill, peakCoins: life.peakCoins, evil: life.evil, souls, echoes}
    // Vows came in save version 15. Like a task, a Trial the game no longer
    // has is shown as unknown.
    const vow = readVow(life.vow)
    if (vow && typeof (life.vow as Record<string, unknown>).kept === "boolean") {
        read.vow = {...vow, kept: (life.vow as Record<string, unknown>).kept as boolean}
    }
    return read
}

function readVow(value: unknown): Vow | undefined {
    if (value === null || typeof value !== "object") return undefined
    const vow = value as Record<string, unknown>
    if (typeof vow.trial !== "string" || !isCount(vow.tier) || !Number.isInteger(vow.tier)) return undefined
    return {trial: vow.trial, tier: vow.tier}
}

function readVessel(value: unknown): Vessel {
    if (value === null || typeof value !== "object") return {task: null, level: 0}
    const vessel = value as Record<string, unknown>
    if (typeof vessel.task !== "string" || !vesselTasks.includes(vessel.task)) return {task: null, level: 0}
    return {task: vessel.task, level: isCount(vessel.level) && Number.isInteger(vessel.level) ? vessel.level : 0}
}

function readBest(value: unknown): Life["job"] | undefined {
    if (value === null || typeof value !== "object") return undefined
    const best = value as Record<string, unknown>
    if (typeof best.id !== "string" || !isCount(best.level)) return undefined
    return {id: best.id, level: best.level}
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value)
}

function isCount(value: unknown): value is number {
    return isFiniteNumber(value) && value >= 0
}
