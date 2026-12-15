// Achievements: cosmetic marks earned once, from a condition on the game
// state, and kept through every reset.

import { test } from "vitest"
import assert from "node:assert/strict"
import { loadEngine } from "./helpers/engine.js"

const earned = game => [...game.gameData.achievements]
const has = (game, id) => game.gameData.achievements.has(id)
const own = (game, ...ids) => ids.forEach(id => game.gameData.ownedOffers.add(id))
const unlock = (game, name) => {game.gameData.requirements[name].completed = true}
// Super immortality 100 doubles the lifespan to 140, so 100 can be reached
const liveLong = game => {game.gameData.taskData["Super immortality"].level = 100}
const shownIds = game => game.api.achievements.filter(game.api.isAchievementShown).map(achievement => achievement.id)

test("every achievement has a unique id, a name, a hint and a flavour line", async () => {
    const game = await loadEngine()
    const ids = game.api.achievements.map(achievement => achievement.id)
    assert.equal(new Set(ids).size, ids.length)
    assert.equal(ids.length, 18)
    for (const achievement of game.api.achievements) {
        assert.ok(achievement.name && achievement.hint && achievement.flavour, achievement.id)
    }
})

test("a new game has none", async () => {
    const game = await loadEngine()
    game.fastTicks(100)
    assert.deepEqual(earned(game), [])
})

test("each reset earns its achievement the first time", async () => {
    const game = await loadEngine()
    const resets = [
        ["rebirthOne", "the_eye_opens"],
        ["rebirthTwo", "embraced"],
        ["signPact", "signed"],
        ["unmakeTime", "unmade"],
    ]
    for (const [reset, id] of resets) {
        assert.equal(has(game, id), false, id + " is not earned early")
        game.api[reset]()
        game.fastTicks(1)
        assert.equal(has(game, id), true, id)
    }
})

test("living to 100 earns Centenarian, and not a day sooner", async () => {
    const game = await loadEngine()
    liveLong(game)
    game.gameData.days = 100 * 365 - 1
    game.fastTicks(1)
    assert.equal(has(game, "centenarian"), false)
    game.gameData.days = 100 * 365
    game.fastTicks(1)
    assert.equal(has(game, "centenarian"), true)
})

test("rising to a job earns its achievement once the job unlocks", async () => {
    const game = await loadEngine()
    const jobs = [["Legendary knight", "living_legend"], ["Chairman", "the_chair"], ["Duke of the Pit", "from_the_bottom"], ["Keeper of Hours", "every_clock_asks"]]
    for (const [job, id] of jobs) {
        assert.equal(has(game, id), false, id + " is not earned early")
        unlock(game, job)
        game.fastTicks(1)
        assert.equal(has(game, id), true, id)
    }
})

test("living in a property earns its achievement", async () => {
    const game = await loadEngine()
    game.gameData.coins = 1e15
    const properties = [["Grand palace", "palatial"], ["Brimstone keep", "hearth_and_brimstone"], ["Hourglass spire", "top_of_the_hour"]]
    for (const [property, id] of properties) {
        unlock(game, property)
        assert.equal(has(game, id), false, id + " is not earned by unlocking it")
        game.api.setProperty(property)
        game.fastTicks(1)
        assert.equal(has(game, id), true, id)
    }
})

test("owning every offer of a shop at once earns its achievement", async () => {
    const game = await loadEngine()
    const shops = [["tithes", "tithed_in_full"], ["contracts", "the_fine_print"], ["vessels", "room_for_everything"]]
    for (const [shop, id] of shops) {
        const offers = game.api.getShopOffers(shop).map(offer => offer.id)
        own(game, ...offers.slice(1))
        game.fastTicks(1)
        assert.equal(has(game, id), false, id + " needs every offer")
        own(game, offers[0])
        game.fastTicks(1)
        assert.equal(has(game, id), true, id)
    }
})

test("binding a category earns Some things stay, once a binding is owned", async () => {
    const game = await loadEngine()
    game.api.setBoundCategories(["Combat"])
    game.fastTicks(1)
    assert.equal(has(game, "some_things_stay"), false, "no binding owned, so nothing is bound")
    own(game, "bound_memories")
    game.api.setBoundCategories(["Combat"])
    game.fastTicks(1)
    assert.equal(has(game, "some_things_stay"), true)
})

test("binding an owned Contract earns A kept promise", async () => {
    const game = await loadEngine()
    own(game, "bound_contract")
    game.api.setBoundContracts(["inheritance"])
    game.fastTicks(1)
    assert.equal(has(game, "a_kept_promise"), false, "the bound Contract isn't owned")
    own(game, "inheritance")
    game.fastTicks(1)
    assert.equal(has(game, "a_kept_promise"), true)
})

test("a Vessel at the cap earns Brimming, whatever the cap is", async () => {
    const game = await loadEngine()
    own(game, "first_vessel", "deeper_vessel")
    game.api.bindVessel(0, "strength")
    game.gameData.vessels[0].level = 10
    game.fastTicks(1)
    assert.equal(has(game, "brimming"), false, "level 10 is below the cap of 25")
    game.gameData.vessels[0].level = 25
    game.fastTicks(1)
    assert.equal(has(game, "brimming"), true)
})

test("achievements are kept through every reset", async () => {
    const game = await loadEngine()
    liveLong(game)
    game.gameData.days = 100 * 365
    game.fastTicks(1)
    game.api.rebirthOne()
    game.api.rebirthTwo()
    game.api.signPact()
    game.api.unmakeTime()
    game.api.apotheosis()
    game.fastTicks(1)
    for (const id of ["centenarian", "the_eye_opens", "embraced", "signed", "unmade"]) assert.equal(has(game, id), true, id)
})

test("a layer's achievements show once it is glimpsed, and earned ones always", async () => {
    const game = await loadEngine()
    assert.deepEqual(shownIds(game), ["the_eye_opens", "centenarian", "living_legend", "the_chair", "palatial"])
    unlock(game, "Dark glimpse")
    assert.equal(shownIds(game).length, 8)
    unlock(game, "Infernal glimpse")
    assert.equal(shownIds(game).length, 12)
    unlock(game, "Hourwardens glimpse")
    assert.equal(shownIds(game).length, 18)

    const fresh = await loadEngine()
    fresh.gameData.achievements.add("unmade")
    assert.ok(shownIds(fresh).includes("unmade"))
})

test("offline catch-up earns them like play does", async () => {
    const game = await loadEngine()
    liveLong(game)
    game.gameData.days = 100 * 365 - 1
    game.api.advanceGameTime(game.api.MAX_CATCH_UP_MS)
    assert.equal(has(game, "centenarian"), true)
})
