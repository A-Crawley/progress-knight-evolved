// How often the player chose what the bot would have, two ways:
// - at decisions: from the save taken just before each job, skill, property
//   or misc choice, what would the bot have picked?
// - over time: at each heartbeat, would the bot be doing what the player was?
//
// Loads saves into the game state (see bot.ts).

import { Job } from "../../game/classes.ts"
import { gameData } from "../../game/state.ts"
import { loadSaveText } from "../../game/save.ts"
import type { ActionEvent } from "../recording-types.ts"
import type { Bot } from "./bot.ts"
import type { Agreement, AgreementCount, DecisionKind, Disagreement, Picks } from "./types.ts"
import type { Timeline } from "./timeline.ts"
import { MINUTE } from "./timeline.ts"

// The report keeps this many disagreements, the earliest first
export const MAX_DISAGREEMENTS = 50

const KINDS: DecisionKind[] = ["job", "skill", "property", "misc"]

function counts(): Record<DecisionKind, AgreementCount> {
    return {job: {total: 0, agreed: 0}, skill: {total: 0, agreed: 0}, property: {total: 0, agreed: 0}, misc: {total: 0, agreed: 0}}
}

// What a choice was, and whether the bot's picks agree with it. Null for
// actions that aren't choices the bot makes.
export function judgeDecision(event: ActionEvent, picks: Picks): {kind: DecisionKind, you: string, bot: string, agreed: boolean} | null {
    const {action} = event
    switch (action.type) {
        case "selectTask": {
            // The save was loaded, so the task is the one the game had
            const kind = gameData.taskData[action.name] instanceof Job ? "job" : "skill"
            const bot = kind == "job" ? picks.job : picks.skill
            return {kind, you: action.name, bot, agreed: bot == action.name}
        }
        case "selectProperty":
            return {kind: "property", you: action.name, bot: picks.property, agreed: picks.property == action.name}
        case "toggleMisc": {
            const change = event.changes.find(change => change.field == "misc")
            // Switched on if the item is in use after it (a toggle that changed
            // nothing, such as a closed item, counts as switching it on)
            const on = change ? (change.to as string[]).includes(action.name) : true
            const botHas = picks.misc.includes(action.name)
            return {kind: "misc", you: (on ? "on: " : "off: ") + action.name, bot: botHas ? "on" : "off", agreed: botHas == on}
        }
        default:
            return null
    }
}

export function measureAgreement(timeline: Timeline, bot: Bot): {agreement: Agreement, bySession: Map<string, AgreementCount>} {
    const decisions = {total: 0, agreed: 0, byKind: counts(), disagreements: [] as Disagreement[]}
    const overTime = {heartbeats: 0, byField: counts(), allFour: {total: 0, agreed: 0}}
    const bySession = new Map<string, AgreementCount>()

    for (const {at, life, event} of timeline.events) {
        if (event.kind == "action" && event.saveBefore) {
            if (!["selectTask", "selectProperty", "toggleMisc"].includes(event.action.type)) continue
            try {
                loadSaveText(event.saveBefore)
            } catch {
                continue
            }
            const judged = judgeDecision(event, bot.choose())
            if (!judged) continue
            decisions.total++
            decisions.byKind[judged.kind].total++
            const session = bySession.get(event.session) ?? {total: 0, agreed: 0}
            session.total++
            if (judged.agreed) {
                decisions.agreed++
                decisions.byKind[judged.kind].agreed++
                session.agreed++
            } else if (decisions.disagreements.length < MAX_DISAGREEMENTS) {
                decisions.disagreements.push({life, minute: (at - timeline.start) / MINUTE, kind: judged.kind, you: judged.you, bot: judged.bot})
            }
            bySession.set(event.session, session)
        }
        if (event.kind == "heartbeat" && event.save && !event.snapshot.lifeOver) {
            try {
                loadSaveText(event.save)
            } catch {
                continue
            }
            const picks = bot.choose()
            const you = event.snapshot
            const same: Record<DecisionKind, boolean> = {
                job: picks.job == you.job,
                skill: picks.skill == you.skill,
                property: picks.property == you.property,
                misc: picks.misc.join("\n") == [...you.misc].sort().join("\n"),
            }
            overTime.heartbeats++
            for (const kind of KINDS) {
                overTime.byField[kind].total++
                if (same[kind]) overTime.byField[kind].agreed++
            }
            overTime.allFour.total++
            if (KINDS.every(kind => same[kind])) overTime.allFour.agreed++
        }
    }
    return {agreement: {decisions, overTime}, bySession}
}
