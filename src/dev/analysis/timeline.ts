// Walks a recording's events in order and keeps track of the page and the
// game between them: shown or hidden, idle, paused, life over, automation on,
// recording paused. The result is a list of segments (the time from one
// event to the next, with the state it was in) plus where each life starts,
// which lives.ts and gaps.ts turn into the report.

import { migrateSave } from "../../game/save.ts"
import type { ActionEvent, RecordedEvent } from "../recording-types.ts"
import { eventTime } from "./read.ts"
import type { Minutes } from "./types.ts"

export interface PageState {
    hidden: boolean
    blurred: boolean
    idle: boolean
    paused: boolean
    dead: boolean
    recording: boolean
    autoPromote: boolean
    autoLearn: boolean
}

export interface Segment {
    start: number
    end: number
    life: number
    session: string
    // The page was closed: between two sessions
    closed: boolean
    state: PageState
}

export interface TimedEvent {
    at: number
    life: number
    event: RecordedEvent
}

export interface Timeline {
    start: number
    end: number
    segments: Segment[]
    events: TimedEvent[]
    // Lives, 1-based: lifeStarts[life - 1] is the index in events where it starts
    lifeStarts: number[]
    lifeEnds: ("rebirthOne" | "rebirthTwo" | null)[]
}

// Player actions that count as decisions: everything but leaving the game
const NOT_DECISIONS = new Set(["importSave", "hardReset"])

export function isDecision(event: RecordedEvent): event is ActionEvent {
    return event.kind == "action" && !NOT_DECISIONS.has(event.action.type)
}

// What a save says about the state, or nothing if it can't be read
export function readSaveFlags(text: string): {paused: boolean, autoPromote: boolean, autoLearn: boolean, gameLife: number} | null {
    try {
        const save = migrateSave(JSON.parse(atob(text)))
        return {
            paused: save.paused === true,
            autoPromote: save.automation?.autoPromote === true,
            autoLearn: save.automation?.autoLearn === true,
            gameLife: (save.rebirthOneCount ?? 0) + (save.rebirthTwoCount ?? 0) + 1,
        }
    } catch {
        return null
    }
}

function applyEvent(state: PageState, event: RecordedEvent): void {
    switch (event.kind) {
        case "session":
            // A new page: shown, recording, not idle
            Object.assign(state, {hidden: false, blurred: false, idle: false, recording: true})
            break
        case "attention":
            if (event.what == "hidden" || event.what == "visible") state.hidden = event.what == "hidden"
            if (event.what == "blur" || event.what == "focus") state.blurred = event.what == "blur"
            if (event.what == "idle" || event.what == "active") state.idle = event.what == "idle"
            break
        case "recording":
            state.recording = event.what == "resumed"
            break
        case "action": {
            const flags = event.saveBefore ? readSaveFlags(event.saveBefore) : null
            if (flags) Object.assign(state, {paused: flags.paused, autoPromote: flags.autoPromote, autoLearn: flags.autoLearn})
            for (const change of event.changes) {
                if (change.field == "paused") state.paused = change.to as boolean
                if (change.field == "autoPromote") state.autoPromote = change.to as boolean
                if (change.field == "autoLearn") state.autoLearn = change.to as boolean
            }
            if (event.action.type == "rebirthOne" || event.action.type == "rebirthTwo") state.dead = false
            // Acting at all means the player is there
            state.idle = false
            break
        }
        case "heartbeat":
            Object.assign(state, {paused: event.snapshot.paused, autoPromote: event.snapshot.autoPromote,
                autoLearn: event.snapshot.autoLearn, dead: event.snapshot.lifeOver})
            break
        case "lifeOver":
            state.dead = true
            break
        case "note":
        case "ui":
            state.idle = false
            break
    }
}

export function buildTimeline(events: RecordedEvent[]): Timeline {
    const state: PageState = {hidden: false, blurred: false, idle: false, paused: false, dead: false, recording: true, autoPromote: false, autoLearn: false}
    const segments: Segment[] = []
    const timed: TimedEvent[] = []
    const lifeStarts = events.length ? [0] : []
    const lifeEnds: Timeline["lifeEnds"] = events.length ? [null] : []
    let life = 1
    let previous: TimedEvent | null = null
    for (const event of events) {
        const at = eventTime(event)
        if (previous && at > previous.at) {
            const closed = previous.event.session != event.session
            segments.push({start: previous.at, end: at, life, session: previous.event.session, closed, state: {...state}})
        }
        applyEvent(state, event)
        const current = {at, life, event}
        timed.push(current)
        previous = current
        if (event.kind == "action" && (event.action.type == "rebirthOne" || event.action.type == "rebirthTwo")) {
            lifeEnds[life - 1] = event.action.type
            life++
            lifeStarts.push(timed.length)
            lifeEnds.push(null)
        }
    }
    // A rebirth as the very last event starts a life with nothing in it
    if (lifeStarts.length > 1 && lifeStarts.at(-1) == timed.length) {
        lifeStarts.pop()
        lifeEnds.pop()
    }
    return {
        start: timed[0]?.at ?? 0,
        end: timed.at(-1)?.at ?? 0,
        segments,
        events: timed,
        lifeStarts,
        lifeEnds,
    }
}

// Which kind of time a segment was, for the minutes a life or commit spent
export function segmentKind(segment: Segment): keyof Minutes | null {
    if (segment.closed) return null
    if (!segment.state.recording) return "unrecorded"
    if (segment.state.dead) return "dead"
    if (segment.state.hidden) return "hidden"
    if (segment.state.paused) return "paused"
    return "active"
}

export function emptyMinutes(): Minutes {
    return {active: 0, hidden: 0, paused: 0, dead: 0, unrecorded: 0}
}

export const MINUTE = 60 * 1000
