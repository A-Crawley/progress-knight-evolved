// Every Tier I Trial can be kept: the bot (tools/bot/strategy.ts), which
// leaves what a vow forswears alone and fulfils it once the goal is met,
// takes each vow on a save from the moment the Trial opens and keeps it
// within two attempts. A lapsed attempt still raises max levels, as any
// Touch the eye does, so the second goes further. The opening point is
// just after a reset, when lives are at their weakest.
// The saves (fixtures/trial-saves) were made by playing the bot from a new
// game and saving just after each opening reset. A balance change that puts
// a Tier I goal out of reach fails here.

import { test } from "vitest"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { loadEngine } from "./helpers/engine.js"

const SAVES = path.join(import.meta.dirname, "fixtures", "trial-saves")

// Each Trial and the save it opens on
const openings = [
    ["beggars_oath", "embrace-1"],
    ["the_unlettered", "embrace-1"],
    ["ascetic", "embrace-3"],
    ["iron_will", "embrace-5"],
    ["short_candle", "embrace-8"],
    ["blind_eye", "embrace-12"],
    ["hollow_heart", "pact-1"],
    ["penance", "pact-3"],
]

for (const [trial, save] of openings) {
    test(trial + " can be kept within two attempts on the save from when it opens", { timeout: 300_000 }, async () => {
        const game = await loadEngine()
        // Loaded after the engine, so they work on the same game
        const { loadSaveText } = await import("../src/game/save.ts")
        const bot = await import("../tools/bot/strategy.ts")
        loadSaveText(fs.readFileSync(path.join(SAVES, save + ".txt"), "utf8"))
        assert.equal(game.api.canTakeVow(trial), true, "opens on " + save)

        const attempts = []
        while (attempts.length < 2 && !game.gameData.trialTiersKept[trial]) {
            // After a lapse the bot may already have taken this vow again
            if (game.gameData.vow?.trial != trial) game.api.touchTheEyeUnderVow(trial)
            attempts.push(bot.playLife())
        }
        assert.equal(game.gameData.trialTiersKept[trial], 1,
            "lapsed at " + attempts.map(life => "age " + life.age.toFixed(1) + " of " + life.lifespan.toFixed(1)).join(", "))
        assert.equal(attempts.at(-1).ended, "vow")
    })
}
