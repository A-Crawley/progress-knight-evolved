// What the playthrough analysis writes: the terminal summary, the digest
// for Claude (kept under MAX_DIGEST_CHARS however long the recording) and
// `npm run analyse` itself (tools/playthrough/analyse.js).

import { test } from "vitest"
import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { analyse } from "../src/dev/analysis/analyse.ts"
import { formatSummary } from "../src/dev/analysis/summary.ts"
import { condenseTimeline, formatDigest, MAX_DIGEST_CHARS } from "../src/dev/analysis/digest.ts"

const ROOT = path.join(import.meta.dirname, "..")
const FIXTURE = path.join(import.meta.dirname, "fixtures", "recording.jsonl")
const fakeBot = {
    choose: () => ({job: "Beggar", skill: "Concentration", property: "Homeless", misc: []}),
    playLife() {},
}
const report = analyse(fs.readFileSync(FIXTURE, "utf8"), {bot: fakeBot, currentCommit: "c".repeat(40)})

test("the summary has every section, with the warnings first", () => {
    const summary = formatSummary(report)
    const lines = summary.split("\n")
    assert.match(lines[0], /^Playthrough recording: 2 session\(s\), 2 lives/)
    assert.match(lines[1], /! Recorded on other code/)
    for (const heading of ["Lives (real minutes)", "Gaps (2+ minutes", "Progress against the bot", "Agreement with the bot", "By commit", "Notes"]) {
        assert.ok(lines.some(line => line.startsWith(heading)), "has " + heading)
    }
    assert.match(summary, /at decisions: 3\/7 \(43%\)/)
    assert.match(summary, /\[confused\] what does the Tent do\?/)
})

test("without a bot, the summary leaves out progress and agreement", () => {
    const summary = formatSummary(analyse(fs.readFileSync(FIXTURE, "utf8")))
    assert.doesNotMatch(summary, /Progress against the bot|Agreement with the bot/)
})

test("the digest explains the data, then has the tables, questions, notes and timeline", () => {
    const digest = formatDigest(report)
    assert.ok(digest.length <= MAX_DIGEST_CHARS)
    const headings = digest.split("\n").filter(line => line.startsWith("#"))
    assert.deepEqual(headings, ["# Progress Knight playthrough digest", "## The recording", "## Warnings", "## Lives", "## By commit",
        "## Agreement with the bot", "## Progress against the bot", "## Gaps", "## Open questions", "## Notes", "## Timeline"])
    assert.match(digest, /\*\*Active steps\*\*/)
    assert.match(digest, /noted "confused: what does the Tent do\?"/)
    assert.match(digest, /- [\d.]+m · L1 · 14y · you chose Productivity/)
})

test("a very long recording's digest still fits, keeping the notes and unlocks", () => {
    const long = structuredClone(report)
    const kinds = ["action", "auto", "attention", "action", "unlock", "action"]
    long.timeline = Array.from({length: 30_000}, (_, i) => ({minute: i / 10, life: 1, age: 20, kind: kinds[i % kinds.length], text: kinds[i % kinds.length] + " number " + i}))
    long.timeline[25_000] = {minute: 2500, life: 1, age: 20, kind: "note", text: "NOTE [bored] the late note"}
    long.gaps = Array.from({length: 500}, () => structuredClone(report.gaps[0]))
    long.notes = Array.from({length: 500}, () => structuredClone(report.notes[0]))
    const digest = formatDigest(long)
    assert.ok(digest.length <= MAX_DIGEST_CHARS, digest.length + " characters")
    assert.match(digest, /shorter gaps in report\.json/)
    assert.match(digest, /more in report\.json/)
    assert.match(digest, /less important line\(s\) left out/)

    const timeline = condenseTimeline(long.timeline, 40_000)
    assert.ok(timeline.length <= 40_000)
    assert.doesNotMatch(timeline, /attention number|auto number/, "attention and automation go first")
    assert.match(timeline, /unlock number 4\b/)
})

test("npm run analyse prints the summary and writes report.json and the digest", { timeout: 60_000 }, () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "pk-analyse-"))
    try {
        const stdout = execFileSync(process.execPath, ["tools/playthrough/analyse.js", FIXTURE, "--out", out, "--claude", "--max-bot-steps", "3000"],
            {cwd: ROOT, encoding: "utf8"})
        assert.match(stdout, /^Playthrough recording: 2 session\(s\)/)
        assert.match(stdout, /Wrote report\.json and digest\.md/)
        const written = JSON.parse(fs.readFileSync(path.join(out, "report.json"), "utf8"))
        assert.equal(written.lives.length, 2)
        assert.equal(written.agreement.decisions.total, 7)
        assert.ok(Array.isArray(written.progress))
        assert.ok(fs.readFileSync(path.join(out, "digest.md"), "utf8").length <= MAX_DIGEST_CHARS)

        execFileSync(process.execPath, ["tools/playthrough/analyse.js", FIXTURE, "--out", out, "--no-bot"], {cwd: ROOT, encoding: "utf8"})
        assert.equal(JSON.parse(fs.readFileSync(path.join(out, "report.json"), "utf8")).agreement, null)
    } finally {
        fs.rmSync(out, {recursive: true, force: true})
    }
})

test("npm run analyse without a recording says how to use it", () => {
    const result = spawnSync(process.execPath, ["tools/playthrough/analyse.js"], {cwd: ROOT, encoding: "utf8"})
    assert.equal(result.status, 1)
    assert.match(result.stderr, /Usage: npm run analyse -- recording\.jsonl/)
})
