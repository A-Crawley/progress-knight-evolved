// The Amulet tab's Trials of the Eye (trials.ts): a row for each Trial with
// its vow, the goal and boon of its next tier, and its tiers as three marks.
// An open Trial is taken on with a quiet "Touch the eye under this vow"
// button; one that hasn't opened yet is glimpsed with what opens it.

import { trials } from "../game/data.ts"
import { isUnlocked } from "../game/engine.ts"
import { getNextTier, getTiersKept, isTierOpen } from "../game/trials.ts"
import type { TrialDefinition } from "../game/types.ts"
import { gameData } from "../game/state.ts"
import { touchTheEyeUnderVow } from "./actions.ts"
import { sameData, useGameValue } from "./gameStore.ts"
import { classNames } from "./classNames.ts"
import { goalText, openingText, tierNames } from "./vowText.ts"

type TrialState = "open" | "glimpsed" | "living" | "kept"

interface TrialRow {
    id: string
    name: string
    vow: string
    tiers: number
    kept: number
    state: TrialState
    tier: string // the tier shown: the next one, or the last once all are kept
    goal: string
    boon: string
    opens: string
}

function getRow(trial: TrialDefinition): TrialRow {
    const kept = getTiersKept(trial.id)
    const next = getNextTier(trial)
    const shown = next ?? trial.tiers.length - 1
    const tier = trial.tiers[shown]
    let state: TrialState = "kept"
    if (next !== null) {
        if (gameData.vow?.trial == trial.id) state = "living"
        else state = isTierOpen(trial, next) ? "open" : "glimpsed"
    }
    return {
        id: trial.id,
        name: trial.name,
        vow: trial.vow,
        tiers: trial.tiers.length,
        kept,
        state,
        tier: tierNames[shown],
        goal: goalText(tier.goal),
        boon: next === null ? trial.tiers.map(tier => tier.boonText).join(" · ") : tier.boonText,
        opens: openingText(tier.opensAt),
    }
}

// Everything the section shows. It stays out of sight until Embrace evil is
// glimpsed, or a Trial has opened, so the Trials arrive with evil.
function getView() {
    const rows = trials.map(getRow)
    const shown = isUnlocked("dark_glimpse") || rows.some(row => row.state != "glimpsed")
    // A vow is taken by touching the eye, so only once the eye is ready
    return {rows: shown ? rows : [], eyeReady: isUnlocked("rebirth_note_2")}
}

export function Trials() {
    const {rows, eyeReady} = useGameValue(getView, sameData)
    if (rows.length == 0) return null
    const keptCount = rows.reduce((sum, row) => sum + row.kept, 0)
    const tierCount = rows.reduce((sum, row) => sum + row.tiers, 0)
    return (
        <section id="trials" className="trials" aria-labelledby="trialsLabel">
            <h2 id="trialsLabel" className="card-label">
                Trials of the Eye<span className="trials-count">{keptCount} of {tierCount} tiers kept</span>
            </h2>
            <p className="trials-intro">
                Live one life under a vow. Reach its goal and fulfil the vow to keep a boon for good. If the life ends first, you lose nothing but that life.
            </p>
            <ul className="trial-list">
                {rows.map(row => (
                    <li key={row.id} className={classNames("trial", "trial-" + row.state)}>
                        <div className="trial-head">
                            <span className="trial-name">{row.name}</span>
                            <TierMarks tiers={row.tiers} kept={row.kept} />
                        </div>
                        <span className="trial-vow">{row.vow}</span>
                        <dl className="trial-terms">
                            <div><dt>{row.state == "kept" ? "Kept" : "Tier " + row.tier + " goal"}</dt><dd>{row.state == "kept" ? "Every tier" : row.goal}</dd></div>
                            <div><dt>{row.state == "kept" ? "Boons" : "Boon"}</dt><dd className="trial-boon">{row.boon}</dd></div>
                        </dl>
                        <TrialAction row={row} eyeReady={eyeReady} />
                    </li>
                ))}
            </ul>
        </section>
    )
}

function TrialAction({row, eyeReady}: {row: TrialRow, eyeReady: boolean}) {
    if (row.state == "kept") return null
    if (row.state == "glimpsed") return <span className="trial-note">Opens at {row.opens}</span>
    if (row.state == "living") return <span className="trial-note trial-living">Living under this vow</span>
    return (
        <button type="button" className="quiet-button trial-take" disabled={!eyeReady}
            aria-label={"Touch the eye under the vow of " + row.name} onClick={() => touchTheEyeUnderVow(row.id)}>
            Touch the eye under this vow
        </button>
    )
}

// One small square per tier: gold once kept, outlined while still to come
function TierMarks({tiers, kept}: {tiers: number, kept: number}) {
    return (
        <span className="tier-marks" role="img" aria-label={kept + " of " + tiers + (tiers == 1 ? " tier" : " tiers") + " kept"}>
            {Array.from({length: tiers}, (_, index) => (
                <span key={index} className={classNames("tier-mark", index < kept && "tier-kept")}></span>
            ))}
        </span>
    )
}
