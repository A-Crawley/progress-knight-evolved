// The Infernal Court: the jobs above the Arcane Association, opened by the
// first soul.

import { test } from "vitest"
import assert from "node:assert/strict"
import { loadEngine } from "./helpers/engine.js"

const COURT = ["cultist", "warlock", "hellbinder", "duke_of_the_pit"]

test("Cultist pays more than every job open before the Pact, and each rung more than the last", async () => {
    const game = await loadEngine()
    const court = game.api.jobs.filter(job => job.category == "The Infernal Court")
    assert.deepEqual(court.map(job => job.id), COURT)
    const before = game.api.jobs.filter(job => job.category != "The Infernal Court")
    const best = Math.max(...before.map(job => job.income))
    assert.ok(court[0].income > best, "Cultist " + court[0].income + " > " + best)
    for (let i = 1; i < court.length; i++) assert.ok(court[i].income > court[i - 1].income, court[i].id)
})

test("the Court sits below the Arcane Association in the Jobs table", async () => {
    const game = await loadEngine()
    const categories = Object.keys(game.api.jobCategories)
    assert.equal(categories.indexOf("The Infernal Court"), categories.indexOf("The Arcane Association") + 1)
    assert.equal(categories.at(-1), "The Infernal Court")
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
