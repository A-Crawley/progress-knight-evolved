// The milestone summary at the end of a bot run (tools/bot/milestones.ts):
// the first life, and the real time, to reach each amount of evil and age.

import { test } from "vitest"
import assert from "node:assert/strict"
import { milestones } from "../tools/bot/milestones.ts"

const lives = [
    {life: 1, age: 65, seconds: 100, evilAfter: 0},
    {life: 2, age: 120, seconds: 200, evilAfter: 0},
    {life: 3, age: 205, seconds: 300, evilAfter: 30},
    {life: 4, age: 180, seconds: 400, evilAfter: 30},
    {life: 5, age: 230, seconds: 500, evilAfter: 600},
]

function find(list, kind, amount) {
    return list.find(milestone => milestone.kind == kind && milestone.amount == amount)
}

test("each milestone names the first life to reach it, with the time to its end", () => {
    const list = milestones(lives, [25, 500], [100, 200])
    assert.deepEqual(find(list, "age", 100), {kind: "age", amount: 100, life: 2, seconds: 300})
    assert.deepEqual(find(list, "age", 200), {kind: "age", amount: 200, life: 3, seconds: 600})
    assert.deepEqual(find(list, "evil", 25), {kind: "evil", amount: 25, life: 3, seconds: 600})
    assert.deepEqual(find(list, "evil", 500), {kind: "evil", amount: 500, life: 5, seconds: 1500})
})

test("a life can pass several milestones at once, and a shorter life after it changes nothing", () => {
    const list = milestones(lives, [50, 75, 500], [150, 200])
    assert.deepEqual([50, 75, 500].map(amount => find(list, "evil", amount).life), [5, 5, 5])
    assert.deepEqual([150, 200].map(amount => find(list, "age", amount).life), [3, 3])
})

test("a milestone no life reached says so", () => {
    const list = milestones(lives, [10_000], [300])
    assert.deepEqual(find(list, "evil", 10_000), {kind: "evil", amount: 10_000, life: null, seconds: null})
    assert.deepEqual(find(list, "age", 300), {kind: "age", amount: 300, life: null, seconds: null})
    assert.deepEqual(milestones([], [1], [70]).map(milestone => milestone.life), [null, null])
})

test("the default milestones cover the planned Dark magic gates and age 300", () => {
    const list = milestones([])
    for (const amount of [50, 150, 250, 1_000, 2_500, 5_000]) assert.ok(find(list, "evil", amount), "evil " + amount)
    assert.ok(find(list, "age", 300))
})
