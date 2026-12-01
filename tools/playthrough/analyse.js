// Analyses a playthrough recording exported from record mode (see the
// README) against the bot:
//
//   npm run analyse -- recording.jsonl [--out dir] [--claude] [--no-bot] [--max-bot-steps N]
//
// Prints a summary, writes report.json and, with --claude, digest.md: a
// Markdown digest to paste into a Claude chat. They go in --out, or a folder
// named after the recording beside it. The analysis itself is in
// src/dev/analysis/. Like tools/bot/run.js, this file is JavaScript (the
// project has no Node types) and imports the game's TypeScript directly, so
// it needs Node 23.6 or later.

import { execSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { parseArgs } from "node:util"
import { analyse } from "../../src/dev/analysis/analyse.ts"
import { realBot } from "../../src/dev/analysis/realBot.ts"
import { formatSummary } from "../../src/dev/analysis/summary.ts"
import { formatDigest } from "../../src/dev/analysis/digest.ts"
import { MAX_BOT_STEPS_PER_LIFE } from "../../src/dev/analysis/progress.ts"

const {values, positionals} = parseArgs({
    allowPositionals: true,
    options: {
        out: {type: "string"},
        claude: {type: "boolean", default: false},
        "no-bot": {type: "boolean", default: false},
        "max-bot-steps": {type: "string", default: String(MAX_BOT_STEPS_PER_LIFE)},
    },
})

if (positionals.length != 1) {
    console.error("Usage: npm run analyse -- recording.jsonl [--out dir] [--claude] [--no-bot] [--max-bot-steps N]")
    process.exit(1)
}

const file = positionals[0]
const outDir = values.out ?? path.join(path.dirname(file), path.basename(file, path.extname(file)) + "-analysis")

function currentCommit() {
    try {
        return execSync("git rev-parse HEAD", {encoding: "utf8", stdio: ["ignore", "pipe", "ignore"]}).trim()
    } catch {
        return null
    }
}

const report = analyse(fs.readFileSync(file, "utf8"), {
    bot: values["no-bot"] ? null : realBot,
    currentCommit: currentCommit(),
    maxBotStepsPerLife: Number(values["max-bot-steps"]),
})

process.stdout.write(formatSummary(report))
fs.mkdirSync(outDir, {recursive: true})
fs.writeFileSync(path.join(outDir, "report.json"), JSON.stringify(report, null, 2) + "\n")
const written = ["report.json"]
if (values.claude) {
    const digest = formatDigest(report)
    fs.writeFileSync(path.join(outDir, "digest.md"), digest)
    written.push("digest.md (" + digest.length.toLocaleString("en") + " characters, about " + Math.round(digest.length / 4).toLocaleString("en") + " tokens)")
}
console.log("\nWrote " + written.join(" and ") + " to " + outDir)
