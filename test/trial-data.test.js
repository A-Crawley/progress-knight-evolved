// The game's own Trials of the Eye (data.ts): eight Trials of three tiers,
// opening through the Embrace evil cycles and the Pacts, each tier a layer
// after the last with a harder goal. The game checks them as it loads
// (trials.ts, checkTrials), so a Trial that breaks the rules fails here.

import { test } from "vitest"
import assert from "node:assert/strict"
import { loadEngine } from "./helpers/engine.js"

const layers = ["rebirthTwoCount", "pactCount", "unmakeCount", "apotheosisCount"]

test("there are eight Trials, with unique ids, that pass the game's checks", async () => {
    const game = await loadEngine()
    const ids = game.api.trials.map(trial => trial.id)
    assert.deepEqual(ids, ["beggars_oath", "the_unlettered", "ascetic", "iron_will", "short_candle", "blind_eye", "hollow_heart", "penance"])
    game.api.checkTrials(game.api.trials)
})

test("Tier I opens through the Embrace evil cycles and the Pacts", async () => {
    const game = await loadEngine()
    const openings = game.api.trials.map(trial => trial.tiers[0].opensAt)
    assert.deepEqual(openings.map(({resets, count}) => resets.replace("Count", "") + " " + count), [
        "rebirthTwo 1", "rebirthTwo 1", "rebirthTwo 3", "rebirthTwo 5", "rebirthTwo 8", "rebirthTwo 12", "pact 1", "pact 3",
    ])
})

test("each Trial has three tiers, each opening on the next layer up: its first reset, or for Iron will II its third", async () => {
    const game = await loadEngine()
    for (const trial of game.api.trials) {
        assert.equal(trial.tiers.length, 3, trial.id)
        const first = layers.indexOf(trial.tiers[0].opensAt.resets)
        trial.tiers.slice(1).forEach((tier, index) => {
            const count = trial.id == "iron_will" && index == 0 ? 3 : 1
            assert.deepEqual(tier.opensAt, {resets: layers[first + index + 1], count}, trial.id + " tier " + (index + 2))
        })
    }
})

test("every tier has a boon to show, and each Trial a vow", async () => {
    const game = await loadEngine()
    for (const trial of game.api.trials) {
        assert.ok(trial.name && trial.vow, trial.id)
        for (const tier of trial.tiers) assert.ok(tier.boonText, trial.id)
    }
})

test("the Trials' restrictions each lock something", async () => {
    const game = await loadEngine()
    for (const trial of game.api.trials) {
        assert.ok(Object.keys(trial.restriction).length > 0, trial.id)
    }
})
