// Shop auto-purchase: properties and misc items bought within 95% of income.
// It is available while the Contract Steward's ledger is owned, so these
// make it available by owning that.

import { test } from "vitest"
import assert from "node:assert/strict"
import { loadEngine } from "./helpers/engine.js"

const PROPERTIES = ["Homeless", "Tent", "Wooden hut", "Cottage", "House", "Large house", "Small palace", "Grand palace"]
const MISC = ["Book", "Dumbbells", "Personal squire", "Steel longsword", "Butler", "Sapphire charm", "Study desk", "Library"]

// A game with auto-purchase available and switched on, every item unlocked
// and an income that tests set with setIncome()
async function loadAutoPurchase() {
    const game = await loadEngine()
    game.gameData.ownedOffers.add("stewards_ledger")
    game.api.setAutoPurchase(true)
    for (const name of [...PROPERTIES, ...MISC]) game.gameData.requirements[name].completed = true
    game.gameData.paused = true // so steps change nothing but what auto-purchase does
    let income = 0
    game.gameData.currentJob.getIncome = () => income
    game.setIncome = value => { income = value }
    game.expense = name => game.gameData.itemData[name].getExpense()
    game.inUse = () => ({property: game.gameData.currentProperty.name, misc: game.gameData.currentMisc.map(item => item.name)})
    return game
}

test("auto-purchase does nothing while it is off or not available", async () => {
    for (const setup of [game => game.api.setAutoPurchase(false), game => game.gameData.ownedOffers.delete("stewards_ledger")]) {
        const game = await loadAutoPurchase()
        setup(game)
        game.setIncome(1e9)
        game.fastTicks(1)
        assert.deepEqual(game.inUse(), {property: "Homeless", misc: []})
    }
})

test("it is available once its offer is owned", async () => {
    const game = await loadEngine()
    assert.equal(game.api.isAutoPurchaseAvailable(), false)
    game.gameData.ownedOffers.add("stewards_ledger")
    assert.equal(game.api.isAutoPurchaseAvailable(), true)
})

test("it buys the best property that fits, then misc items cheapest first, within 95% of income", async () => {
    const game = await loadAutoPurchase()
    const income = (game.expense("Cottage") + game.expense("Book") + game.expense("Dumbbells")) / 0.95 + 1
    game.setIncome(income)
    game.fastTicks(1)
    assert.equal(game.inUse().property, "Cottage", "House doesn't fit")
    assert.deepEqual(game.inUse().misc, ["Book", "Dumbbells"])
    assert.ok(game.api.getExpense() <= income * 0.95)
})

test("upkeep may reach 95% of income but never more", async () => {
    const game = await loadAutoPurchase()
    const tent = game.expense("Tent")
    game.setIncome(tent / 0.95)
    game.fastTicks(1)
    assert.equal(game.inUse().property, "Tent", "exactly 95%")

    const other = await loadAutoPurchase()
    other.setIncome(tent / 0.95 - 0.01)
    other.fastTicks(1)
    assert.equal(other.inUse().property, "Homeless", "just over 95%")
})

test("locked items aren't bought", async () => {
    const game = await loadAutoPurchase()
    for (const name of ["Cottage", "House", "Book"]) game.gameData.requirements[name].completed = false
    game.setIncome(game.expense("House") * 2)
    game.fastTicks(1)
    assert.equal(game.inUse().property, "Wooden hut")
    assert.equal(game.inUse().misc.includes("Book"), false)
})

test("when income drops it switches off the newest misc item first, then moves to a cheaper property", async () => {
    const game = await loadAutoPurchase()
    const cottage = game.expense("Cottage"), book = game.expense("Book"), dumbbells = game.expense("Dumbbells")
    game.setIncome((cottage + book + dumbbells) / 0.95)
    game.fastTicks(1)
    assert.deepEqual(game.inUse(), {property: "Cottage", misc: ["Book", "Dumbbells"]})

    game.setIncome((cottage + book) / 0.95)
    game.fastTicks(1)
    assert.deepEqual(game.inUse(), {property: "Cottage", misc: ["Book"]}, "Dumbbells, the newest, goes")

    game.setIncome(cottage / 0.95)
    game.fastTicks(1)
    assert.deepEqual(game.inUse(), {property: "Cottage", misc: []})

    game.setIncome(cottage / 0.95 - 1)
    game.fastTicks(1)
    assert.equal(game.inUse().property, "Wooden hut", "then the property moves down")
    assert.ok(game.inUse().misc.includes("Book"), "and misc items fill what the cheaper property leaves")
    assert.ok(game.api.getExpense() <= (cottage / 0.95 - 1) * 0.95)
})

test("the newest item is the one switched on last, even by the player", async () => {
    const game = await loadAutoPurchase()
    // Properties are chosen first; keep them out of the way
    for (const name of PROPERTIES.slice(1)) game.gameData.requirements[name].completed = false
    game.api.setMisc("Butler")
    game.api.setMisc("Book")
    game.setIncome((game.expense("Butler") + game.expense("Book") - 1) / 0.95)
    game.fastTicks(1)
    assert.deepEqual(game.inUse().misc, ["Butler"])
})

test("with auto-purchase on, playing never goes bankrupt", async () => {
    const game = await loadEngine()
    game.gameData.ownedOffers.add("stewards_ledger")
    game.api.setAutoPurchase(true)
    game.api.setAutoPromote(true)
    game.gameData.coins = 0
    for (let i = 0; i < 20000; i++) {
        game.api.update()
        assert.ok(game.api.getExpense() <= game.api.getIncome() * 0.95, "step " + i)
        assert.ok(game.gameData.coins >= 0)
    }
    assert.notEqual(game.gameData.currentProperty.name, "Homeless", "it did buy something")
})
