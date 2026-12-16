// @vitest-environment jsdom

// Trials of the Eye on the page: the Trials tab's list, the vow and
// Fulfil the vow in the header, forsworn rows, and vows in Past lives.
// Played with the Trials in test/fixtures/trials.json.

import { test } from "vitest"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { fireEvent, screen, within } from "@testing-library/react"
import { renderComponent } from "../helpers/react.js"

const TRIALS = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "..", "fixtures", "trials.json"), "utf8"))
const render = (file, component, props = {}) => renderComponent(file, component, props, {trials: TRIALS})

const trialCard = name => screen.getByText(name).closest("li")
const takeButton = name => screen.getByRole("button", { name: "Touch the eye under the vow of " + name })

test("the Trials tab shows from the first open Tier I, and stays", async () => {
    const game = await render("App.tsx", "App")
    const tab = () => document.getElementById("trialsTabButton")
    assert.ok(tab().classList.contains("hidden"))
    game.task("Immortality").level = 33 ** 3 - 1
    game.gameData.days = 365 * 200
    game.ticks(1)
    assert.ok(tab().classList.contains("hidden"), "not yet at Embrace evil's glimpse")
    game.engine.rebirthTwo()
    game.rerender()
    assert.ok(!tab().classList.contains("hidden"))
    assert.match(trialCard("Test late").textContent, /Opens at the 1st Unmake Time/)
    game.engine.signPact()
    game.rerender()
    assert.ok(!tab().classList.contains("hidden"))
})

test("the game's own eight Trials are listed, two open after the first Embrace evil", async () => {
    const game = await renderComponent("Trials.tsx", "Trials")
    game.engine.rebirthTwo()
    game.rerender()
    assert.equal(document.querySelectorAll("#trialList .trial").length, 8)
    assert.equal(document.querySelectorAll("#trialList .trial-open").length, 2)
    assert.match(trialCard("Beggar's oath").textContent, /Merchant level 50/)
    assert.match(trialCard("Penance").textContent, /Opens at the 3rd Pact/)
})

test("each Trial shows its vow, its next goal and boon, and its tiers", async () => {
    const game = await render("Trials.tsx", "Trials")
    game.engine.rebirthTwo()
    game.rerender()
    const card = trialCard("Test common")
    assert.match(card.textContent, /Common work only/)
    assert.match(card.textContent, /Tier I goal\s*Beggar level 10/)
    assert.match(card.textContent, /Common work pay ×2/)
    assert.ok(within(card).getByRole("img", { name: "0 of 2 tiers kept" }))
    assert.match(trialCard("Test ascetic").textContent, /Live to 15/)
    assert.match(trialCard("Test unlettered").textContent, /Strength level 5/)
    assert.match(trialCard("Test penance").textContent, /Hold 10 evil/)
    // Not open yet: glimpsed, with what opens it
    assert.match(trialCard("Test late").textContent, /Opens at the 1st Unmake Time/)
    assert.equal(within(trialCard("Test late")).queryByRole("button"), null)
    assert.match(screen.getByText(/tiers kept/).textContent, /0 of 10 tiers kept/)
})

test("a vow is taken with a quiet button once the eye is ready, and Touch the eye keeps the gold", async () => {
    const game = await render("App.tsx", "App")
    game.engine.rebirthTwo()
    game.rerender()
    fireEvent.click(document.getElementById("trialsTabButton"))
    assert.equal(takeButton("Test common").disabled, true)
    game.gameData.days = 365 * 65
    game.ticks(1)
    assert.equal(takeButton("Test common").disabled, false)
    assert.equal(takeButton("Test common").className.includes("amulet-cta"), false)
    assert.equal(document.getElementById("rebirthOneButton").className, "amulet-cta")
    fireEvent.click(takeButton("Test common"))
    assert.deepEqual(game.gameData.vow, { trial: "test_common", tier: 0 })
    assert.equal(game.gameData.rebirthOneCount, 1)
    const trials = within(document.getElementById("trialList"))
    assert.match(trials.getByText("Test common").closest("li").textContent, /Living under this vow/)
})

test("touching the eye under a vow warns that the vow lapses", async () => {
    const game = await render("AmuletTab.tsx", "AmuletTab")
    game.engine.rebirthTwo()
    game.rerender()
    assert.equal(document.getElementById("vowLapseNote"), null)
    game.engine.touchTheEyeUnderVow("test_blind")
    game.rerender()
    assert.match(document.getElementById("vowLapseNote").textContent, /lets your vow lapse/)
})

test("the header shows the vow and its progress, and the gold Fulfil the vow button once the goal is met", async () => {
    const game = await render("Header.tsx", "Header")
    assert.equal(document.getElementById("vowBanner"), null)
    game.engine.rebirthTwo()
    game.engine.touchTheEyeUnderVow("test_common")
    game.task("Beggar").level = 3
    game.rerender()
    assert.match(document.getElementById("vowBanner").textContent, /Test common I · Beggar 3 of 10/)
    assert.equal(document.getElementById("fulfilVowButton"), null)
    game.task("Beggar").level = 10
    game.rerender()
    fireEvent.click(screen.getByRole("button", { name: "Fulfil the vow" }))
    assert.deepEqual(game.gameData.trialTiersKept, { test_common: 1 })
    assert.equal(game.gameData.vow, null)
    assert.equal(document.getElementById("vowBanner"), null)
})

test("while the vow can be fulfilled, it is the only gold button", async () => {
    const game = await render("AmuletTab.tsx", "AmuletTab")
    game.engine.rebirthTwo()
    game.engine.touchTheEyeUnderVow("test_ascetic")
    game.gameData.days = 365 * 65
    game.ticks(1)
    assert.equal(game.engine.isVowFulfillable(), true)
    assert.equal(document.getElementById("rebirthOneButton").className, "quiet-button")
    assert.equal(document.querySelectorAll(".amulet-cta").length, 0)
})

test("forsworn jobs and skills are struck out with a note, and can't be chosen", async () => {
    const game = await render("TaskTable.tsx", "TaskTable", { kind: "jobs" })
    game.engine.rebirthTwo()
    game.engine.touchTheEyeUnderVow("test_common")
    game.task("Strength").level = 5
    game.ticks(1)
    const squire = document.getElementById("row Squire")
    assert.ok(squire.classList.contains("forsworn"))
    assert.match(squire.textContent, /Forsworn under your vow/)
    fireEvent.click(within(squire).getByRole("button"))
    assert.equal(game.gameData.currentJob.name, "Beggar")
    assert.equal(document.getElementById("row Beggar").classList.contains("forsworn"), false)
})

test("forsworn items are struck out and can't be bought, but the starting property never is", async () => {
    const game = await render("ShopTable.tsx", "ShopTable")
    game.engine.rebirthTwo()
    game.engine.touchTheEyeUnderVow("test_ascetic")
    game.gameData.coins = 1e6
    game.ticks(1)
    const tent = document.getElementById("row Tent")
    assert.ok(tent.classList.contains("forsworn"))
    assert.match(tent.textContent, /Forsworn under your vow/)
    assert.equal(within(tent).getByRole("button").disabled, true)
    assert.equal(document.getElementById("row Homeless").classList.contains("forsworn"), false)
})

test("Past lives marks the lives lived under a vow, kept or lapsed", async () => {
    const game = await render("PastLives.tsx", "PastLives")
    game.engine.rebirthTwo()
    game.engine.touchTheEyeUnderVow("test_common")
    game.rerender()
    assert.match(document.querySelector(".past-living").textContent, /Living under Test common I/)
    game.task("Beggar").level = 10
    game.engine.fulfilVow()
    game.engine.touchTheEyeUnderVow("test_blind")
    game.engine.rebirthOne()
    game.rerender()
    const ended = [...document.querySelectorAll(".past-ended")].map(cell => cell.textContent)
    assert.deepEqual(ended.slice(-4), ["Age 14 · kept the vow of Test common I", "Age 14 · touched the eye", "Age 14 · touched the eye · Test blind I lapsed", "Living"])
})

test("with Vow keeper studied, Touch the eye takes the last vow again", async () => {
    const game = await render("AmuletTab.tsx", "AmuletTab")
    game.engine.rebirthTwo()
    game.engine.touchTheEyeUnderVow("test_common")
    game.rerender()
    assert.equal(document.getElementById("vowKeeperButton"), null, "not without the study")
    game.gameData.scriptorium.volumes.vow_keeper = 1
    game.engine.rebirthOne()
    game.rerender()
    assert.equal(document.getElementById("vowKeeperButton").disabled, true, "waits for the eye, at 65")
    game.gameData.days = 365 * 65
    game.ticks(1)
    const button = document.getElementById("vowKeeperButton")
    assert.equal(button.textContent, "Touch the eye under the vow of Test common I")
    assert.equal(button.className, "quiet-button")
    fireEvent.click(button)
    assert.deepEqual(game.gameData.vow, { trial: "test_common", tier: 0 })
})
