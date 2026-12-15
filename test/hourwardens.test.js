// The Hourwardens: the jobs above the Infernal Court, opened by the first
// echo, with Hourglass spire, Stilled clock and Wardens' tome to spend
// their pay on.

import { test } from "vitest"
import assert from "node:assert/strict"
import { loadEngine } from "./helpers/engine.js"

const WARDENS = ["timekeeper", "chronomancer", "keeper_of_hours"]

test("Timekeeper pays more than every job before it, and each rung more than the last", async () => {
    const game = await loadEngine()
    const wardens = game.api.jobs.filter(job => job.category == "The Hourwardens")
    assert.deepEqual(wardens.map(job => [job.id, job.income]), [["timekeeper", 5e10], ["chronomancer", 2.5e11], ["keeper_of_hours", 1.25e12]])
    const before = game.api.jobs.filter(job => job.category != "The Hourwardens")
    const best = Math.max(...before.map(job => job.income))
    assert.ok(wardens[0].income > best, "Timekeeper " + wardens[0].income + " > " + best)
    for (let i = 1; i < wardens.length; i++) assert.ok(wardens[i].income > wardens[i - 1].income, wardens[i].id)
})

test("the Hourwardens sit below the Infernal Court in the Jobs table", async () => {
    const game = await loadEngine()
    const categories = Object.keys(game.api.jobCategories)
    assert.deepEqual(categories.slice(-2), ["The Infernal Court", "The Hourwardens"])
    assert.deepEqual(game.api.jobCategories["The Hourwardens"], ["Timekeeper", "Chronomancer", "Keeper of Hours"])
})

test("the Hourwardens open with the first echo, then Timekeeper needs Duke of the Pit 10", async () => {
    const game = await loadEngine()
    const done = name => game.gameData.requirements[name].isCompleted()
    assert.equal(done("The Hourwardens"), false)
    game.gameData.echoes = 1
    assert.equal(done("The Hourwardens"), true)
    const duke = game.api.getTaskById("duke_of_the_pit")
    duke.level = 9
    assert.equal(done("Timekeeper"), false)
    duke.level = 10
    assert.equal(done("Timekeeper"), true)
    game.api.getTaskById("timekeeper").level = 10
    assert.equal(done("Chronomancer"), true)
    game.api.getTaskById("chronomancer").level = 10
    assert.equal(done("Keeper of Hours"), true)
})

test("the Hourwardens are glimpsed once time can first be unmade, at 100 souls", async () => {
    const game = await loadEngine()
    const glimpse = game.api.unlocks.find(unlock => unlock.id == "hourwardens_glimpse")
    assert.deepEqual([[...glimpse.reveals], glimpse.permanent, glimpse.requires], [["The Hourwardens"], true, [{souls: 100}]])
})

test("Hourglass spire costs and gives more than Brimstone keep, gated by echoes", async () => {
    const game = await loadEngine()
    const properties = game.api.items.filter(item => item.category == "Properties")
    const spire = properties.find(item => item.id == "hourglass_spire")
    const keep = properties.find(item => item.id == "brimstone_keep")
    assert.equal(properties.at(-1), spire, "the last property")
    assert.ok(spire.expense > keep.expense && spire.effect > keep.effect)
    assert.deepEqual(spire.requires, [{echoes: 10}])
})

test("Stilled clock speeds the game a little, and Wardens' tome boosts the Hourwardens' xp alone", async () => {
    const game = await loadEngine()
    const clock = game.api.items.find(item => item.id == "stilled_clock"), tome = game.api.items.find(item => item.id == "wardens_tome")
    assert.deepEqual([clock.requires, tome.requires], [[{echoes: 1}], [{echoes: 10}]])
    const speed = game.api.getGameSpeed()
    game.api.setMisc("Stilled clock")
    assert.ok(Math.abs(game.api.getGameSpeed() - speed * 1.1) < 1e-9, "×1.1")
    const timekeeper = game.api.getTaskById("timekeeper"), duke = game.api.getTaskById("duke_of_the_pit")
    const [wardens, court] = [timekeeper.getXpGain(), duke.getXpGain()]
    game.api.setMisc("Wardens' tome")
    assert.equal(timekeeper.getXpGain(), wardens * 2)
    assert.equal(duke.getXpGain(), court)
})

test("the new items cost more than every item before them, as the shop's order expects", async () => {
    const game = await loadEngine()
    const misc = game.api.items.filter(item => item.category == "Misc")
    const later = misc.filter(item => ["stilled_clock", "wardens_tome"].includes(item.id))
    const before = misc.filter(item => !later.includes(item))
    for (const item of later) assert.ok(item.expense > Math.max(...before.map(other => other.expense)), item.id)
})

test("auto-purchase buys Hourglass spire and the new items once echoes open them", async () => {
    const game = await loadEngine()
    game.gameData.ownedOffers.add("stewards_ledger")
    game.api.setAutoPurchase(true)
    game.gameData.paused = true
    game.gameData.souls = 10
    for (const name of ["Grand palace", "Library"]) game.gameData.requirements[name].completed = true
    game.gameData.currentJob.getIncome = () => 1e11
    game.fastTicks(2)
    assert.equal(game.gameData.currentProperty.name, "Brimstone keep", "no echoes yet")
    game.gameData.echoes = 10
    game.fastTicks(2)
    assert.equal(game.gameData.currentProperty.name, "Hourglass spire")
    const misc = game.gameData.currentMisc.map(item => item.name)
    assert.ok(misc.includes("Stilled clock") && misc.includes("Wardens' tome"), misc.join(", "))
})

test("unmaking time keeps the Hourwardens open, though Timekeeper waits for the Court again", async () => {
    const game = await loadEngine()
    Object.assign(game.gameData, {souls: 400, days: 365 * 600})
    game.fastTicks(1)
    game.api.unmakeTime()
    game.fastTicks(1)
    const done = name => game.gameData.requirements[name].completed
    assert.ok(game.gameData.echoes > 0)
    assert.deepEqual([done("The Hourwardens"), done("The Infernal Court"), done("Timekeeper")], [true, false, false])
    assert.ok(WARDENS.every(id => game.api.getTaskById(id).level == 0))
})
