// Stretches with no decisions, and what the player was doing in them:
// - away: the page was closed, hidden or not focused for most of it
// - idle: shown, but no input for most of it
// - browsing: there, using the page (tabs, tooltips, scrolling), deciding nothing
// A gap where automation was on or made changes was handled by it, so it
// isn't counted as interactivity dropping off; nor is one spent away.

import type { Gap, GapKind } from "./types.ts"
import { MINUTE, isDecision } from "./timeline.ts"
import type { Timeline } from "./timeline.ts"
import { noteOf } from "./lives.ts"

// A stretch this long without a decision is a gap
export const GAP_MS = 2 * MINUTE

export function buildGaps(timeline: Timeline, gapMs = GAP_MS): Gap[] {
    if (!timeline.events.length) return []
    // Gaps run between decisions, and from the start and to the end of the recording
    const marks = [timeline.start, ...timeline.events.filter(({event}) => isDecision(event)).map(({at}) => at), timeline.end]
    const gaps: Gap[] = []
    for (let i = 0; i < marks.length - 1; i++) {
        const start = marks[i], end = marks[i + 1]
        if (end - start < gapMs) continue
        gaps.push(describeGap(timeline, start, end))
    }
    return gaps
}

function describeGap(timeline: Timeline, start: number, end: number): Gap {
    const time = {away: 0, idle: 0, browsing: 0, paused: 0, dead: 0}
    for (const segment of timeline.segments) {
        const from = Math.max(segment.start, start), to = Math.min(segment.end, end)
        if (to <= from) continue
        const ms = to - from
        const {state} = segment
        if (segment.closed || !state.recording || state.hidden || state.blurred) time.away += ms
        else if (state.idle) time.idle += ms
        else time.browsing += ms
        if (!segment.closed && state.paused) time.paused += ms
        if (!segment.closed && state.dead) time.dead += ms
    }
    const total = end - start
    const shares = {
        away: time.away / total,
        idle: time.idle / total,
        browsing: time.browsing / total,
        paused: time.paused / total,
        dead: time.dead / total,
    }
    const kinds: GapKind[] = ["away", "idle", "browsing"]
    const kind = kinds.reduce((best, next) => shares[next] > shares[best] ? next : best)

    // The state as the gap started: the last segment starting at or before it
    const atStart = [...timeline.segments].reverse().find(segment => segment.start <= start) ?? timeline.segments[0]
    const automation = {autoPromote: atStart?.state.autoPromote ?? false, autoLearn: atStart?.state.autoLearn ?? false}

    const inside = timeline.events.filter(({at}) => at >= start && at <= end)
    const autoChanges = inside.filter(({event}) => event.kind == "auto").length
    return {
        life: atStart?.life ?? 1,
        startMinute: (start - timeline.start) / MINUTE,
        minutes: total / MINUTE,
        kind,
        shares,
        automation,
        autoChanges,
        uiEvents: inside.filter(({event}) => event.kind == "ui").length,
        dropOff: kind != "away" && autoChanges == 0 && !automation.autoPromote && !automation.autoLearn,
        notes: inside.map(timed => noteOf(timeline, timed)).filter(note => note !== null),
    }
}
