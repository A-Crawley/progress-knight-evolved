// Everything the player can do that changes the game: each action calls the
// engine and then shows the result. Components call these instead of the
// engine, so every player action goes through one place.
//
// observeActions lets dev tools (the playthrough recorder, src/dev/) see each
// action as it happens. Nothing observes them in the game itself.

import { rebirthOne as engineRebirthOne, rebirthTwo as engineRebirthTwo, signPact as engineSignPact, unmakeTime as engineUnmakeTime,
    setAutoLearn as engineSetAutoLearn, setAutoPromote as engineSetAutoPromote, setAutoPurchase as engineSetAutoPurchase, setMisc, setPause, setProperty,
    setSkillSkipped as engineSetSkillSkipped, setBoundCategories as engineSetBoundCategories, setTask, setTimeWarping,
    bindVessel as engineBindVessel, raiseVessel as engineRaiseVessel, releaseVessel as engineReleaseVessel,
    setBoundContracts as engineSetBoundContracts, touchTheEyeUnderVow as engineTouchTheEyeUnderVow, fulfilVow as engineFulfilVow } from "../game/engine.ts"
import { clearSave, importSave as engineImportSave } from "../game/save.ts"
import { buyOffer as engineBuyOffer } from "../game/prestige.ts"
import { startStudy as engineStartStudy, stopStudy as engineStopStudy } from "../game/scriptorium.ts"
import { requestRender } from "./gameStore.ts"

// One player action and what it acted on
export type PlayerAction =
    | {type: "selectTask", name: string}
    | {type: "selectProperty", name: string}
    | {type: "toggleMisc", name: string}
    | {type: "togglePause"}
    | {type: "toggleTimeWarp"}
    | {type: "setAutoPromote", enabled: boolean}
    | {type: "setAutoLearn", enabled: boolean}
    | {type: "setAutoPurchase", enabled: boolean}
    | {type: "setSkillSkipped", name: string, skipped: boolean}
    | {type: "rebirthOne"}
    | {type: "touchTheEyeUnderVow", trial: string}
    | {type: "fulfilVow"}
    | {type: "rebirthTwo"}
    | {type: "signPact"}
    | {type: "unmakeTime"}
    | {type: "buyOffer", id: string}
    | {type: "setBoundCategories", categories: string[]}
    | {type: "bindVessel", slot: number, task: string}
    | {type: "raiseVessel", slot: number}
    | {type: "releaseVessel", slot: number}
    | {type: "setBoundContracts", ids: string[]}
    | {type: "startStudy", id: string}
    | {type: "stopStudy", id: string}
    | {type: "importSave"}
    | {type: "hardReset"}

// Sees an action before it runs and runs it with run(), exactly once
export type ActionObserver = (action: PlayerAction, run: () => void) => void

const runAction: ActionObserver = (_action, run) => run()
let observer: ActionObserver = runAction

// Replaces the observer; returns a function that puts the plain one back
export function observeActions(next: ActionObserver): () => void {
    observer = next
    return () => {
        if (observer == next) observer = runAction
    }
}

function act(action: PlayerAction, run: () => void): void {
    observer(action, run)
    requestRender()
}

export function selectTask(name: string): void {
    act({type: "selectTask", name}, () => setTask(name))
}

export function selectProperty(name: string): void {
    act({type: "selectProperty", name}, () => setProperty(name))
}

export function toggleMisc(name: string): void {
    act({type: "toggleMisc", name}, () => setMisc(name))
}

export function togglePause(): void {
    act({type: "togglePause"}, setPause)
}

export function toggleTimeWarp(): void {
    act({type: "toggleTimeWarp"}, setTimeWarping)
}

export function setAutoPromote(enabled: boolean): void {
    act({type: "setAutoPromote", enabled}, () => engineSetAutoPromote(enabled))
}

export function setAutoLearn(enabled: boolean): void {
    act({type: "setAutoLearn", enabled}, () => engineSetAutoLearn(enabled))
}

export function setAutoPurchase(enabled: boolean): void {
    act({type: "setAutoPurchase", enabled}, () => engineSetAutoPurchase(enabled))
}

export function setSkillSkipped(name: string, skipped: boolean): void {
    act({type: "setSkillSkipped", name, skipped}, () => engineSetSkillSkipped(name, skipped))
}

export function rebirthOne(): void {
    act({type: "rebirthOne"}, engineRebirthOne)
}

export function touchTheEyeUnderVow(trial: string): void {
    act({type: "touchTheEyeUnderVow", trial}, () => engineTouchTheEyeUnderVow(trial))
}

export function fulfilVow(): void {
    act({type: "fulfilVow"}, engineFulfilVow)
}

export function rebirthTwo(): void {
    act({type: "rebirthTwo"}, engineRebirthTwo)
}

export function signPact(): void {
    act({type: "signPact"}, engineSignPact)
}

export function unmakeTime(): void {
    act({type: "unmakeTime"}, engineUnmakeTime)
}

export function buyOffer(id: string): void {
    act({type: "buyOffer", id}, () => engineBuyOffer(id))
}

export function setBoundCategories(categories: string[]): void {
    act({type: "setBoundCategories", categories}, () => engineSetBoundCategories(categories))
}

export function bindVessel(slot: number, task: string): void {
    act({type: "bindVessel", slot, task}, () => engineBindVessel(slot, task))
}

export function raiseVessel(slot: number): void {
    act({type: "raiseVessel", slot}, () => engineRaiseVessel(slot))
}

export function releaseVessel(slot: number): void {
    act({type: "releaseVessel", slot}, () => engineReleaseVessel(slot))
}

export function setBoundContracts(ids: string[]): void {
    act({type: "setBoundContracts", ids}, () => engineSetBoundContracts(ids))
}

// Imports a save and reloads the page; returns why not if it can't
export function importSave(text: string): string | undefined {
    let error: string | undefined
    act({type: "importSave"}, () => {error = engineImportSave(text)})
    if (!error) location.reload()
    return error
}

// Deletes the save and starts again from nothing
export function hardReset(): void {
    act({type: "hardReset"}, clearSave)
    location.reload()
}

export function startStudy(id: string): void {
    act({type: "startStudy", id}, () => engineStartStudy(id))
}

export function stopStudy(id: string): void {
    act({type: "stopStudy", id}, () => engineStopStudy(id))
}
