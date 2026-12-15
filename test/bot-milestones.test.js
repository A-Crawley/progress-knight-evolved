// The milestone summary at the end of a bot run (tools/bot/milestones.ts):
// the first life, and the real time, to reach each amount of evil and age.

import { test } from "vitest"
import assert from "node:assert/strict"
import { cycles, milestones, studyMilestones, vowMilestones } from "../tools/bot/milestones.ts"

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
    assert.deepEqual(milestones([], [1], [70], [], [], [], []).map(milestone => milestone.life), [null, null])
})

test("the default milestones cover the planned Dark magic gates and age 300", () => {
    const list = milestones([])
    for (const amount of [50, 150, 250, 1_000, 2_500, 5_000]) assert.ok(find(list, "evil", amount), "evil " + amount)
    assert.ok(find(list, "age", 300))
})

test("souls and Pacts count from the lives that signed the Pact", () => {
    const pactLives = [
        {life: 1, age: 300, seconds: 100, evilAfter: 0, soulsAfter: 16, ended: "pact"},
        {life: 2, age: 90, seconds: 200, evilAfter: 0, soulsAfter: 11, ended: "rebirth"},
        {life: 3, age: 310, seconds: 300, evilAfter: 0, soulsAfter: 30, ended: "pact"},
    ]
    const list = milestones(pactLives, [], [], [10, 25], [1, 2, 3])
    assert.deepEqual(find(list, "souls", 10), {kind: "souls", amount: 10, life: 1, seconds: 100})
    assert.deepEqual(find(list, "souls", 25), {kind: "souls", amount: 25, life: 3, seconds: 600})
    assert.deepEqual(find(list, "pact", 2), {kind: "pact", amount: 2, life: 3, seconds: 600})
    assert.equal(find(list, "pact", 3).life, null)
})

test("Unmake Time counts from the lives that unmade it", () => {
    const unmadeLives = [
        {life: 1, age: 612, seconds: 100, evilAfter: 0, soulsAfter: 0, ended: "unmake"},
        {life: 2, age: 300, seconds: 200, evilAfter: 0, soulsAfter: 16, ended: "pact"},
        {life: 3, age: 640, seconds: 300, evilAfter: 0, soulsAfter: 0, ended: "unmake"},
    ]
    const list = milestones(unmadeLives, [], [], [], [1, 2], [1, 2, 3])
    assert.deepEqual(find(list, "unmake", 2), {kind: "unmake", amount: 2, life: 3, seconds: 600})
    assert.equal(find(list, "pact", 1).life, 2)
    assert.equal(find(list, "unmake", 3).life, null)
    assert.ok(find(milestones([]), "unmake", 1), "a default milestone")
})

test("the default milestones cover the first Pact, Unmake Time's souls and age 500", () => {
    const list = milestones([])
    assert.ok(find(list, "pact", 1))
    assert.ok(find(list, "souls", 25))
    for (const age of [400, 450, 500]) assert.ok(find(list, "age", age), "age " + age)
})

test("echoes count from what was held once each life ended", () => {
    const echoLives = [
        {life: 1, age: 520, seconds: 100, evilAfter: 0, soulsAfter: 0, echoesAfter: 12, ended: "unmake"},
        {life: 2, age: 300, seconds: 200, evilAfter: 0, soulsAfter: 16, echoesAfter: 12, ended: "pact"},
        {life: 3, age: 640, seconds: 300, evilAfter: 0, soulsAfter: 0, echoesAfter: 30, ended: "unmake"},
    ]
    const list = milestones(echoLives, [], [], [], [], [], [10, 25, 100])
    assert.deepEqual(find(list, "echoes", 10), {kind: "echoes", amount: 10, life: 1, seconds: 100})
    assert.deepEqual(find(list, "echoes", 25), {kind: "echoes", amount: 25, life: 3, seconds: 600})
    assert.equal(find(list, "echoes", 100).life, null)
    assert.ok(find(milestones([]), "echoes", 100), "Apotheosis's placeholder gate is a default milestone")
})

test("a run is cut into cycles at each Unmake Time", () => {
    const run = [
        {life: 1, age: 320, seconds: 100, evilAfter: 0, soulsAfter: 16, ended: "pact"},
        {life: 2, age: 540, seconds: 200, evilAfter: 0, soulsAfter: 0, echoesAfter: 12, ended: "unmake"},
        {life: 3, age: 410, seconds: 300, evilAfter: 0, soulsAfter: 0, echoesAfter: 12, ended: "rebirth"},
    ]
    assert.deepEqual(cycles(run), [
        {cycle: 1, lives: 2, seconds: 300, oldest: 540, pacts: 1, echoesAfter: 12, unmade: true},
        {cycle: 2, lives: 1, seconds: 300, oldest: 410, pacts: 0, echoesAfter: 12, unmade: false},
    ])
    assert.deepEqual(cycles([]), [])
})

test("the Scriptorium's milestones name the first life to finish each number of volumes and gain each scribe", () => {
    const studied = [
        {life: 1, seconds: 100, studied: 0, scribes: 1},
        {life: 2, seconds: 200, studied: 12, scribes: 1},
        {life: 3, seconds: 300, studied: 30, scribes: 2},
        {life: 4, seconds: 400, studied: 55, scribes: 2},
    ]
    const list = studyMilestones(studied, [10, 50, 100], [2, 3])
    assert.deepEqual(find(list, "volumes", 10), {kind: "volumes", amount: 10, life: 2, seconds: 300})
    assert.deepEqual(find(list, "volumes", 50), {kind: "volumes", amount: 50, life: 4, seconds: 1000})
    assert.deepEqual(find(list, "volumes", 100), {kind: "volumes", amount: 100, life: null, seconds: null})
    assert.deepEqual(find(list, "scribes", 2), {kind: "scribes", amount: 2, life: 3, seconds: 600})
    assert.deepEqual(find(list, "scribes", 3), {kind: "scribes", amount: 3, life: null, seconds: null})
})

test("each Trial tier kept names its first life, the time to its end and the lives lived under it", () => {
    const vowLives = [
        {life: 1, seconds: 100},
        {life: 2, seconds: 50, vow: "ascetic I lapsed"},
        {life: 3, seconds: 60, vow: "ascetic I kept"},
        {life: 4, seconds: 40, vow: "iron_will I kept"},
        {life: 5, seconds: 70, vow: "ascetic II lapsed"},
    ]
    assert.deepEqual(vowMilestones(vowLives), [
        {tier: "ascetic I", life: 3, seconds: 210, attempts: 2},
        {tier: "iron_will I", life: 4, seconds: 250, attempts: 1},
    ])
})
