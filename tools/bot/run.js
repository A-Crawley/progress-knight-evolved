// Plays the bot (strategy.ts) from a new game, life after life, and reports
// how far each life got: lifespan, the age it reached, the real time it
// would take a player (with and without time warping), the best job pay and
// the Arcane, Dark magic and Infernal arts levels. It ends with a milestone
// summary: the first life, and the real time, to reach each amount of evil,
// souls and echoes, each age, each Pact and each Unmake Time, the
// Scriptorium's 10th, 50th, 100th and 200th volume and each scribe, each
// Trial tier kept, and then each
// cycle between Unmake Times: its lives, time, oldest age and echoes.
//
//   npm run bot -- [--lives 40] [--minutes 10] [--evil 500] [--out lives.jsonl]
//
// Stops at whichever limit comes first. It imports the game's TypeScript
// directly, so it needs Node 23.6 or later.

import fs from "node:fs"
import { parseArgs } from "node:util"
import { initGameData } from "../../src/game/engine.ts"
import { gameData } from "../../src/game/state.ts"
import { cycles, milestones, studyMilestones, vowMilestones } from "./milestones.ts"
import { playLife } from "./strategy.ts"

const {values} = parseArgs({options: {
    lives: {type: "string", default: "40"},
    minutes: {type: "string", default: "10"},
    evil: {type: "string", default: "Infinity"},
    out: {type: "string"},
}})
const maxLives = Number(values.lives)
const maxMs = Number(values.minutes) * 60_000
const maxEvil = Number(values.evil)
const out = values.out ? fs.createWriteStream(values.out) : null

function hours(seconds) {
    return (seconds / 3600).toFixed(2) + "h"
}

function row(report) {
    return [
        String(report.life).padStart(4),
        report.ended.padEnd(7),
        ("evil " + report.evil.toFixed(1)).padEnd(14),
        ("souls " + report.soulsAfter).padEnd(10),
        ("echoes " + report.echoesAfter).padEnd(10),
        ("lifespan " + report.lifespan.toFixed(1)).padEnd(15),
        ("reached " + report.age.toFixed(1)).padEnd(14),
        hours(report.seconds).padStart(7) + " (" + hours(report.secondsWithoutWarping) + " unwarped)",
        report.job,
        "best pay " + report.bestPay.toExponential(2) + " (" + report.bestJob + ")",
        "mana " + report.manaControl + (report.chairman ? " chairman " + report.chairman : "")
            + (report.superImmortality ? " super " + report.superImmortality : ""),
        levels(report.darkMagic),
        levels(report.infernalArts),
        "volumes " + report.studied + " (+" + report.studiedThisLife + ", " + report.studiedLate + " late)",
        report.vessels.length ? "vessels " + report.vessels.join(" ") : "",
        report.vow ? "vow " + report.vow + (report.vowProgress ? " (" + report.vowProgress + ")" : "") : "",
        report.nextVow ? "next under " + report.nextVow : "",
    ].join("  ")
}

// Skills above level 0, as "dark_influence 120 evil_control 80"
function levels(byId) {
    return Object.entries(byId).filter(([, level]) => level > 0)
        .map(([id, level]) => id + " " + level).join(" ")
}

function milestoneRow(milestone) {
    const amount = milestone.kind == "pact" || milestone.kind == "unmake" ? milestone.kind + " #" + milestone.amount
        : milestone.kind + " " + milestone.amount.toLocaleString("en")
    const reached = milestone.life == null ? "not reached"
        : "life " + milestone.life + "  " + hours(milestone.seconds)
    return "  " + amount.padEnd(12) + reached
}

function cycleRow(cycle) {
    return "  " + ("cycle " + cycle.cycle).padEnd(10) + (cycle.lives + " lives").padEnd(11)
        + hours(cycle.seconds).padStart(8) + "  oldest " + cycle.oldest.toFixed(0).padEnd(6)
        + (cycle.pacts + " Pacts").padEnd(10) + "echoes " + cycle.echoesAfter
        + (cycle.unmade ? "" : "  (run ended)")
}

initGameData()
const started = Date.now()
const reports = []
for (let i = 0; i < maxLives && Date.now() - started < maxMs && gameData.evil < maxEvil; i++) {
    const report = playLife()
    reports.push(report)
    console.log(row(report))
    out?.write(JSON.stringify(report) + "\n")
}
out?.end()

console.log("\nMilestones (first life, and real time to the end of it)")
for (const milestone of milestones(reports)) console.log(milestoneRow(milestone))
for (const milestone of studyMilestones(reports)) console.log(milestoneRow(milestone))

console.log("\nTrial tiers kept (first life, real time, lives lived under it)")
for (const vow of vowMilestones(reports)) {
    console.log("  " + vow.tier.padEnd(18) + ("life " + vow.life).padEnd(10) + hours(vow.seconds).padStart(8) + "  " + vow.attempts + (vow.attempts == 1 ? " life" : " lives"))
}

console.log("\nCycles (from one Unmake Time to the next)")
for (const cycle of cycles(reports)) console.log(cycleRow(cycle))
