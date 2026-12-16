// @vitest-environment jsdom

// The Path strip: the reset being worked toward and its gates, and a gold
// button to the Amulet once one is ready. Gone under a vow.

import { test } from "vitest"
import assert from "node:assert/strict"
import { fireEvent } from "@testing-library/react"
import { renderComponent } from "../helpers/react.js"

const strip = () => document.getElementById("pathStrip")
const squash = element => element.textContent.replace(/\s+/g, " ").trim()
const chips = () => [...strip().querySelectorAll(".path-gate")].map(squash)

// A game at this age, with a life long enough to reach it
async function renderAt(age, setUp = () => {}) {
    let opened = 0
    const game = await renderComponent("PathStrip.tsx", "PathStrip", { ids: true, onOpenAmulet: () => opened++ })
    setUp(game.gameData)
    game.task("Immortality").level = 5000
    game.task("Super immortality").level = 5000
    game.gameData.days = 365 * age
    game.ticks(1)
    return { game, opened: () => opened }
}

test("nothing shows before the Amulet tab opens", async () => {
    await renderAt(20)
    assert.equal(strip(), null)
})

test("once the Amulet tab opens, it names Touch the eye and its age", async () => {
    await renderAt(30)
    assert.equal(squash(strip()), "Next Touch the eye Age 30 / 65")
    assert.ok(!strip().classList.contains("path-strip-ready"))
})

test("a ready reset with nothing glimpsed above it turns the strip gold, and it opens the Amulet", async () => {
    const { opened } = await renderAt(66)
    assert.ok(strip().classList.contains("path-strip-ready"))
    assert.equal(squash(strip()), "Touch the eye is ready")
    fireEvent.click(strip())
    assert.equal(opened(), 1)
})

test("on the road to the first Embrace evil, Touch the eye is ready and Embrace evil is next", async () => {
    const { opened } = await renderAt(120, gameData => { gameData.taskData["Concentration"].level = 100; gameData.taskData["Meditation"].level = 100 })
    assert.equal(squash(strip().querySelector(".path-text")), "Next Embrace evil Age 120 / 200")
    assert.equal(squash(strip().querySelector(".path-ready")), "Touch the eye is ready")
    fireEvent.click(strip().querySelector(".path-ready"))
    assert.equal(opened(), 1)
})

test("Embrace evil shows its reward once ready", async () => {
    await renderAt(210, gameData => { gameData.rebirthTwoCount = 1; gameData.evil = 100 })
    assert.match(squash(strip().querySelector(".path-ready")), /^Embrace evil is ready · \+[\d.]+ evil$/)
})

test("after an Embrace evil, the Pact's gates show their progress", async () => {
    await renderAt(150, gameData => { gameData.rebirthTwoCount = 3; gameData.evil = 1010 })
    assert.equal(squash(strip().querySelector(".path-text")), "Next Sign the Pact Evil 1,010 / 2,500 Age 150 / 300")
    // Touch the eye is ready, but ending the life gets the Pact no nearer
    assert.equal(strip().querySelector(".path-ready"), null)
    assert.ok(!strip().classList.contains("path-strip-ready"))
})

test("a reached gate is ticked while the other is still to go", async () => {
    await renderAt(320, gameData => { gameData.rebirthTwoCount = 3; gameData.evil = 1010 })
    assert.deepEqual(chips(), ["Evil 1,010 / 2,500", "Age 320 / 300 ✓"])
    assert.ok(strip().querySelectorAll(".path-gate")[1].classList.contains("met"))
})

test("the Pact ready before Unmake Time is glimpsed: gold, with the souls it gains", async () => {
    await renderAt(300, gameData => { gameData.rebirthTwoCount = 3; gameData.evil = 3000 })
    assert.ok(strip().classList.contains("path-strip-ready"))
    assert.equal(squash(strip()), "Sign the Pact is ready · +17 souls")
})

test("after a Pact, Unmake Time is next, beside a ready Pact", async () => {
    await renderAt(320, gameData => { gameData.rebirthTwoCount = 3; gameData.pactCount = 1; gameData.evil = 3000; gameData.souls = 40 })
    assert.equal(squash(strip().querySelector(".path-text")), "Next Unmake Time Souls 40 / 100 Age 320 / 500")
    assert.equal(squash(strip().querySelector(".path-ready")), "Sign the Pact is ready · +17 souls")
})

test("Unmake Time ready: gold, with the echoes it gains", async () => {
    await renderAt(510, gameData => { gameData.pactCount = 2; gameData.souls = 120 })
    assert.ok(strip().classList.contains("path-strip-ready"))
    assert.match(squash(strip()), /^Unmake Time is ready · \+\d+ echoes$/)
})

test("under a vow the vow banner takes its place", async () => {
    await renderAt(120, gameData => { gameData.rebirthTwoCount = 1; gameData.vow = { trial: "ascetic", tier: 0 } })
    assert.equal(strip(), null)
})

test("both headers carry the strip; only the tablet header's has ids", async () => {
    for (const [file, id] of [["Header.tsx", true], ["PhoneHeader.tsx", false]]) {
        const game = await renderComponent(file, file.replace(".tsx", ""), { onOpenAmulet: () => {} })
        game.gameData.days = 365 * 30
        game.ticks(1)
        assert.equal(squash(document.querySelector(".path-strip")), "Next Touch the eye Age 30 / 65")
        assert.equal(document.querySelector(".path-strip").id, id ? "pathStrip" : "")
        document.body.innerHTML = ""
    }
})

test("each reset is ready exactly when the engine says it can be taken", async () => {
    const game = await renderComponent("PathStrip.tsx", "PathStrip", { ids: true, onOpenAmulet: () => {} })
    const { pathSteps, isStepReady } = await import("../../src/ui/path.ts")
    const pact = pathSteps.find(step => step.name == "Sign the Pact")
    const unmake = pathSteps.find(step => step.name == "Unmake Time")
    game.task("Super immortality").level = 5000
    for (const [days, evil, souls] of [[365 * 100, 0, 0], [365 * 310, 3000, 0], [365 * 510, 3000, 150], [365 * 510, 100, 150]]) {
        game.engine.initGameData()
        game.task("Super immortality").level = 5000
        Object.assign(game.gameData, { days, evil, souls })
        game.engine.update()
        assert.equal(isStepReady(pact), game.engine.isPactReady())
        assert.equal(isStepReady(unmake), game.engine.isUnmakeReady())
    }
})
