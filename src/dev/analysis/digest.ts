// The report as Markdown to paste into a Claude chat: a header that says
// what the data is, the tables, open questions, the notes and a condensed
// timeline. It's kept to MAX_DIGEST_CHARS (about 15k tokens) by thinning the
// timeline, which is always last.

import type { Report, TimelineLine } from "./types.ts"
import { autoCount, lifeEnd, mins, percent, summariseProgress } from "./summary.ts"

export const MAX_DIGEST_CHARS = 60_000
// The progress rows and disagreements shown at most
const MAX_PROGRESS_ROWS = 80
const MAX_DISAGREEMENTS = 20
const MAX_QUESTIONS = 12
const MAX_GAPS = 60
const MAX_NOTES = 100

const HEADER = `# Progress Knight playthrough digest

This is a digest of one player's recorded playthrough of Progress Knight Evolved, an idle game: the character works a job and trains a skill, both level up over time, and new jobs, skills and items unlock as they do. A life ends of old age; the player then rebirths (touching the eye, or later embracing evil) and starts again faster. Automation (auto-promote, auto-learn) can make job and skill choices for them.

How to read it:
- **Minutes** are real minutes of the recording: *active* (page shown, game running), *hidden* (another tab), *paused* (game paused), *dead* (the life was over, waiting for the rebirth), *unrecorded* (recording paused).
- **Active steps** are game steps while the game was moving (20 a second at normal speed, more with time warping). **Days** are the character's age in days. Progress is compared in these two, never real time.
- **Gaps** are stretches of 2+ minutes without a decision: *away* (page closed, hidden or unfocused), *idle* (shown, no input), *browsing* (using the page, deciding nothing). A *drop-off* is a gap where the player was there and automation was off and changed nothing.
- **The bot** is a scripted good player (tools/bot/strategy.ts). *Agreement at decisions* asks, from the save just before each job, skill, property or misc choice, whether the bot would have chosen the same. *Agreement over time* asks, at each 30-second heartbeat, whether the bot would be doing what the player was doing.
- **Progress** compares when each unlock came, life by life, for the player and for the bot playing from the recording's first save.

Use it to find where the game stops being interesting to play, and why.
`

function row(cells: (string | number)[]): string {
    return "| " + cells.map(cell => String(cell).replace(/\|/g, "\\|")).join(" | ") + " |"
}

function tableOf(header: string[], rows: (string | number)[][]): string {
    return [row(header), row(header.map(() => "---")), ...rows.map(row)].join("\n")
}

function openQuestions(report: Report): string[] {
    const questions: string[] = []
    for (const gap of report.gaps.filter(gap => gap.dropOff && gap.minutes >= 5).sort((a, b) => b.minutes - a.minutes).slice(0, 4)) {
        const said = gap.notes.map(note => "\"" + [note.tag, note.text].filter(Boolean).join(": ") + "\"").join(", ")
        questions.push("At minute " + gap.startMinute.toFixed(0) + " (life " + gap.life + ") the player went " + gap.minutes.toFixed(0)
            + " minutes without deciding anything, " + gap.kind + ", with automation off" + (said ? ", and noted " + said : "") + ". What were they waiting for?")
    }
    if (report.agreement) {
        for (const [kind, count] of Object.entries(report.agreement.decisions.byKind)) {
            if (count.total >= 3 && count.agreed / count.total < 0.5) {
                questions.push("The player disagreed with the bot on most " + kind + " choices (" + percent(count) + " agreed). Is the bot's " + kind + " choice wrong, or was the better choice unclear to the player?")
            }
        }
    }
    for (const life of report.lives.filter(life => life.minutes.dead >= 1)) {
        questions.push("Life " + life.life + " sat finished for " + mins(life.minutes.dead) + " before the rebirth. Was it clear the life was over, and what to do next?")
    }
    for (const note of report.notes.filter(note => note.tag == "stuck" || note.tag == "confused" || note.tag == "bored")) {
        questions.push("At minute " + note.minute.toFixed(0) + " (life " + note.life + ") the player noted \"" + note.tag + (note.text ? ": " + note.text : "") + "\". What caused it?")
    }
    if (report.progress) {
        for (const summary of summariseProgress(report.progress).filter(summary => summary.missed.length)) {
            questions.push("In life " + summary.life + " the bot reached " + summary.missed.slice(0, 5).join(", ") + (summary.missed.length > 5 ? " and " + (summary.missed.length - 5) + " more" : "")
                + " and the player didn't. Did the player not know about them, or not want them?")
        }
    }
    return questions.slice(0, MAX_QUESTIONS)
}

function timelineLine(line: TimelineLine): string {
    return "- " + line.minute.toFixed(1) + "m · L" + line.life + " · " + line.age + "y · " + line.text
}

// The timeline in at most this many characters: everything if it fits;
// else without attention changes, then without automatic changes, then
// every nth decision, keeping notes, unlocks, lives ending and sessions
export function condenseTimeline(lines: TimelineLine[], budget: number): string {
    const render = (kept: TimelineLine[], left: number) =>
        kept.map(timelineLine).join("\n") + (left ? "\n- … " + left + " less important line(s) left out" : "")
    let kept = lines
    const attempts: ((line: TimelineLine) => boolean)[] = [
        line => line.kind != "attention",
        line => line.kind != "attention" && line.kind != "auto",
    ]
    for (const keep of [() => true, ...attempts]) {
        kept = lines.filter(keep)
        const text = render(kept, lines.length - kept.length)
        if (text.length <= budget) return text
    }
    // Thin the decisions evenly until it fits
    const essential = (line: TimelineLine) => line.kind != "attention" && line.kind != "auto" && line.kind != "action"
    const actions = kept.filter(line => line.kind == "action")
    for (let every = 2; every <= Math.max(2, actions.length); every *= 2) {
        const keptActions = new Set(actions.filter((_, i) => i % every == 0))
        const thinned = kept.filter(line => essential(line) || keptActions.has(line))
        const text = render(thinned, lines.length - thinned.length)
        if (text.length <= budget) return text
    }
    // Still too long: as many of the first essential lines as fit
    const essentials = kept.filter(essential)
    for (let count = essentials.length; count > 0; count = Math.floor(count * 0.8)) {
        const text = render(essentials.slice(0, count), lines.length - count)
        if (text.length <= budget) return text
    }
    return render([], lines.length).slice(0, Math.max(0, budget))
}

export function formatDigest(report: Report): string {
    const parts: string[] = [HEADER]
    const {recording} = report
    parts.push("## The recording\n\n" + recording.sessions + " session(s), " + recording.events + " events, "
        + (recording.startedAt ? recording.startedAt.slice(0, 16).replace("T", " ") + " to " + recording.endedAt!.slice(0, 16).replace("T", " ") + " UTC." : "empty."))
    if (report.warnings.length) parts.push("## Warnings\n\n" + report.warnings.map(warning => "- " + warning).join("\n"))

    parts.push("## Lives\n\n" + tableOf(
        ["life", "game life", "ended", "active", "hidden", "paused", "dead", "decisions", "per active min", "auto changes", "unlocks", "notes"],
        report.lives.map(life => [
            life.life + (life.partialStart ? " (joined late)" : ""), life.gameLife ?? "?", lifeEnd(life),
            mins(life.minutes.active), mins(life.minutes.hidden), mins(life.minutes.paused), mins(life.minutes.dead),
            life.decisions, life.decisionsPerActiveMinute === null ? "-" : life.decisionsPerActiveMinute.toFixed(2),
            autoCount(life), life.unlocks.length, life.notes.length,
        ])))

    parts.push("## By commit\n\n" + tableOf(["commit", "uncommitted changes", "sessions", "active", "decisions", "agreement at decisions"],
        report.commits.map(group => [group.commit.slice(0, 7), group.dirty ? "yes" : "no", group.sessions, mins(group.minutes.active),
            group.decisions, group.agreement ? percent(group.agreement) : "-"])))

    if (report.agreement) {
        const {decisions, overTime} = report.agreement
        const kinds = ["job", "skill", "property", "misc"] as const
        parts.push("## Agreement with the bot\n\n" + tableOf(["", "all", ...kinds], [
            ["at decisions", percent(decisions), ...kinds.map(kind => percent(decisions.byKind[kind]))],
            ["over time (heartbeats)", percent(overTime.allFour), ...kinds.map(kind => percent(overTime.byField[kind]))],
        ]) + (decisions.disagreements.length ? "\n\nFirst disagreements:\n\n" + tableOf(["minute", "life", "kind", "player", "bot"],
            decisions.disagreements.slice(0, MAX_DISAGREEMENTS).map(d => [d.minute.toFixed(1), d.life, d.kind, d.you, d.bot])) : ""))
    }

    if (report.progress) {
        const shown = report.progress.slice(0, MAX_PROGRESS_ROWS)
        parts.push("## Progress against the bot\n\n" + tableOf(["life", "unlock", "player days", "bot days", "player active steps", "bot active steps"],
            shown.map(row => [row.life, row.name, row.you?.days.toFixed(0) ?? "never", row.bot?.days.toFixed(0) ?? "never",
                row.you?.steps ?? "-", row.bot?.steps ?? "-"]))
            + (report.progress.length > shown.length ? "\n\n(" + (report.progress.length - shown.length) + " more rows in report.json)" : ""))
    }

    // Drop-offs first, then the longest; shown in the order they happened
    const gaps = [...report.gaps].sort((a, b) => Number(b.dropOff) - Number(a.dropOff) || b.minutes - a.minutes)
        .slice(0, MAX_GAPS).sort((a, b) => a.startMinute - b.startMinute)
    parts.push("## Gaps\n\n" + (gaps.length ? tableOf(["minute", "life", "kind", "minutes", "automation", "auto changes", "drop-off", "notes"],
        gaps.map(gap => [gap.startMinute.toFixed(1), gap.life, gap.kind, gap.minutes.toFixed(1),
            [gap.automation.autoPromote && "promote", gap.automation.autoLearn && "learn"].filter(Boolean).join(", ") || "off",
            gap.autoChanges, gap.dropOff ? "yes" : "no", gap.notes.map(note => [note.tag, note.text].filter(Boolean).join(": ")).join("; ")]))
            + (report.gaps.length > gaps.length ? "\n\n(" + (report.gaps.length - gaps.length) + " shorter gaps in report.json)" : "")
        : "None."))

    const questions = openQuestions(report)
    parts.push("## Open questions\n\n" + (questions.length ? questions.map(question => "- " + question).join("\n") : "None stood out."))
    parts.push("## Notes\n\n" + (report.notes.length ? report.notes.slice(0, MAX_NOTES).map(note => "- minute " + note.minute.toFixed(1) + ", life " + note.life
        + ", age " + Math.floor(note.days / 365) + ": [" + (note.tag ?? "note") + "] " + note.text).join("\n")
        + (report.notes.length > MAX_NOTES ? "\n- … " + (report.notes.length - MAX_NOTES) + " more in report.json" : "") : "None."))

    const before = parts.join("\n\n") + "\n\n## Timeline\n\n"
    return before + condenseTimeline(report.timeline, MAX_DIGEST_CHARS - before.length - 1) + "\n"
}
