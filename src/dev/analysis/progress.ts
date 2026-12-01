// When each unlock came, for the player and for the bot, life by life. The
// bot plays from the recording's first save, for as many lives as the
// recording has, so both start from the same point. Times are active steps
// since the life started (for the first life, since that save) and the
// character's age in days.
//
// Loads saves into the game state (see bot.ts).

import { gameData } from "../../game/state.ts"
import { loadSaveText } from "../../game/save.ts"
import type { Bot } from "./bot.ts"
import type { LifeReport, ProgressRow, UnlockTime } from "./types.ts"
import type { Timeline } from "./timeline.ts"

// The bot's lives are cut off after this many steps (a life of 70 years
// at normal speed is about 100,000)
export const MAX_BOT_STEPS_PER_LIFE = 2_000_000

// The first save in the recording, and the active steps when it was taken
export function firstSave(timeline: Timeline): {save: string, steps: number, life: number} | null {
    for (const {life, event} of timeline.events) {
        if (event.kind == "action" && event.saveBefore) return {save: event.saveBefore, steps: event.steps, life}
        if (event.kind == "heartbeat" && event.save) return {save: event.save, steps: event.steps, life}
    }
    return null
}

function completed(): string[] {
    return Object.keys(gameData.requirements).filter(name => gameData.requirements[name].completed)
}

// Plays the bot from a save for this many lives; its unlocks, life by life
export function botUnlocks(save: string, lives: number, bot: Bot, maxSteps = MAX_BOT_STEPS_PER_LIFE): UnlockTime[][] {
    loadSaveText(save)
    const result: UnlockTime[][] = []
    for (let life = 0; life < lives; life++) {
        const unlocks: UnlockTime[] = []
        const seen = new Set(completed())
        let steps = 0
        let lastDays = gameData.days
        // A new life's starting unlocks come in its first step; they don't count
        let first = life > 0
        bot.playLife(() => {
            if (gameData.days > lastDays) steps++
            lastDays = gameData.days
            for (const name of completed()) {
                if (seen.has(name)) continue
                seen.add(name)
                if (!first) unlocks.push({name, steps, days: gameData.days})
            }
            first = false
        }, maxSteps)
        result.push(unlocks)
    }
    return result
}

export function compareProgress(timeline: Timeline, lives: LifeReport[], bot: Bot, maxSteps?: number): ProgressRow[] {
    const start = firstSave(timeline)
    if (!start) return []
    // Lives from the one the first save is in
    const yours = lives.filter(life => life.life >= start.life)
    const bots = botUnlocks(start.save, yours.length, bot, maxSteps)
    const rows: ProgressRow[] = []
    yours.forEach((life, index) => {
        // The first life counts from the save, so both start at the same point
        const offset = index == 0 ? start.steps - (timeline.events[timeline.lifeStarts[life.life - 1]].event.steps) : 0
        const mine = new Map(life.unlocks.filter(unlock => unlock.steps >= offset).map(unlock => [unlock.name, {steps: unlock.steps - offset, days: unlock.days}]))
        const theirs = new Map(bots[index].map(unlock => [unlock.name, {steps: unlock.steps, days: unlock.days}]))
        for (const name of new Set([...mine.keys(), ...theirs.keys()])) {
            rows.push({life: life.life, name, you: mine.get(name) ?? null, bot: theirs.get(name) ?? null})
        }
    })
    const firstSeen = (row: ProgressRow) => Math.min(row.you?.days ?? Infinity, row.bot?.days ?? Infinity)
    return rows.sort((a, b) => a.life - b.life || firstSeen(a) - firstSeen(b) || a.name.localeCompare(b.name))
}
