// The ten Contracts: paid in souls, opened by signing Pacts or by souls held,
// kept through the Pact and lost at Unmake Time.

import { test } from "vitest"
import assert from "node:assert/strict"
import { loadEngine } from "./helpers/engine.js"

const CONTRACTS = [
    ["evils_due", 5, {resets: 1}],
    ["inheritance", 10, {held: 20}],
    ["stewards_ledger", 15, {resets: 2}],
    ["half_remembered_dark", 25, {held: 40}],
    ["infernal_tutor", 30, {resets: 3}],
    ["soul_interest", 50, {held: 75}],
    ["demonic_stamina", 75, {resets: 5}],
    ["courtly_favour", 100, {held: 150}],
    ["deeper_pact", 150, {resets: 8}],
    ["ever_burning", 250, {held: 300}],
]

// Owns a Contract without paying for it
const own = (game, id) => game.gameData.ownedOffers.add(id)
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6 * Math.abs(expected), actual + " ≈ " + expected)

test("the ten Contracts cost and open as the plan says", async () => {
    const game = await loadEngine()
    const contracts = game.api.getShopOffers("contracts")
    assert.deepEqual(contracts.map(offer => [offer.id, offer.cost, {...offer.opensAt}]), CONTRACTS)
    for (const offer of contracts) assert.ok(offer.name && offer.description, offer.id)
})

test("Contracts open with each Pact and with the most souls held", async () => {
    const game = await loadEngine()
    const open = () => game.api.getOpenOffers("contracts").map(offer => offer.id)
    assert.deepEqual(open(), [])
    game.gameData.pactCount = 1
    assert.deepEqual(open(), ["evils_due"])
    game.gameData.souls = 40
    game.fastTicks(1)
    assert.deepEqual(open(), ["evils_due", "inheritance", "half_remembered_dark"])
    game.gameData.souls = 0
    game.gameData.pactCount = 8
    assert.equal(open().length, 7, "the five by Pact, and the held ones stay open")
    game.gameData.souls = 300
    game.fastTicks(1)
    assert.equal(open().length, 10)
})

test("they are bought with souls", async () => {
    const game = await loadEngine()
    game.gameData.pactCount = 1
    game.gameData.souls = 4
    assert.equal(game.api.buyOffer("evils_due"), false)
    game.gameData.souls = 7
    assert.equal(game.api.buyOffer("evils_due"), true)
    assert.equal(game.gameData.souls, 2)
})

test("Evil's due and Ever-burning multiply evil gain", async () => {
    const game = await loadEngine()
    const evil = game.api.getEvilGain()
    own(game, "evils_due")
    near(game.api.getEvilGain(), evil * 2)
    own(game, "ever_burning")
    near(game.api.getEvilGain(), evil * 6)
})

test("Soul interest and Deeper pact multiply soul gain", async () => {
    const game = await loadEngine()
    game.gameData.evil = 2560 // 16 souls
    own(game, "soul_interest")
    assert.equal(game.api.getSoulGain(), 24)
    own(game, "deeper_pact")
    assert.equal(game.api.getSoulGain(), 48)
})

test("Demonic stamina lengthens life", async () => {
    const game = await loadEngine()
    const lifespan = game.api.getLifespan()
    own(game, "demonic_stamina")
    near(game.api.getLifespan(), lifespan * 1.1)
})

test("Infernal tutor doubles Infernal arts xp, and no other skill's", async () => {
    const game = await loadEngine()
    game.gameData.souls = 1
    const harvest = game.api.getTaskById("soul_harvest"), concentration = game.api.getTaskById("concentration")
    const [xp, other] = [harvest.getXpGain(), concentration.getXpGain()]
    own(game, "infernal_tutor")
    assert.equal(harvest.getXpGain(), xp * 2)
    assert.equal(concentration.getXpGain(), other)
})

test("Courtly favour doubles Infernal Court pay, and no other job's", async () => {
    const game = await loadEngine()
    const cultist = game.api.getTaskById("cultist"), chairman = game.api.getTaskById("chairman")
    const [pay, other] = [cultist.getIncome(), chairman.getIncome()]
    own(game, "courtly_favour")
    assert.equal(cultist.getIncome(), pay * 2)
    assert.equal(chairman.getIncome(), other)
})

test("Steward's ledger makes auto-purchase available", async () => {
    const game = await loadEngine()
    assert.equal(game.api.isAutoPurchaseAvailable(), false)
    own(game, "stewards_ledger")
    assert.equal(game.api.isAutoPurchaseAvailable(), true)
})

test("Contracts are kept through the Pact and lost at Unmake Time", async () => {
    const game = await loadEngine()
    for (const [id] of CONTRACTS) own(game, id)
    own(game, "borrowed_years")
    game.api.signPact()
    assert.equal(game.api.ownsOffer("borrowed_years"), false, "the Tithe goes with the Pact")
    for (const [id] of CONTRACTS) assert.equal(game.api.ownsOffer(id), true, id + " kept")
    game.api.unmakeTime()
    for (const [id] of CONTRACTS) assert.equal(game.api.ownsOffer(id), false, id + " lost")
    assert.equal(game.api.isAutoPurchaseAvailable(), false)
})

test("Inheritance starts every life with coins, until Unmake Time takes it", async () => {
    const game = await loadEngine()
    game.api.rebirthOne()
    assert.equal(game.gameData.coins, 0)
    own(game, "inheritance")
    game.api.rebirthOne()
    assert.equal(game.gameData.coins, game.api.INHERITANCE)
    game.api.rebirthTwo()
    assert.equal(game.gameData.coins, game.api.INHERITANCE)
    game.api.signPact()
    assert.equal(game.gameData.coins, game.api.INHERITANCE, "a Contract outlasts the Pact")
    game.api.unmakeTime()
    assert.equal(game.gameData.coins, 0)
})

test("Inheritance buys a better early property at once", async () => {
    const game = await loadEngine()
    own(game, "inheritance")
    game.api.rebirthOne()
    game.fastTicks(1)
    assert.equal(game.gameData.requirements["Cottage"].completed, true)
})

test("Half-remembered dark keeps half of Dark magic's max levels through Embrace evil", async () => {
    const game = await loadEngine()
    const dark = game.api.getTaskById("dark_influence"), magic = game.api.getTaskById("mana_control")
    const raise = () => { dark.maxLevel = 101; magic.maxLevel = 100 }
    raise()
    game.api.rebirthTwo()
    assert.deepEqual([dark.maxLevel, magic.maxLevel], [0, 0])
    own(game, "half_remembered_dark")
    raise()
    game.api.rebirthTwo()
    assert.deepEqual([dark.maxLevel, magic.maxLevel], [50, 0])
    raise()
    game.api.signPact()
    assert.equal(dark.maxLevel, 0, "the Pact still takes every max level")
})

test("a bound Dark magic keeps all its max levels, Half-remembered dark or not", async () => {
    const game = await loadEngine()
    own(game, "half_remembered_dark")
    own(game, "bound_memories")
    game.api.setBoundCategories(["Dark magic"])
    const dark = game.api.getTaskById("dark_influence")
    dark.maxLevel = 101
    game.api.rebirthTwo()
    assert.equal(dark.maxLevel, 101)
})
