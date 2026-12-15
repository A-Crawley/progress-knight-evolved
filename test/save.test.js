// Saving, loading, importing, exporting and upgrading old saves.
//
// fixtures/legacy-save.json is a real save written by the original game
// (ihtasham42/progress-knight) after an evil rebirth, a normal rebirth and
// buying a Tent and a Book. It was saved while paused, so the tick the game
// runs on load doesn't change anything.
//
// fixtures/v2-save.json is the same game state saved in version 2 of this
// fork's format, which referred to everything by display name.
// fixtures/v3-save.json is the same state again in version 3 (by id, before
// automation settings were saved).
// fixtures/v4-save.json is the same state in version 4 (before the history of
// past lives).
// fixtures/v5-save.json is the same state in version 5 (before the prestige
// layers above evil).
// fixtures/v10-save.json is the same state in version 10 (before the bound
// categories).

import { test } from "vitest"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { loadGame } from "./helpers/game.js"

const legacyRaw = fs.readFileSync(path.join(import.meta.dirname, "fixtures", "legacy-save.json"), "utf8")
const legacy = JSON.parse(legacyRaw)
const v2Raw = fs.readFileSync(path.join(import.meta.dirname, "fixtures", "v2-save.json"), "utf8")
const v3Raw = fs.readFileSync(path.join(import.meta.dirname, "fixtures", "v3-save.json"), "utf8")
const v4Raw = fs.readFileSync(path.join(import.meta.dirname, "fixtures", "v4-save.json"), "utf8")
const v5Raw = fs.readFileSync(path.join(import.meta.dirname, "fixtures", "v5-save.json"), "utf8")
const v10Raw = fs.readFileSync(path.join(import.meta.dirname, "fixtures", "v10-save.json"), "utf8")
const OFFERS = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "fixtures", "prestige-offers.json"), "utf8"))
const STUDIES = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "fixtures", "studies.json"), "utf8"))
const TRIALS = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "fixtures", "trials.json"), "utf8"))

function savedState(game) {
    return JSON.parse(JSON.stringify(game.api.serializeGameData()))
}

function importText(game, text) {
    game.type(game.byId("importExportBox"), text)
    game.click(game.byId("importButton"))
    const error = game.window.document.getElementById("importError")
    return error.classList.contains("hidden") ? null : error.textContent
}

test("an old save from the original game loads with everything intact", async () => {
    const game = await loadGame({ localStorage: { gameDataSave: legacyRaw } })
    const data = game.gameData

    assert.equal(data.coins, legacy.coins)
    assert.equal(data.days, legacy.days)
    assert.equal(data.evil, 1)
    assert.equal(data.rebirthOneCount, 1)
    assert.equal(data.rebirthTwoCount, 1)
    assert.equal(data.paused, true)
    assert.equal(data.currentJob.name, "Fisherman")
    assert.equal(data.currentSkill.name, "Concentration")
    assert.equal(data.currentProperty.name, "Tent")
    assert.deepEqual(Array.from(data.currentMisc, item => item.name), ["Book"])

    for (const [name, oldTask] of Object.entries(legacy.taskData)) {
        const task = game.task(name)
        assert.equal(task.level, oldTask.level, name + " level")
        assert.equal(task.maxLevel, oldTask.maxLevel, name + " max level")
        assert.equal(task.xp, oldTask.xp, name + " xp")
    }

    for (const [key, oldRequirement] of Object.entries(legacy.requirements)) {
        assert.equal(game.api.gameData.requirements[key].completed, oldRequirement.completed, key)
    }
    assert.equal(game.errors.length, 0, game.errors.join("\n"))
})

test("loading an old save keeps an untouched backup and re-saves in the new format", async () => {
    const game = await loadGame({ localStorage: { gameDataSave: legacyRaw } })
    assert.equal(game.window.localStorage.getItem("gameDataSave_legacyBackup"), legacyRaw)

    game.api.saveGameData()
    const saved = JSON.parse(game.window.localStorage.getItem("gameDataSave"))
    assert.equal(saved.version, game.api.SAVE_VERSION)
    assert.ok(JSON.stringify(saved).length < legacyRaw.length / 5, "new saves are much smaller")

    const reloaded = await loadGame({ localStorage: { ...game.window.localStorage } })
    assert.equal(reloaded.window.localStorage.getItem("gameDataSave_legacyBackup"), legacyRaw, "backup isn't replaced")
})

test("a new-format save loads back to exactly the same state", async () => {
    const game = await loadGame({ localStorage: { gameDataSave: legacyRaw } })
    game.api.gameData.paused = false
    game.ticks(500)
    game.api.gameData.paused = true
    game.api.saveGameData()
    const before = savedState(game)

    const reloaded = await loadGame({ localStorage: { gameDataSave: game.window.localStorage.getItem("gameDataSave") } })
    assert.deepEqual(savedState(reloaded), before)
})

test("an export string from the original game can be imported", async () => {
    const game = await loadGame()
    const exportString = Buffer.from(legacyRaw).toString("base64")
    assert.equal(importText(game, exportString), null)

    const reloaded = await loadGame({ localStorage: { gameDataSave: game.window.localStorage.getItem("gameDataSave") } })
    assert.equal(reloaded.gameData.currentJob.name, "Fisherman")
    assert.equal(reloaded.gameData.evil, 1)
    assert.equal(reloaded.task("Farmer").maxLevel, 10)
})

test("export then import round-trips", async () => {
    const game = await loadGame({ localStorage: { gameDataSave: legacyRaw } })
    game.click(game.byId("exportButton"))
    const exportString = game.window.document.getElementById("importExportBox").value
    assert.equal(JSON.parse(Buffer.from(exportString, "base64").toString()).version, game.api.SAVE_VERSION)

    const other = await loadGame()
    assert.equal(importText(other, exportString), null)
    const reloaded = await loadGame({ localStorage: { gameDataSave: other.window.localStorage.getItem("gameDataSave") } })
    assert.deepEqual(savedState(reloaded), savedState(game))
})

test("bad imports show a message and leave the current save alone", async () => {
    const game = await loadGame()
    game.api.saveGameData()
    const current = game.window.localStorage.getItem("gameDataSave")
    const encode = value => Buffer.from(JSON.stringify(value)).toString("base64")

    assert.match(importText(game, "not a save!!"), /doesn't look like a Progress Knight save/)
    assert.match(importText(game, Buffer.from("hello").toString("base64")), /doesn't look like a Progress Knight save/)
    assert.match(importText(game, encode({ coins: 5 })), /couldn't be loaded: Legacy save has no task data/)
    assert.match(importText(game, encode({ version: 99, coins: 1, days: 1, tasks: {} })), /newer version of the game/)
    assert.equal(game.window.localStorage.getItem("gameDataSave"), current)

    game.click(game.byId("exportButton"))
    assert.equal(importText(game, game.window.document.getElementById("importExportBox").value), null, "export clears the message")
})

test("migrateSave rejects things that aren't saves", async () => {
    const game = await loadGame()
    const reasons = [null, 5, [], {}, {version: 1}, {version: 2, coins: "lots", days: 1, tasks: {}}, {version: 2, coins: 1, days: 1}]
        .map(save => { try { game.api.migrateSave(save); return "accepted" } catch (error) { return error.message } })
    assert.deepEqual(Array.from(reasons), [
        "Save is not an object",
        "Save is not an object",
        "Save is not an object",
        "Legacy save has no task data",
        "Unknown save version 1",
        "Save has an invalid coins",
        "Save has no task data",
    ])
})

test("unknown names and bad values in a save are ignored", async () => {
    const save = {
        version: 2, coins: 500, days: 6000, evil: "lots", paused: true,
        currentJob: "Astronaut", currentSkill: "Farmer", currentProperty: "Book",
        currentMisc: ["Book", "Book", "Jetpack", "Tent"],
        tasks: { Farmer: { level: 7, maxLevel: "x", xp: 3 }, Astronaut: { level: 99 } },
        completedRequirements: ["Farmer", "Moon base"],
    }
    const game = await loadGame({ localStorage: { gameDataSave: JSON.stringify(save) } })
    const data = game.gameData

    assert.equal(data.coins, 500)
    assert.equal(data.evil, 0, "non-numeric evil keeps the default")
    assert.equal(data.currentJob.name, "Beggar", "unknown job")
    assert.equal(data.currentSkill.name, "Concentration", "a job isn't a skill")
    assert.equal(data.currentProperty.name, "Homeless", "a misc item isn't a property")
    assert.deepEqual(Array.from(data.currentMisc, item => item.name), ["Book"])
    assert.equal(game.task("Farmer").level, 7)
    assert.equal(game.task("Farmer").maxLevel, 0)
    assert.equal(game.api.gameData.requirements['Farmer'].completed, true)
    assert.equal(game.errors.length, 0, game.errors.join("\n"))
})

test("an unreadable save is kept aside and the game starts fresh", async () => {
    const game = await loadGame({ localStorage: { gameDataSave: "{not json" } })
    assert.equal(game.window.localStorage.getItem("gameDataSave_unreadable"), "{not json")
    assert.equal(game.gameData.currentJob.name, "Beggar")
    assert.match(game.errors.join("\n"), /Could not load save/)
})

test("a version 2 save (by name) loads to the same state as the original save", async () => {
    const fromLegacy = await loadGame({ localStorage: { gameDataSave: legacyRaw } })
    const fromV2 = await loadGame({ localStorage: { gameDataSave: v2Raw } })
    assert.deepEqual(savedState(fromV2), savedState(fromLegacy))
    assert.equal(fromV2.window.localStorage.getItem("gameDataSave_legacyBackup"), null, "only legacy saves are backed up")
})

test("saves refer to jobs, skills, items and unlocks by id", async () => {
    const game = await loadGame({ localStorage: { gameDataSave: legacyRaw } })
    const saved = savedState(game)
    assert.equal(saved.version, game.api.SAVE_VERSION)
    assert.equal(saved.currentJob, "fisherman")
    assert.equal(saved.currentSkill, "concentration")
    assert.equal(saved.currentProperty, "tent")
    assert.deepEqual(saved.currentMisc, ["book"])
    assert.deepEqual(saved.tasks.dark_influence, legacy.taskData["Dark influence"] && {
        level: legacy.taskData["Dark influence"].level,
        maxLevel: legacy.taskData["Dark influence"].maxLevel,
        xp: legacy.taskData["Dark influence"].xp,
    })
    assert.ok(saved.completedRequirements.includes("dark_magic"))
    assert.ok(saved.completedRequirements.includes("shop"))
})

test("ids that look like object properties don't break loading", async () => {
    const save = { version: 3, coins: 1, days: 6000, currentJob: "constructor", currentSkill: "__proto__",
        currentProperty: "toString", currentMisc: ["hasOwnProperty"], tasks: { constructor: { level: 5 } },
        completedRequirements: ["valueOf"] }
    const game = await loadGame({ localStorage: { gameDataSave: JSON.stringify(save) } })
    assert.equal(game.gameData.currentJob.name, "Beggar")
    assert.equal(game.gameData.currentSkill.name, "Concentration")
    assert.equal(game.gameData.currentProperty.name, "Homeless")
    assert.equal(game.gameData.currentMisc.length, 0)
    assert.equal(game.errors.length, 0, game.errors.join("\n"))
})

test("a version 3 save loads to the same state, with automation switched off", async () => {
    const fromLegacy = await loadGame({ localStorage: { gameDataSave: legacyRaw } })
    const fromV3 = await loadGame({ localStorage: { gameDataSave: v3Raw } })
    assert.deepEqual(savedState(fromV3), savedState(fromLegacy))
    assert.deepEqual(savedState(fromV3).automation, { autoPromote: false, autoLearn: false, autoPurchase: false, skippedSkills: [] })
})

test("automation settings are saved and loaded", async () => {
    const game = await loadGame()
    game.api.setAutoPromote(true)
    game.api.setAutoLearn(true)
    game.api.setSkillSkipped('Bargaining', true)
    game.api.setSkillSkipped('Strength', true)
    game.api.saveGameData()
    const reloaded = await loadGame({ localStorage: { gameDataSave: game.window.localStorage.getItem("gameDataSave") } })
    const automation = reloaded.gameData.automation
    assert.equal(automation.autoPromote, true)
    assert.equal(automation.autoLearn, true)
    assert.deepEqual(Array.from(automation.skippedSkills).sort(), ["bargaining", "strength"])
})

test("bad automation settings in a save are ignored", async () => {
    const save = JSON.parse(v3Raw)
    save.version = 4
    save.automation = { autoPromote: "yes", autoLearn: true, skippedSkills: ["farmer", "nonsense", "constructor", "meditation"] }
    const game = await loadGame({ localStorage: { gameDataSave: JSON.stringify(save) } })
    assert.equal(game.gameData.automation.autoPromote, false)
    assert.equal(game.gameData.automation.autoLearn, true)
    assert.deepEqual(Array.from(game.gameData.automation.skippedSkills), ["meditation"], "only real skills can be skipped")
    assert.equal(game.errors.length, 0, game.errors.join("\n"))
})

test("importSave and exportSave work with text only, not the page", async () => {
    const game = await loadGame({ localStorage: { gameDataSave: legacyRaw } })
    const exportString = game.api.exportSave()
    assert.equal(JSON.parse(Buffer.from(exportString, "base64").toString()).version, game.api.SAVE_VERSION)

    const other = await loadGame()
    other.api.saveGameData()
    const current = other.window.localStorage.getItem("gameDataSave")
    assert.match(other.api.importSave('not a save!!'), /doesn't look like a Progress Knight save/)
    assert.equal(other.window.localStorage.getItem("gameDataSave"), current)
    assert.equal(other.api.importSave(exportString), undefined)
    assert.equal(JSON.parse(other.window.localStorage.getItem("gameDataSave")).currentJob, "fisherman")
})

test("older saves start with no past lives and the coins held as the peak", async () => {
    const fromLegacy = await loadGame({ localStorage: { gameDataSave: legacyRaw } })
    for (const raw of [legacyRaw, v2Raw, v3Raw, v4Raw, v5Raw, v10Raw]) {
        const game = await loadGame({ localStorage: { gameDataSave: raw } })
        assert.deepEqual(Array.from(game.gameData.lives), [])
        assert.equal(game.gameData.lifePeakCoins, game.gameData.coins)
        assert.deepEqual(savedState(game), savedState(fromLegacy))
    }
    const saved = savedState(fromLegacy)
    assert.equal(saved.version, fromLegacy.api.SAVE_VERSION)
    assert.deepEqual(saved.lives, [])
})

const life = overrides => ({
    life: 1, end: "rebirth", age: 66, job: { id: "footman", level: 31 }, skill: { id: "strength", level: 112 },
    peakCoins: 81200, evil: 0, ...overrides,
})

test("past lives and the peak purse are saved and loaded", async () => {
    const game = await loadGame()
    game.api.getTaskById("footman").level = 31
    game.api.gameData.coins = 81200
    game.api.rebirthOne()
    game.api.gameData.coins = 40
    game.api.gameData.lifePeakCoins = 900
    game.api.saveGameData()
    const before = savedState(game)
    assert.equal(before.lives.length, 1)
    assert.equal(before.lives[0].job.id, "footman")
    assert.equal(before.lifePeakCoins, 900)

    const reloaded = await loadGame({ localStorage: { gameDataSave: game.window.localStorage.getItem("gameDataSave") } })
    const after = savedState(reloaded)
    assert.deepEqual(after.lives, before.lives)
    assert.equal(after.lifePeakCoins, 900)
    assert.equal(reloaded.gameData.lives[0].peakCoins, 81200)
})

test("malformed past lives are dropped, unknown tasks are kept", async () => {
    const save = JSON.parse(v4Raw)
    save.version = 5
    save.lifePeakCoins = 5
    save.lives = [
        life({ life: 1 }),
        life({ life: 2, job: { id: "astronaut", level: 3 } }),
        life({ life: 3, end: "died" }),
        life({ life: 4, age: "old" }),
        life({ life: 5, peakCoins: -1 }),
        life({ life: 6, skill: null }),
        life({ life: 7, job: { id: 5, level: 1 } }),
        life({ life: 0 }),
        life({ life: 9, end: "evil", evil: 3 }),
        null, 7, "x", [],
    ]
    const game = await loadGame({ localStorage: { gameDataSave: JSON.stringify(save) } })
    assert.deepEqual(Array.from(game.gameData.lives, entry => entry.life), [1, 2, 9])
    assert.equal(game.gameData.lives[1].job.id, "astronaut")
    assert.equal(game.gameData.lives[2].evil, 3)
    assert.equal(game.gameData.lifePeakCoins, game.gameData.coins, "a peak below the coins held is raised to them")
    assert.equal(game.errors.length, 0, game.errors.join("\n"))
})

test("a save with bad past lives or none keeps the game going", async () => {
    for (const lives of [undefined, "many", {}, 5]) {
        const save = JSON.parse(v4Raw)
        save.version = 5
        save.lives = lives
        save.lifePeakCoins = "lots"
        const game = await loadGame({ localStorage: { gameDataSave: JSON.stringify(save) } })
        assert.deepEqual(Array.from(game.gameData.lives), [])
        assert.equal(game.gameData.lifePeakCoins, game.gameData.coins)
    }
})

test("only the last 50 saved lives are loaded", async () => {
    const save = JSON.parse(v4Raw)
    save.version = 5
    save.lives = Array.from({ length: 60 }, (_, i) => life({ life: i + 1 }))
    const game = await loadGame({ localStorage: { gameDataSave: JSON.stringify(save) } })
    assert.equal(game.gameData.lives.length, 50)
    assert.equal(game.gameData.lives[0].life, 11)
})

test("saves from before the later Dark magic skills load with them unlearnt", async () => {
    const later = ["life_drain", "forbidden_lore", "hex_of_haste", "lingering_memories", "undying"]
    const fromV4 = await loadGame({ localStorage: { gameDataSave: v4Raw } })
    for (const id of later) assert.deepEqual(savedState(fromV4).tasks[id], { level: 0, maxLevel: 0, xp: 0 }, id)

    // A save in today's version written before they existed
    const game = await loadGame()
    game.api.gameData.evil = 3000
    game.task("Dark influence").level = 40
    const save = savedState(game)
    for (const id of later) delete save.tasks[id]
    const reloaded = await loadGame({ localStorage: { gameDataSave: JSON.stringify(save) } })
    assert.equal(reloaded.task("Dark influence").level, 40)
    for (const id of later) assert.equal(reloaded.api.getTaskById(id).level, 0, id)
})

test("older saves start with no prestige layers, and the evil held as the most ever held", async () => {
    for (const raw of [legacyRaw, v4Raw, v5Raw, v10Raw]) {
        const game = await loadGame({ localStorage: { gameDataSave: raw } })
        const saved = savedState(game)
        assert.equal(saved.version, game.api.SAVE_VERSION)
        assert.deepEqual(saved.boundCategories, [])
        assert.deepEqual([saved.vessels, saved.boundContracts], [[], []])
        assert.deepEqual([saved.souls, saved.echoes, saved.divinity], [0, 0, 0])
        assert.deepEqual([saved.pactCount, saved.unmakeCount, saved.apotheosisCount], [0, 0, 0])
        assert.deepEqual(saved.mostHeld, { evil: 1, souls: 0, echoes: 0, divinity: 0 })
        assert.deepEqual(saved.ownedOffers, [])
        assert.equal(game.gameData.evil, 1, "evil is kept")
        assert.equal(game.errors.length, 0, game.errors.join("\n"))
    }
})

test("the prestige layers, the shops and the new life ends are saved and loaded", async () => {
    const game = await loadGame({ offers: OFFERS })
    Object.assign(game.gameData, { evil: 120, souls: 5 })
    game.fastTicks(1)
    assert.ok(game.api.buyOffer("test_tithe_feature"))
    assert.ok(game.api.buyOffer("test_contract_souls"))
    game.api.signPact()
    game.api.unmakeTime()
    Object.assign(game.gameData, { echoes: 4, divinity: 2 })
    game.fastTicks(1)
    game.api.saveGameData()
    const before = savedState(game)
    assert.deepEqual(Array.from(before.lives, entry => entry.end), ["pact", "unmake"])
    // The Tithe took 50 evil, so the Pact gained √(70 / 10) × 3 = 7 souls
    assert.deepEqual(before.mostHeld, { evil: 120, souls: 7, echoes: 4, divinity: 2 })
    assert.equal(before.lives[0].souls, 7)
    assert.deepEqual(before.ownedOffers, [], "the Pact took the Tithe and Unmake the Contract")

    game.gameData.souls = 5
    assert.ok(game.api.buyOffer("test_contract_souls"))
    game.gameData.paused = true // so the step run on loading changes nothing
    game.api.saveGameData()

    const reloaded = await loadGame({ offers: OFFERS, localStorage: { gameDataSave: game.window.localStorage.getItem("gameDataSave") } })
    const after = savedState(reloaded)
    assert.deepEqual(after, savedState(game))
    assert.deepEqual([after.souls, after.echoes, after.divinity], [0, 4, 2])
    assert.deepEqual([after.pactCount, after.unmakeCount, after.apotheosisCount], [1, 1, 0])
    assert.deepEqual(after.ownedOffers, ["test_contract_souls"])
    assert.equal(reloaded.api.ownsOffer("test_contract_souls"), true)
    reloaded.gameData.evil = 1000
    assert.equal(reloaded.api.getSoulGain(), 30, "an owned offer's boost works after loading")
})

test("bad prestige values in a save are ignored", async () => {
    const save = JSON.parse(v5Raw)
    Object.assign(save, {
        version: 10, souls: "lots", echoes: -3, divinity: 2, pactCount: 1.5, unmakeCount: NaN, apotheosisCount: Infinity,
        mostHeld: { evil: "x", souls: 1, echoes: -1, divinity: 1 },
        ownedOffers: ["test_law_speed", "nope", 5, null, "__proto__", "constructor", "test_law_speed"],
    })
    const game = await loadGame({ offers: OFFERS, localStorage: { gameDataSave: JSON.stringify(save) } })
    const saved = savedState(game)
    assert.deepEqual([saved.souls, saved.echoes, saved.divinity], [0, 0, 2])
    assert.deepEqual([saved.pactCount, saved.unmakeCount, saved.apotheosisCount], [1.5, 0, 0], "only finite counts at or above 0")
    assert.deepEqual(saved.mostHeld, { evil: 1, souls: 1, echoes: 0, divinity: 2 }, "never below what is held")
    assert.deepEqual(saved.ownedOffers, ["test_law_speed"], "only offers the game has")
    assert.equal(game.errors.length, 0, game.errors.join("\n"))

    for (const mostHeld of [undefined, null, 7, "x", []]) {
        const other = await loadGame({ localStorage: { gameDataSave: JSON.stringify({ ...save, mostHeld, ownedOffers: "all" }) } })
        assert.deepEqual(savedState(other).mostHeld, { evil: 1, souls: 0, echoes: 0, divinity: 2 })
        assert.deepEqual(savedState(other).ownedOffers, [])
    }
})

test("saves marked with the removed versions 6 to 9 aren't loaded", async () => {
    const game = await loadGame()
    for (const version of [6, 7, 8, 9]) {
        const save = { ...JSON.parse(v5Raw), version }
        assert.match(importText(game, Buffer.from(JSON.stringify(save)).toString("base64")), new RegExp("Unknown save version " + version))
    }
})

test("the auto-purchase setting is saved, and version 10 saves from before it load with it off", async () => {
    const game = await loadGame()
    game.api.setAutoPurchase(true)
    game.api.saveGameData()
    assert.equal(savedState(game).automation.autoPurchase, true)
    const reloaded = await loadGame({ localStorage: { gameDataSave: game.window.localStorage.getItem("gameDataSave") } })
    assert.equal(reloaded.gameData.automation.autoPurchase, true)

    for (const autoPurchase of [undefined, "yes", 1, null]) {
        const save = savedState(game)
        save.automation.autoPurchase = autoPurchase
        const other = await loadGame({ localStorage: { gameDataSave: JSON.stringify(save) } })
        assert.equal(other.gameData.automation.autoPurchase, false, String(autoPurchase))
        assert.equal(other.gameData.automation.autoPromote, false)
        assert.equal(other.errors.length, 0, other.errors.join("\n"))
    }
})

test("past lives from before souls were recorded load with none, and bad souls drop the life", async () => {
    const save = JSON.parse(v5Raw)
    save.version = 10
    const old = life({ life: 1 })
    delete old.souls
    save.lives = [old, life({ life: 2, end: "pact", souls: 16 }), life({ life: 3, souls: -1 }), life({ life: 4, souls: "many" })]
    const game = await loadGame({ localStorage: { gameDataSave: JSON.stringify(save) } })
    assert.deepEqual(Array.from(game.gameData.lives, entry => [entry.life, entry.souls]), [[1, 0], [2, 16]])
})

test("bound categories are saved and loaded, and bad ones are dropped", async () => {
    const game = await loadGame()
    for (const id of ["bound_memories", "second_binding"]) game.gameData.ownedOffers.add(id)
    game.api.setBoundCategories(["Magic", "Dark magic"])
    game.api.saveGameData()
    assert.deepEqual(savedState(game).boundCategories, ["Magic", "Dark magic"])
    const reloaded = await loadGame({ localStorage: { gameDataSave: game.window.localStorage.getItem("gameDataSave") } })
    assert.deepEqual(reloaded.gameData.boundCategories, ["Magic", "Dark magic"])

    for (const [bound, kept] of [
        [["Magic", 5, "Nonsense", "__proto__", "Magic", "Military"], ["Magic", "Military"]],
        ["Magic", []],
        [null, []],
    ]) {
        const save = savedState(game)
        save.boundCategories = bound
        const other = await loadGame({ localStorage: { gameDataSave: JSON.stringify(save) } })
        assert.deepEqual(other.gameData.boundCategories, kept, JSON.stringify(bound))
        assert.equal(other.errors.length, 0, other.errors.join("\n"))
    }

    const unowned = savedState(game)
    unowned.ownedOffers = ["bound_memories"]
    const one = await loadGame({ localStorage: { gameDataSave: JSON.stringify(unowned) } })
    assert.deepEqual(one.gameData.boundCategories, ["Magic"], "only as many as the bindings owned")
})

test("the longest life of the cycle and each life's echoes are saved and loaded", async () => {
    const game = await loadGame()
    Object.assign(game.gameData, { days: 365 * 612, souls: 1000 })
    game.api.unmakeTime()
    game.gameData.days = 365 * 540
    game.api.signPact()
    game.gameData.paused = true
    game.api.saveGameData()
    const saved = savedState(game)
    assert.equal(saved.longestLife, 540)
    assert.deepEqual(saved.lives.map(entry => entry.echoes), [12, 0])
    const reloaded = await loadGame({ localStorage: { gameDataSave: game.window.localStorage.getItem("gameDataSave") } })
    assert.equal(reloaded.gameData.longestLife, 540)
    assert.deepEqual(Array.from(reloaded.gameData.lives, entry => entry.echoes), [12, 0])

    for (const bad of [-1, "long", null]) {
        const other = await loadGame({ localStorage: { gameDataSave: JSON.stringify({ ...saved, longestLife: bad }) } })
        assert.equal(other.gameData.longestLife, 0, String(bad))
    }
})

test("version 11 saves take the longest life from the lives since time was last unmade", async () => {
    const save = JSON.parse(v5Raw)
    save.version = 11
    save.boundCategories = []
    save.lives = [
        life({ life: 1, end: "pact", age: 900 }),
        life({ life: 2, end: "unmake", age: 800 }),
        life({ life: 3, end: "pact", age: 520 }),
        life({ life: 4, age: 610 }),
        life({ life: 5, age: 450, echoes: -2 }),
    ]
    const game = await loadGame({ localStorage: { gameDataSave: JSON.stringify(save) } })
    assert.equal(game.gameData.longestLife, 610)
    assert.deepEqual(Array.from(game.gameData.lives, entry => [entry.life, entry.echoes]), [[1, 0], [2, 0], [3, 0], [4, 0]],
        "lives from before echoes gained none, and bad echoes drop the life")
})

test("Vessels and bound contracts are saved and loaded, and bad ones are dropped", async () => {
    const game = await loadGame()
    for (const id of ["first_vessel", "second_vessel", "deeper_vessel", "bound_contract", "inheritance"]) game.gameData.ownedOffers.add(id)
    game.api.bindVessel(0, "strength")
    game.api.bindVessel(1, "chairman")
    game.gameData.vessels[0].level = 20
    game.api.setBoundContracts(["inheritance"])
    game.gameData.paused = true
    game.api.saveGameData()
    const saved = savedState(game)
    assert.deepEqual(saved.vessels, [{ task: "strength", level: 20 }, { task: "chairman", level: 0 }])
    assert.deepEqual(saved.boundContracts, ["inheritance"])
    const reloaded = await loadGame({ localStorage: { gameDataSave: game.window.localStorage.getItem("gameDataSave") } })
    assert.deepEqual(reloaded.api.getVessels(), [{ task: "strength", level: 20 }, { task: "chairman", level: 0 }])
    assert.deepEqual(reloaded.api.getBoundContracts(), ["inheritance"])

    const empty = { task: null, level: 0 }
    for (const [vessels, kept] of [
        [[{ task: "nonsense", level: 5 }, { task: "strength", level: -1 }], [empty, { task: "strength", level: 0 }]],
        [[{ task: "strength", level: 3 }, { task: "strength", level: 4 }], [{ task: "strength", level: 3 }, empty]],
        [[null, { task: "strength", level: 2.5 }, { task: "chairman", level: 9 }], [empty, { task: "strength", level: 0 }]],
        ["strength", []],
    ]) {
        const other = await loadGame({ localStorage: { gameDataSave: JSON.stringify({ ...saved, vessels, boundContracts: ["first_vessel", 3] }) } })
        assert.deepEqual(other.gameData.vessels, kept, JSON.stringify(vessels))
        assert.deepEqual(other.gameData.boundContracts, [], "only Contracts")
        assert.equal(other.errors.length, 0, other.errors.join("\n"))
    }
})

test("version 12 saves load with no Vessels", async () => {
    const save = JSON.parse(v5Raw)
    Object.assign(save, { version: 12, boundCategories: [], longestLife: 0 })
    const game = await loadGame({ localStorage: { gameDataSave: JSON.stringify(save) } })
    assert.deepEqual([game.gameData.vessels, game.gameData.boundContracts], [[], []])
    assert.equal(savedState(game).version, game.api.SAVE_VERSION)
})

test("achievements are saved, and unknown ones are dropped", async () => {
    const game = await loadGame()
    game.gameData.achievements.add("the_eye_opens")
    game.gameData.achievements.add("centenarian")
    game.api.saveGameData()
    const saved = savedState(game)
    assert.deepEqual(saved.achievements, ["the_eye_opens", "centenarian"])
    const reloaded = await loadGame({ localStorage: { gameDataSave: JSON.stringify({ ...saved, achievements: ["centenarian", "nonsense", 3] }) } })
    assert.deepEqual([...reloaded.gameData.achievements], ["centenarian"])
    assert.equal(reloaded.errors.length, 0, reloaded.errors.join("\n"))
})

test("version 13 saves load with no achievements, and earn what their state already meets", async () => {
    const save = JSON.parse(v5Raw)
    Object.assign(save, { version: 13, boundCategories: [], longestLife: 0, vessels: [], boundContracts: [], rebirthOneCount: 2, rebirthTwoCount: 1 })
    const game = await loadGame({ localStorage: { gameDataSave: JSON.stringify(save) } })
    assert.deepEqual([...game.gameData.achievements], ["the_eye_opens", "embraced"])
    assert.equal(savedState(game).version, game.api.SAVE_VERSION)
})

test("the Trial tiers kept, the vow and each life's vow are saved", async () => {
    const game = await loadGame({ trials: TRIALS })
    game.api.rebirthTwo()
    game.api.touchTheEyeUnderVow("test_blind")
    game.gameData.days = 20 * 365
    game.api.fulfilVow()
    game.api.touchTheEyeUnderVow("test_common")
    game.api.saveGameData()
    const saved = savedState(game)
    assert.deepEqual(saved.trialTiersKept, { test_blind: 1 })
    assert.deepEqual(saved.vow, { trial: "test_common", tier: 0 })
    assert.deepEqual(saved.lives.map(life => life.vow), [undefined, undefined, { trial: "test_blind", tier: 0, kept: true }, undefined])

    const reloaded = await loadGame({ trials: TRIALS, localStorage: { gameDataSave: game.window.localStorage.getItem("gameDataSave") } })
    assert.deepEqual(reloaded.gameData.trialTiersKept, { test_blind: 1 })
    assert.deepEqual(reloaded.gameData.vow, { trial: "test_common", tier: 0 })
    assert.deepEqual(reloaded.gameData.lives.map(life => life.vow), [undefined, undefined, { trial: "test_blind", tier: 0, kept: true }, undefined])
    assert.equal(reloaded.errors.length, 0, reloaded.errors.join("\n"))
})

test("unknown Trials, tiers a Trial doesn't have and malformed vows are dropped", async () => {
    const game = await loadGame({ trials: TRIALS })
    const save = {
        ...savedState(game),
        trialTiersKept: { test_blind: 5, test_common: 1.5, nonsense: 1, test_short: -1, test_ascetic: 1 },
        vow: { trial: "test_blind", tier: 1 },
    }
    save.lives = [{ ...save.lives[0], life: 1, end: "rebirth", age: 20, job: { id: "beggar", level: 1 }, skill: { id: "concentration", level: 1 },
        peakCoins: 0, evil: 0, vow: { trial: "gone", tier: 0, kept: true } },
    { life: 2, end: "rebirth", age: 20, job: { id: "beggar", level: 1 }, skill: { id: "concentration", level: 1 },
        peakCoins: 0, evil: 0, vow: { trial: "test_blind", tier: "x", kept: true } }]
    const reloaded = await loadGame({ trials: TRIALS, localStorage: { gameDataSave: JSON.stringify(save) } })
    assert.deepEqual(reloaded.gameData.trialTiersKept, { test_blind: 1, test_ascetic: 1 })
    assert.equal(reloaded.gameData.vow, null)
    // A life's vow on a Trial the game no longer has is kept, like an unknown task
    assert.deepEqual(reloaded.gameData.lives.map(life => life.vow), [{ trial: "gone", tier: 0, kept: true }, undefined])

    const unknownVow = await loadGame({ trials: TRIALS, localStorage: { gameDataSave: JSON.stringify({ ...save, vow: { trial: "nonsense", tier: 0 } }) } })
    assert.equal(unknownVow.gameData.vow, null)
})

test("version 15 saves load with no Trials kept and no vow", async () => {
    const save = JSON.parse(v5Raw)
    Object.assign(save, { version: 15, boundCategories: [], longestLife: 0, vessels: [], boundContracts: [], achievements: [],
        scriptorium: { insight: 0, volumes: {}, progress: {}, scribes: [] } })
    const game = await loadGame({ trials: TRIALS, localStorage: { gameDataSave: JSON.stringify(save) } })
    assert.deepEqual(game.gameData.trialTiersKept, {})
    assert.equal(game.gameData.vow, null)
    assert.equal(savedState(game).version, 16)
    assert.equal(game.errors.length, 0, game.errors.join("\n"))
})

test("the Scriptorium is saved, and what the game no longer has is dropped", async () => {
    const game = await loadGame({ studies: STUDIES })
    game.gameData.requirements["Arcane glimpse"].completed = true
    game.gameData.scriptorium.volumes.second_scribe = 1
    game.api.startStudy("test_first")
    game.api.startStudy("test_insight")
    game.api.progressStudies(40)
    game.api.stopStudy("test_insight")
    game.gameData.paused = true
    game.api.saveGameData()
    const saved = savedState(game)
    assert.deepEqual(saved.scriptorium, { insight: 0, volumes: { second_scribe: 1 }, progress: { test_first: 20, test_insight: 20 }, scribes: ["test_first", null] })
    const reloaded = await loadGame({ studies: STUDIES, localStorage: { gameDataSave: game.window.localStorage.getItem("gameDataSave") } })
    assert.deepEqual(savedState(reloaded).scriptorium, saved.scriptorium)

    const odd = {
        insight: 7,
        volumes: { test_first: 5, nonsense: 1, test_insight: 1.5, second_scribe: 0 },
        progress: { test_first: 50, test_insight: 999, nonsense: 5, test_evil: -1 },
        scribes: ["test_first", "test_insight", "test_insight"],
    }
    const other = await loadGame({ studies: STUDIES, localStorage: { gameDataSave: JSON.stringify({ ...saved, scriptorium: odd }) } })
    assert.deepEqual(savedState(other).scriptorium, { insight: 7, volumes: { test_first: 3 }, progress: { test_insight: 50 }, scribes: [null] },
        "unknown studies and odd volumes dropped, volumes at most the study's, a complete study has no progress, progress at most the cost, and one scribe without the second")
    assert.equal(other.errors.length, 0, other.errors.join("\n"))
    const negative = await loadGame({ studies: STUDIES, localStorage: { gameDataSave: JSON.stringify({ ...saved, scriptorium: { ...odd, insight: -5 } }) } })
    assert.equal(negative.gameData.scriptorium.insight, 0)
})

test("version 14 saves load with an empty Scriptorium", async () => {
    const save = JSON.parse(v5Raw)
    Object.assign(save, { version: 14, boundCategories: [], longestLife: 0, vessels: [], boundContracts: [], achievements: [] })
    const game = await loadGame({ localStorage: { gameDataSave: JSON.stringify(save) } })
    assert.deepEqual(savedState(game).scriptorium, { insight: 0, volumes: {}, progress: {}, scribes: [] })
    assert.equal(savedState(game).version, 16)
})
