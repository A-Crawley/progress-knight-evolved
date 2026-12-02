// @vitest-environment jsdom

// The Prestige tab: the Tithes section, buying, glimpses and binding.

import { test } from "vitest"
import assert from "node:assert/strict"
import { fireEvent, screen } from "@testing-library/react"
import { renderComponent } from "../helpers/react.js"

const squash = element => element.textContent.replace(/\s+/g, " ").trim()
const rows = () => [...document.querySelectorAll("#tithesShop .prestige-row")].map(squash)

async function loadTithes(changes = {}) {
    const game = await renderComponent("PrestigeTab.tsx", "PrestigeTab")
    Object.assign(game.gameData, {rebirthTwoCount: 5, ...changes})
    game.ticks(1)
    return game
}

test("no shop shows until its first offer opens", async () => {
    await renderComponent("PrestigeTab.tsx", "PrestigeTab")
    assert.equal(document.getElementById("tithesShop"), null)
})

test("the first Tithe shows with its price, then the next two glimpsed with what opens them", async () => {
    await loadTithes({evil: 64})
    assert.match(squash(document.querySelector("#tithesShop .prestige-shop-head")), /Tithes.*Paid in evil\. Kept until you sign the pact\..*64\.\d evil to spend.*1 of 10 open/)
    assert.deepEqual(rows(), [
        "Bound memories64 / 100 evilOne chosen category keeps its max levels through Embrace evil36 more",
        "Borrowed yearsOpens once you've held 250 evil",
        "Second bindingOpens after your 10th Embrace evil",
    ])
    assert.equal(squash(document.querySelector(".prestige-more")), "7 more to find")
    assert.ok(screen.getByRole("button", { name: /Bound memories/ }).disabled, "not affordable yet")
})

test("an affordable Tithe reads Ready, and buying it pays and ticks it", async () => {
    const game = await loadTithes({evil: 142.6})
    const bar = screen.getByRole("button", { name: /Bound memories/ })
    assert.equal(bar.disabled, false)
    assert.match(rows()[0], /100 evil.*Ready$/)
    fireEvent.click(bar)
    assert.ok(game.engine.getBindingCount() == 1)
    assert.ok(Math.abs(game.gameData.evil - 42.6) < 1e-9)
    assert.match(rows()[0], /^Bound memories.*Owned$/)
    assert.ok(screen.getByRole("img", { name: "Owned" }))
})

test("with Bound memories owned, a seen category can be bound and changed", async () => {
    const game = await loadTithes()
    game.gameData.ownedOffers.add("bound_memories")
    game.rerender()
    const picker = screen.getByRole("group", { name: "Bound categories" })
    const names = [...picker.querySelectorAll("button")].map(squash)
    assert.ok(names.includes("Combat") && names.includes("Common work"), names.join(" / "))
    assert.ok(!names.includes("Dark magic") && !names.includes("Military"), "categories not yet seen stay out of sight")

    fireEvent.click(screen.getByRole("button", { name: "Combat" }))
    assert.deepEqual(game.gameData.boundCategories, ["Combat"])
    assert.equal(screen.getByRole("button", { name: "Combat" }).getAttribute("aria-pressed"), "true")
    assert.match(squash(document.querySelector(".prestige-binding")), /Combat is bound/)

    fireEvent.click(screen.getByRole("button", { name: "Common work" }))
    assert.deepEqual(game.gameData.boundCategories, ["Common work"], "with one binding, a new choice replaces the old")
    fireEvent.click(screen.getByRole("button", { name: "Common work" }))
    assert.deepEqual(game.gameData.boundCategories, [])
})
