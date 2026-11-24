// Each life in a recording: how its real time was spent, how often the
// player decided something, what automation did, what unlocked and when,
// and the notes made during it.

import type { LifeReport, Note } from "./types.ts"
import { MINUTE, emptyMinutes, isDecision, readSaveFlags, segmentKind } from "./timeline.ts"
import type { Timeline, TimedEvent } from "./timeline.ts"

// A new life wakes at 14 (see rebirthReset in engine.ts); a recording that
// starts later than a few days into one started part of the way through
const NEW_LIFE_DAYS = 365 * 14
const STARTED_LATE_DAYS = 5

export function noteOf(timeline: Timeline, timed: TimedEvent): Note | null {
    const {event} = timed
    if (event.kind != "note") return null
    return {life: timed.life, minute: (timed.at - timeline.start) / MINUTE, steps: event.steps, days: event.days, tag: event.tag, text: event.text}
}

function gameLifeOf(events: TimedEvent[]): number | null {
    for (const {event} of events) {
        if (event.kind == "heartbeat") return event.snapshot.rebirthOneCount + event.snapshot.rebirthTwoCount + 1
        if (event.kind == "action" && event.saveBefore) {
            const flags = readSaveFlags(event.saveBefore)
            if (flags) return flags.gameLife
        }
    }
    return null
}

export function buildLives(timeline: Timeline): LifeReport[] {
    const commitOf = new Map<string, string>()
    for (const {event} of timeline.events) {
        if (event.kind == "session") commitOf.set(event.session, event.commit)
    }
    return timeline.lifeStarts.map((start, index) => {
        const life = index + 1
        const end = timeline.lifeStarts[index + 1] ?? timeline.events.length
        const events = timeline.events.slice(start, end)
        const first = events[0].event, last = events.at(-1)!.event
        const startSteps = first.steps

        const minutes = emptyMinutes()
        for (const segment of timeline.segments) {
            const kind = segmentKind(segment)
            if (segment.life == life && kind) minutes[kind] += (segment.end - segment.start) / MINUTE
        }

        const report: LifeReport = {
            life,
            gameLife: gameLifeOf(events),
            partialStart: life == 1 && first.days > NEW_LIFE_DAYS + STARTED_LATE_DAYS,
            partialEnd: timeline.lifeEnds[index] === null,
            ended: timeline.lifeEnds[index],
            commits: [...new Set(events.map(({event}) => commitOf.get(event.session) ?? "unknown"))],
            minutes,
            activeSteps: last.steps - startSteps,
            days: last.days,
            decisions: 0,
            decisionsPerActiveMinute: null,
            autoChanges: {},
            unlocks: [],
            lifeOver: null,
            notes: [],
        }
        for (const timed of events) {
            const {event} = timed
            if (isDecision(event)) report.decisions++
            if (event.kind == "auto") report.autoChanges[event.cause] = (report.autoChanges[event.cause] ?? 0) + 1
            if (event.kind == "unlock") report.unlocks.push({name: event.name, firstEver: event.firstEver, steps: event.steps - startSteps, days: event.days})
            if (event.kind == "lifeOver" && !report.lifeOver) report.lifeOver = {steps: event.steps - startSteps, days: event.days}
            const note = noteOf(timeline, timed)
            if (note) report.notes.push(note)
        }
        if (minutes.active > 0) report.decisionsPerActiveMinute = report.decisions / minutes.active
        return report
    })
}
