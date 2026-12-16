// The compact header on phones: title, pause button, coins, net per day,
// age and a life bar. Header.tsx holds the same numbers behind ids (tests
// and wider screens use those), so this uses classes only.

import { useRef } from "react"
import { daysToYears, getLifespan } from "../game/rules.ts"
import { getDay, getExpense, getIncome, getNet, isLifeOver } from "../game/engine.ts"
import { togglePause } from "./actions.ts"
import { gameData } from "../game/state.ts"
import { sameData, useGameValue } from "./gameStore.ts"
import { FormattedCoins } from "./CoinParts.tsx"
import { formatCoins } from "./format.ts"
import { getLifeShare } from "./life.ts"
import { useFillBar } from "./fillBar.ts"
import { VowBanner } from "./VowBanner.tsx"
import { PathStrip } from "./PathStrip.tsx"

const signColors: Record<string, string> = {"+": "var(--pk-gain)", "-": "var(--pk-loss)", "": "var(--pk-text-muted)"}

// Everything the phone header shows, so it renders only when some of it changes
function getView() {
    const income = getIncome()
    const expense = getExpense()
    return {
        paused: gameData.paused,
        coins: formatCoins(gameData.coins),
        net: formatCoins(getNet()),
        sign: income > expense ? "+" : expense > income ? "-" : "",
        age: daysToYears(gameData.days),
        lifespan: daysToYears(getLifespan()),
        day: getDay(),
        lifeOver: isLifeOver(),
    }
}

// How far through its life the character is, for the life bar
function getLifeBarShare(): number {
    return getLifeShare(gameData.days)
}

// onOpenAmulet: opens the Amulet tab, for the Path strip
export function PhoneHeader({onOpenAmulet}: {onOpenAmulet: () => void}) {
    const {paused, coins, net, sign, age, lifespan, day, lifeOver} = useGameValue(getView, sameData)
    const lifeFill = useRef<HTMLDivElement>(null)
    useFillBar(lifeFill, getLifeBarShare)
    return (
        <header className="phone-header">
            <div className="phone-header-row">
                <span className="phone-header-title">Progress Knight</span>
                <button type="button" className="phone-header-pause" aria-label={paused ? "Play" : "Pause"} onClick={togglePause}>
                    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        {paused ? <path d="M7 5l12 7-12 7z" /> : <path d="M8 5v14M16 5v14" />}
                    </svg>
                </button>
            </div>
            <div className="phone-header-row">
                <span className="phone-header-coins"><FormattedCoins parts={coins} /></span>
                <span className="phone-header-net">
                    <span style={{color: signColors[sign]}}>{sign}</span><FormattedCoins parts={net} />/ day
                </span>
            </div>
            <div className="phone-header-row phone-header-muted">
                <span>Age <b>{age}</b> · Day <b>{day}</b></span>
                <span>Lifespan {lifespan}</span>
            </div>
            <div className="life-bar" role="img" aria-label={"Age " + age + " of " + lifespan}>
                <div className="life-bar-fill" ref={lifeFill}></div>
            </div>
            <VowBanner ids={false} />
            <PathStrip ids={false} onOpenAmulet={onOpenAmulet} />
            {lifeOver && <div className="phone-header-death">Age has caught up to you</div>}
        </header>
    )
}
