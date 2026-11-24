// The report as text for the terminal: what `npm run analyse` prints.

import type { AgreementCount, LifeReport, Minutes, ProgressRow, Report } from "./types.ts"

export function mins(value: number): string {
    return value.toFixed(1) + "m"
}

export function percent(count: AgreementCount): string {
    return count.agreed + "/" + count.total + (count.total ? " (" + Math.round(count.agreed / count.total * 100) + "%)" : "")
}

export function totalMinutes(minutes: Minutes): number {
    return minutes.active + minutes.hidden + minutes.paused + minutes.dead + minutes.unrecorded
}

export function lifeEnd(life: LifeReport): string {
    if (life.ended == "rebirthOne") return "rebirth"
    if (life.ended == "rebirthTwo") return "evil"
    return "(still on)"
}

export function autoCount(life: LifeReport): number {
    return Object.values(life.autoChanges).reduce((a, b) => a + b, 0)
}

// Per life: unlocks you and the bot reached, and on the ones you both
// reached, how much later (+) or sooner (-) you were on average
export interface ProgressSummary {
    life: number
    you: number
    bot: number
    both: number
    // Your time minus the bot's, averaged over the unlocks you both reached
    daysBehind: number | null
    stepsBehind: number | null
    // Reached by the bot but not by you, first ones first
    missed: string[]
}

export function summariseProgress(rows: ProgressRow[]): ProgressSummary[] {
    const lives = [...new Set(rows.map(row => row.life))]
    return lives.map(life => {
        const mine = rows.filter(row => row.life == life)
        const both = mine.filter(row => row.you && row.bot)
        const average = (pick: (row: ProgressRow) => number) => both.length ? both.reduce((sum, row) => sum + pick(row), 0) / both.length : null
        return {
            life,
            you: mine.filter(row => row.you).length,
            bot: mine.filter(row => row.bot).length,
            both: both.length,
            daysBehind: average(row => row.you!.days - row.bot!.days),
            stepsBehind: average(row => row.you!.steps - row.bot!.steps),
            missed: mine.filter(row => row.bot && !row.you).map(row => row.name),
        }
    })
}

function signed(value: number | null, unit: string): string {
    if (value === null) return "-"
    return (value >= 0 ? "+" : "") + Math.round(value).toLocaleString("en") + " " + unit
}

function table(header: string[], rows: string[][]): string[] {
    const widths = header.map((cell, i) => Math.max(cell.length, ...rows.map(row => row[i].length)))
    const line = (cells: string[]) => "  " + cells.map((cell, i) => i == 0 ? cell.padEnd(widths[i]) : cell.padStart(widths[i])).join("  ")
    return [line(header), ...rows.map(line)]
}

export function formatSummary(report: Report): string {
    const out: string[] = []
    const {recording, totals} = report
    out.push("Playthrough recording: " + recording.sessions + " session(s), " + report.lives.length + " li" + (report.lives.length == 1 ? "fe" : "ves")
        + ", " + mins(totalMinutes(totals.minutes)) + (recording.startedAt ? " (" + recording.startedAt.slice(0, 16).replace("T", " ") + " to " + recording.endedAt!.slice(0, 16).replace("T", " ") + " UTC)" : ""))
    for (const warning of report.warnings) out.push("  ! " + warning)

    out.push("", "Lives (real minutes)")
    out.push(...table(["life", "game", "ended", "active", "hidden", "paused", "dead", "dec/min", "auto", "unlocks", "notes"],
        report.lives.map(life => [
            String(life.life) + (life.partialStart ? "*" : ""),
            life.gameLife === null ? "?" : String(life.gameLife),
            lifeEnd(life),
            mins(life.minutes.active), mins(life.minutes.hidden), mins(life.minutes.paused), mins(life.minutes.dead),
            life.decisionsPerActiveMinute === null ? "-" : life.decisionsPerActiveMinute.toFixed(2),
            String(autoCount(life)), String(life.unlocks.length), String(life.notes.length),
        ])))
    if (report.lives.some(life => life.partialStart)) out.push("  * the recording started part of the way through this life")

    const kinds = {away: 0, idle: 0, browsing: 0}
    for (const gap of report.gaps) kinds[gap.kind]++
    const dropOffs = report.gaps.filter(gap => gap.dropOff)
    out.push("", "Gaps (2+ minutes without a decision): " + report.gaps.length + " (away " + kinds.away + ", idle " + kinds.idle
        + ", browsing " + kinds.browsing + "); " + dropOffs.length + " with automation off and you there")
    for (const gap of [...dropOffs].sort((a, b) => b.minutes - a.minutes).slice(0, 8)) {
        const note = gap.notes.map(note => "[" + (note.tag ?? "note") + "] " + note.text).join(" ")
        out.push("  minute " + gap.startMinute.toFixed(1).padStart(6) + "  life " + gap.life + "  " + gap.kind.padEnd(8) + " " + mins(gap.minutes).padStart(6) + (note ? "  " + note : ""))
    }

    if (report.progress) {
        out.push("", "Progress against the bot (unlocks per life; on shared ones, your time minus the bot's)")
        out.push(...table(["life", "you", "bot", "both", "days", "active steps", "bot reached, you didn't"],
            summariseProgress(report.progress).map(row => [
                String(row.life), String(row.you), String(row.bot), String(row.both),
                signed(row.daysBehind, "days"), signed(row.stepsBehind, "steps"),
                row.missed.slice(0, 4).join(", ") + (row.missed.length > 4 ? " +" + (row.missed.length - 4) : ""),
            ])))
    }

    if (report.agreement) {
        const {decisions, overTime} = report.agreement
        out.push("", "Agreement with the bot")
        out.push("  at decisions: " + percent(decisions) + "  job " + percent(decisions.byKind.job) + ", skill " + percent(decisions.byKind.skill)
            + ", property " + percent(decisions.byKind.property) + ", misc " + percent(decisions.byKind.misc))
        out.push("  over time:    all four " + percent(overTime.allFour) + "  job " + percent(overTime.byField.job) + ", skill " + percent(overTime.byField.skill)
            + ", property " + percent(overTime.byField.property) + ", misc " + percent(overTime.byField.misc))
    }

    out.push("", "By commit")
    out.push(...table(["commit", "sessions", "active", "decisions", "agreement"],
        report.commits.map(group => [
            group.commit.slice(0, 7) + (group.dirty ? " (dirty)" : ""), String(group.sessions), mins(group.minutes.active),
            String(group.decisions), group.agreement ? percent(group.agreement) : "-",
        ])))

    if (report.notes.length) {
        out.push("", "Notes")
        for (const note of report.notes) out.push("  minute " + note.minute.toFixed(1).padStart(6) + "  life " + note.life + "  [" + (note.tag ?? "note") + "] " + note.text)
    }
    return out.join("\n") + "\n"
}
