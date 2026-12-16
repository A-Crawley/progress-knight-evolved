// @vitest-environment jsdom

// The Prestige tab: the Tithes section, buying, glimpses and binding.

import { test } from "vitest"
import assert from "node:assert/strict"
import { fireEvent, screen, within } from "@testing-library/react"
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
    assert.match(squash(document.querySelector("#evilShops .prestige-shop-head")), /^Evil64\.\d evil to spend$/)
    assert.equal(squash(document.querySelector("#tithesShop .prestige-subshop-head")), "TithesKept until you sign the pact. 1 of 10 open.")
    assert.deepEqual(rows(), [
        "Bound memories64 / 100 evilOne chosen category keeps its max levels through Embrace evil",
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

async function loadVessels(...owned) {
    const game = await renderComponent("PrestigeTab.tsx", "PrestigeTab")
    Object.assign(game.gameData, {unmakeCount: 1, pactCount: 1})
    for (const id of owned) game.gameData.ownedOffers.add(id)
    game.ticks(1)
    return game
}

const vesselRows = () => [...document.querySelectorAll(".vessel-row:not(.vessel-head)")].map(squash)

test("the Vessels shop shows once time is unmade, with no board until a Vessel is bought", async () => {
    await loadVessels()
    assert.match(squash(document.querySelector("#vesselsShop .prestige-subshop-head")), /^VesselsKept until apotheosis\./)
    assert.match(squash(document.querySelector("#vesselsShop .prestige-row")), /^First vessel/)
    assert.equal(screen.queryByRole("group", { name: "Vessels" }), null)
})

test("an empty Vessel is filled from the seen jobs and skills, then raised a level with souls", async () => {
    const game = await loadVessels("first_vessel")
    assert.match(vesselRows()[0], /lvl 0Bind a task to start$/)
    const select = screen.getByRole("combobox", { name: "Fill the empty vessel" })
    const options = [...select.querySelectorAll("option")].map(option => option.value)
    assert.ok(options.includes("strength") && options.includes("beggar"), options.join(" "))
    assert.ok(!options.includes("dark_influence") && !options.includes("cultist"), "categories not yet seen stay out of sight")

    fireEvent.change(select, { target: { value: "strength" } })
    assert.deepEqual(game.engine.getVessels(), [{ task: "strength", level: 0 }])
    assert.match(vesselRows()[0], /^Strength.*0 \/ 1 souls.*lvl 0 \/ 10.*1 soul.*Release$/)

    game.gameData.souls = 3.5
    game.rerender()
    fireEvent.click(screen.getByRole("button", { name: /Strength/ }))
    fireEvent.click(screen.getByRole("button", { name: /Strength/ }))
    assert.deepEqual(game.engine.getVessels(), [{ task: "strength", level: 2 }])
    assert.equal(game.gameData.souls, 0.5)
    assert.ok(screen.getByRole("button", { name: /Strength/ }).disabled, "level 3 costs 3 souls")

    fireEvent.click(screen.getByRole("button", { name: "Release" }))
    assert.deepEqual(game.engine.getVessels(), [{ task: null, level: 0 }])
})

test("a full Vessel says so", async () => {
    const game = await loadVessels("first_vessel")
    game.engine.bindVessel(0, "strength")
    game.gameData.vessels[0].level = 10
    game.gameData.souls = 100
    game.rerender()
    assert.match(vesselRows()[0], /^StrengthFull.*lvl 10 \/ 10.*At the cap/)
    assert.ok(screen.getByRole("button", { name: /Strength/ }).disabled)
})

test("with Bound contract owned, an open Contract can be bound and changed", async () => {
    const game = await loadVessels("bound_contract", "evils_due")
    game.gameData.mostHeld.souls = 100 // Bound contract opens with 100 souls held
    game.rerender()
    const picker = screen.getByRole("group", { name: "Bound contracts" })
    assert.deepEqual([...picker.querySelectorAll("button")].map(squash), ["Evil's due", "Inheritance", "Half-remembered dark", "Soul interest"],
        "only Contracts that have opened")
    fireEvent.click(screen.getByRole("button", { name: "Evil's due" }))
    assert.deepEqual(game.gameData.boundContracts, ["evils_due"])
    assert.match(squash(picker.parentElement), /Evil's due is bound · you can change it/)
    game.gameData.ownedOffers.delete("evils_due")
    game.rerender()
    assert.match(squash(document.querySelector("#vesselsShop .prestige-binding")), /Evil's due won't survive Unmake Time until you own it/)
    assert.equal(squash(within(picker).getByRole("button", { name: /Evil's due/ })), "Evil's duenot owned")
})

test("a bound Contract that isn't open this cycle still shows, and can be unbound", async () => {
    const game = await loadVessels("bound_contract")
    game.gameData.mostHeld.souls = 100
    game.gameData.boundContracts = ["ever_burning"]
    game.rerender()
    const picker = screen.getByRole("group", { name: "Bound contracts" })
    assert.deepEqual([...picker.querySelectorAll("button")].map(squash),
        ["Evil's due", "Inheritance", "Half-remembered dark", "Soul interest", "Ever-burningnot owned"])
    const chip = screen.getByRole("button", { name: /Ever-burning/ })
    assert.equal(chip.getAttribute("aria-pressed"), "true")
    assert.match(squash(picker.parentElement), /Ever-burning is bound · Ever-burning won't survive Unmake Time until you own it/)
    fireEvent.click(chip)
    assert.deepEqual(game.gameData.boundContracts, [])
    assert.equal(screen.queryByRole("button", { name: /Ever-burning/ }), null, "unbound, it goes until it opens")
})

const sections = () => [...document.querySelectorAll(".prestige > section")].map(section => section.id)

test("shops are grouped by currency under one purse, and a group with something to buy comes first", async () => {
    const game = await renderComponent("PrestigeTab.tsx", "PrestigeTab")
    Object.assign(game.gameData, {rebirthTwoCount: 30, pactCount: 3, evil: 0, souls: 71})
    game.ticks(1)
    assert.deepEqual(sections(), ["soulsShops", "evilShops"], "souls can buy a Contract, evil nothing")
    assert.equal(document.querySelectorAll("#soulsShops .prestige-to-spend").length, 1)
    game.gameData.souls = 0
    game.gameData.evil = 150
    game.rerender()
    assert.deepEqual(sections(), ["evilShops", "soulsShops"])
    game.gameData.evil = 0
    game.rerender()
    assert.deepEqual(sections(), ["evilShops", "soulsShops"], "with nothing to buy, layer order")
})

test("offers are cheapest first, with those past the next one folded, and owned ones folded but for the pickers", async () => {
    const game = await loadTithes({rebirthTwoCount: 30, evil: 600})
    game.gameData.mostHeld.evil = 20000
    for (const id of ["bound_memories", "borrowed_years", "black_candles"]) game.gameData.ownedOffers.add(id)
    game.rerender()
    const shop = document.getElementById("tithesShop")
    const visible = [...shop.querySelectorAll(".prestige-offers > .prestige-row")].map(squash)
    assert.equal(visible.length, 2)
    assert.match(visible[1], /^Bound memories.*Owned$/)
    assert.match(visible[0], /^Ember of greed600 \/ 1,000 evil/, "the next offer stays in sight as a target")
    assert.ok(screen.getByRole("group", { name: "Bound categories" }), "Bound memories keeps its picker in sight")
    const folds = [...shop.querySelectorAll(".prestige-fold > summary")].map(squash)
    assert.deepEqual(folds, ["6 more from 1,500 to 20,000 evil", "2 owned"])
    const owned = shop.querySelectorAll(".prestige-fold")[1]
    assert.deepEqual([...owned.querySelectorAll(".prestige-row")].map(row => row.textContent.replace(/Lifespan.*|Dark magic.*/, "")),
        ["Borrowed years", "Black candles"])
})

test("an affordable offer reads Ready, and the rest show only have / cost", async () => {
    await loadTithes({rebirthTwoCount: 10, evil: 250})
    assert.deepEqual([...document.querySelectorAll("#tithesShop .prestige-status")].map(squash), ["Ready", "", ""],
        "Bound memories, then Borrowed years and the folded Second binding")
})
