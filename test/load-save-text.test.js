// loadSaveText (save.ts) loads an export string into the game with no page:
// no document, no window, no localStorage. The playthrough analysis uses it
// to go back to the moments a recording saved.

import { test } from "vitest"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { loadEngine } from "./helpers/engine.js"

const legacyRaw = fs.readFileSync(path.join(import.meta.dirname, "fixtures", "legacy-save.json"), "utf8")

async function load() {
    const game = await loadEngine()
    // Loaded after the engine, so it acts on the same game
    const save = await import("../src/game/save.ts")
    return {game, save}
}

function state(save) {
    return JSON.parse(JSON.stringify(save.serializeGameData()))
}

test("a save loads back to exactly the state it was taken from", async () => {
    const {game, save} = await load()
    game.gameData.taskData["Beggar"].level = 12
    game.gameData.automation.autoLearn = true
    game.gameData.automation.skippedSkills.add("concentration")
    game.fastTicks(50)
    const before = state(save)
    const text = save.exportSave()

    game.gameData.taskData["Beggar"].level = 0
    game.gameData.coins = 999
    game.gameData.automation.autoLearn = false
    save.loadSaveText(text)
    assert.deepEqual(state(save), before)
})

test("nothing of the game being played is left after loading", async () => {
    const {game, save} = await load()
    const fresh = save.exportSave()
    const freshState = state(save)

    game.gameData.automation.skippedSkills.add("concentration")
    game.gameData.eraBannersDismissed.push("guilds")
    game.gameData.taskData["Beggar"].level = 10
    game.fastTicks(5)
    game.api.rebirthOne()
    game.fastTicks(5)

    save.loadSaveText(fresh)
    assert.deepEqual(state(save), freshState)
    assert.equal(game.gameData.lastClosing, null)
})

test("an old format loads, upgraded as any save is", async () => {
    const {game, save} = await load()
    save.loadSaveText(Buffer.from(legacyRaw).toString("base64"))
    assert.equal(game.gameData.evil, 1)
    assert.equal(game.gameData.taskData["Farmer"].maxLevel, 10)
})

test("text that isn't a usable save is refused with a reason", async () => {
    const {save} = await load()
    assert.throws(() => save.loadSaveText("not base64 at all!"), /Not a Progress Knight save/)
    assert.throws(() => save.loadSaveText(Buffer.from("[1, 2]").toString("base64")), /not an object/)
    assert.throws(() => save.loadSaveText(Buffer.from(JSON.stringify({version: 999})).toString("base64")), /newer version/)
})
