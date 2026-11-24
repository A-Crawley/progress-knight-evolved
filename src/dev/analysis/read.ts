// Reads an exported recording (JSONL, see src/dev/recording-types.ts) into
// events in the order they happened. A line that can't be read is reported
// and skipped, so one damaged line doesn't lose the rest. Exports overlap
// (each one has every session stored), so a repeated event is kept once.

import type { RecordedEvent } from "../recording-types.ts"

export interface ReadResult {
    events: RecordedEvent[]
    problems: string[]
}

const KINDS = new Set(["session", "action", "auto", "unlock", "lifeOver", "note", "ui", "attention", "heartbeat", "recording"])

function problemWith(value: unknown): string | null {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return "not an object"
    const event = value as Record<string, unknown>
    if (typeof event.kind !== "string" || !KINDS.has(event.kind)) return "unknown kind " + JSON.stringify(event.kind)
    if (typeof event.session !== "string" || isNaN(Date.parse(event.session))) return "no session"
    for (const key of ["seq", "t", "steps", "days"]) {
        if (typeof event[key] !== "number" || !isFinite(event[key])) return "no " + key
    }
    return null
}

export function readRecording(text: string): ReadResult {
    const problems: string[] = []
    const byKey = new Map<string, RecordedEvent>()
    text.split(/\r?\n/).forEach((line, index) => {
        if (line.trim() == "") return
        let value: unknown
        try {
            value = JSON.parse(line)
        } catch {
            problems.push("line " + (index + 1) + ": not JSON")
            return
        }
        const problem = problemWith(value)
        if (problem) {
            problems.push("line " + (index + 1) + ": " + problem)
            return
        }
        const event = value as RecordedEvent
        byKey.set(event.session + "#" + event.seq, event)
    })
    const events = [...byKey.values()].sort((a, b) =>
        Date.parse(a.session) - Date.parse(b.session) || a.session.localeCompare(b.session) || a.seq - b.seq)
    return {events, problems}
}

// When an event happened, in ms since 1970
export function eventTime(event: RecordedEvent): number {
    return Date.parse(event.session) + event.t
}
