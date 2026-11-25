// What counts as an unlock in a recording: a requirement that is completed
// and, for a job or item that belongs to an era (data.ts), one whose era is
// open. Until its era opens the player can't see it, so meeting its
// requirement early isn't an unlock; it unlocks on the day the era opens.
//
// Used by the recorder and by the bot in the analysis, and to correct
// recordings made before the recorder knew about eras.

import { jobs, items } from "../game/data.ts"
import { gameData } from "../game/state.ts"
import { toDate, worldDayAt } from "../game/calendar.ts"
import { isOpen } from "../game/eras.ts"
import type { ItemDefinition, JobDefinition } from "../game/types.ts"
import type { RecordedEvent, UnlockEvent } from "./recording-types.ts"

const eraEntities = new Map<string, JobDefinition | ItemDefinition>(
    [...jobs, ...items].filter(entity => entity.availableFrom !== undefined || entity.closesIn !== undefined)
        .map(entity => [entity.name, entity]))

// The unlocks reached in the game as it is now, by name
export function reachedUnlocks(): string[] {
    return Object.keys(gameData.requirements).filter(name => {
        if (!gameData.requirements[name].completed) return false
        const entity = eraEntities.get(name)
        return !entity || isOpen(entity)
    })
}

// Whether an unlock can be seen at an age in days (the year a life is in
// follows from the age alone, see calendar.ts)
export function isOpenAtAge(name: string, days: number): boolean {
    const entity = eraEntities.get(name)
    if (!entity) return true
    const year = toDate(worldDayAt(days)).year
    return !(entity.closesIn !== undefined && year >= entity.closesIn)
        && !(entity.availableFrom !== undefined && year < entity.availableFrom)
}

// A recording's events with each era unlock moved to when its era opened:
// after the first later event of the same life at or past that age, with
// that event's clocks. One whose era never opened in that life is dropped;
// a life ends at a rebirth (as in timeline.ts) or when the age goes back. If a dropped one was the first
// ever, the next one kept for that name is. Recordings from a recorder that
// knows about eras come out the same.
export function retimeEraUnlocks(events: RecordedEvent[]): RecordedEvent[] {
    const out: RecordedEvent[] = []
    let waiting: UnlockEvent[] = []
    const firstEverDropped = new Set<string>()
    let lastDays = -Infinity

    const drop = (event: UnlockEvent) => {
        if (event.firstEver) firstEverDropped.add(event.name)
    }
    const keep = (event: UnlockEvent) => {
        if (firstEverDropped.delete(event.name)) event = {...event, firstEver: true}
        out.push(event)
    }

    for (const event of events) {
        if (event.kind != "session" && event.days < lastDays) {
            // A new life: what was waiting never opened
            waiting.forEach(drop)
            waiting = []
        }
        lastDays = event.days

        if (event.kind == "unlock" && !isOpenAtAge(event.name, event.days)) {
            waiting.push(event)
            continue
        }
        if (event.kind == "unlock") keep(event)
        else out.push(event)
        const opened = waiting.filter(unlock => isOpenAtAge(unlock.name, event.days))
        if (opened.length) {
            waiting = waiting.filter(unlock => !opened.includes(unlock))
            for (const unlock of opened) {
                keep({...unlock, session: event.session, seq: event.seq, t: event.t, steps: event.steps, days: event.days})
            }
        }
        // A rebirth ends the life, as in timeline.ts
        if (event.kind == "action" && (event.action.type == "rebirthOne" || event.action.type == "rebirthTwo")) {
            waiting.forEach(drop)
            waiting = []
            lastDays = -Infinity
        }
    }
    waiting.forEach(drop)
    return out
}
