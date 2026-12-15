// How the bot (tools/bot/strategy.ts) works in the Scriptorium: every free
// scribe goes to the study that would finish soonest, and a study's extra
// cost never takes evil below the reserve the bot keeps. These load the
// test-only studies in fixtures/studies.json.

import { test, vi } from "vitest"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { loadEngine } from "./helpers/engine.js"

const STUDIES = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "fixtures", "studies.json"), "utf8"))

async function loadBot(studies = STUDIES) {
    const game = await loadEngine({studies})
    game.gameData.requirements["Arcane glimpse"].completed = true
    // Loaded after the engine, so the bot plays the same game, and with the
    // same test studies
    const dataModule = path.join(import.meta.dirname, "..", "src", "game", "data.ts")
    vi.doMock(dataModule, async importOriginal => ({...await importOriginal(), studies}))
    const bot = await import("../tools/bot/strategy.ts")
    vi.doUnmock(dataModule)
    return {game, bot, scriptorium: game.gameData.scriptorium}
}

test("the bot sets its scribe to the open study with the least Insight left", async () => {
    const {bot, scriptorium} = await loadBot()
    bot.chooseStudies()
    assert.deepEqual(scriptorium.scribes, ["second_scribe"])
})

test("with two scribes the bot fills both, cheapest first", async () => {
    const {bot, scriptorium} = await loadBot()
    scriptorium.volumes["second_scribe"] = 1
    bot.chooseStudies()
    assert.deepEqual(scriptorium.scribes, ["test_insight", "test_first"])
})

test("a study well under way comes before a cheaper one not yet begun", async () => {
    const {bot, scriptorium} = await loadBot()
    scriptorium.volumes["second_scribe"] = 1
    scriptorium.volumes["test_first"] = 3
    scriptorium.progress["test_second"] = 190
    bot.chooseStudies()
    assert.deepEqual(scriptorium.scribes, ["test_second", "test_insight"])
})

test("a study's extra cost never takes evil below the bot's reserve", async () => {
    let starts = 0
    for (const evil of [0, 49, 50, 60, 100, 130, 150, 240, 1000]) {
        const {game, bot, scriptorium} = await loadBot()
        // Everything else is studied, so only the evil study is left
        Object.assign(scriptorium.volumes, {second_scribe: 1, test_first: 3, test_second: 1, test_insight: 1})
        game.gameData.evil = evil
        const reserve = bot.reserveOf("evil")
        bot.chooseStudies()
        const started = scriptorium.scribes.includes("test_evil")
        assert.equal(started, evil - 50 >= reserve, "with " + evil + " evil and a reserve of " + reserve)
        if (started) assert.equal(game.gameData.evil, evil - 50)
        if (started) starts++
    }
    assert.ok(starts > 0, "with enough evil the study is started")
})

test("volumesStudied adds up every volume", async () => {
    const {bot, scriptorium} = await loadBot()
    Object.assign(scriptorium.volumes, {test_first: 2, second_scribe: 1})
    assert.equal(bot.volumesStudied(), 3)
})


test("a scribe study may take its souls from the bot's reserve", async () => {
    const studies = STUDIES.map(study => study.id == "second_scribe" ? {...study, extraCost: {currency: "souls", amount: 10}} : study)
    const {game, bot, scriptorium} = await loadBot(studies)
    Object.assign(scriptorium.volumes, {test_first: 3, test_second: 1, test_insight: 1})
    game.gameData.souls = 10
    assert.ok(bot.reserveOf("souls") > 0, "10 souls are all kept")
    bot.chooseStudies()
    assert.deepEqual(scriptorium.scribes, ["second_scribe"])
    assert.equal(game.gameData.souls, 0)
})
