// Trials of the Eye: a life lived under a vow (a restriction and a goal).
// Keeping it clears the tier and grants its boon for good; letting it lapse
// costs only the life. Played with the Trials in test/fixtures/trials.json,
// since the game's own come later.

import { test } from "vitest"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { loadEngine } from "./helpers/engine.js"

const TRIALS = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "fixtures", "trials.json"), "utf8"))
const loadTrials = () => loadEngine({trials: TRIALS})

// Opens every Tier I but test_late's: the first Embrace evil
async function withTrialsOpen() {
    const game = await loadTrials()
    game.api.rebirthTwo()
    return game
}

const task = (game, name) => game.gameData.taskData[name]
const lastLife = game => game.gameData.lives.at(-1)

// One Trial definition with a change, for checkTrials
const variant = (changes, tierChanges = {}) => [{...TRIALS[0], ...changes, tiers: [{...TRIALS[0].tiers[0], ...tierChanges}]}]

test("a new game has no vow and no tiers kept", async () => {
    const game = await loadEngine()
    assert.equal(game.gameData.vow, null)
    assert.deepEqual(game.gameData.trialTiersKept, {})
})

test("the test Trials pass the checks", async () => {
    const game = await loadTrials()
    game.api.checkTrials(TRIALS)
})

test("Trials that break the rules are refused", async () => {
    const game = await loadTrials()
    const rejects = (trials, message) => assert.throws(() => game.api.checkTrials(trials), message)
    rejects([TRIALS[0], TRIALS[0]], /defined twice/)
    rejects([{...TRIALS[0], tiers: []}], /one to 3 tiers/)
    rejects([{...TRIALS[0], tiers: [TRIALS[0].tiers[0], TRIALS[0].tiers[1], TRIALS[0].tiers[1], TRIALS[0].tiers[1]]}], /one to 3 tiers/)
    rejects([{...TRIALS[0], tiers: [TRIALS[0].tiers[0], TRIALS[0].tiers[0]]}], /no later than/)
    rejects(variant({}, {opensAt: {resets: "rebirthOneCount", count: 1}}), /unknown reset/)
    rejects(variant({}, {opensAt: {resets: "pactCount", count: 0}}), /invalid opening/)
    rejects(variant({}, {goal: []}), /no goal/)
    rejects(variant({}, {boon: {boosts: [{stat: "happiness"}], multiplier: 1}}), /doesn't raise/)
    rejects(variant({}, {boon: {boosts: [], multiplier: 2}}), /boosts nothing/)
    rejects(variant({}, {boon: {boosts: [{stat: "happiness"}], multiplier: 2, beforeAge: 14}}), /ends before the life starts/)
    rejects(variant({}, {boon: {effectOf: ["nonsense"], multiplier: 2}}), /unknown skill nonsense/)
    rejects(variant({}, {goal: [{reached: "nonsense"}]}), /unknown job nonsense/)
    rejects([{...TRIALS[0], tiers: [TRIALS[0].tiers[0], {...TRIALS[0].tiers[1], goal: TRIALS[0].tiers[0].goal}]}], /no harder/)
    rejects([{...TRIALS[0], tiers: [TRIALS[0].tiers[0], {...TRIALS[0].tiers[1], goal: [{age: 100}]}]}], /no harder/)
    rejects([TRIALS[1], {...TRIALS[1], id: "again"}], /repeats the boon/)
    rejects(variant({restriction: {forsworn: ["Nonsense"]}}), /forswears unknown Nonsense/)
    rejects(variant({restriction: {forsworn: ["Common work"]}}), /starting job/)
    rejects(variant({restriction: {forsworn: ["Fundamentals", "Combat"]}}), /no skill to start with/)
    rejects(variant({restriction: {lifespan: 14}}), /lifespan/)
})

test("a goal that names an unknown task stops the game loading", async () => {
    await assert.rejects(loadEngine({trials: variant({}, {goal: [{task: "nonsense", level: 1}]})}), /unknown task nonsense/)
})

test("a Trial opens on its reset, not before", async () => {
    const game = await loadTrials()
    assert.equal(game.api.canTakeVow("test_common"), false)
    assert.equal(game.api.touchTheEyeUnderVow("test_common"), false)
    assert.equal(game.gameData.rebirthOneCount, 0)
    game.api.rebirthTwo()
    assert.equal(game.api.canTakeVow("test_common"), true)
    assert.equal(game.api.canTakeVow("test_late"), false)
    assert.equal(game.api.canTakeVow("nonsense"), false)
})

test("touching the eye under a vow is a Touch the eye, and the next life is lived under it", async () => {
    const game = await withTrialsOpen()
    task(game, "Beggar").level = 30
    assert.equal(game.api.touchTheEyeUnderVow("test_common"), true)
    assert.equal(game.gameData.rebirthOneCount, 1)
    assert.equal(task(game, "Beggar").level, 0)
    assert.equal(task(game, "Beggar").maxLevel, 30)
    assert.deepEqual(game.gameData.vow, {trial: "test_common", tier: 0})
    // The life that ended wasn't under a vow
    assert.equal(lastLife(game).end, "rebirth")
    assert.equal(lastLife(game).vow, undefined)
})

test("forsworn jobs can't be taken up, by hand or by auto-promote", async () => {
    const game = await withTrialsOpen()
    game.api.touchTheEyeUnderVow("test_common")
    assert.equal(game.api.isForsworn("Squire"), true)
    assert.equal(game.api.isForsworn("Student"), true)
    assert.equal(game.api.isForsworn("Farmer"), false)
    game.api.setTask("Squire")
    assert.equal(game.gameData.currentJob.name, "Beggar")
    game.api.setTask("Farmer")
    assert.equal(game.gameData.currentJob.name, "Farmer")
})

test("forsworn skills are never learned, and a forsworn starting skill gives way to the first free one", async () => {
    const game = await withTrialsOpen()
    game.api.setAutoLearn(true)
    game.api.touchTheEyeUnderVow("test_unlettered")
    assert.equal(game.gameData.currentSkill.name, "Strength")
    game.api.setTask("Concentration")
    assert.equal(game.gameData.currentSkill.name, "Strength")
    game.fastTicks(200)
    assert.equal(task(game, "Concentration").level, 0)
    assert.ok(task(game, "Strength").level > 0)
})

test("forsworn property and items can't be bought, by hand or by auto-purchase, and the starting property never is", async () => {
    const game = await withTrialsOpen()
    game.gameData.ownedOffers.add("stewards_ledger")
    game.api.setAutoPurchase(true)
    game.api.touchTheEyeUnderVow("test_ascetic")
    assert.equal(game.api.isForsworn("Homeless"), false)
    game.gameData.coins = 1e9
    game.api.setProperty("Tent")
    game.api.setMisc("Book")
    game.fastTicks(20)
    assert.equal(game.gameData.currentProperty.name, "Homeless")
    assert.deepEqual(game.gameData.currentMisc, [])
})

test("a vow that fixes the lifespan holds it there, whatever boosts it", async () => {
    const game = await withTrialsOpen()
    task(game, "Super immortality").level = 100
    const boosted = game.api.getLifespan()
    game.api.touchTheEyeUnderVow("test_short")
    task(game, "Super immortality").level = 100
    assert.equal(game.api.getLifespan(), 50 * 365)
    assert.ok(boosted > 50 * 365)
    game.gameData.days = 50 * 365
    assert.equal(game.api.isAlive(), false)
})

test("a vow can forswear the max-level bonus", async () => {
    const game = await withTrialsOpen()
    assert.equal(game.api.getMaxLevelMultiplier(100), 11)
    game.api.touchTheEyeUnderVow("test_blind")
    assert.equal(game.api.getMaxLevelMultiplier(100), 1)
})

test("a vow can forswear the souls passive", async () => {
    const game = await withTrialsOpen()
    game.gameData.souls = 10
    assert.equal(game.api.getEvilGain(), 2)
    game.api.touchTheEyeUnderVow("test_penance")
    assert.equal(game.api.getEvilGain(), 1)
})

test("a vow can be fulfilled once its goal is met: the life ends as a Touch the eye and the tier is kept", async () => {
    const game = await withTrialsOpen()
    game.api.touchTheEyeUnderVow("test_common")
    const income = task(game, "Beggar").getIncome()
    task(game, "Beggar").level = 9
    assert.equal(game.api.isVowFulfillable(), false)
    assert.equal(game.api.fulfilVow(), false)
    assert.equal(game.gameData.rebirthOneCount, 1)

    task(game, "Beggar").level = 10
    assert.equal(game.api.isVowFulfillable(), true)
    assert.equal(game.api.fulfilVow(), true)
    assert.equal(game.gameData.rebirthOneCount, 2)
    assert.equal(game.gameData.vow, null)
    assert.equal(task(game, "Beggar").level, 0)
    assert.equal(task(game, "Beggar").maxLevel, 10)
    assert.deepEqual(game.gameData.trialTiersKept, {test_common: 1})
    assert.deepEqual(lastLife(game).vow, {trial: "test_common", tier: 0, kept: true})
    assert.equal(lastLife(game).end, "rebirth")
    // The boon: Common work pay ×2 (max level 10 is xp, not pay)
    assert.equal(task(game, "Beggar").getIncome(), income * 2)
    // Tier II waits for the Pact
    assert.equal(game.api.canTakeVow("test_common"), false)
    assert.equal(game.api.isVowFulfillable(), false)
})

test("a goal is read as it is now, so nothing carries over from an earlier life", async () => {
    const game = await withTrialsOpen()
    game.api.touchTheEyeUnderVow("test_common")
    task(game, "Beggar").level = 10
    game.fastTicks(1)
    game.api.rebirthOne()
    game.api.touchTheEyeUnderVow("test_common")
    assert.equal(game.api.isVowFulfillable(), false)
})

test("a life that ends without fulfilling the vow lets it lapse, and costs nothing else", async () => {
    const game = await withTrialsOpen()
    game.api.touchTheEyeUnderVow("test_common")
    task(game, "Beggar").level = 25
    game.api.rebirthOne()
    assert.equal(game.gameData.vow, null)
    assert.deepEqual(lastLife(game).vow, {trial: "test_common", tier: 0, kept: false})
    assert.equal(task(game, "Beggar").maxLevel, 25)
    assert.deepEqual(game.gameData.trialTiersKept, {})
    assert.equal(game.api.canTakeVow("test_common"), true)
    // No longer under the vow
    game.api.setTask("Squire")
    assert.equal(game.gameData.currentJob.name, "Squire")
})

test("only one vow runs at a time: taking another lets the first lapse", async () => {
    const game = await withTrialsOpen()
    game.api.touchTheEyeUnderVow("test_common")
    game.api.touchTheEyeUnderVow("test_blind")
    assert.deepEqual(lastLife(game).vow, {trial: "test_common", tier: 0, kept: false})
    assert.deepEqual(game.gameData.vow, {trial: "test_blind", tier: 0})
})

test("every higher reset lets a vow lapse too", async () => {
    for (const reset of ["rebirthTwo", "signPact", "unmakeTime", "apotheosis"]) {
        const game = await withTrialsOpen()
        game.api.touchTheEyeUnderVow("test_blind")
        game.api[reset]()
        assert.equal(game.gameData.vow, null, reset)
        assert.equal(lastLife(game).vow.kept, false, reset)
    }
})

test("Tier II opens at the next layer, with its harder goal, and once every tier is kept the Trial is closed", async () => {
    const game = await withTrialsOpen()
    game.api.touchTheEyeUnderVow("test_common")
    task(game, "Beggar").level = 10
    game.api.fulfilVow()
    game.api.signPact()
    assert.equal(game.api.canTakeVow("test_common"), true)
    game.api.touchTheEyeUnderVow("test_common")
    assert.deepEqual(game.gameData.vow, {trial: "test_common", tier: 1})
    task(game, "Beggar").level = 10
    assert.equal(game.api.isVowFulfillable(), false)
    task(game, "Beggar").level = 20
    game.api.fulfilVow()
    assert.deepEqual(game.gameData.trialTiersKept, {test_common: 2})
    assert.equal(game.api.canTakeVow("test_common"), false)
    assert.equal(game.api.getNextTier(game.api.getTrial("test_common")), null)
})

test("kept tiers and their boons survive every reset", async () => {
    const game = await withTrialsOpen()
    game.api.touchTheEyeUnderVow("test_blind")
    game.gameData.days = 20 * 365
    game.api.fulfilVow()
    game.api.touchTheEyeUnderVow("test_unlettered")
    task(game, "Strength").level = 5
    game.api.fulfilVow()
    for (const reset of ["rebirthOne", "rebirthTwo", "signPact", "unmakeTime", "apotheosis"]) {
        game.api[reset]()
        assert.deepEqual(game.gameData.trialTiersKept, {test_blind: 1, test_unlettered: 1}, reset)
        assert.equal(game.api.getMaxLevelMultiplier(100), 1 + 10 * 1.1, reset)
        assert.equal(game.api.hasBoon("test_feature"), true, reset)
    }
    assert.equal(game.api.hasBoon("nonsense"), false)
})

test("a goal can ask to reach a job in this life", async () => {
    const game = await withTrialsOpen()
    game.api.touchTheEyeUnderVow("test_reach")
    assert.equal(game.api.isVowFulfillable(), false)
    task(game, "Strength").level = 5
    game.fastTicks(1)
    assert.equal(game.api.isVowFulfillable(), true)
})

test("a goal is checked as it is now: coins spent no longer count", async () => {
    const game = await withTrialsOpen()
    game.api.touchTheEyeUnderVow("test_gain")
    assert.equal(game.api.isVowFulfillable(), false)
    game.gameData.coins = 1000
    assert.equal(game.api.isVowFulfillable(), true)
    game.gameData.coins = 999
    assert.equal(game.api.isVowFulfillable(), false)
})

test("a boon can boost only the first years of a life", async () => {
    const game = await withTrialsOpen()
    const xp = () => task(game, "Beggar").getXpGain()
    const before = xp()
    game.gameData.trialTiersKept.test_reach = 1
    assert.equal(xp(), before * 3)
    game.gameData.days = 25 * 365
    assert.equal(xp(), before)
})

test("a boon can boost what a skill's levels add to its effect", async () => {
    const game = await withTrialsOpen()
    task(game, "Concentration").level = 50
    assert.equal(task(game, "Concentration").getEffect(), 1.5)
    game.gameData.trialTiersKept.test_gain = 1
    assert.equal(task(game, "Concentration").getEffect(), 2)
    assert.equal(game.api.getBoonEffectMultiplier("concentration"), 2)
    assert.equal(game.api.getBoonEffectMultiplier("productivity"), 1)
})

test("a boon only counts once its tier is kept", async () => {
    const game = await withTrialsOpen()
    assert.equal(game.api.hasBoon("test_feature"), false)
    assert.equal(game.api.getBoonStatMultiplier("maxLevelBonus"), 1)
    game.gameData.trialTiersKept.test_blind = 1
    assert.equal(game.api.getBoonStatMultiplier("maxLevelBonus"), 1.1)
})

test("with Vow keeper studied, the last vow can be taken again until its tiers are all kept", async () => {
    const game = await withTrialsOpen()
    assert.equal(game.api.getVowToRepeat(), undefined, "no vow taken yet")
    game.api.touchTheEyeUnderVow("test_common")
    assert.equal(game.api.getVowToRepeat(), undefined, "not without the study")
    game.gameData.scriptorium.volumes.vow_keeper = 1
    assert.equal(game.api.getVowToRepeat()?.id, "test_common", "the vow being lived")
    game.api.rebirthOne()
    assert.equal(game.api.getVowToRepeat()?.id, "test_common", "the last life's vow, lapsed")
    game.api.touchTheEyeUnderVow("test_common")
    task(game, "Beggar").level = 10
    game.api.fulfilVow()
    // Tier II waits for the Pact
    assert.equal(game.api.getVowToRepeat(), undefined, "no tier open to keep")
})
