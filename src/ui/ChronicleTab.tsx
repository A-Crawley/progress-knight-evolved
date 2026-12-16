// The Chronicle tab: what the player's lives have left behind, their
// achievements and the lives themselves.

import { getLifeNumber } from "../game/engine.ts"
import { Achievements } from "./Achievements.tsx"
import { PastLives } from "./PastLives.tsx"

// From the first reset: there is a past life to show
export function isChronicleTabShown(): boolean {
    return getLifeNumber() > 1
}

export function ChronicleTab() {
    return (
        <div className="tab-page chronicle">
            <header className="amulet-head">
                <h1 className="page-title">Chronicle</h1>
                <p className="amulet-subtitle">What your lives have left behind.</p>
            </header>
            <Achievements />
            <PastLives />
        </div>
    )
}
