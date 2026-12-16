// The Scriptorium's studies (data.ts): the branches, the scribes, and the
// Scribe's notes features.

import { test } from "vitest"
import assert from "node:assert/strict"
import { loadEngine } from "./helpers/engine.js"

test("each branch has seven to ten studies besides the Trials' own, and checkStudies accepts them all", async () => {
    const game = await loadEngine()
    game.api.checkStudies(game.api.studies)
    for (const branch of Object.keys(game.api.studyBranches)) {
        const count = game.api.getBranchStudies(branch).filter(study => !study.requires.some(requirement => requirement.trial)).length
        assert.ok(count >= 7 && count <= 10, branch + " has " + count)
    }
})

test("each Trial opens one study once its Tier I is kept, and keeping any vow opens Vow keeper", async () => {
    const game = await loadEngine()
    const byTrial = game.api.studies.filter(study => study.requires.some(requirement => requirement.trial))
    assert.deepEqual(byTrial.map(study => study.requires).map(requires => requires.length), byTrial.map(() => 1), "a Trial's study needs nothing else")
    assert.deepEqual(byTrial.map(study => study.requires[0].trial).sort(), game.api.trials.map(trial => trial.id).sort())
    assert.ok(byTrial.every(study => study.requires[0].tiers == 1))
    assert.deepEqual(game.api.getStudy("vow_keeper").requires, [{study: "margin_notes"}, {tiersKept: 1}])
})

test("every feature study is one the game checks for", async () => {
    const game = await loadEngine()
    const features = game.api.studies.filter(study => study.effect.feature).map(study => study.id).sort()
    assert.deepEqual(features, [...game.api.SCRIBE_STUDIES, game.api.REMEMBER_THE_ROUTE, game.api.A_STEADY_HAND, game.api.VOW_KEEPER].sort())
})

test("each branch starts with a study open at the Arcane glimpse, and later ones open with the layers", async () => {
    const game = await loadEngine()
    const firsts = game.api.studies.filter(study => study.requires.length == 0).map(study => study.branch)
    assert.deepEqual(firsts.sort(), Object.keys(game.api.studyBranches).sort())
    const resets = new Set(game.api.studies.flatMap(study => study.requires.filter(requirement => requirement.resets).map(requirement => requirement.resets)))
    assert.deepEqual([...resets].sort(), ["pactCount", "rebirthTwoCount", "unmakeCount"])
})

test("the second scribe comes after the 1st Embrace evil and the third after the 1st Pact", async () => {
    const game = await loadEngine()
    const needs = id => game.api.getStudy(id).requires.find(requirement => requirement.resets)
    assert.deepEqual(needs("second_scribe"), {resets: "rebirthTwoCount", count: 1})
    assert.deepEqual(needs("third_scribe"), {resets: "pactCount", count: 1})
    game.gameData.scriptorium.volumes.second_scribe = 1
    game.gameData.scriptorium.volumes.third_scribe = 1
    assert.equal(game.api.getScribeCount(), 3)
})

test("Book, Study desk and Library multiply Insight", async () => {
    const game = await loadEngine()
    game.gameData.requirements["Arcane glimpse"].completed = true
    game.gameData.taskData["Concentration"].level = 99
    const rate = game.api.getInsightRate()
    game.gameData.currentMisc.push(game.gameData.itemData["Book"], game.gameData.itemData["Study desk"], game.gameData.itemData["Library"])
    assert.ok(Math.abs(game.api.getInsightRate() - rate * 1.5 * 2 * 1.5) < 1e-9)
})

// A life that rose to Knight, then a new one with only Squire open beside
// the Common work
async function loadRoute(studied) {
    const game = await loadEngine()
    game.api.setAutoPromote(true)
    game.gameData.lives.push({life: 1, end: "rebirth", age: 70, job: {id: "knight", level: 12}, skill: {id: "strength", level: 100},
        peakCoins: 0, evil: 0, souls: 0, echoes: 0})
    if (studied) game.gameData.scriptorium.volumes.remember_the_route = 1
    game.gameData.taskData["Strength"].level = 5
    return game
}

test("Remember the route: auto-promote climbs the last life's ladder as soon as it opens", async () => {
    const game = await loadRoute(true)
    game.api.autoPromote()
    assert.equal(game.gameData.currentJob.name, "Squire")
    game.gameData.taskData["Squire"].level = 10
    game.gameData.taskData["Strength"].level = 20
    game.api.autoPromote()
    assert.equal(game.gameData.currentJob.name, "Footman", "then climbs it")
})

test("without Remember the route, auto-promote climbs the ladder it is on", async () => {
    const game = await loadRoute(false)
    game.api.autoPromote()
    assert.equal(game.gameData.currentJob.name, "Beggar")
})

test("A steady hand: auto-learn trains the skill that levels soonest, not the lowest", async () => {
    const game = await loadEngine()
    game.api.setAutoLearn(true)
    for (const name of ["Productivity", "Bargaining", "Meditation"]) game.gameData.requirements[name].completed = true
    const concentration = game.gameData.taskData["Concentration"]
    concentration.level = 0
    concentration.xp = 0
    const productivity = game.gameData.taskData["Productivity"]
    productivity.level = 3
    productivity.xp = productivity.getMaxXp() - 1
    game.api.setSkillWithLowestMaxXp()
    game.api.autoLearn()
    assert.notEqual(game.gameData.currentSkill.name, "Productivity", "the lowest level without it")
    game.gameData.scriptorium.volumes.a_steady_hand = 1
    game.api.setSkillWithLowestMaxXp()
    game.api.autoLearn()
    assert.equal(game.gameData.currentSkill.name, "Productivity")
})

test("every study that boosts a stat has volumes, and the features have one", async () => {
    const game = await loadEngine()
    for (const study of game.api.studies) {
        const volumes = game.api.getMaxVolumes(study)
        assert.ok(study.effect.boost ? volumes >= 5 : volumes == 1, study.id + " has " + volumes)
    }
})
