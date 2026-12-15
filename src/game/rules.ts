// Formulas that only need the game data and the game state: speed, lifespan
// and multipliers. The job, skill and item classes use these, so they live
// apart from the rest of the engine.

import { skills, items } from "./data.ts"
import { gameData } from "./state.ts"
import { getOfferStatMultiplier } from "./prestige.ts"
import { getStudyStatMultiplier } from "./scriptorium.ts"
import { getBoonStatMultiplier, getRestriction } from "./trials.ts"
import type { Skill } from "./classes.ts"
import type { GlobalStat, SkillDefinition, ItemDefinition } from "./types.ts"

export const updateSpeed = 20

const baseLifespan = 365 * 70

const baseGameSpeed = 4

// Unmake Time's passive: the first ECHO_YEARS of each life run at
// ×(1 + echoes / ECHO_SPEED_DIVISOR) game speed. GAME-132 doubled the years
// from 100: most rebuild lives end between 200 and 400, so at 100 the
// speed-up barely shortened a cycle.
export const ECHO_YEARS = 200
export const ECHO_SPEED_DIVISOR = 10

export function getBaseLog(x: number, y: number): number {
    return Math.log(y) / Math.log(x);
}

function getBindedTaskEffect(taskName: string): () => number {
    // Only skills have an effect; this is only called for skills
    const task = gameData.taskData[taskName] as Skill
    return task.getEffect.bind(task)
}

function getBindedItemEffect(itemName: string): () => number {
    const item = gameData.itemData[itemName]
    return item.getEffect.bind(item)
}

export function getSourceEffect(source: SkillDefinition | ItemDefinition): () => number {
    return source.name in gameData.taskData ? getBindedTaskEffect(source.name) : getBindedItemEffect(source.name)
}

// Multiplies value by the effect of every skill and item that boosts a
// global stat (happiness, lifespan, gameSpeed, evilGain, soulGain, echoGain,
// maxLevelBonus, insightGain), in definition order, then by every owned
// prestige offer and every finished study that boosts it, then by every kept
// Trial boon that does
export function applyStatBoosts(stat: GlobalStat, value: number): number {
    for (const source of [...skills, ...items]) {
        for (const boost of source.boosts || []) {
            if (boost.stat == stat) value *= getSourceEffect(source)()
        }
    }
    return value * getOfferStatMultiplier(stat) * getStudyStatMultiplier(stat) * getBoonStatMultiplier(stat)
}

// The xp multiplier a task gets from its max level: 1 + maxLevel / 10, the
// share past 1 scaled by whatever boosts maxLevelBonus. None under a vow
// that forswears it.
export function getMaxLevelMultiplier(maxLevel: number): number {
    if (getRestriction().noMaxLevelBonus) return 1
    return 1 + maxLevel / 10 * applyStatBoosts("maxLevelBonus", 1)
}

export function applyMultipliers(value: number, multipliers: (() => number)[]): number {
    let finalMultiplier = 1
    multipliers.forEach(function(multiplierFunction) {
        const multiplier = multiplierFunction()
        finalMultiplier *= multiplier
    })
    const finalValue = Math.round(value * finalMultiplier)
    return finalValue
}

export function applySpeed(value: number): number {
    return value * getGameSpeed() / updateSpeed
}

export function getGameSpeed(): number {
    const timeWarpingSpeed = gameData.timeWarpingEnabled ? applyStatBoosts("gameSpeed", 1) : 1
    const gameSpeed = baseGameSpeed * +!gameData.paused * +isAlive() * timeWarpingSpeed * getEchoSpeed()
    return gameSpeed
}

// What echoes multiply game speed by with this many echoes, ×1 with none
export function getEchoSpeedMultiplier(echoes: number = gameData.echoes): number {
    return 1 + echoes / ECHO_SPEED_DIVISOR
}

// Echoes' boost to game speed right now: their multiplier before age
// ECHO_YEARS, ×1 from then on. It stacks with every other game-speed effect,
// and the warp toggle leaves it alone.
export function getEchoSpeed(): number {
    return gameData.days < ECHO_YEARS * 365 ? getEchoSpeedMultiplier() : 1
}

export function daysToYears(days: number): number {
    const years = Math.floor(days / 365)
    return years
}

// A vow can fix the lifespan, whatever boosts it
export function getLifespan(): number {
    const fixed = getRestriction().lifespan
    if (fixed !== undefined) return fixed * 365
    return applyStatBoosts("lifespan", baseLifespan)
}

// Also stops the age going past the lifespan
export function isAlive(): boolean {
    const condition = gameData.days < getLifespan()
    if (!condition) {
        gameData.days = getLifespan()
    }
    return condition
}
