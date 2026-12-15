// @vitest-environment jsdom

// The Scriptorium tab: its glimpse, the branches, starting and stopping
// studies, and the scribes in the sidebar. These use the test-only studies
// in fixtures/studies.json, so they don't change when the game's own are
// rebalanced.

import { test } from "vitest"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { fireEvent, screen } from "@testing-library/react"
import { renderComponent } from "../helpers/react.js"

const STUDIES = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "..", "fixtures", "studies.json"), "utf8"))

const squash = element => element.textContent.replace(/\s+/g, " ").trim()
const rows = branch => [...document.querySelectorAll("#" + branch + "Branch .prestige-row")].map(squash)

// The tab with the Scriptorium open and the skills adding up to 99, so 2
// Insight a day
async function loadScriptorium(component = "ScriptoriumTab", file = "ScriptoriumTab.tsx") {
    const game = await renderComponent(file, component, {}, {studies: STUDIES})
    game.gameData.requirements["Arcane glimpse"].completed = true
    game.task("Concentration").level = 99
    game.rerender()
    return game
}

test("before the Arcane glimpse the tab says what opens it", async () => {
    const game = await renderComponent("ScriptoriumTab.tsx", "ScriptoriumTab", {}, {studies: STUDIES})
    game.task("Concentration").level = 60
    game.task("Meditation").level = 120
    game.rerender()
    assert.match(squash(document.getElementById("scriptoriumGlimpse")),
        /Scriptorium.*Concentration60 \/ 100Meditation100 \/ 100Opens when both reach level 100/)
    assert.equal(document.getElementById("annalsBranch"), null)
})

test("open, the tab shows Insight a day and each branch's open and glimpsed studies", async () => {
    await loadScriptorium()
    assert.equal(squash(document.getElementById("insightRate")), "+2 Insight a day")
    assert.match(squash(document.querySelector(".scriptorium-head")), /Your scribe is free/)
    assert.deepEqual(rows("annals"), ["First pages I100 InsightLifespan ×2 a volumeReady"])
    assert.deepEqual(rows("martial"), ["Second pagesOpens after First pages"], "glimpsed one step ahead")
    assert.deepEqual(rows("grimoires"), ["Black margins100 Insight · 50 evilA feature50 evil more"], "the After the Pact study is out of sight")
    assert.equal(squash(document.querySelector("#grimoiresBranch .prestige-more")), "1 more to find")
    assert.equal(document.getElementById("ledgersBranch"), null, "a branch with nothing to show")
})

test("a study waiting on a reset is glimpsed once its layer is", async () => {
    const game = await loadScriptorium()
    game.gameData.requirements["Infernal glimpse"].completed = true
    game.rerender()
    assert.deepEqual(rows("grimoires").slice(1), ["After the PactOpens after your 1st Pact"])
})

test("clicking a study's bar sets the scribe to work, and clicking it again stops it", async () => {
    const game = await loadScriptorium()
    fireEvent.click(screen.getByRole("button", { name: /First pages/ }))
    assert.deepEqual(game.gameData.scriptorium.scribes, ["test_first"])
    game.gameData.scriptorium.progress.test_first = 40
    game.rerender()
    assert.match(rows("annals")[0], /^First pages I40 \/ 100 InsightLifespan ×2 a volume.* left$/)
    assert.ok(document.querySelector("#annalsBranch .study-fill.current"), "worked on, in the current-task gold")
    assert.equal(screen.getByRole("button", { name: /Sharper quills/ }).disabled, true, "no free scribe")
    assert.match(rows("notes")[0], /No free scribe$/)
    fireEvent.click(screen.getByRole("button", { name: /First pages/ }))
    assert.deepEqual(game.gameData.scriptorium.scribes, [null])
    assert.equal(game.gameData.scriptorium.progress.test_first, 40, "the progress is kept")
})

test("the time left is real time at the current rate", async () => {
    const game = await loadScriptorium()
    fireEvent.click(screen.getByRole("button", { name: /First pages/ }))
    // 2 Insight a day needs 50 days, at 4 days a second with no speed-ups
    assert.match(rows("annals")[0], /13s left$/)
    game.gameData.paused = true
    game.rerender()
    assert.match(rows("annals")[0], /Paused$/)
})

test("a finished volume opens the next, dearer one, and says what the volumes give now", async () => {
    const game = await loadScriptorium()
    game.gameData.scriptorium.volumes.test_first = 1
    game.rerender()
    // The second volume costs 100 × VOLUME_COST_GROWTH (1.3)
    assert.deepEqual(rows("annals"), ["First pages II130 InsightLifespan ×2 a volume · ×2 nowReady"])
    assert.deepEqual(rows("martial"), ["Second pages200 InsightStrength xp ×3Ready"], "one volume opens what needs the study")
})

test("a finished study shows a tick and its effect", async () => {
    const game = await loadScriptorium()
    game.gameData.scriptorium.volumes.test_first = 3
    game.gameData.scriptorium.volumes.test_insight = 1
    game.rerender()
    assert.deepEqual(rows("annals"), ["First pagesLifespan ×2 a volume · ×4 nowAll 3 volumes"])
    assert.deepEqual(rows("notes")[0], "Sharper quillsInsight ×2Studied")
    assert.equal(screen.getAllByRole("img", { name: "Studied" }).length, 2)
})

test("the sidebar shows each scribe's study and the time it has left", async () => {
    const game = await loadScriptorium("Sidebar", "Sidebar.tsx")
    const card = () => squash(document.getElementById("scribesDisplay"))
    assert.equal(card(), "ScriptoriumA free scribeChoose a study in the Scriptorium")
    game.gameData.scriptorium.scribes = ["test_first"]
    game.gameData.scriptorium.progress.test_first = 0
    game.rerender()
    assert.match(card(), /^ScriptoriumFirst pagesStudy · \d+s left$/)
})

test("the tab is glimpsed at Concentration and Meditation 50, with a gold dot while a scribe waits", async () => {
    const game = await renderComponent("App.tsx", "App", {}, {studies: STUDIES})
    const button = () => document.getElementById("scriptoriumTabButton")
    const dot = () => button().querySelector(".tab-dot")
    assert.ok(button().classList.contains("hidden"))
    game.gameData.requirements["Scriptorium glimpse"].completed = true
    game.rerender()
    assert.ok(!button().classList.contains("hidden"))
    assert.equal(dot(), null, "nothing to choose before it opens")

    game.gameData.requirements["Arcane glimpse"].completed = true
    game.rerender()
    assert.ok(dot(), "a free scribe and a study to start")
    fireEvent.click(button())
    fireEvent.click(screen.getByRole("button", { name: /First pages/ }))
    assert.equal(dot(), null, "the scribe is at work")
    game.gameData.scriptorium.progress.test_first = 99.9
    game.task("Concentration").level = 99
    game.ticks(1)
    assert.equal(game.gameData.scriptorium.volumes.test_first, 1)
    assert.ok(dot(), "the study finished, so the scribe waits again")
})

test("a Trial's study is glimpsed once the Trial can be taken, and opens when a tier is kept", async () => {
    // The game's own studies and Trials
    const game = await renderComponent("ScriptoriumTab.tsx", "ScriptoriumTab")
    game.gameData.requirements["Arcane glimpse"].completed = true
    game.rerender()
    const pauper = () => rows("ledgers").find(row => row.startsWith("The pauper's ledger"))
    assert.equal(pauper(), undefined)
    game.engine.rebirthTwo()
    game.gameData.requirements["Arcane glimpse"].completed = true
    game.rerender()
    assert.equal(pauper(), "The pauper's ledgerOpens after keeping the vow of Beggar's oath")
    game.gameData.trialTiersKept.beggars_oath = 1
    game.rerender()
    assert.match(pauper(), /^The pauper's ledger I.*Common work xp ×1.25 a volume/)
})
