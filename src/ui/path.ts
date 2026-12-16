// The resets as a path, for the Path strip: which one the player is working
// toward, how far each of its gates is, and which one is ready. Each reset is
// a row of data, so a new layer adds a row, not a new branch of code.

import { unlocks } from "../game/data.ts"
import { getEchoGain, getEvilGain, getSoulGain, isUnlocked } from "../game/engine.ts"
import { daysToYears } from "../game/rules.ts"
import { gameData } from "../game/state.ts"

// name: as the Amulet card titles it. gates: the unlocks (data.ts) that must
// all hold in this life for it to be ready, each with one condition.
// glimpsed: once the player knows of it. reward: what taking it now gains,
// "+15 souls", if the Amulet shows one.
export interface PathStep {
    name: string
    gates: readonly string[]
    glimpsed: () => boolean
    reward?: () => string
}

function plural(count: number, one: string, many: string): string {
    return count + " " + (count == 1 ? one : many)
}

// Lowest layer first
export const pathSteps: readonly PathStep[] = [
    // Known once the Amulet tab has opened, or after any reset
    {name: "Touch the eye", gates: ["rebirth_note_2"],
        glimpsed: () => isUnlocked("rebirth_tab") || gameData.rebirthOneCount + gameData.rebirthTwoCount + gameData.pactCount + gameData.unmakeCount > 0},
    // When the Amulet shows its teaser (with the Arcane Association), or once embraced
    {name: "Embrace evil", gates: ["rebirth_note_3"],
        glimpsed: () => isUnlocked("arcane_glimpse") || gameData.rebirthTwoCount + gameData.pactCount + gameData.unmakeCount > 0,
        reward: () => "+" + getEvilGain().toFixed(1) + " evil"},
    {name: "Sign the Pact", gates: ["pact_evil", "pact_age"],
        glimpsed: () => gameData.rebirthTwoCount + gameData.pactCount + gameData.unmakeCount > 0,
        reward: () => "+" + plural(getSoulGain(), "soul", "souls")},
    {name: "Unmake Time", gates: ["unmake_souls", "unmake_age"],
        glimpsed: () => gameData.pactCount + gameData.unmakeCount > 0,
        reward: () => "+" + plural(getEchoGain(), "echo", "echoes")},
]

type GateKind = "age" | "evil" | "souls" | "echoes" | "divinity"

// A gate as a chip shows it: "Evil 1,010 / 2,500"
export interface Gate {
    kind: GateKind
    label: string
    have: number
    need: number
    met: boolean
}

const gateLabels: Record<GateKind, string> = {age: "Age", evil: "Evil", souls: "Souls", echoes: "Echoes", divinity: "Divinity"}

// The unlock's one condition, as the kind of thing it counts and how much
function gateCondition(unlockId: string): {kind: GateKind, need: number} {
    const condition = unlocks.find(unlock => unlock.id == unlockId)?.requires[0] as Partial<Record<GateKind, number>> | undefined
    const kind = (Object.keys(gateLabels) as GateKind[]).find(key => condition?.[key] !== undefined)
    if (!condition || !kind) throw new Error("The Path can't read the gate " + unlockId)
    return {kind, need: condition[kind] as number}
}

export function getGate(unlockId: string): Gate {
    const {kind, need} = gateCondition(unlockId)
    const have = kind == "age" ? daysToYears(gameData.days) : gameData[kind]
    // A gate holds for the rest of the life once reached
    return {kind, label: gateLabels[kind], have: Math.floor(have), need, met: isUnlocked(unlockId)}
}

export function isStepReady(step: PathStep): boolean {
    return step.gates.every(isUnlocked)
}

// What the strip shows: the highest glimpsed reset that isn't ready yet, if
// nothing above it is ready (next), and the highest ready reset that leads
// there (ready). Only the reset just below next counts as leading there: it
// builds what next's gates ask for, while a lower one would end the life for
// nothing next needs. Either can be null; both are null before anything is
// glimpsed.
export function getPath(steps: readonly PathStep[] = pathSteps): {ready: PathStep | null, next: PathStep | null} {
    let nextIndex = -1
    let readyIndex = -1
    steps.forEach((step, index) => {
        if (isStepReady(step)) {
            readyIndex = index
            nextIndex = -1
        } else if (step.glimpsed()) {
            nextIndex = index
        }
    })
    if (nextIndex >= 0 && readyIndex < nextIndex - 1) readyIndex = -1
    return {ready: steps[readyIndex] ?? null, next: steps[nextIndex] ?? null}
}
