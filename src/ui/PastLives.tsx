// The Chronicle tab's history: one row per past life and a last row for the one
// being lived. A table from 640px up, compact cards on phones (css/styles.css).

import { memo, useState } from "react"
import { getBestOfLife, getLifeNumber, getLifePeakCoins, getTaskById } from "../game/engine.ts"
import { Job, Skill } from "../game/classes.ts"
import { gameData } from "../game/state.ts"
import type { Life, LifeBest, LifeEnd, Vow } from "../game/state.ts"
import { getTrial } from "../game/trials.ts"
import { tierNames } from "./vowText.ts"
import { sameData, useGameValue } from "./gameStore.ts"
import { classNames } from "./classNames.ts"
import { FormattedCoins } from "./CoinParts.tsx"
import { formatCoins } from "./format.ts"
import type { CoinPart } from "./format.ts"

// Past lives shown before "Show all"
const RECENT_LIVES = 10

// "Footman 31"; a task the game no longer has is "Unknown 31"
function bestText(best: LifeBest): string {
    return (getTaskById(best.id)?.name ?? "Unknown") + " " + best.level
}

// "Beggar's oath II"; a Trial the game no longer has is "Unknown vow"
function vowText(vow: Vow): string {
    const trial = getTrial(vow.trial)
    return trial ? trial.name + " " + tierNames[vow.tier] : "Unknown vow"
}

function endedText(life: Life): string {
    const age = "Age " + life.age + " · "
    if (life.vow?.kept) return age + "kept the vow of " + vowText(life.vow)
    return age + endTexts[life.end](life) + (life.vow ? " · " + vowText(life.vow) + " lapsed" : "")
}

const endTexts: Record<LifeEnd, (life: Life) => string> = {
    rebirth: () => "touched the eye",
    evil: life => "embraced evil (+" + life.evil.toFixed(1) + " evil)",
    pact: life => "signed the pact (+" + life.souls + (life.souls == 1 ? " soul)" : " souls)"),
    unmake: life => "unmade time (+" + life.echoes + (life.echoes == 1 ? " echo)" : " echoes)"),
    apotheosis: () => "ascended",
}

interface Row {
    key: string
    life: number
    job: string
    skill: string
    peak: CoinPart[]
    ended: string
    living: boolean
}

// A row for each life shown, the one being lived last; none before the first rebirth
function getRows(showAll: boolean): Row[] {
    if (gameData.lives.length == 0) return []
    const shown = showAll ? gameData.lives : gameData.lives.slice(-RECENT_LIVES)
    const rows: Row[] = shown.map(life => ({
        key: "past-" + life.life,
        life: life.life,
        job: bestText(life.job),
        skill: bestText(life.skill),
        peak: formatCoins(life.peakCoins),
        ended: endedText(life),
        living: false,
    }))
    const living = getLifeNumber()
    rows.push({
        key: "living",
        life: living,
        job: bestText(getBestOfLife(Job)),
        skill: bestText(getBestOfLife(Skill)),
        peak: formatCoins(getLifePeakCoins()),
        ended: gameData.vow ? "Living under " + vowText(gameData.vow) : "Living",
        living: true,
    })
    return rows
}

export const PastLives = memo(function PastLives() {
    const [showAll, setShowAll] = useState(false)
    const rows = useGameValue(() => getRows(showAll), sameData)
    const lives = useGameValue(() => gameData.lives.length)
    if (rows.length == 0) return null

    return (
        <section id="pastLives" className="past-lives" aria-labelledby="pastLivesLabel">
            <h2 id="pastLivesLabel" className="card-label">Past lives</h2>
            <div role="table" aria-labelledby="pastLivesLabel" className="past-table">
                <div role="row" className="past-row past-head">
                    <span role="columnheader">Life</span>
                    <span role="columnheader">Best job</span>
                    <span role="columnheader">Best skill</span>
                    <span role="columnheader">Peak purse</span>
                    <span role="columnheader">Ended</span>
                </div>
                {rows.map(row => (
                    <div role="row" key={row.key} className={classNames("past-row", row.living && "past-living")}>
                        <strong role="cell" className="past-life">{row.life}</strong>
                        <span className="past-detail">
                            <span role="cell" className="past-job">{row.job}</span>
                            <span role="cell" className="past-skill">{row.skill}</span>
                            <span role="cell" className="past-peak"><FormattedCoins parts={row.peak} /></span>
                        </span>
                        <span role="cell" className="past-ended">{row.ended}</span>
                    </div>
                ))}
            </div>
            {lives > RECENT_LIVES && (
                <button type="button" className="quiet-button past-more" aria-expanded={showAll}
                    onClick={() => setShowAll(!showAll)}>
                    {showAll ? "Show recent lives" : "Show all " + lives + " lives"}
                </button>
            )}
        </section>
    )
})
