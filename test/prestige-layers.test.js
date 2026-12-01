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

test("soul and echo gain start at 1 while nothing boosts them", async () => {
    const game = await loadEngine()
    assert.equal(game.api.getSoulGain(), 1)
    assert.equal(game.api.getEchoGain(), 1)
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
