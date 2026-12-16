// The Amulet's third rebirth: signing the Pact. Glimpsed, faded, once the
// player has embraced evil; ready once a life holds 2,500 evil at age 300.

import { getNextSoulEvil, getSoulEvil, getSoulGain, getTaskById, isPactReady, isUnlocked, isUnmakeReady, isVowFulfillable } from "../game/engine.ts"
import { namesById, skills, unlocks } from "../game/data.ts"
import { signPact } from "./actions.ts"
import { daysToYears, getLifespan } from "../game/rules.ts"
import type { Skill } from "../game/classes.ts"
import type { TaskRequirementSpec } from "../game/types.ts"
import { gameData } from "../game/state.ts"
import { sameData, shallowEqual, useGameValue } from "./gameStore.ts"
import { classNames } from "./classNames.ts"
import { PactStory } from "./AmuletStory.tsx"
import { CompactReset } from "./CompactReset.tsx"

// The gate, read from the "pact_evil" and "pact_age" unlocks in data.ts
const PACT_EVIL = (unlocks.find(unlock => unlock.id == "pact_evil")?.requires[0] as {evil: number}).evil
const PACT_AGE = (unlocks.find(unlock => unlock.id == "pact_age")?.requires[0] as {age: number}).age

// What Super immortality, which stretches lives past 300, needs: "Chairman 1,000"
const superImmortalityNeeds = (() => {
    const spec = skills.find(skill => skill.id == "super_immortality")?.requires[0] as TaskRequirementSpec
    return {name: namesById[spec.task], level: spec.level}
})()

// Whole numbers in full, "2,840", as the card compares them digit by digit
function format(value: number): string {
    return Math.floor(value).toLocaleString("en")
}

function plural(count: number, one: string, many: string): string {
    return count == 1 ? one : many
}

function getShown() {
    return {
        ready: isPactReady(),
        // Once evil has been embraced, the Pact is glimpsed (and stays so after signing)
        glimpsed: gameData.rebirthTwoCount + gameData.pactCount > 0,
    }
}

// folded: the story is folded away (AmuletStory.tsx), so the card has no
// telling of its own
export function PactCard({folded = false}: {folded?: boolean}) {
    const {ready, glimpsed} = useGameValue(getShown, shallowEqual)
    if (ready) return <PactReady folded={folded} />
    return <PactGlimpse hidden={!glimpsed} />
}

// The Pact as a compact row, once time has been unmade
export function PactRow() {
    const {ready} = useGameValue(getShown, shallowEqual)
    return ready ? <PactReadyRow /> : (
        <CompactReset id="pactRow" name="Sign the Pact" detail={"Hold " + format(PACT_EVIL) + " evil at age " + PACT_AGE}>
            <button type="button" id="pactButton" className="quiet-button" disabled>Sign the Pact</button>
        </CompactReset>
    )
}

function PactReadyRow() {
    const {souls, unmakeReady} = useGameValue(getReady, sameData)
    const gain = souls + " " + plural(souls, "soul", "souls")
    return (
        <CompactReset id="pactRow" name="Sign the Pact" detail={<b className="amulet-also-soul">+{gain}</b>}>
            <button type="button" id="pactButton" className={unmakeReady ? "quiet-button" : "amulet-cta"} onClick={signPact}>Sign now for {gain}</button>
        </CompactReset>
    )
}

function getReady() {
    const souls = getSoulGain()
    const from = getSoulEvil(souls)
    const next = getNextSoulEvil()
    return {
        souls,
        evil: Math.floor(gameData.evil),
        next,
        progress: Math.min(1, Math.max(0, (gameData.evil - from) / (next - from))),
        held: gameData.souls,
        pacts: gameData.pactCount,
        // A ready Unmake Time, or a vow ready to be fulfilled, takes the gold button
        unmakeReady: isUnmakeReady() || isVowFulfillable(),
    }
}

function PactReady({folded}: {folded: boolean}) {
    const {souls, evil, next, progress, held, pacts, unmakeReady} = useGameValue(getReady, sameData)
    const gain = souls + " " + plural(souls, "soul", "souls")
    return (
        <section id="pactCard" className="amulet-card amulet-wide">
            <div className="amulet-pact">
                <div className="amulet-pact-main">
                    <div className="amulet-card-head">
                        <SealEmblem />
                        <div className="amulet-card-title">
                            <span className="amulet-kicker amulet-kicker-soul">Rebirth III · ready</span>
                            <h2>Sign the Pact</h2>
                        </div>
                    </div>
                    {!folded && <div className="amulet-flavour"><PactStory /></div>}
                    <div className="amulet-ledger">
                        <div>
                            <h3 className="card-label">The pact takes</h3>
                            <ul>
                                <li>Evil, coins, levels and max levels</li>
                                <li>Everything the eye gave</li>
                            </ul>
                        </div>
                        <div>
                            <h3 className="card-label">You keep</h3>
                            <ul>
                                <li>Souls, which add a tenth each to the evil you gain</li>
                                <li>Past lives</li>
                            </ul>
                        </div>
                    </div>
                </div>
                <div className="amulet-pact-side">
                    <h3 className="card-label">This pact</h3>
                    <div className="amulet-gain"><strong id="pactGainDisplay">+{souls}</strong> <span>{plural(souls, "soul", "souls")}</span></div>
                    <div className="amulet-road">
                        <div className="amulet-road-line">
                            <span>Next soul at {format(next)} evil</span>
                            <span className="amulet-road-age"><strong>{format(evil)}</strong> / {format(next)}</span>
                        </div>
                        <div role="img" aria-label={format(evil) + " of " + format(next) + " evil to the next soul"} className="amulet-track amulet-track-soul">
                            <div style={{width: progress * 100 + "%"}}></div>
                        </div>
                    </div>
                    <p className="amulet-pact-note">Souls grow with the evil you hold. You hold {format(held)}.</p>
                    <button type="button" id="pactButton" className={unmakeReady ? "quiet-button" : "amulet-cta"} onClick={signPact}>Sign now for {gain}</button>
                    <p className="amulet-fine">Ends this life · {pacts} {plural(pacts, "pact", "pacts")} signed so far</p>
                </div>
            </div>
        </section>
    )
}

function getGlimpse() {
    const superImmortality = getTaskById("super_immortality") as Skill
    return {
        evil: Math.floor(gameData.evil),
        age: daysToYears(gameData.days),
        lifespan: daysToYears(getLifespan()),
        superUnlocked: isUnlocked("super_immortality"),
        superLevel: superImmortality.level,
        reward: getSoulGain(PACT_EVIL),
    }
}

function PactGlimpse({hidden}: {hidden: boolean}) {
    const {evil, age, lifespan, superUnlocked, superLevel, reward} = useGameValue(getGlimpse, shallowEqual)
    const roads = [
        {label: "Hold " + format(PACT_EVIL) + " evil", have: evil, need: PACT_EVIL},
        {label: "Reach age " + PACT_AGE, have: age, need: PACT_AGE},
    ]
    return (
        <section id="pactTeaser" className={classNames("amulet-card amulet-wide amulet-dim", hidden && "hidden")}>
            <div className="amulet-pact">
                <div className="amulet-pact-main">
                    <div className="amulet-card-head">
                        <SealEmblem />
                        <div className="amulet-card-title">
                            <span className="amulet-kicker">
                                <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>
                                Rebirth III
                            </span>
                            <h2>Sign the Pact</h2>
                        </div>
                    </div>
                    <p className="amulet-flavour">Trade the evil you hold for souls, which outlast it. Each soul adds a tenth to the evil you gain.</p>
                    {roads.map(({label, have, need}) => (
                        <div key={label} className="amulet-road">
                            <div className="amulet-road-line">
                                <span>{label}</span>
                                <span className="amulet-road-age"><strong>{format(have)}</strong> / {format(need)}</span>
                            </div>
                            <div role="img" aria-label={label + ": " + format(have) + " of " + format(need)} className="amulet-track amulet-track-soul">
                                <div style={{width: Math.min(1, have / need) * 100 + "%"}}></div>
                            </div>
                        </div>
                    ))}
                </div>
                <div className="amulet-pact-side">
                    <div className="amulet-hint">
                        <h3 className="card-label">The road there</h3>
                        {lifespan >= PACT_AGE ? (
                            <p>Your lifespan is {lifespan}, long enough to reach {PACT_AGE}.</p>
                        ) : (
                            <>
                                <p>Your lifespan is {lifespan}, short of {PACT_AGE}.</p>
                                <p className="amulet-hint-note">
                                    {superUnlocked
                                        ? <>Super immortality stretches it{superLevel > 0 ? "" : " once you train it"}.</>
                                        : <>Super immortality stretches it. It unlocks with <b>{superImmortalityNeeds.name} {format(superImmortalityNeeds.level)}</b>.</>}
                                </p>
                            </>
                        )}
                    </div>
                    <div className="amulet-reward amulet-reward-soul">
                        <span>Reward at {format(PACT_EVIL)} evil</span>
                        <strong>+{reward} {plural(reward, "soul", "souls")}</strong>
                    </div>
                </div>
            </div>
        </section>
    )
}

// A wax seal stamped with a five-pointed sigil; its scalloped rim turns slowly
function SealEmblem() {
    return (
        <svg role="img" aria-label="A wax seal stamped with a five-pointed sigil" width="56" height="56" viewBox="0 0 56 56" className="amulet-emblem">
            <g className="amulet-turn-back">
                <path d="M52.60 27.00 L52.09 28.35 L50.86 29.58 L49.56 30.66 L48.86 31.76 L49.01 33.05 L49.71 34.60 L50.29 36.23 L50.16 37.67 L49.12 38.67 L47.47 39.24 L45.84 39.65 L44.73 40.34 L44.31 41.57 L44.26 43.26 L44.08 44.99 L43.34 46.23 L41.96 46.68 L40.24 46.47 L38.58 46.14 L37.29 46.28 L36.37 47.20 L35.60 48.71 L34.68 50.19 L33.47 50.98 L32.04 50.79 L30.58 49.86 L29.23 48.83 L28.00 48.40 L26.77 48.83 L25.42 49.86 L23.96 50.79 L22.53 50.98 L21.32 50.19 L20.40 48.71 L19.63 47.20 L18.71 46.28 L17.42 46.14 L15.76 46.47 L14.04 46.68 L12.66 46.23 L11.92 44.99 L11.74 43.26 L11.69 41.57 L11.27 40.34 L10.16 39.65 L8.53 39.24 L6.88 38.67 L5.84 37.67 L5.71 36.23 L6.29 34.60 L6.99 33.05 L7.14 31.76 L6.44 30.66 L5.14 29.58 L3.91 28.35 L3.40 27.00 L3.91 25.65 L5.14 24.42 L6.44 23.34 L7.14 22.24 L6.99 20.95 L6.29 19.40 L5.71 17.77 L5.84 16.33 L6.88 15.33 L8.53 14.76 L10.16 14.35 L11.27 13.66 L11.69 12.43 L11.74 10.74 L11.92 9.01 L12.66 7.77 L14.04 7.32 L15.76 7.53 L17.42 7.86 L18.71 7.72 L19.63 6.80 L20.40 5.29 L21.32 3.81 L22.53 3.02 L23.96 3.21 L25.42 4.14 L26.77 5.17 L28.00 5.60 L29.23 5.17 L30.58 4.14 L32.04 3.21 L33.47 3.02 L34.68 3.81 L35.60 5.29 L36.37 6.80 L37.29 7.72 L38.58 7.86 L40.24 7.53 L41.96 7.32 L43.34 7.77 L44.08 9.01 L44.26 10.74 L44.31 12.43 L44.73 13.66 L45.84 14.35 L47.47 14.76 L49.12 15.33 L50.16 16.33 L50.29 17.77 L49.71 19.40 L49.01 20.95 L48.86 22.24 L49.56 23.34 L50.86 24.42 L52.09 25.65 Z" className="amulet-soul-line" strokeWidth="1.6" strokeLinejoin="round"></path>
            </g>
            <circle cx="28" cy="28" r="17" className="amulet-soul-line" strokeWidth="1.6"></circle>
            <path d="M28.00 15.50 L35.35 38.11 L16.11 24.14 L39.89 24.14 L20.65 38.11 Z" className="amulet-soul-line" strokeWidth="1.4" strokeLinejoin="round"></path>
            <circle cx="28" cy="28" r="2.2" className="amulet-soul-fill"></circle>
            <path d="M28 45 Q31 50 28 54 Q25 50 28 45 Z" className="amulet-soul-fill"></path>
        </svg>
    )
}
