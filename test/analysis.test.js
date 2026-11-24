// The playthrough analysis (src/dev/analysis/) on a synthetic recording,
// test/fixtures/recording.jsonl (see helpers/recording-fixture.js for what
// happens in it). The bot is a fake one passed in, whose choices don't
// depend on game balance, so balance changes don't break these tests; one
// test uses the real bot and checks only the shape of what it gives.

import { test } from "vitest"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { update } from "../src/game/engine.ts"
import { gameData } from "../src/game/state.ts"
import { rebirthOne } from "../src/game/engine.ts"
import { analyse } from "../src/dev/analysis/analyse.ts"
import { readRecording } from "../src/dev/analysis/read.ts"
import { realBot } from "../src/dev/analysis/realBot.ts"
import { makeRecording, FIXTURE_COMMITS } from "./helpers/recording-fixture.js"

const FIXTURE = path.join(import.meta.dirname, "fixtures", "recording.jsonl")
if (process.env.UPDATE_RECORDING) fs.writeFileSync(FIXTURE, makeRecording())
const recording = fs.readFileSync(FIXTURE, "utf8")

// Always picks the starting job, skill and property and no misc items.
// Each life it plays 600 steps and reaches Beggar 10 at step 100.
const fakeBot = {
    choose: () => ({job: "Beggar", skill: "Concentration", property: "Homeless", misc: []}),
    playLife(onStep, maxSteps) {
        for (let i = 0; i < Math.min(600, maxSteps); i++) {
            if (i == 100) gameData.taskData["Beggar"].level = 10
            update()
            onStep()
        }
        rebirthOne()
    },
}

function near(actual, expected, within, what) {
    assert.ok(Math.abs(actual - expected) <= within, what + ": " + actual + " is not within " + within + " of " + expected)
}

const report = analyse(recording, {bot: fakeBot, currentCommit: FIXTURE_COMMITS.first})

test("the recording is read in order, skipping bad lines and repeats", () => {
    const lines = recording.trimEnd().split("\n")
    const damaged = [lines[0], "not json", JSON.stringify({kind: "nonsense"}), ...lines.slice(1), lines[3]].join("\n")
    const {events, problems} = readRecording(damaged)
    assert.equal(events.length, lines.length, "the repeated line is kept once")
    assert.deepEqual(problems, ["line 2: not JSON", 'line 3: unknown kind "nonsense"'])
    assert.equal(events[0].kind, "session")
    assert.equal(report.recording.sessions, 2)
})

test("each life: how its time went, decisions, automation, unlocks and notes", () => {
    assert.equal(report.lives.length, 2)
    const [first, second] = report.lives
    assert.equal(first.partialStart, false)
    assert.equal(first.ended, "rebirthOne")
    assert.equal(first.gameLife, 1)
    assert.deepEqual(first.commits, [FIXTURE_COMMITS.first])
    near(first.minutes.hidden, 6, 0.1, "hidden")
    near(first.minutes.paused, 1, 0.1, "paused")
    near(first.minutes.dead, 1.6, 0.2, "dead time")
    assert.ok(first.minutes.active > 7, "active " + first.minutes.active)
    assert.equal(first.decisions, 11)
    near(first.decisionsPerActiveMinute, first.decisions / first.minutes.active, 1e-9, "decisions per minute")
    assert.ok(first.autoChanges.autoPromote >= 1, "auto-promote moved to Farmer")
    assert.deepEqual(first.unlocks.find(unlock => unlock.name == "Farmer")?.firstEver, true)
    assert.ok(first.lifeOver)
    assert.deepEqual(first.notes.map(note => note.tag), ["fun", "confused"])

    assert.equal(second.partialEnd, true)
    assert.equal(second.ended, null)
    assert.equal(second.gameLife, 2)
    assert.deepEqual(second.commits, [FIXTURE_COMMITS.second])
    near(second.minutes.unrecorded, 1, 0.1, "recording paused")
    assert.equal(second.unlocks.find(unlock => unlock.name == "Farmer")?.firstEver, false)
    assert.ok(second.unlocks.every(unlock => unlock.steps >= 0))
    assert.deepEqual(second.notes.map(note => [note.tag, note.text]), [["stuck", ""]])
})

test("gaps are classed as away, idle or browsing, and automation keeps one from counting as a drop-off", () => {
    const away = report.gaps.find(gap => gap.kind == "away" && gap.life == 1)
    assert.ok(away, "the hidden 6 minutes")
    near(away.minutes, 6.25, 0.5, "away gap")
    assert.equal(away.automation.autoPromote, true)
    assert.equal(away.dropOff, false)

    const idle = report.gaps.find(gap => gap.kind == "idle")
    assert.ok(idle, "the idle stretch")
    assert.deepEqual(idle.automation, {autoPromote: false, autoLearn: false})
    assert.equal(idle.dropOff, true)

    const browsing = report.gaps.find(gap => gap.kind == "browsing")
    assert.ok(browsing, "browsing tabs and tooltips")
    assert.ok(browsing.uiEvents >= 6)
    assert.equal(browsing.dropOff, true)
    assert.ok(browsing.notes.some(note => note.tag == "confused"), "the note made during it")
    assert.ok(report.gaps.every(gap => gap.minutes >= 2))
})

test("agreement with the bot at decisions and over time", () => {
    const {decisions, overTime} = report.agreement
    // Productivity, Concentration, Tent, Concentration, Book, Farmer, Beggar:
    // the fake bot agrees with Concentration and Beggar only
    assert.equal(decisions.total, 7)
    assert.equal(decisions.agreed, 3)
    assert.deepEqual(decisions.byKind.property, {total: 1, agreed: 0})
    assert.deepEqual(decisions.byKind.misc, {total: 1, agreed: 0})
    assert.deepEqual(decisions.disagreements.map(d => [d.kind, d.you, d.bot]), [
        ["skill", "Productivity", "Concentration"],
        ["property", "Tent", "Homeless"],
        ["misc", "on: Book", "off"],
        ["job", "Farmer", "Beggar"],
    ])
    assert.ok(overTime.heartbeats > 5)
    assert.equal(overTime.byField.job.total, overTime.heartbeats)
    assert.ok(overTime.allFour.agreed <= overTime.byField.job.agreed)
})

test("progress: when each unlock came, for you and the bot, in active steps and days", () => {
    const farmer = report.progress.filter(row => row.name == "Farmer")
    assert.deepEqual(farmer.map(row => row.life), [1, 2])
    for (const row of farmer) {
        assert.ok(row.you && row.bot, "both reached Farmer in life " + row.life)
        assert.ok(row.you.steps > 0 && row.bot.steps > 0)
        assert.ok(row.you.days > 365 * 14 && row.bot.days > 365 * 14)
    }
    assert.ok(farmer[1].bot.steps > 90 && farmer[1].bot.steps < 110, "the fake bot gets there at step ~100: " + farmer[1].bot.steps)
})

test("results are grouped by commit, with a warning for other code and uncommitted changes", () => {
    assert.deepEqual(report.commits.map(group => [group.commit, group.dirty, group.sessions]),
        [[FIXTURE_COMMITS.first, false, 1], [FIXTURE_COMMITS.second, true, 1]])
    assert.equal(report.commits[0].decisions + report.commits[1].decisions, report.totals.decisions)
    assert.equal(report.commits[0].agreement.total + report.commits[1].agreement.total, 7)
    assert.equal(report.warnings.length, 2)
    assert.match(report.warnings[0], /bbbbbbb/)
    assert.doesNotMatch(report.warnings[0], /aaaaaaa:/)
    assert.match(report.warnings[1], /uncommitted/)
})

test("without a bot there's no progress or agreement, and the rest is the same", () => {
    const plain = analyse(recording)
    assert.equal(plain.progress, null)
    assert.equal(plain.agreement, null)
    assert.deepEqual(plain.lives, report.lives)
    assert.deepEqual(plain.gaps, report.gaps)
})

test("an empty or unreadable recording gives an empty report, not an error", () => {
    const empty = analyse("", {bot: fakeBot})
    assert.deepEqual(empty.lives, [])
    assert.deepEqual(empty.progress, [])
    const junk = analyse("{}\n[1]\n")
    assert.equal(junk.recording.problems.length, 2)
    assert.match(junk.warnings[0], /couldn't be read/)
})

test("with the real bot, the report has the same shape", () => {
    const real = analyse(recording, {bot: realBot, maxBotStepsPerLife: 3000})
    assert.equal(real.agreement.decisions.total, 7)
    for (const kind of ["job", "skill", "property", "misc"]) {
        const count = real.agreement.decisions.byKind[kind]
        assert.ok(count.agreed >= 0 && count.agreed <= count.total)
    }
    assert.ok(real.progress.length > 0)
    for (const row of real.progress) {
        assert.ok([1, 2].includes(row.life))
        for (const side of [row.you, row.bot]) {
            if (side) assert.ok(Number.isFinite(side.steps) && Number.isFinite(side.days))
        }
    }
})
