// The ten Tithes: paid in evil, opened by embracing evil or by evil held,
// and lost when the Pact is signed.

import { test } from "vitest"
import assert from "node:assert/strict"
import { loadEngine } from "./helpers/engine.js"

const TITHES = [
    ["bound_memories", 100, {resets: 5}],
    ["borrowed_years", 500, {held: 250}],
    ["second_binding", 1500, {resets: 10}],
    ["ember_of_greed", 1000, {held: 1000}],
    ["black_candles", 2000, {resets: 15}],
    ["blood_price", 3000, {held: 2500}],
    ["stolen_decades", 5000, {resets: 20}],
    ["forbidden_ledger", 8000, {held: 7500}],
    ["hollow_crown", 12000, {resets: 30}],
    ["third_binding", 20000, {held: 15000}],
]

// Owns a Tithe without paying for it
const own = (game, id) => game.gameData.ownedOffers.add(id)

test("the ten Tithes cost and open as the plan says", async () => {
    const game = await loadEngine()
    const tithes = game.api.getShopOffers("tithes")
    assert.deepEqual(tithes.map(offer => [offer.id, offer.cost, {...offer.opensAt}]), TITHES)
    for (const offer of tithes) assert.ok(offer.name && offer.description, offer.id)
})

test("Tithes open with each Embrace evil and with the most evil held", async () => {
    const game = await loadEngine()
    const open = () => game.api.getOpenOffers("tithes").map(offer => offer.id)
    assert.deepEqual(open(), [])
    game.gameData.rebirthTwoCount = 4
    assert.deepEqual(open(), [])
    game.gameData.rebirthTwoCount = 5
    assert.deepEqual(open(), ["bound_memories"])
    game.gameData.evil = 1000
    game.fastTicks(1)
    assert.deepEqual(open(), ["bound_memories", "borrowed_years", "ember_of_greed"])
    game.gameData.evil = 0
    game.gameData.rebirthTwoCount = 30
    assert.equal(open().length, 7, "the five by Embrace evil, and the held ones stay open; 2,500 and up not yet held")
})

test("Borrowed years and Stolen decades lengthen life", async () => {
    const game = await loadEngine()
    const lifespan = game.api.getLifespan()
    own(game, "borrowed_years")
    const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, actual + " ≈ " + expected)
    near(game.api.getLifespan(), lifespan * 1.1)
    own(game, "stolen_decades")
    near(game.api.getLifespan(), lifespan * 1.1 * 1.15)
})

test("Ember of greed raises every job's pay, and no skill's xp", async () => {
    const game = await loadEngine()
    const farmer = game.api.getTaskById("farmer"), strength = game.api.getTaskById("strength")
    farmer.level = 10
    const pay = farmer.getIncome(), xp = strength.getXpGain()
    own(game, "ember_of_greed")
    // Pay is rounded after all its multipliers, so allow for the rounding
    assert.ok(Math.abs(farmer.getIncome() - pay * 1.5) <= 1, farmer.getIncome() + " vs " + pay * 1.5)
    assert.equal(strength.getXpGain(), xp)
})

test("Black candles and Forbidden ledger double their category's xp", async () => {
    const game = await loadEngine()
    game.gameData.evil = 10 // Dark magic xp is ×evil
    const dark = game.api.getTaskById("dark_influence"), arcane = game.api.getTaskById("student"), other = game.api.getTaskById("beggar")
    const before = [dark.getXpGain(), arcane.getXpGain(), other.getXpGain()]
    own(game, "black_candles")
    own(game, "forbidden_ledger")
    assert.deepEqual([dark.getXpGain(), arcane.getXpGain(), other.getXpGain()], [before[0] * 2, before[1] * 2, before[2]])
})

test("Blood price raises evil gain and Hollow crown happiness", async () => {
    const game = await loadEngine()
    const evil = game.api.getEvilGain(), happiness = game.api.getHappiness()
    own(game, "blood_price")
    own(game, "hollow_crown")
    assert.equal(game.api.getEvilGain(), evil * 1.25)
    assert.equal(game.api.getHappiness(), happiness * 1.5)
})

test("Tithes are bought with evil and lost at the Pact, not before", async () => {
    const game = await loadEngine()
    Object.assign(game.gameData, {rebirthTwoCount: 5, evil: 600})
    game.fastTicks(1)
    assert.ok(game.api.buyOffer("bound_memories"))
    assert.ok(game.api.buyOffer("borrowed_years"))
    assert.equal(Math.floor(game.gameData.evil), 0)
    game.api.rebirthOne()
    game.api.rebirthTwo()
    assert.deepEqual([...game.gameData.ownedOffers].sort(), ["borrowed_years", "bound_memories"])
    game.api.signPact()
    assert.deepEqual([...game.gameData.ownedOffers], [])
})

test("a bound category keeps its max levels through Embrace evil; the rest lose theirs", async () => {
    const game = await loadEngine()
    own(game, "bound_memories")
    game.api.setBoundCategories(["Military"])
    game.api.getTaskById("squire").maxLevel = 40
    game.api.getTaskById("squire").level = 50
    game.api.getTaskById("beggar").maxLevel = 30
    game.api.rebirthTwo()
    assert.equal(game.api.getTaskById("squire").maxLevel, 50, "raised by the life, then kept")
    assert.equal(game.api.getTaskById("beggar").maxLevel, 0)
})

test("each binding Tithe owned allows one more bound category", async () => {
    const game = await loadEngine()
    game.api.setBoundCategories(["Magic"])
    assert.deepEqual(game.gameData.boundCategories, [], "no binding owned")
    own(game, "bound_memories")
    game.api.setBoundCategories(["Magic", "Dark magic", "Military"])
    assert.deepEqual(game.gameData.boundCategories, ["Magic"])
    own(game, "second_binding")
    own(game, "third_binding")
    game.api.setBoundCategories(["Magic", "Magic", "Nonsense", "Dark magic", "Military", "Combat"])
    assert.deepEqual(game.gameData.boundCategories, ["Magic", "Dark magic", "Military"])
    assert.equal(game.api.getBindingCount(), 3)
})

test("the Pact takes the bindings, and the bound categories' max levels with them", async () => {
    const game = await loadEngine()
    own(game, "bound_memories")
    game.api.setBoundCategories(["Magic"])
    game.api.getTaskById("mana_control").maxLevel = 900
    game.api.signPact()
    assert.equal(game.api.getTaskById("mana_control").maxLevel, 0)
    assert.deepEqual(game.gameData.boundCategories, [])
    assert.equal(game.api.getBindingCount(), 0)
})
