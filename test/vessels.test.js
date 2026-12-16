// The ten Vessels: paid in souls, opened by unmaking time or by souls held,
// kept through Unmake Time and lost at Apotheosis. A Vessel binds souls to a
// job or skill, which starts every life at the Vessel's level.

import { test } from "vitest"
import assert from "node:assert/strict"
import { loadEngine } from "./helpers/engine.js"

const VESSELS = [
    ["first_vessel", 10, {resets: 1}],
    ["deeper_vessel", 25, {held: 50, after: "first_vessel"}],
    ["second_vessel", 40, {resets: 2}],
    ["bound_contract", 60, {held: 100}],
    ["third_vessel", 80, {resets: 3}],
    ["wider_vessel", 100, {held: 150, after: "deeper_vessel"}],
    ["echoing_hollow", 150, {resets: 5}],
    ["fourth_vessel", 200, {held: 250}],
    ["brimmed_vessel", 300, {resets: 8}],
    ["second_bound_contract", 400, {held: 500}],
]

// Owns offers without paying for them
const own = (game, ...ids) => ids.forEach(id => game.gameData.ownedOffers.add(id))
const levelOf = (game, id) => game.api.getTaskById(id).level

test("the ten Vessels cost and open as the plan says", async () => {
    const game = await loadEngine()
    const vessels = game.api.getShopOffers("vessels")
    assert.deepEqual(vessels.map(offer => [offer.id, offer.cost, {...offer.opensAt}]), VESSELS)
    for (const offer of vessels) assert.ok(offer.name && offer.description, offer.id)
})

test("Vessels open with each Unmake Time and with the most souls ever held", async () => {
    const game = await loadEngine()
    const open = () => game.api.getOpenOffers("vessels").map(offer => offer.id)
    game.gameData.souls = 100
    game.fastTicks(1)
    assert.deepEqual(open(), [], "no Vessel before the first Unmake Time, however many souls are held")
    game.gameData.unmakeCount = 1
    assert.deepEqual(open(), ["first_vessel", "bound_contract"])
    game.api.unmakeTime()
    assert.equal(game.gameData.souls, 0)
    assert.deepEqual(open(), ["first_vessel", "second_vessel", "bound_contract"], "souls held before unmaking still count")
    own(game, "first_vessel")
    assert.deepEqual(open(), ["first_vessel", "deeper_vessel", "second_vessel", "bound_contract"], "Deeper vessel waits for the first Vessel")
    game.gameData.unmakeCount = 8
    game.gameData.souls = 500
    game.fastTicks(1)
    assert.equal(open().length, 9, "Wider vessel waits for Deeper vessel")
    own(game, "deeper_vessel")
    assert.equal(open().length, 10)
})

test("they are bought with souls", async () => {
    const game = await loadEngine()
    game.gameData.unmakeCount = 1
    game.gameData.souls = 9
    assert.equal(game.api.buyOffer("first_vessel"), false)
    game.gameData.souls = 12
    assert.equal(game.api.buyOffer("first_vessel"), true)
    assert.equal(game.gameData.souls, 2)
})

test("each slot Vessel adds a Vessel, and the cap Vessels raise how many levels one holds", async () => {
    const game = await loadEngine()
    const state = () => [game.api.getVesselSlotCount(), game.api.getVesselCap()]
    assert.deepEqual(state(), [0, 0])
    own(game, "first_vessel")
    assert.deepEqual(state(), [1, 10])
    own(game, "deeper_vessel", "second_vessel")
    assert.deepEqual(state(), [2, 25])
    own(game, "third_vessel", "wider_vessel")
    assert.deepEqual(state(), [3, 50])
    own(game, "fourth_vessel", "brimmed_vessel")
    assert.deepEqual(state(), [4, 100])
    assert.deepEqual(game.api.getVessels(), Array(4).fill({task: null, level: 0}))
})

test("Echoing hollow multiplies echo gain by 1.5", async () => {
    const game = await loadEngine()
    const echoes = game.api.getEchoGain(1000)
    own(game, "echoing_hollow")
    assert.equal(game.api.getEchoGain(1000), Math.floor(echoes * 1.5))
})

test("a Vessel binds one job or skill, never one another Vessel holds", async () => {
    const game = await loadEngine()
    assert.equal(game.api.bindVessel(0, "strength"), false, "no Vessel yet")
    own(game, "first_vessel", "second_vessel")
    assert.equal(game.api.bindVessel(0, "nonsense"), false)
    assert.equal(game.api.bindVessel(2, "strength"), false, "only two Vessels")
    assert.equal(game.api.bindVessel(0, "strength"), true)
    assert.equal(game.api.bindVessel(1, "strength"), false, "already in the first")
    assert.equal(game.api.bindVessel(1, "chairman"), true, "jobs too")
    assert.deepEqual(game.api.getVessels().map(vessel => vessel.task), ["strength", "chairman"])
})

test("raising a Vessel costs souls, more each level, up to the cap", async () => {
    const game = await loadEngine()
    own(game, "first_vessel")
    game.gameData.souls = 100
    assert.equal(game.api.raiseVessel(0), false, "an empty Vessel")
    game.api.bindVessel(0, "strength")
    for (let level = 1; level <= 10; level++) assert.equal(game.api.raiseVessel(0), true, "level " + level)
    assert.equal(game.api.getVessels()[0].level, 10)
    assert.equal(game.gameData.souls, 100 - 55, "1 + 2 + ... + 10")
    assert.equal(game.api.raiseVessel(0), false, "at the cap")
    own(game, "deeper_vessel")
    game.gameData.souls = 10
    assert.equal(game.api.canRaiseVessel(0), false, "level 11 costs 11")
    game.gameData.souls = 11
    assert.equal(game.api.raiseVessel(0), true)
    assert.equal(game.gameData.souls, 0)
})

test("rebinding or releasing a Vessel loses its level, and its souls", async () => {
    const game = await loadEngine()
    own(game, "first_vessel")
    game.api.bindVessel(0, "strength")
    game.gameData.vessels[0].level = 8
    game.api.bindVessel(0, "strength")
    assert.equal(game.api.getVessels()[0].level, 8, "the same task keeps it")
    game.api.bindVessel(0, "concentration")
    assert.deepEqual(game.api.getVessels()[0], {task: "concentration", level: 0})
    game.gameData.vessels[0].level = 5
    game.gameData.souls = 0
    game.api.releaseVessel(0)
    assert.deepEqual(game.api.getVessels()[0], {task: null, level: 0})
    assert.equal(game.gameData.souls, 0)
})

test("a bound job or skill starts every life at its Vessel's level", async () => {
    const game = await loadEngine()
    own(game, "first_vessel", "second_vessel")
    game.api.bindVessel(0, "strength")
    game.api.bindVessel(1, "chairman")
    game.gameData.vessels[0].level = 10
    game.gameData.vessels[1].level = 7
    game.api.getTaskById("strength").level = 300
    for (const reset of ["rebirthOne", "rebirthTwo", "signPact", "unmakeTime"]) {
        game.api[reset]()
        assert.deepEqual([levelOf(game, "strength"), levelOf(game, "chairman"), levelOf(game, "concentration")], [10, 7, 0], reset)
        assert.equal(game.api.getTaskById("strength").xp, 0)
    }
})

test("Vessels and their levels are kept through Unmake Time and lost at Apotheosis", async () => {
    const game = await loadEngine()
    own(game, "first_vessel", "wider_vessel", "bound_contract")
    game.api.bindVessel(0, "strength")
    game.gameData.vessels[0].level = 40
    game.api.unmakeTime()
    assert.deepEqual(game.api.getVessels(), [{task: "strength", level: 40}])
    assert.ok(game.api.ownsOffer("wider_vessel"))

    game.api.apotheosis()
    assert.equal(levelOf(game, "strength"), 0, "the new life starts without it")
    assert.deepEqual([game.api.getVesselSlotCount(), game.api.getVesselCap(), game.gameData.vessels.length], [0, 0, 0])
    assert.deepEqual(game.api.getOpenOffers("vessels").filter(offer => game.api.ownsOffer(offer.id)), [])
})

test("a bound Contract survives Unmake Time; the rest are lost", async () => {
    const game = await loadEngine()
    own(game, "inheritance", "evils_due", "stewards_ledger")
    game.api.setBoundContracts(["inheritance"])
    assert.deepEqual(game.gameData.boundContracts, [], "no Bound contract owned")
    own(game, "bound_contract")
    game.api.setBoundContracts(["inheritance", "evils_due"])
    assert.deepEqual(game.api.getBoundContracts(), ["inheritance"], "one Contract")
    game.api.unmakeTime()
    assert.deepEqual([...game.gameData.ownedOffers].filter(id => game.api.getOffer(id).layer == "contracts"), ["inheritance"])
    assert.equal(game.gameData.coins, game.api.INHERITANCE, "Inheritance pays the new life")
    assert.deepEqual(game.api.getBoundContracts(), ["inheritance"], "the choice stays for the next cycle")
})

test("a second bound contract keeps a second Contract, and only Contracts can be bound", async () => {
    const game = await loadEngine()
    own(game, "bound_contract", "second_bound_contract", "evils_due", "stewards_ledger")
    game.api.setBoundContracts(["first_vessel", "nonsense", "stewards_ledger", "stewards_ledger", "evils_due", "inheritance"])
    assert.deepEqual(game.api.getBoundContracts(), ["stewards_ledger", "evils_due"])
    game.api.unmakeTime()
    assert.ok(game.api.ownsOffer("stewards_ledger") && game.api.ownsOffer("evils_due"))
    assert.equal(game.gameData.coins, 0, "no Inheritance")
})

test("a bound Contract that isn't owned isn't given", async () => {
    const game = await loadEngine()
    own(game, "bound_contract")
    game.api.setBoundContracts(["ever_burning"])
    game.api.unmakeTime()
    assert.equal(game.api.ownsOffer("ever_burning"), false)
})

test("Apotheosis takes the bound contracts and every Contract", async () => {
    const game = await loadEngine()
    own(game, "bound_contract", "inheritance")
    game.api.setBoundContracts(["inheritance"])
    game.api.apotheosis()
    assert.equal(game.api.ownsOffer("inheritance"), false)
    assert.deepEqual(game.gameData.boundContracts, [])
    assert.equal(game.gameData.coins, 0)
})
