// The Infernal arts: skills opened by souls and fuelled by them, as Dark
// magic is by evil.

import { test } from "vitest"
import assert from "node:assert/strict"
import { loadEngine } from "./helpers/engine.js"

const ARTS = [["soul_harvest", 1, "soulGain"], ["infernal_oratory", 1, "income"], ["hellfire_vigour", 10, "lifespan"], ["abyssal_insight", 25, "xp"], ["pact_craft", 50, "evilGain"]]

test("the Infernal arts are five skills, each waiting for its souls", async () => {
    const game = await loadEngine()
    const arts = game.api.skills.filter(skill => skill.category == "Infernal arts")
    assert.deepEqual(arts.map(skill => [skill.id, skill.requires[0].souls, skill.boosts[0].stat]), ARTS)
    for (const [id, souls] of ARTS) {
        const requirement = game.gameData.requirements[game.api.namesById[id]]
        game.gameData.souls = souls - 1
        assert.equal(requirement.isCompleted(), false, id + " at " + (souls - 1))
        game.gameData.souls = souls
        assert.equal(requirement.isCompleted(), true, id + " at " + souls)
    }
})

test("the category is out of sight until 2,500 evil is held, then glimpsed until the first soul", async () => {
    const game = await loadEngine()
    const done = name => game.gameData.requirements[name].isCompleted()
    game.gameData.evil = 2499
    assert.equal(done("Infernal glimpse"), false)
    game.gameData.evil = 2500
    assert.equal(done("Infernal glimpse"), true)
    assert.equal(done("Infernal arts"), false, "glimpsed, not open")
    game.api.signPact()
    assert.equal(done("Infernal glimpse"), true, "the glimpse stays")
    assert.equal(done("Infernal arts"), true, "the first Pact's souls open it")
})

test("Infernal arts xp is multiplied by souls, and other skills' isn't", async () => {
    const game = await loadEngine()
    const harvest = game.api.getTaskById("soul_harvest"), concentration = game.api.getTaskById("concentration")
    game.gameData.souls = 1
    const [base, other] = [harvest.getXpGain(), concentration.getXpGain()]
    game.gameData.souls = 16
    assert.equal(harvest.getXpGain(), base * 16)
    assert.equal(concentration.getXpGain(), other)
})

test("each art boosts its stat as it levels", async () => {
    const game = await loadEngine()
    const set = (id, level) => { game.api.getTaskById(id).level = level }
    game.gameData.evil = 2560
    assert.equal(game.api.getSoulGain(), 16)
    const [lifespan, xp, evil] = [game.api.getLifespan(), game.api.getTaskById("beggar").getXpGain(), game.api.getEvilGain()]
    for (const [id] of ARTS) set(id, 100)
    assert.equal(game.api.getSoulGain(), Math.floor(Math.sqrt(256) * 1.5), "soul gain ×1.5 at 100, on a log curve")
    set("soul_harvest", 9999)
    assert.equal(game.api.getSoulGain(), Math.floor(Math.sqrt(256) * 2), "×2 at 10,000")
    assert.ok(game.api.getLifespan() > lifespan, "longer life")
    assert.equal(game.api.getTaskById("beggar").getXpGain(), Math.round(xp * 2), "all xp ×2")
    assert.ok(Math.abs(game.api.getEvilGain() - evil * 1.5) < 0.01, "evil gain ×1.5 at 100, on a log curve")
})

test("Infernal arts can be bound by Bound memories", async () => {
    const game = await loadEngine()
    assert.ok(game.api.bindableCategories.includes("Infernal arts"))
})
