// The Amulet's fourth rebirth: unmaking time. Glimpsed, faded, once the
// player has signed the Pact; ready once a life holds 100 souls at age 500.

import { getEchoGain, getLongestLife, isUnmakeReady, isVowFulfillable } from "../game/engine.ts"
import { unlocks } from "../game/data.ts"
import { unmakeTime } from "./actions.ts"
import { daysToYears, ECHO_YEARS, getEchoSpeedMultiplier } from "../game/rules.ts"
import { gameData } from "../game/state.ts"
import { sameData, shallowEqual, useGameValue } from "./gameStore.ts"
import { classNames } from "./classNames.ts"
import { UnmakeStory } from "./AmuletStory.tsx"

// The gate, read from the "unmake_souls" and "unmake_age" unlocks in data.ts
const UNMAKE_SOULS = (unlocks.find(unlock => unlock.id == "unmake_souls")?.requires[0] as {souls: number}).souls
const UNMAKE_AGE = (unlocks.find(unlock => unlock.id == "unmake_age")?.requires[0] as {age: number}).age

// Whole numbers in full, "1,046"
function format(value: number): string {
    return Math.floor(value).toLocaleString("en")
}

function echoes(count: number): string {
    return count == 1 ? "echo" : "echoes"
}

// Echoes' passive with this many echoes held: "The first 200 years pass ×2.5 faster"
function passive(held: number): string {
    return "The first " + ECHO_YEARS + " years pass ×" + Number(getEchoSpeedMultiplier(held).toFixed(1)) + " faster"
}

function getShown() {
    return {
        ready: isUnmakeReady(),
        // Once the Pact has been signed, Unmake Time is glimpsed (and stays so after unmaking)
        glimpsed: gameData.pactCount + gameData.unmakeCount > 0,
    }
}

// folded: the story is folded away (AmuletStory.tsx)
export function UnmakeCard({folded = false}: {folded?: boolean}) {
    const {ready, glimpsed} = useGameValue(getShown, shallowEqual)
    if (ready) return <UnmakeReady folded={folded} />
    // At the head of the folded Amulet the glimpse takes the whole row
    return <UnmakeGlimpse hidden={!glimpsed} wide={folded} />
}

function getReady() {
    return {
        gain: getEchoGain(),
        longest: getLongestLife(),
        unmade: gameData.unmakeCount,
        held: gameData.echoes,
        // A vow ready to be fulfilled takes the gold button
        vowReady: isVowFulfillable(),
    }
}

function UnmakeReady({folded}: {folded: boolean}) {
    const {gain, longest, unmade, held, vowReady} = useGameValue(getReady, sameData)
    return (
        <section id="unmakeCard" className="amulet-card amulet-wide">
            <div className="amulet-pact">
                <div className="amulet-pact-main">
                    <div className="amulet-card-head">
                        <HourglassEmblem />
                        <div className="amulet-card-title">
                            <span className="amulet-kicker amulet-kicker-echo">Rebirth IV · ready</span>
                            <h2>Unmake Time</h2>
                        </div>
                    </div>
                    {!folded && <div className="amulet-flavour"><UnmakeStory /></div>}
                    <div className="amulet-ledger">
                        <div>
                            <h3 className="card-label">Unmaking takes</h3>
                            <ul>
                                <li>Souls and Contracts</li>
                                <li>Everything the pact took</li>
                            </ul>
                        </div>
                        <div>
                            <h3 className="card-label">You keep</h3>
                            <ul>
                                <li>Echoes</li>
                                <li>Past lives</li>
                            </ul>
                        </div>
                    </div>
                </div>
                <div className="amulet-pact-side">
                    <h3 className="card-label">This unmaking</h3>
                    <div className="amulet-gain amulet-gain-echo"><strong id="unmakeGainDisplay">+{gain}</strong> <span>{echoes(gain)}</span></div>
                    {/* With the echoes held after unmaking */}
                    <p id="unmakePassive" className="amulet-passive">{passive(held + gain)} in every life.</p>
                    <p className="amulet-pact-note">
                        Echoes grow with your longest life since time was last unmade, {format(longest)} years. Souls past the gate add none, and are lost when time is unmade.
                    </p>
                    <button type="button" id="unmakeButton" className={vowReady ? "quiet-button" : "amulet-cta"} onClick={unmakeTime}>Unmake now for {gain} {echoes(gain)}</button>
                    <p className="amulet-fine">Ends this life · unmade {unmade} {unmade == 1 ? "time" : "times"} so far</p>
                </div>
            </div>
        </section>
    )
}

function getGlimpse() {
    const age = daysToYears(gameData.days)
    return {
        souls: Math.floor(gameData.souls),
        age,
        // What unmaking would gain at the gate, with this cycle's longest life
        // or the gate's age, whichever is more
        reward: getEchoGain(Math.max(getLongestLife(), UNMAKE_AGE)),
        held: gameData.echoes,
    }
}

function UnmakeGlimpse({hidden, wide}: {hidden: boolean, wide: boolean}) {
    const {souls, age, reward, held} = useGameValue(getGlimpse, shallowEqual)
    const roads = [
        {label: "Hold " + format(UNMAKE_SOULS) + " souls", have: souls, need: UNMAKE_SOULS},
        {label: "Reach age " + UNMAKE_AGE, have: age, need: UNMAKE_AGE},
    ]
    return (
        <section id="unmakeTeaser" className={classNames("amulet-card amulet-dim", wide && "amulet-wide", hidden && "hidden")}>
            <div className="amulet-card-head">
                <HourglassEmblem />
                <div className="amulet-card-title">
                    <span className="amulet-kicker">
                        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>
                        Rebirth IV
                    </span>
                    <h2>Unmake Time</h2>
                </div>
            </div>
            <p className="amulet-flavour">Undo every pact you&apos;ve signed. What&apos;s left of them rings on as echoes, and echoes hurry the start of every life.</p>
            {roads.map(({label, have, need}) => (
                <div key={label} className="amulet-road">
                    <div className="amulet-road-line">
                        <span>{label}</span>
                        <span className="amulet-road-age"><strong>{format(have)}</strong> / {format(need)}</span>
                    </div>
                    <div role="img" aria-label={label + ": " + format(have) + " of " + format(need)} className="amulet-track amulet-track-echo">
                        <div style={{width: Math.min(1, have / need) * 100 + "%"}}></div>
                    </div>
                </div>
            ))}
            <div className="amulet-reward amulet-reward-echo">
                <span>Reward at {format(UNMAKE_SOULS)} souls</span>
                <strong>+{reward} {echoes(reward)}</strong>
            </div>
            <p id="unmakePassive" className="amulet-passive">{passive(held + reward)}</p>
        </section>
    )
}

// An hourglass with its sand running upward, inside a ring that turns
function HourglassEmblem() {
    return (
        <svg role="img" aria-label="An hourglass with its sand running upward" width="56" height="56" viewBox="0 0 56 56" className="amulet-emblem">
            <circle cx="28" cy="28" r="26" className="amulet-echo-line" strokeWidth="2"></circle>
            <g className="amulet-turn">
                <circle cx="28" cy="28" r="22" className="amulet-echo-line" strokeWidth="1" strokeDasharray="2 4" opacity="0.6"></circle>
            </g>
            <path d="M18 13 H38 M18 43 H38" className="amulet-echo-line" strokeWidth="2" strokeLinecap="round"></path>
            <path d="M20 14 Q20 24 28 28 Q36 24 36 14 Z M20 42 Q20 32 28 28 Q36 32 36 42 Z" className="amulet-echo-line" strokeWidth="1.5" strokeLinejoin="round"></path>
            <path d="M22.5 16 Q28 19 33.5 16 Q33 22 28 25.5 Q23 22 22.5 16 Z" className="amulet-echo-fill"></path>
            <path d="M28 27 V36" className="amulet-echo-line amulet-sand" strokeWidth="1.4" strokeDasharray="1 2"></path>
            <path d="M24 41 Q28 37.5 32 41 Z" className="amulet-echo-fill" opacity="0.6"></path>
        </svg>
    )
}
