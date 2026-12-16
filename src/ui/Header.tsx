// The header from tablet width up: the title, how far through its life the
// character is, the game speed and the pause button. Phones have
// PhoneHeader instead (this one is hidden under 640px).

import { useRef } from "react"
import { daysToYears, getEchoSpeed, getGameSpeed, getLifespan } from "../game/rules.ts"
import { getDay, isLifeOver } from "../game/engine.ts"
import { togglePause } from "./actions.ts"
import { gameData } from "../game/state.ts"
import { sameData, useGameValue } from "./gameStore.ts"
import { classNames } from "./classNames.ts"
import { getLifeShare } from "./life.ts"
import { useFillBar } from "./fillBar.ts"
import { VowBanner } from "./VowBanner.tsx"
import { PathStrip } from "./PathStrip.tsx"

// Everything the header shows, so it renders only when some of it changes
function getView() {
    const lifeOver = isLifeOver()
    // getGameSpeed() would also clamp the age to the lifespan, and picking
    // values out never changes the game state
    const speed = lifeOver ? 0 : getGameSpeed()
    return {
        age: daysToYears(gameData.days),
        lifespan: daysToYears(getLifespan()),
        day: getDay(),
        speed: gameData.paused ? "Paused" : speed > 0 ? Number(speed.toFixed(2)) + " days / sec" : "",
        // Echoes' share of that speed, while the life is young enough for it
        echoBoost: speed > 0 && getEchoSpeed() > 1 ? "×" + Number(getEchoSpeed().toFixed(2)) + " from echoes" : "",
        paused: gameData.paused,
        lifeOver,
    }
}

// How far through its life the character is, for the life bar
function getLifeBarShare(): number {
    return getLifeShare(gameData.days)
}

// onOpenAmulet: opens the Amulet tab, for the Path strip
export function Header({onOpenAmulet}: {onOpenAmulet: () => void}) {
    const {age, lifespan, day, speed, echoBoost, paused, lifeOver} = useGameValue(getView, sameData)
    const lifeFill = useRef<HTMLDivElement>(null)
    useFillBar(lifeFill, getLifeBarShare)
    return (
        <header className="site-header">
            <div className="site-header-inner">
                <div className="wordmark-block">
                    <h1 className="wordmark">Progress Knight</h1>
                    <span className="wordmark-tag">Evolved</span>
                </div>
                <div className="life-block">
                    <div className="life-block-row">
                        <span className="life-age">Age <b id="ageDisplay">{age}</b> · Day <b id="dayDisplay">{day}</b></span>
                        <span className="life-left"><b>{Math.max(0, lifespan - age)} years</b> left of <span id="lifespanDisplay">{lifespan}</span></span>
                    </div>
                    <div className="life-bar" role="img" aria-label={"Life progress: age " + age + " of " + lifespan}>
                        <div className="life-bar-fill" ref={lifeFill}></div>
                    </div>
                </div>
                <div className="speed-block">
                    <span className="speed-text">
                        {speed}
                        {echoBoost && <> · <span id="echoSpeedDisplay" className="stat-echo">{echoBoost}</span></>}
                    </span>
                    <button type="button" id="pauseButton" className="w3-button button header-pause" onClick={togglePause}>
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            {paused ? <path d="M7 5l12 7-12 7z" /> : <path d="M9 5v14M15 5v14" />}
                        </svg>
                        {paused ? "Play" : "Pause"}
                    </button>
                </div>
                <VowBanner ids={true} />
                <PathStrip ids={true} onOpenAmulet={onOpenAmulet} />
                <div id="deathText" className={classNames("header-death", !lifeOver && "hidden")}>
                    <div className="header-death-title">Age has caught up to you</div>
                    <div>Your age has met your lifespan, use the amulet to rebirth before you pass away</div>
                </div>
            </div>
        </header>
    )
}
