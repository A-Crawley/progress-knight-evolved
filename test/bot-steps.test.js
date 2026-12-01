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

test("a life's report has every Dark magic level and the best job pay", async () => {
    const {game, bot} = await loadBot()
    const {skills} = await import("../src/game/data.ts")
    const report = bot.playLife(2000)
    const darkMagic = skills.filter(skill => skill.category == "Dark magic").map(skill => skill.id)
    assert.ok(darkMagic.length > 0)
    assert.deepEqual(Object.keys(report.darkMagic).sort(), [...darkMagic].sort())
    assert.ok(Object.values(report.darkMagic).every(level => level == 0), "no evil yet, so no Dark magic")
    assert.equal(typeof report.bestJob, "string")
    assert.ok(report.bestPay > 0)
    assert.ok(game.gameData.taskData[report.bestJob], "the best job is a real job")
})

test("the best job pays at least as much as the job being worked", async () => {
    const {game, bot} = await loadBot()
    // The last onStep sees the life as the report does, before the rebirth
    let worked = 0
    const report = bot.playLife(2000, () => { worked = game.gameData.currentJob.getIncome() })
    assert.ok(worked > 0)
    assert.ok(report.bestPay >= worked)
})
