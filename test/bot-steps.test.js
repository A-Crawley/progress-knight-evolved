// The bot's per-step callback (playLife's onStep in tools/bot/strategy.ts):
// called once after every step, and watching changes nothing.

import { test } from "vitest"
import assert from "node:assert/strict"
import { loadEngine } from "./helpers/engine.js"

async function loadBot() {
    const game = await loadEngine()
    // Loaded after the engine, so the bot plays the same game
    const bot = await import("../tools/bot/strategy.ts")
    return {game, bot}
}

test("onStep is called after each step, seeing the step's result", async () => {
    const {game, bot} = await loadBot()
    const days = []
    const report = bot.playLife(300, () => days.push(game.gameData.days))
    assert.equal(report.steps, 300)
    assert.equal(days.length, 300)
    assert.ok(days.every((day, i) => i == 0 || day > days[i - 1]), "one step further each time")
})

test("a watched life plays exactly like an unwatched one", async () => {
    const watched = await loadBot()
    const plain = await loadBot()
    assert.deepEqual(watched.bot.playLife(2000, () => {}), plain.bot.playLife(2000))
})

test("a life's report has every Dark magic and Infernal arts level and the best job pay", async () => {
    const {game, bot} = await loadBot()
    const {skills} = await import("../src/game/data.ts")
    const report = bot.playLife(2000)
    const darkMagic = skills.filter(skill => skill.category == "Dark magic").map(skill => skill.id)
    assert.ok(darkMagic.length > 0)
    assert.deepEqual(Object.keys(report.darkMagic).sort(), [...darkMagic].sort())
    assert.ok(Object.values(report.darkMagic).every(level => level == 0), "no evil yet, so no Dark magic")
    const infernalArts = skills.filter(skill => skill.category == "Infernal arts").map(skill => skill.id)
    assert.deepEqual(Object.keys(report.infernalArts).sort(), [...infernalArts].sort())
    assert.ok(Object.values(report.infernalArts).every(level => level == 0), "no souls yet, so no Infernal arts")
    assert.equal(typeof report.bestJob, "string")
    assert.ok(report.bestPay > 0)
    assert.ok(game.gameData.taskData[report.bestJob], "the best job is a real job")
})

test("the best job pays at least as much as the job being worked", async () => {
    const {game, bot} = await loadBot()
    // The last onStep sees the life as the report does, before the rebirth
    let worked = 0
    const report = bot.playLife(2000, () => { worked = game.gameData.currentJob.getIncome() })
    assert.ok(worked > 0)
    assert.ok(report.bestPay >= worked)
})

test("once auto-purchase is available the bot switches it on and leaves items to it", async () => {
    for (const available of [false, true]) {
        const {game, bot} = await loadBot()
        if (available) game.gameData.ownedOffers.add("stewards_ledger")
        // Between the bot's 90% and auto-purchase's 95% of income for a Tent
        const tent = game.gameData.itemData["Tent"].getExpense()
        game.gameData.currentJob.getIncome = () => tent / 0.92
        bot.step(0)
        assert.equal(game.gameData.automation.autoPurchase, available)
        assert.equal(game.gameData.currentProperty.name, available ? "Tent" : "Homeless", available ? "auto-purchase's 95%" : "the bot's own 90%")
    }
})

test("the bot signs a ready Pact, then waits for lifespan to level off before the next", async () => {
    const {game, bot} = await loadBot()
    const ready = () => {
        game.gameData.evil = 2840
        for (const name of ["Pact evil", "Pact age"]) game.gameData.requirements[name].completed = true
    }
    ready()
    const first = bot.playLife(1)
    assert.equal(first.ended, "pact")
    assert.equal(first.soulsAfter, 16)
    assert.equal(game.gameData.pactCount, 1)

    ready()
    const second = bot.playLife(1)
    assert.notEqual(second.ended, "pact", "a lifespan that hasn't levelled off yet: rebuild first")
})

test("the bot unmakes time once it's ready and lifespan has levelled off", async () => {
    const {game, bot} = await loadBot()
    game.gameData.longestLife = 612
    const ready = () => {
        game.gameData.souls = 400
        for (const name of ["Unmake souls", "Unmake age"]) game.gameData.requirements[name].completed = true
    }
    ready()
    const first = bot.playLife(1)
    assert.notEqual(first.ended, "unmake", "no lifespan to compare yet: rebuild first")
    assert.equal(first.ended, "rebirth")

    ready()
    // Contracts may take some of the souls during the life
    let souls = 0
    const second = bot.playLife(1, () => { souls = game.gameData.souls })
    assert.equal(second.ended, "unmake", "the same lifespan as the life before")
    assert.ok(souls >= 100 && souls <= 400, souls + " souls")
    assert.equal(second.echoesAfter, Math.floor(612 / 100 * 2))
    assert.equal(second.soulsAfter, 0)
    assert.equal(game.gameData.unmakeCount, 1)
})

test("Unmake Time comes before a ready Pact", async () => {
    const {game, bot} = await loadBot()
    bot.playLife(1)
    Object.assign(game.gameData, {souls: 100, evil: 2840, pactCount: 3})
    for (const name of ["Unmake souls", "Unmake age", "Pact evil", "Pact age"]) game.gameData.requirements[name].completed = true
    assert.equal(bot.playLife(1).ended, "unmake")
})

test("once its lives reach Unmake Time's age, the bot keeps 100 souls", async () => {
    const {game, bot} = await loadBot()
    game.gameData.souls = 150
    assert.equal(bot.reserveOf("souls"), 50, "Pact craft needs 50 souls held")
    game.gameData.lives.push({...game.gameData.lives.at(-1), age: 499})
    assert.equal(bot.reserveOf("souls"), 50)
    game.gameData.lives.push({...game.gameData.lives.at(-1), age: 500})
    assert.equal(bot.reserveOf("souls"), 100)
    game.gameData.souls = 20
    assert.equal(bot.reserveOf("souls"), 100, "even below it, so the bot saves up")

    Object.assign(game.gameData, {pactCount: 8, souls: 340})
    game.fastTicks(1)
    bot.buyPrestige()
    assert.ok(game.gameData.souls >= 100, game.gameData.souls + " souls left")
})

test("the bot buys the open Tithes it can afford, cheapest first, and binds its categories", async () => {
    const {game, bot} = await loadBot()
    Object.assign(game.gameData, {rebirthTwoCount: 10, evil: 4100})
    game.fastTicks(1) // most held 4,100: Borrowed years, Ember of greed and Blood price open too
    bot.buyPrestige()
    // Bound memories 100, Borrowed years 500, Ember of greed 1,000; Second binding (1,500) would
    // leave less than the 2,500 Undying needs
    assert.deepEqual([...game.gameData.ownedOffers].sort(), ["borrowed_years", "bound_memories", "ember_of_greed"])
    assert.equal(game.gameData.evil, 2500)
    assert.deepEqual(game.gameData.boundCategories, ["Magic"], "one binding owned")
})

test("the bot keeps the evil and souls its skills are gated on", async () => {
    const {game, bot} = await loadBot()
    Object.assign(game.gameData, {rebirthTwoCount: 10, evil: 1600})
    game.fastTicks(1)
    // Lingering memories needs 1,000 evil held, so Ember of greed must wait
    assert.equal(bot.reserveOf("evil"), 1000)
    bot.buyPrestige()
    assert.deepEqual([...game.gameData.ownedOffers].sort(), ["borrowed_years", "bound_memories"])
    assert.equal(game.gameData.evil, 1000)
    game.gameData.souls = 30
    assert.equal(bot.reserveOf("souls"), 25, "Abyssal insight needs 25 souls")
})

test("once its lives reach the Pact's age, the bot saves evil for the Pact", async () => {
    const {game, bot} = await loadBot()
    Object.assign(game.gameData, {rebirthTwoCount: 10, evil: 2000})
    assert.equal(bot.reserveOf("evil"), 1000)
    game.gameData.lives.push({...game.gameData.lives.at(-1), age: 300})
    assert.equal(bot.reserveOf("evil"), 2500)
})

test("the bot buys the open Contracts it can afford with souls, and then auto-purchases", async () => {
    const {game, bot} = await loadBot()
    Object.assign(game.gameData, {pactCount: 2, souls: 40})
    game.fastTicks(1) // most held 40: Inheritance and Half-remembered dark open too
    bot.buyPrestige()
    // Open: Evil's due 5, Inheritance 10, Steward's ledger 15; it keeps the 25 souls Abyssal insight needs
    assert.deepEqual([...game.gameData.ownedOffers].sort(), ["evils_due", "inheritance"])
    assert.equal(game.gameData.souls, 25)
    game.gameData.souls = 40
    bot.buyPrestige()
    assert.ok(game.api.ownsOffer("stewards_ledger"))
    bot.step(1)
    assert.equal(game.gameData.automation.autoPurchase, true)
})

test("the bot favours Hellfire vigour among the Infernal arts", async () => {
    const {bot} = await loadBot()
    assert.equal(bot.SKILL_WEIGHTS.hellfire_vigour, 2)
})

test("the bot buys Vessels with souls, fills them with its jobs and raises them evenly, keeping its reserve", async () => {
    const {game, bot} = await loadBot()
    Object.assign(game.gameData, {unmakeCount: 2, souls: 400})
    game.fastTicks(1)
    game.gameData.lives.push({...game.gameData.lives.at(-1), age: 500}) // keep Unmake Time's 100 souls
    bot.buyPrestige()
    // The Contracts first (10 + 25 + 50 + 100), then the Vessels cheapest first (10 + 25 + 40);
    // Bound contract (60) would leave less than 100
    for (const id of ["first_vessel", "deeper_vessel", "second_vessel"]) assert.ok(game.api.ownsOffer(id), id)
    assert.equal(game.api.ownsOffer("bound_contract"), false)
    // 40 souls left above the reserve: levels 1 to 5 of each Vessel cost 30, and a 6th 6
    assert.deepEqual(game.api.getVessels(), [{task: "duke_of_the_pit", level: 6}, {task: "chairman", level: 5}])
    assert.equal(game.gameData.souls, 104)
})

test("the bot binds its dearest Contracts once it owns Bound contract", async () => {
    const {game, bot} = await loadBot()
    game.gameData.ownedOffers.add("bound_contract")
    bot.buyPrestige()
    assert.deepEqual(game.api.getBoundContracts(), ["ever_burning"])
})

test("before unmaking time the bot spends its souls on Vessels, Duke of the Pit first", async () => {
    const {game, bot} = await loadBot()
    Object.assign(game.gameData, {unmakeCount: 1, longestLife: 612})
    game.gameData.lives.push({age: 612}) // so it keeps Unmake Time's 100 souls until then
    const ready = () => {
        game.gameData.souls = 400
        game.gameData.mostHeld.souls = 400
        for (const name of ["Unmake souls", "Unmake age"]) game.gameData.requirements[name].completed = true
    }
    ready()
    bot.playLife(1)
    ready()
    assert.equal(bot.playLife(1).ended, "unmake")
    const [duke] = game.api.getVessels()
    assert.equal(duke.task, "duke_of_the_pit")
    // During the life it kept 100 souls for unmaking, which left Duke of
    // the Pit at 10. Before unmaking it spent those too: 11 to 17 cost 98.
    assert.equal(duke.level, 17)
})
