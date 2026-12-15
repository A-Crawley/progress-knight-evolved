// The bot and Trials of the Eye (tools/bot/strategy.ts): a life that would
// end by touching the eye ends under the vow whose goal looks cheapest, a
// vow not met lapses with the life, and a tier let lapse VOW_ATTEMPTS times
// is left alone. Played on a save from just after the 1st Embrace evil
// (fixtures/trial-saves), when Beggar's oath and The unlettered open.

import { test } from "vitest"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { loadEngine } from "./helpers/engine.js"

const SAVE = path.join(import.meta.dirname, "fixtures", "trial-saves", "embrace-1.txt")

async function loadBot() {
    const game = await loadEngine()
    const { loadSaveText } = await import("../src/game/save.ts")
    const bot = await import("../tools/bot/strategy.ts")
    loadSaveText(fs.readFileSync(SAVE, "utf8"))
    return { game, bot }
}

test("the bot takes the open vow whose goal looks cheapest", async () => {
    const { game, bot } = await loadBot()
    // Footman 50 (The unlettered) against Merchant 50 (Beggar's oath), by
    // the best level each has reached
    game.gameData.taskData["Footman"].maxLevel = 100
    game.gameData.taskData["Merchant"].maxLevel = 10
    assert.equal(bot.chooseVow(70).id, "the_unlettered")
    game.gameData.taskData["Merchant"].maxLevel = 200
    assert.equal(bot.chooseVow(70).id, "beggars_oath")
})

test("a tier let lapse too often is left alone, and a kept one isn't taken again", async () => {
    const { game, bot } = await loadBot()
    const lapsed = { life: 1, end: "rebirth", age: 20, job: { id: "beggar", level: 1 }, skill: { id: "concentration", level: 1 },
        peakCoins: 0, evil: 0, vow: { trial: "the_unlettered", tier: 0, kept: false } }
    for (let i = 0; i < bot.VOW_ATTEMPTS; i++) game.gameData.lives.push({ ...lapsed })
    assert.equal(bot.chooseVow(70).id, "beggars_oath")
    game.gameData.trialTiersKept.beggars_oath = 1
    assert.equal(bot.chooseVow(70), undefined)
})

test("a life ending by touching the eye goes on under a vow, which is fulfilled at its goal", { timeout: 300_000 }, async () => {
    const { game, bot } = await loadBot()
    const free = bot.playLife()
    assert.equal(free.ended, "rebirth")
    assert.equal(free.vow, undefined)
    assert.match(free.nextVow, /^(beggars_oath|the_unlettered) I$/)
    assert.notEqual(game.gameData.vow, null)
    const vowed = bot.playLife()
    assert.equal(vowed.ended, "vow")
    assert.equal(vowed.vow, free.nextVow + " kept")
    assert.ok(vowed.age < free.age, "a Trial life ends early, at its goal: " + vowed.age.toFixed(1))
})
