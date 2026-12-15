// The recording as short lines of text, for reading through it: decisions,
// automation, unlocks, lives ending, notes and attention. Heartbeats,
// tooltips and tab clicks are left out (the gaps count them).

import type { Change, PlayerAction, RecordedEvent } from "../recording-types.ts"
import type { TimelineLine } from "./types.ts"
import { MINUTE } from "./timeline.ts"
import type { Timeline } from "./timeline.ts"

function value(value: Change["from"]): string {
    if (Array.isArray(value)) return value.length ? value.join(", ") : "none"
    if (typeof value == "boolean") return value ? "on" : "off"
    return value
}

function describeChange(change: Change): string {
    return change.field + " " + value(change.from) + " → " + value(change.to)
}

function describeAction(action: PlayerAction): string {
    switch (action.type) {
        case "selectTask": return "chose " + action.name
        case "selectProperty": return "moved to " + action.name
        case "toggleMisc": return "toggled " + action.name
        case "togglePause": return "pause/play"
        case "toggleTimeWarp": return "time warp on/off"
        case "setAutoPromote": return "auto-promote " + (action.enabled ? "on" : "off")
        case "setAutoLearn": return "auto-learn " + (action.enabled ? "on" : "off")
        case "setAutoPurchase": return "auto-purchase " + (action.enabled ? "on" : "off")
        case "setSkillSkipped": return (action.skipped ? "skips " : "unskips ") + action.name
        case "rebirthOne": return "touched the eye (rebirth)"
        case "touchTheEyeUnderVow": return "touched the eye under the vow of " + action.trial + " (rebirth)"
        case "fulfilVow": return "fulfilled the vow (rebirth)"
        case "rebirthTwo": return "embraced evil (rebirth)"
        case "signPact": return "signed the pact (rebirth)"
        case "unmakeTime": return "unmade time (rebirth)"
        case "buyOffer": return "bought " + action.id
        case "setBoundCategories": return "bound " + (action.categories.join(", ") || "nothing")
        case "bindVessel": return "filled vessel " + (action.slot + 1) + " with " + action.task
        case "raiseVessel": return "raised vessel " + (action.slot + 1)
        case "releaseVessel": return "released vessel " + (action.slot + 1)
        case "setBoundContracts": return "bound contracts " + (action.ids.join(", ") || "nothing")
        case "startStudy": return "started studying " + action.id
        case "stopStudy": return "stopped studying " + action.id
        case "importSave": return "imported a save"
        case "hardReset": return "hard reset"
    }
}

function describe(event: RecordedEvent): [TimelineLine["kind"], string] | null {
    switch (event.kind) {
        case "session":
            return ["session", "page opened on " + event.commit.slice(0, 7) + (event.dirty ? " (uncommitted changes)" : "")]
        case "action": {
            const changes = event.changes.map(describeChange).join("; ")
            return ["action", "you " + describeAction(event.action) + (changes ? ": " + changes : ": no change")]
        }
        case "auto":
            return ["auto", "auto (" + event.cause + "): " + describeChange(event.change)]
        case "unlock":
            return ["unlock", "unlocked " + event.name + (event.firstEver ? " (first ever)" : "")]
        case "lifeOver":
            return ["lifeOver", "life over"]
        case "note":
            return ["note", "NOTE" + (event.tag ? " [" + event.tag + "]" : "") + (event.text ? " " + event.text : "")]
        case "attention":
            return event.what == "focus" || event.what == "blur" ? null : ["attention", "page " + event.what]
        case "recording":
            return ["recording", "recording " + event.what]
        default:
            return null
    }
}

export function buildTimelineLines(timeline: Timeline): TimelineLine[] {
    const lines: TimelineLine[] = []
    for (const {at, life, event} of timeline.events) {
        const described = describe(event)
        if (!described) continue
        const [kind, text] = described
        lines.push({minute: (at - timeline.start) / MINUTE, life, age: Math.floor(event.days / 365), kind, text})
    }
    return lines
}
