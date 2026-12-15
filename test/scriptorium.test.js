// The Scriptorium engine: Insight, scribes and studies. The game has no
// studies yet, so most of these load the test-only ones in
// fixtures/studies.json.

import { test } from "vitest"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { loadEngine } from "./helpers/engine.js"

const STUDIES = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "fixtures", "studies.json"), "utf8"))

// A game with the test studies and the Scriptorium open
async function loadScriptorium() {
    const game = await loadEngine({studies: STUDIES})
    game.gameData.requirements["Arcane glimpse"].completed = true
    return game
}

// Sets every skill's level to 0 but one, so the levels add up to level
function setSkillLevels(game, level) {
    for (const task of Object.values(game.gameData.taskData)) {
        if (task instanceof game.api.Skill) task.level = 0
    }
    game.gameData.taskData["Concentration"].level = level
}

const close = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, message + ": " + actual + " is not " + expected)

test("the game has no studies yet, and five branches", async () => {
    const game = await loadEngine()
    assert.deepEqual(game.api.studies, [])
    assert.deepEqual(Object.keys(game.api.studyBranches), ["annals", "ledgers", "martial", "grimoires", "notes"])
})

test("Insight builds only once the Arcane glimpse is reached", async () => {
    const game = await loadEngine({studies: STUDIES})
    setSkillLevels(game, 99)
    assert.equal(game.api.getInsightRate(), 0)
    game.fastTicks(10)
    assert.equal(game.gameData.scriptorium.insight, 0)
    game.gameData.requirements["Arcane glimpse"].completed = true
    assert.equal(game.api.getInsightRate(), 2)
})

test("a day of life adds Insight on a log curve of the sum of skill levels", async () => {
    const game = await loadScriptorium()
    setSkillLevels(game, 9)
    close(game.api.getInsightRate(), 1, "levels adding up to 9")
    setSkillLevels(game, 999)
    close(game.api.getInsightRate(), 3, "levels adding up to 999")
    game.gameData.taskData["Meditation"].level = 1000
    close(game.api.getInsightRate(), Math.log10(2000), "levels in two skills")
})

test("Insight follows the days lived, so game speed speeds it up", async () => {
    const game = await loadScriptorium()
    setSkillLevels(game, 99)
    const days = game.gameData.days
    game.api.update()
    const lived = game.gameData.days - days
    close(game.gameData.scriptorium.insight, 2 * lived, "one step")
    // Echoes double game speed early in a life
    game.gameData.echoes = game.api.ECHO_SPEED_DIVISOR
    game.api.update()
    close(game.gameData.scriptorium.insight, 2 * lived * 3, "a step at double speed")
})

test("no Insight builds while paused or once the life is over", async () => {
    const game = await loadScriptorium()
    setSkillLevels(game, 99)
    game.api.setPause()
    game.fastTicks(10)
    assert.equal(game.gameData.scriptorium.insight, 0, "paused")
    game.api.setPause()
    game.gameData.days = game.api.getLifespan()
    game.fastTicks(10)
    assert.equal(game.gameData.scriptorium.insight, 0, "dead")
})

test("a scribe starts on an open study, and the study's bar fills with Insight", async () => {
    const game = await loadScriptorium()
    assert.equal(game.api.getScribeCount(), 1)
    assert.equal(game.api.startStudy("test_first"), true)
    assert.deepEqual(game.api.getScribes(), ["test_first"])
    game.api.progressStudies(30)
    assert.equal(game.api.getStudyProgress("test_first"), 30)
    assert.equal(game.gameData.scriptorium.insight, 0, "the scribe takes it all")
})

test("Insight with no scribe at work is held, and goes into the next study", async () => {
    const game = await loadScriptorium()
    game.api.progressStudies(40)
    assert.equal(game.gameData.scriptorium.insight, 40)
    game.api.startStudy("test_first")
    game.api.progressStudies(10)
    assert.equal(game.api.getStudyProgress("test_first"), 50)
    assert.equal(game.gameData.scriptorium.insight, 0)
})

test("a finished study keeps its effect, frees its scribe and leaves what it didn't need", async () => {
    const game = await loadScriptorium()
    const lifespan = game.api.getLifespan()
    game.api.startStudy("test_first")
    game.api.progressStudies(130)
    assert.equal(game.api.isStudied("test_first"), true)
    assert.deepEqual(game.api.getScribes(), [null], "the scribe waits for the next study")
    assert.equal(game.gameData.scriptorium.insight, 30)
    assert.equal(game.api.getStudyProgress("test_first"), 100)
    assert.equal(game.api.getLifespan(), lifespan * 2)
    assert.equal(game.api.canStartStudy("test_first"), false, "a study is only finished once")
})

test("Insight is shared evenly between the studies being worked on", async () => {
    const game = await loadScriptorium()
    game.gameData.scriptorium.studied.add("second_scribe")
    assert.equal(game.api.getScribeCount(), 2)
    game.api.startStudy("test_first")
    game.api.startStudy("test_insight")
    assert.equal(game.api.canStartStudy("test_evil"), false, "no free scribe")
    game.api.progressStudies(40)
    assert.equal(game.api.getStudyProgress("test_first"), 20)
    assert.equal(game.api.getStudyProgress("test_insight"), 20)
    // test_insight needs 30 more, and the rest goes to test_first
    game.api.progressStudies(100)
    assert.equal(game.api.isStudied("test_insight"), true)
    assert.equal(game.api.getStudyProgress("test_first"), 90)
    assert.deepEqual(game.api.getScribes(), ["test_first", null])
})

test("a study waits for its requirements: another study, or a reset", async () => {
    const game = await loadScriptorium()
    assert.equal(game.api.canStartStudy("test_second"), false)
    assert.equal(game.api.canStartStudy("test_pact"), false)
    game.gameData.scriptorium.studied.add("test_first")
    assert.equal(game.api.canStartStudy("test_second"), true)
    game.api.signPact()
    game.gameData.requirements["Arcane glimpse"].completed = true
    assert.equal(game.api.canStartStudy("test_pact"), true)
})

test("no study can start before the Scriptorium opens", async () => {
    const game = await loadEngine({studies: STUDIES})
    assert.equal(game.api.isScriptoriumOpen(), false)
    assert.equal(game.api.startStudy("test_first"), false)
})

test("an extra cost is paid when a study is first started, and only then", async () => {
    const game = await loadScriptorium()
    game.gameData.evil = 49
    assert.equal(game.api.canStartStudy("test_evil"), false)
    game.gameData.evil = 60
    assert.equal(game.api.startStudy("test_evil"), true)
    assert.equal(game.gameData.evil, 10)
    game.api.progressStudies(25)
    game.api.stopStudy("test_evil")
    assert.deepEqual(game.api.getScribes(), [null])
    assert.equal(game.api.getStudyProgress("test_evil"), 25, "a stopped study keeps its progress")
    assert.equal(game.api.startStudy("test_evil"), true, "and isn't paid for again")
    assert.equal(game.gameData.evil, 10)
})

test("finished studies boost stats like offers do", async () => {
    const game = await loadScriptorium()
    setSkillLevels(game, 9)
    const strength = game.gameData.taskData["Strength"]
    const xp = strength.getXpGain()
    game.gameData.scriptorium.studied.add("test_first")
    game.gameData.scriptorium.studied.add("test_second")
    game.gameData.scriptorium.studied.add("test_insight")
    assert.equal(strength.getXpGain(), Math.round(xp * 3))
    close(game.api.getInsightRate(), 2, "Insight ×2")
})

test("a second scribe study adds a scribe", async () => {
    const game = await loadScriptorium()
    game.api.startStudy("second_scribe")
    game.api.progressStudies(10)
    assert.equal(game.api.getScribeCount(), 2)
    assert.deepEqual(game.api.getScribes(), [null, null])
})

test("no reset touches the Scriptorium", async () => {
    const game = await loadScriptorium()
    game.gameData.scriptorium.studied.add("second_scribe")
    game.api.startStudy("test_first")
    game.api.startStudy("test_insight")
    game.api.progressStudies(40)
    game.api.stopStudy("test_insight")
    game.gameData.scriptorium.insight = 7
    const snapshot = () => JSON.stringify({...game.gameData.scriptorium, studied: [...game.gameData.scriptorium.studied]})
    const before = snapshot()
    for (const reset of ["rebirthOne", "rebirthTwo", "signPact", "unmakeTime", "apotheosis"]) {
        game.api[reset]()
        assert.equal(snapshot(), before, reset)
        assert.equal(game.api.isScriptoriumOpen(), true, reset + " keeps the Arcane glimpse")
    }
})

test("checkStudies rejects repeated ids, unknown requirements and cycles", async () => {
    const game = await loadEngine()
    const study = (id, requires = []) => ({id, name: id, description: "", branch: "annals", cost: 1, requires, effect: {feature: true}})
    assert.throws(() => game.api.checkStudies([study("a"), study("a")]), /defined twice/)
    assert.throws(() => game.api.checkStudies([{...study("a"), branch: "eras"}]), /unknown branch/)
    assert.throws(() => game.api.checkStudies([{...study("a"), cost: 0}]), /invalid cost/)
    assert.throws(() => game.api.checkStudies([{...study("a"), extraCost: {currency: "coins", amount: 1}}]), /invalid extra cost/)
    assert.throws(() => game.api.checkStudies([study("a", [{study: "b"}])]), /unknown study b/)
    assert.throws(() => game.api.checkStudies([study("a", [{resets: "eraCount", count: 1}])]), /invalid reset/)
    assert.throws(() => game.api.checkStudies([study("a", [{study: "c"}]), study("b", [{study: "a"}]), study("c", [{study: "b"}])]), /requires itself/)
    game.api.checkStudies(STUDIES)
})
