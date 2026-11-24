// The bot's per-step callback (playLife's onStep in tools/bot/strategy.ts):
// called once after every step, and watching changes nothing.

import { test } from "vitest"
import assert from "node:assert/strict"
import { loadEngine } from "./helpers/engine.js"

async function loadBot() {
    const game = await loadEngine()
    // Loaded after the engine, so the bot plays the same game
    const bot = await import("../tools/bot/strategy.ts")
    return {game, bot}
}

test("onStep is called after each step, seeing the step's result", async () => {
    const {game, bot} = await loadBot()
    const days = []
    const report = bot.playLife(300, () => days.push(game.gameData.days))
    assert.equal(report.steps, 300)
    assert.equal(days.length, 300)
    assert.ok(days.every((day, i) => i == 0 || day > days[i - 1]), "one step further each time")
})

test("a watched life plays exactly like an unwatched one", async () => {
    const watched = await loadBot()
    const plain = await loadBot()
    assert.deepEqual(watched.bot.playLife(2000, () => {}), plain.bot.playLife(2000))
})
