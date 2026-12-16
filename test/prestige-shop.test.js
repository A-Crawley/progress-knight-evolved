// The prestige shop engine: buying, opening and losing offers. The game has
// no offers yet, so these load the test-only ones in
// fixtures/prestige-offers.json.

import { test } from "vitest"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { loadEngine } from "./helpers/engine.js"

const OFFERS = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "fixtures", "prestige-offers.json"), "utf8"))

const loadShops = () => loadEngine({offers: OFFERS})
const ids = offers => offers.map(offer => offer.id)

test("the game sells Tithes, Contracts and Vessels so far", async () => {
    const game = await loadEngine()
    for (const shop of ["tithes", "contracts", "vessels"]) assert.equal(game.api.getShopOffers(shop).length, 10, shop)
    assert.deepEqual(game.api.getShopOffers("laws"), [])
})

test("Tithes and Contracts are paid in their own layer's currency, Vessels and Laws in the one below", async () => {
    const game = await loadShops()
    assert.deepEqual(Object.fromEntries(Object.entries(game.api.shops).map(([shop, {currency}]) => [shop, currency])),
        {tithes: "evil", contracts: "souls", vessels: "souls", laws: "echoes"})
})

test("an offer that opens at 0 resets is open from the start", async () => {
    const game = await loadShops()
    assert.deepEqual(ids(game.api.getOpenOffers("tithes")), ["test_tithe_xp"])
    assert.deepEqual(ids(game.api.getOpenOffers("contracts")), ["test_contract_souls"])
})

test("an offer opens after enough of its shop's resets, and stays open", async () => {
    const game = await loadShops()
    game.api.signPact()
    assert.deepEqual(ids(game.api.getOpenOffers("contracts")), ["test_contract_souls"], "one Pact isn't enough")
    game.api.signPact()
    assert.deepEqual(ids(game.api.getOpenOffers("contracts")), ["test_contract_souls", "test_contract_late"])
    game.api.unmakeTime()
    assert.equal(game.gameData.pactCount, 2, "a higher reset leaves the count alone")
    assert.deepEqual(ids(game.api.getOpenOffers("contracts")), ["test_contract_souls", "test_contract_late"])
})

test("an offer opens once enough of its currency has been held, even if spent since", async () => {
    const game = await loadShops()
    game.gameData.evil = 99
    game.fastTicks(1)
    assert.equal(game.api.isOfferOpen(game.api.getOffer("test_tithe_feature")), false)
    game.gameData.evil = 100
    game.fastTicks(1)
    assert.equal(game.api.isOfferOpen(game.api.getOffer("test_tithe_feature")), true)
    game.gameData.evil = 0
    assert.equal(game.api.isOfferOpen(game.api.getOffer("test_tithe_feature")), true)
})

test("buying an offer pays its cost and owns it, once", async () => {
    const game = await loadShops()
    game.gameData.evil = 25
    assert.equal(game.api.canBuyOffer("test_tithe_xp"), true)
    assert.equal(game.api.buyOffer("test_tithe_xp"), true)
    assert.equal(game.gameData.evil, 15)
    assert.equal(game.api.ownsOffer("test_tithe_xp"), true)

    assert.equal(game.api.canBuyOffer("test_tithe_xp"), false, "already owned")
    assert.equal(game.api.buyOffer("test_tithe_xp"), false)
    assert.equal(game.gameData.evil, 15)
})

test("an offer can't be bought without enough currency, before it opens, or if it doesn't exist", async () => {
    const game = await loadShops()
    game.gameData.evil = 9
    assert.equal(game.api.buyOffer("test_tithe_xp"), false, "costs 10")
    game.gameData.souls = 100
    assert.equal(game.api.buyOffer("test_contract_late"), false, "not open")
    for (const id of ["nope", "__proto__", "constructor"]) assert.equal(game.api.buyOffer(id), false, id)
    assert.equal(game.gameData.evil, 9)
    assert.equal(game.gameData.souls, 100)
    assert.equal(game.gameData.ownedOffers.size, 0)
})

test("a shop's offers are lost when the layer above it resets, and kept below that", async () => {
    const game = await loadShops()
    Object.assign(game.gameData, {evil: 10, souls: 6, echoes: 1})
    for (const id of ["test_tithe_xp", "test_contract_souls", "test_vessel_income", "test_law_speed"]) assert.ok(game.api.buyOffer(id), id)
    const owned = () => [...game.gameData.ownedOffers].sort()

    game.api.rebirthTwo()
    assert.deepEqual(owned(), ["test_contract_souls", "test_law_speed", "test_tithe_xp", "test_vessel_income"], "Rebirth II keeps Tithes")
    game.api.signPact()
    assert.deepEqual(owned(), ["test_contract_souls", "test_law_speed", "test_vessel_income"], "the Pact takes Tithes")
    game.api.unmakeTime()
    assert.deepEqual(owned(), ["test_law_speed", "test_vessel_income"], "Unmake takes Contracts")
    game.api.apotheosis()
    assert.deepEqual(owned(), ["test_law_speed"], "Apotheosis takes Vessels; Laws stay")
})

test("an owned offer's boost works like a skill's, and does nothing until owned", async () => {
    const game = await loadShops()
    const beggar = game.api.getTaskById("beggar")
    const farmer = game.api.getTaskById("farmer")
    const xp = beggar.getXpGain(), income = beggar.getIncome(), farmerIncome = farmer.getIncome(), speed = game.api.getGameSpeed(), souls = game.api.getSoulGain()

    Object.assign(game.gameData, {evil: 10, souls: 6, echoes: 1})
    for (const id of ["test_tithe_xp", "test_contract_souls", "test_vessel_income", "test_law_speed"]) game.api.buyOffer(id)

    assert.equal(beggar.getXpGain(), xp * 2)
    assert.equal(beggar.getIncome(), income * 5)
    assert.equal(game.api.getGameSpeed(), speed * 2)
    assert.equal(game.api.getSoulGain(), souls * 3)
    assert.equal(farmer.getIncome(), farmerIncome, "only the beggar's income")
})

test("signing the Pact gains the souls its boosts give", async () => {
    const game = await loadShops()
    game.gameData.souls = 5
    game.api.buyOffer("test_contract_souls")
    game.gameData.evil = 1000
    game.api.signPact()
    assert.equal(game.gameData.souls, 30, "√(1000 / 10) × 3")
})

test("offers that don't fit the shops are rejected", async () => {
    const game = await loadEngine()
    const offer = {id: "a", layer: "tithes", cost: 1, opensAt: {resets: 0}, effect: {feature: true}}
    game.api.checkOffers([offer])
    const tooMany = Array.from({length: 11}, (_, i) => ({...offer, id: "o" + i}))
    const bad = [
        [[offer, offer], /defined twice/],
        [[{...offer, layer: "market"}], /unknown shop/],
        [[{...offer, cost: -1}], /invalid cost/],
        [[{...offer, cost: NaN}], /invalid cost/],
        [[{...offer, opensAt: {}}], /invalid opening/],
        [[{...offer, opensAt: {held: -5}}], /invalid opening/],
        [tooMany, /more than 10 offers/],
    ]
    for (const [offers, message] of bad) assert.throws(() => game.api.checkOffers(offers), message)
})

test("a Vessel is bought with souls and a Law with echoes", async () => {
    const game = await loadShops()
    Object.assign(game.gameData, {souls: 3, echoes: 2, divinity: 50})
    assert.ok(game.api.buyOffer("test_vessel_income"))
    assert.ok(game.api.buyOffer("test_law_speed"))
    assert.deepEqual([game.gameData.souls, game.gameData.echoes, game.gameData.divinity], [2, 1, 50], "divinity isn't spent")

    const poor = await loadShops()
    Object.assign(poor.gameData, {souls: 0, echoes: 0, divinity: 50})
    assert.equal(poor.api.buyOffer("test_vessel_income"), false, "no souls")
    assert.equal(poor.api.buyOffer("test_law_speed"), false, "no echoes")
})

test("Vessels and Laws open on the most of their paid currency held, and on their own layer's resets", async () => {
    const offers = [
        {id: "vessel_held", layer: "vessels", cost: 1, opensAt: {held: 40}, effect: {feature: true}},
        {id: "vessel_reset", layer: "vessels", cost: 1, opensAt: {resets: 1}, effect: {feature: true}},
        {id: "law_held", layer: "laws", cost: 1, opensAt: {held: 5}, effect: {feature: true}},
        {id: "law_reset", layer: "laws", cost: 1, opensAt: {resets: 1}, effect: {feature: true}},
    ]
    const game = await loadEngine({offers})
    const open = () => ["vessels", "laws"].flatMap(shop => game.api.getOpenOffers(shop).map(offer => offer.id))
    Object.assign(game.gameData, {souls: 40, echoes: 5, divinity: 500})
    game.fastTicks(1)
    assert.deepEqual(open(), [], "souls and echoes held open nothing before the shop's own first reset")
    game.api.unmakeTime()
    assert.deepEqual(open(), ["vessel_held", "vessel_reset"], "souls held before unmaking count, and divinity opens nothing")
    game.api.apotheosis()
    assert.deepEqual(open(), ["vessel_held", "vessel_reset", "law_held", "law_reset"])
})

test("an offer that waits for another opens once that one is owned, and an owned offer stays shown", async () => {
    const offers = [
        {id: "base", layer: "vessels", cost: 1, opensAt: {resets: 1}, effect: {feature: true}},
        {id: "waits", layer: "vessels", cost: 1, opensAt: {held: 5, after: "base"}, effect: {feature: true}},
    ]
    const game = await loadEngine({offers})
    const open = () => game.api.getOpenOffers("vessels").map(offer => offer.id)
    game.gameData.ownedOffers.add("waits")
    assert.deepEqual(open(), ["waits"], "a save that owns it before its shop opens keeps showing it")
    game.gameData.ownedOffers.delete("waits")
    Object.assign(game.gameData, {unmakeCount: 1, souls: 10})
    game.fastTicks(1)
    assert.deepEqual(open(), ["base"])
    assert.equal(game.api.buyOffer("waits"), false)
    assert.ok(game.api.buyOffer("base"))
    assert.deepEqual(open(), ["base", "waits"])
})

test("an offer can only wait for an offer in its own shop", async () => {
    const offers = [
        {id: "tithe", layer: "tithes", cost: 1, opensAt: {resets: 1}, effect: {feature: true}},
        {id: "waits", layer: "vessels", cost: 1, opensAt: {held: 5, after: "tithe"}, effect: {feature: true}},
    ]
    await assert.rejects(loadEngine({offers}), /isn't in its shop/)
})
