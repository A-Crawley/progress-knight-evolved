// @vitest-environment jsdom

// The Amulet tab's achievements, and the notice when one is earned.

import { afterEach, test, vi } from "vitest"
import assert from "node:assert/strict"
import { act, screen, within } from "@testing-library/react"
import { renderComponent } from "../helpers/react.js"

afterEach(() => vi.useRealTimers())

const list = () => within(document.getElementById("achievements"))
const names = () => list().getAllByRole("listitem").map(item => item.querySelector(".achievement-name").firstChild.textContent)
const count = () => document.querySelector(".achievements-count").textContent

test("a new game shows only the first life's achievements, with hints", async () => {
    await renderComponent("Achievements.tsx", "Achievements")
    assert.deepEqual(names(), ["The eye opens", "Centenarian", "Living legend", "The chair", "Palatial"])
    assert.equal(count(), "0 of 5")
    assert.ok(list().getByText("Touch the eye"))
})

test("an earned achievement shows its flavour line and counts", async () => {
    const game = await renderComponent("Achievements.tsx", "Achievements")
    game.engine.rebirthOne()
    game.ticks(1)
    assert.equal(count(), "1 of 5")
    assert.ok(list().getByText("It was watching all along."))
    assert.equal(list().queryByText("Touch the eye"), null)
    const item = list().getByText("It was watching all along.").closest("li")
    assert.ok(item.classList.contains("achievement-earned"))
    assert.match(item.textContent, /earned/)
})

test("glimpsing a layer shows its achievements", async () => {
    const game = await renderComponent("Achievements.tsx", "Achievements")
    game.gameData.requirements["Dark glimpse"].completed = true
    game.ticks(1)
    assert.equal(count(), "0 of 8")
    assert.ok(list().getByText("Embrace evil"))
})

test("earning one shows a notice naming it, which goes after a while", async () => {
    vi.useFakeTimers()
    const game = await renderComponent("AchievementToast.tsx", "AchievementToast")
    const status = screen.getByRole("status")
    assert.equal(status.textContent, "")
    game.engine.rebirthOne()
    game.ticks(1)
    assert.equal(status.textContent, "AchievementThe eye opens")
    act(() => vi.advanceTimersByTime(6000))
    assert.equal(status.textContent, "")
})

test("two at once share one notice", async () => {
    const game = await renderComponent("AchievementToast.tsx", "AchievementToast")
    game.engine.rebirthOne()
    game.engine.rebirthTwo()
    game.ticks(1)
    assert.equal(screen.getByRole("status").textContent, "AchievementsThe eye opens · Embraced")
})
