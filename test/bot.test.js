// The bot (tools/bot/strategy.ts) plays from a new game the way a good
// player would. This checks that the game can still be played past its
// first walls: Immortality, which needs Apprentice mage 10, and age 200,
// which opens Embrace evil. A balance change that walls a good player off
// before them fails here.

import { test } from "vitest"
import assert from "node:assert/strict"
import { loadEngine } from "./helpers/engine.js"

test("a good player reaches Immortality, then 200 and evil, within ten lives", { timeout: 120_000 }, async () => {
    const game = await loadEngine()
    // Loaded after the engine, so the bot plays the same game
    const bot = await import("../tools/bot/strategy.ts")
    const lives = []
    while (lives.length < 10 && game.gameData.rebirthTwoCount == 0) lives.push(bot.playLife())

    // Studies in the Annals also lengthen lives, so look for Immortality
    const first = lives.find(life => life.immortality > 0)
    assert.ok(first, "some life reaches Immortality: " + lives.map(life => life.lifespan.toFixed(1)).join(", "))
    assert.ok(first.lifespan > 70)
    const evil = lives.at(-1)
    assert.equal(evil.ended, "evil", "a life reaches 200 and embraces evil")
    assert.ok(evil.age >= 200)
    assert.equal(game.gameData.evil > 0, true)
    assert.equal(evil.evilAfter, game.gameData.evil, "the report holds the evil the life earned")
    assert.ok(lives.slice(0, -1).every(life => life.evilAfter == 0))
    assert.ok(lives.slice(0, -1).every(life => life.ended == "rebirth"))
})
