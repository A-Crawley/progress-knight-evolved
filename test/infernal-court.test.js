// The Infernal Court: the jobs above the Arcane Association, opened by the
// first soul.

import { test } from "vitest"
import assert from "node:assert/strict"
import { loadEngine } from "./helpers/engine.js"

const COURT = ["cultist", "warlock", "hellbinder", "duke_of_the_pit"]

// The layers after the Pact, which come later than the Court
const LATER_JOBS = ["The Hourwardens"]
const LATER_PROPERTIES = ["hourglass_spire"]

test("Cultist pays more than every job open before the Pact, and each rung more than the last", async () => {
    const game = await loadEngine()
    const court = game.api.jobs.filter(job => job.category == "The Infernal Court")
    assert.deepEqual(court.map(job => job.id), COURT)
    const before = game.api.jobs.filter(job => job.category != "The Infernal Court" && !LATER_JOBS.includes(job.category))
    const best = Math.max(...before.map(job => job.income))
    assert.ok(court[0].income > best, "Cultist " + court[0].income + " > " + best)
    for (let i = 1; i < court.length; i++) assert.ok(court[i].income > court[i - 1].income, court[i].id)
})

test("the Court sits below the Arcane Association in the Jobs table", async () => {
    const game = await loadEngine()
    const categories = Object.keys(game.api.jobCategories)
    assert.equal(categories.indexOf("The Infernal Court"), categories.indexOf("The Arcane Association") + 1)
    assert.equal(categories.at(-1 - LATER_JOBS.length), "The Infernal Court")
})

test("the Court opens with the first soul, and Cultist then needs Chairman 100", async () => {
    const game = await loadEngine()
    const done = name => game.gameData.requirements[name].isCompleted()
    assert.equal(done("The Infernal Court"), false)
    game.gameData.souls = 1
    assert.equal(done("The Infernal Court"), true)
    const chairman = game.api.getTaskById("chairman")
    chairman.level = 99
    assert.equal(done("Cultist"), false)
    chairman.level = 100
    assert.equal(done("Cultist"), true)
})

test("the Court is glimpsed with the Infernal arts, at 2,500 evil", async () => {
    const game = await loadEngine()
    const glimpse = game.api.unlocks.find(unlock => unlock.id == "infernal_glimpse")
    assert.deepEqual([...glimpse.reveals], ["Infernal arts", "The Infernal Court"])
})

test("Infernal oratory raises the Court's pay, and no other job's", async () => {
    const game = await loadEngine()
    const cultist = game.api.getTaskById("cultist"), chairman = game.api.getTaskById("chairman")
    const [court, other] = [cultist.getIncome(), chairman.getIncome()]
    game.api.getTaskById("infernal_oratory").level = 100
    assert.equal(cultist.getIncome(), court * 2)
    assert.equal(chairman.getIncome(), other)
})

test("Brimstone keep costs and gives more than the best property before it", async () => {
    const game = await loadEngine()
    const properties = game.api.items.filter(item => item.category == "Properties")
    const keep = properties.find(item => item.id == "brimstone_keep")
    const before = properties.filter(item => item.id != "brimstone_keep" && !LATER_PROPERTIES.includes(item.id))
    assert.ok(keep.expense > Math.max(...before.map(item => item.expense)))
    assert.ok(keep.effect > Math.max(...before.map(item => item.effect)))
    assert.deepEqual(keep.requires, [{souls: 10}])
})

test("Soul lantern boosts the Infernal arts and Pact ledger the Court, each gated by souls", async () => {
    const game = await loadEngine()
    const lantern = game.api.items.find(item => item.id == "soul_lantern"), ledger = game.api.items.find(item => item.id == "pact_ledger")
    assert.deepEqual([lantern.boosts[0].of, lantern.requires[0].souls], ["Infernal arts", 1])
    assert.deepEqual([ledger.boosts[0].of, ledger.requires[0].souls], ["The Infernal Court", 10])
    const harvest = game.api.getTaskById("soul_harvest"), cultist = game.api.getTaskById("cultist")
    game.gameData.souls = 10
    const [xp, pay] = [harvest.getXpGain(), cultist.getIncome()]
    game.api.setMisc("Soul lantern")
    game.api.setMisc("Pact ledger")
    assert.equal(harvest.getXpGain(), xp * 1.5)
    assert.equal(cultist.getIncome(), pay * 2)
})

test("auto-purchase buys Brimstone keep and the new items once souls open them", async () => {
    const game = await loadEngine()
    game.gameData.ownedOffers.add("stewards_ledger")
    game.api.setAutoPurchase(true)
    game.gameData.paused = true
    for (const name of ["Grand palace", "Library"]) game.gameData.requirements[name].completed = true
    game.gameData.currentJob.getIncome = () => 1e10
    game.fastTicks(1)
    assert.equal(game.gameData.currentProperty.name, "Grand palace", "no souls yet")
    game.gameData.souls = 10
    game.fastTicks(2) // a step notices the souls, the next buys
    assert.equal(game.gameData.currentProperty.name, "Brimstone keep")
    const misc = game.gameData.currentMisc.map(item => item.name)
    assert.ok(misc.includes("Soul lantern") && misc.includes("Pact ledger"), misc.join(", "))
})
