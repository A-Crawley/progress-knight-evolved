// The vow this life is lived under, in both headers: the Trial, its tier and
// how far the life is towards the goal. Once the goal is met, the gold
// Fulfil the vow button ends the life and keeps the tier.

import { isVowFulfillable } from "../game/engine.ts"
import { getVowTrial } from "../game/trials.ts"
import { gameData } from "../game/state.ts"
import { fulfilVow } from "./actions.ts"
import { shallowEqual, useGameValue } from "./gameStore.ts"
import { goalProgress, tierNames } from "./vowText.ts"

// Everything the banner shows, or null without a vow
function getView() {
    const trial = getVowTrial()
    if (!trial || !gameData.vow) return null
    return {
        name: trial.name,
        tier: tierNames[gameData.vow.tier],
        progress: goalProgress(trial.tiers[gameData.vow.tier].goal),
        fulfillable: isVowFulfillable(),
    }
}

// ids: the tablet header's banner has ids for tests; the phone's doesn't
export function VowBanner({ids}: {ids: boolean}) {
    const view = useGameValue(getView, shallowEqual)
    if (!view) return null
    return (
        <div className="vow-banner" id={ids ? "vowBanner" : undefined}>
            <span className="vow-text">
                <span className="vow-kicker">Under a vow</span>
                <span><b>{view.name}</b> {view.tier} · <span id={ids ? "vowProgress" : undefined}>{view.progress}</span></span>
            </span>
            {view.fulfillable && (
                <button type="button" id={ids ? "fulfilVowButton" : undefined} className="vow-fulfil" onClick={fulfilVow}>Fulfil the vow</button>
            )}
        </div>
    )
}
