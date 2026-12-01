// What counts as an unlock in a recording (src/dev/eraUnlocks.ts): an era's
// job or item only once its era is open, in the game and in old recordings.

import { test, beforeEach } from "vitest"
import assert from "node:assert/strict"
import { initGameData, update } from "../src/game/engine.ts"
import { gameData } from "../src/game/state.ts"
import { GROWING_UP_DAYS, seasonStart } from "../src/game/calendar.ts"
import { calendar } from "../src/game/data.ts"
import { reachedUnlocks, isOpenAtAge, retimeEraUnlocks } from "../src/dev/eraUnlocks.ts"

// The age in days at which a life reaches the start of a year
function ageAt(year) {
    return GROWING_UP_DAYS + seasonStart(year, 0)
}

let seq = 0
function at(days, body) {
    return {session: "s", seq: seq++, t: seq * 1000, steps: seq * 10, days, ...body}
}
const unlock = (days, name, firstEver = true) => at(days, {kind: "unlock", name, firstEver})
const heartbeat = days => at(days, {kind: "heartbeat", snapshot: {}})
const rebirth = days => at(days, {kind: "action", action: {type: "rebirthOne"}, changes: []})

beforeEach(() => {
    seq = 0
    initGameData()
    update()
})

test("the game's calendar is the one these tests assume", () => {
    assert.equal(calendar.epochYear, 1200)
})

test("an era item counts only once its era is open; others as soon as they're met", () => {
    gameData.coins = 1e9
    update()
    const reached = reachedUnlocks()
    assert.ok(reached.includes("Dumbbells"))
    assert.ok(reached.includes("Book"))
    assert.ok(gameData.requirements["Printed tome"].completed)
    assert.ok(!reached.includes("Printed tome"), "Printed tome waits for 1300")

    gameData.days = ageAt(1300)
    assert.ok(reachedUnlocks().includes("Printed tome"))
    assert.ok(!reachedUnlocks().includes("Book"), "Book closes in 1300")
})

test("whether an unlock is open follows from the age", () => {
    assert.equal(isOpenAtAge("Printed tome", ageAt(1299)), false)
    assert.equal(isOpenAtAge("Printed tome", ageAt(1300)), true)
    assert.equal(isOpenAtAge("Book", ageAt(1300)), false)
    assert.equal(isOpenAtAge("Farmer", ageAt(1200)), true)
})

test("an old recording's era unlock moves to the first event once its era opened", () => {
    const events = [
        unlock(ageAt(1214), "Printed tome"),
        unlock(ageAt(1214), "Farmer"),
        heartbeat(ageAt(1299)),
        heartbeat(ageAt(1300) + 3),
        heartbeat(ageAt(1301)),
    ]
    const out = retimeEraUnlocks(events)
    assert.deepEqual(out.map(event => event.kind == "unlock" ? event.name : event.kind),
        ["Farmer", "heartbeat", "heartbeat", "Printed tome", "heartbeat"])
    const moved = out[3]
    assert.equal(moved.days, ageAt(1300) + 3)
    assert.equal(moved.steps, events[3].steps)
    assert.equal(moved.firstEver, true)
})

test("an era unlock whose era never opens in the life is dropped, and the next one is the first ever", () => {
    const out = retimeEraUnlocks([
        unlock(ageAt(1214), "Printed tome"),
        heartbeat(ageAt(1260)),
        rebirth(ageAt(1260)),
        unlock(ageAt(1215), "Printed tome", false),
        heartbeat(ageAt(1300)),
    ])
    const unlocks = out.filter(event => event.kind == "unlock")
    assert.equal(unlocks.length, 1)
    assert.equal(unlocks[0].days, ageAt(1300))
    assert.equal(unlocks[0].firstEver, true)
})

test("a recording that already waited for the era comes out the same", () => {
    const events = [
        unlock(ageAt(1214), "Farmer"),
        heartbeat(ageAt(1299)),
        unlock(ageAt(1300), "Printed tome"),
        heartbeat(ageAt(1301)),
    ]
    assert.deepEqual(retimeEraUnlocks(events), events)
})
