// The prestige layers above evil: souls, echoes and divinity. No content
// uses them yet (P4 to P6 add it), so these drive the engine directly.

import { test } from "vitest"
import assert from "node:assert/strict"
import { loadEngine } from "./helpers/engine.js"

test("souls, echoes and divinity requirements are met by holding enough", async () => {
    const game = await loadEngine()
    for (const currency of ["souls", "echoes", "divinity"]) {
        const requirement = game.api.createRequirement({id: "test", name: "Test", requires: [{[currency]: 5}]})
        assert.equal(requirement.type, currency)
        assert.equal(requirement.isCompleted(), false, currency + " at 0")
        game.gameData[currency] = 4
        assert.equal(requirement.isCompleted(), false, currency + " at 4")
        game.gameData[currency] = 5
        assert.equal(requirement.isCompleted(), true, currency + " at 5")
    }
})

test("an evil requirement still checks evil", async () => {
    const game = await loadEngine()
    const requirement = game.api.createRequirement({id: "test", name: "Test", requires: [{evil: 2}]})
    assert.equal(requirement.type, "evil")
    game.gameData.evil = 1
    assert.equal(requirement.isCompleted(), false)
    game.gameData.evil = 2
    assert.equal(requirement.isCompleted(), true)
})

test("a requirement can't mix a currency with another kind", async () => {
    const game = await loadEngine()
    assert.throws(() => game.api.createRequirement({id: "test", name: "Test", requires: [{souls: 1}, {evil: 1}]}), /mixes/)
})

test("echo gain is nothing at 10 souls or fewer, rather than less than nothing", async () => {
    const game = await loadEngine()
    game.gameData.days = 365 * 600
    for (const souls of [0, 1, 5, 10]) {
        game.gameData.souls = souls
        assert.equal(game.api.getEchoGain(), 0, souls + " souls")
    }
})

test("the most of each currency ever held only goes up", async () => {
    const game = await loadEngine()
    assert.deepEqual(game.gameData.mostHeld, {evil: 0, souls: 0, echoes: 0, divinity: 0})

    Object.assign(game.gameData, {souls: 7, echoes: 3, divinity: 2})
    game.fastTicks(1)
    assert.deepEqual(game.gameData.mostHeld, {evil: 0, souls: 7, echoes: 3, divinity: 2})

    game.gameData.souls = 1
    game.fastTicks(1)
    assert.equal(game.gameData.mostHeld.souls, 7)

    game.api.rebirthTwo()
    assert.equal(game.gameData.mostHeld.evil, game.gameData.evil, "Rebirth II's evil counts at once")
})

// A game deep into every layer: levels, max levels, all four currencies
async function loadDeepGame() {
    const game = await loadEngine()
    Object.assign(game.gameData, {coins: 5000, days: 365 * 300, evil: 2500, souls: 40, echoes: 9, divinity: 2})
    game.api.getTaskById("beggar").level = 20
    game.api.getTaskById("beggar").maxLevel = 50
    game.fastTicks(1)
    return game
}

function heldOf(gameData) {
    return {evil: gameData.evil, souls: gameData.souls, echoes: gameData.echoes, divinity: gameData.divinity}
}

test("signing the Pact clears evil and everything below it, and gains souls", async () => {
    const game = await loadDeepGame()
    game.api.signPact()

    const { gameData } = game
    assert.deepEqual(heldOf(gameData), {evil: 0, souls: 55, echoes: 9, divinity: 2}, "√(2500 / 10) = 15.8, so 15 souls")
    assert.equal(gameData.pactCount, 1)
    assert.equal(gameData.coins, 0)
    assert.equal(game.api.daysToYears(gameData.days), 14)
    assert.equal(game.api.getTaskById("beggar").level, 0)
    assert.equal(game.api.getTaskById("beggar").maxLevel, 0, "max levels go with the evil layer")
    assert.equal(gameData.mostHeld.evil, 2500, "the most ever held stays")
})

test("unmaking time also clears souls, and gains echoes", async () => {
    const game = await loadDeepGame()
    game.gameData.days = 365 * 300 // the step stopped it at the lifespan, 70
    game.api.unmakeTime()
    // (300 / 100) × 2 × (1 + log₁₀(40 / 100)) = 3.6, so 3 echoes
    assert.deepEqual(heldOf(game.gameData), {evil: 0, souls: 0, echoes: 12, divinity: 2})
    assert.equal(game.gameData.unmakeCount, 1)
    assert.equal(game.api.getTaskById("beggar").maxLevel, 0)
})

test("apotheosis also clears echoes, and gains 1 divinity", async () => {
    const game = await loadDeepGame()
    game.api.apotheosis()
    assert.deepEqual(heldOf(game.gameData), {evil: 0, souls: 0, echoes: 0, divinity: 3})
    assert.equal(game.gameData.apotheosisCount, 1)
    assert.equal(game.gameData.coins, 0)
})

test("no reset clears the reset counts", async () => {
    const game = await loadEngine()
    for (const reset of ["rebirthOne", "rebirthTwo", "signPact", "unmakeTime", "apotheosis"]) game.api[reset]()
    const { gameData } = game
    assert.deepEqual([gameData.rebirthOneCount, gameData.rebirthTwoCount, gameData.pactCount, gameData.unmakeCount, gameData.apotheosisCount], [1, 1, 1, 1, 1])
})

test("every kind of reset ends a life in the history, and the life number counts them all", async () => {
    const game = await loadEngine()
    assert.equal(game.api.getLifeNumber(), 1)
    game.gameData.days = 365 * 300
    for (const reset of ["signPact", "rebirthOne", "unmakeTime", "rebirthTwo", "apotheosis"]) game.api[reset]()

    assert.deepEqual(Array.from(game.gameData.lives, life => [life.life, life.end]),
        [[1, "pact"], [2, "rebirth"], [3, "unmake"], [4, "evil"], [5, "apotheosis"]])
    assert.equal(game.gameData.lives[0].age, 300)
    assert.equal(game.gameData.lives[0].evil, 0, "only Rebirth II records evil gained")
    assert.equal(game.api.getLifeNumber(), 6)
})

test("the Pact is ready once a life holds 2,500 evil and reaches 300, both in the same life", async () => {
    const game = await loadEngine()
    const { gameData } = game
    // What a game step does for unlocks; a step would also stop the age at
    // the lifespan, which is 70 here
    const step = () => ["Pact evil", "Pact age"].forEach(name => gameData.requirements[name].isCompleted())
    gameData.evil = 2499
    gameData.days = 365 * 299
    step()
    assert.equal(game.api.isPactReady(), false)

    gameData.evil = 2500
    step()
    assert.equal(game.api.isPactReady(), false, "age 299")

    gameData.days = 365 * 300
    step()
    assert.equal(game.api.isPactReady(), true)

    gameData.evil = 100 // spent, e.g. on Tithes
    step()
    assert.equal(game.api.isPactReady(), true, "stays ready for the rest of the life")

    game.api.rebirthOne()
    step()
    assert.equal(game.api.isPactReady(), false, "each life has to reach it again")
})

test("signing gains √(evil / 10) souls, rounded down", async () => {
    const game = await loadEngine()
    for (const [evil, souls] of [[0, 0], [9, 0], [10, 1], [2500, 15], [2559, 15], [2560, 16], [10000, 31]]) {
        game.gameData.evil = evil
        assert.equal(game.api.getSoulGain(), souls, evil + " evil")
    }
})

test("the next soul comes at the evil where the gain first goes up", async () => {
    const game = await loadEngine()
    for (const [evil, next] of [[2500, 2560], [2840, 2890], [0, 10]]) {
        game.gameData.evil = evil
        assert.equal(game.api.getNextSoulEvil(), next, evil + " evil")
        game.gameData.evil = next - 1
        const before = game.api.getSoulGain()
        game.gameData.evil = next
        assert.equal(game.api.getSoulGain(), before + 1)
    }
})

test("souls multiply evil gain by 1 + souls / 10", async () => {
    const game = await loadEngine()
    const base = game.api.getEvilGain()
    game.gameData.souls = 7
    assert.equal(game.api.getEvilGain(), base * 1.7)
    game.gameData.souls = 20
    game.gameData.days = 365 * 250
    game.api.rebirthTwo()
    assert.equal(game.gameData.evil, base * 3, "Rebirth II gains it")
})

test("a life that ends in the Pact records the souls it gained", async () => {
    const game = await loadEngine()
    Object.assign(game.gameData, {evil: 2840, days: 365 * 312, souls: 4})
    game.api.signPact()
    const [life] = game.gameData.lives
    assert.deepEqual([life.end, life.age, life.souls, life.evil], ["pact", 312, 16, 0])
    assert.equal(game.gameData.souls, 20)
    game.api.rebirthOne()
    assert.equal(game.gameData.lives[1].souls, 0, "other endings gain none")
})

test("Unmake Time is ready once a life holds 100 souls and reaches 500, both in the same life", async () => {
    const game = await loadEngine()
    const { gameData } = game
    // What a game step does for unlocks
    const step = () => ["Unmake souls", "Unmake age"].forEach(name => gameData.requirements[name].isCompleted())
    gameData.souls = 99
    gameData.days = 365 * 499
    step()
    assert.equal(game.api.isUnmakeReady(), false)

    gameData.souls = 100
    step()
    assert.equal(game.api.isUnmakeReady(), false, "age 499")

    gameData.days = 365 * 500
    step()
    assert.equal(game.api.isUnmakeReady(), true)

    gameData.souls = 60 // spent, e.g. on Contracts
    step()
    assert.equal(game.api.isUnmakeReady(), true, "stays ready for the rest of the life")

    game.api.signPact()
    step()
    assert.equal(game.api.isUnmakeReady(), false, "each life has to reach it again")
})

test("unmaking gains ⌊(longest life ÷ 100) × 2 × (1 + log₁₀(souls ÷ 100))⌋ echoes", async () => {
    const game = await loadEngine()
    // The plan's examples, with a 750-year life: 15 at the gate, 24 at 400
    // souls, 39 at 4,000
    for (const [souls, longest, echoes] of [[100, 500, 10], [100, 750, 15], [400, 750, 24], [4000, 750, 39], [1000, 612, 24], [100, 0, 0]]) {
        assert.equal(game.api.getEchoGain(souls, longest), echoes, souls + " souls, " + longest + " years")
    }
})

test("the longest life counts every life since time was last unmade, this one included", async () => {
    const game = await loadEngine()
    const { gameData } = game
    gameData.days = 365 * 640
    game.api.signPact()
    assert.equal(game.api.getLongestLife(), 640, "a life that has ended")
    gameData.days = 365 * 520
    assert.equal(game.api.getLongestLife(), 640, "a shorter life doesn't lower it")
    gameData.days = 365 * 700
    assert.equal(game.api.getLongestLife(), 700, "the life being lived counts")

    gameData.souls = 400
    game.api.unmakeTime()
    assert.equal(gameData.echoes, 22, "(700 / 100) × 2 × 1.6 = 22.4, rounded down")
    assert.equal(gameData.longestLife, 0, "unmaking starts a new cycle")
    assert.equal(game.api.getLongestLife(), 14)
})

test("unmaking time clears the Pact's layer, souls and Contracts, and keeps echoes", async () => {
    const game = await loadEngine()
    const { gameData } = game
    Object.assign(gameData, {coins: 9000, days: 365 * 612, evil: 3000, souls: 1000, echoes: 5})
    gameData.ownedOffers.add("inheritance")
    gameData.boundCategories = ["Magic"]
    game.api.getTaskById("beggar").maxLevel = 50
    game.api.unmakeTime()

    assert.deepEqual(heldOf(gameData), {evil: 0, souls: 0, echoes: 29, divinity: 0}, "6.12 × 2 × 2 = 24.5, so 24 more")
    assert.equal(gameData.coins, 0, "no Inheritance: the Contract is gone")
    assert.equal(gameData.ownedOffers.has("inheritance"), false)
    assert.deepEqual(gameData.boundCategories, [])
    assert.equal(game.api.getTaskById("beggar").maxLevel, 0)
    assert.equal(game.api.daysToYears(gameData.days), 14)
})

test("a life that unmakes time records the echoes it gained", async () => {
    const game = await loadEngine()
    Object.assign(game.gameData, {days: 365 * 612, souls: 1000})
    game.api.unmakeTime()
    const [life] = game.gameData.lives
    assert.deepEqual([life.end, life.age, life.echoes, life.souls], ["unmake", 612, 24, 0])
    game.api.rebirthOne()
    assert.equal(game.gameData.lives[1].echoes, 0, "other endings gain none")
})
