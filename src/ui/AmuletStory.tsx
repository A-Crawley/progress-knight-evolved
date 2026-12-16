// The amulet's story: the notes of the 25th and 45th birthdays and each
// rebirth's telling. Until the first Embrace evil they sit on the Amulet's
// cards, since they teach the first two resets; after it they fold into
// "The amulet's story" at the foot of the tab.

import { isPactReady, isUnmakeReady } from "../game/engine.ts"
import { unlocks } from "../game/data.ts"
import { gameData } from "../game/state.ts"
import { shallowEqual, useGameValue } from "./gameStore.ts"

// The ages of the Pact's and Unmake Time's gates (data.ts)
const ageOf = (id: string) => (unlocks.find(unlock => unlock.id == id)?.requires[0] as {age: number}).age
const PACT_AGE = ageOf("pact_age")
const UNMAKE_AGE = ageOf("unmake_age")

// After the first Embrace evil (or any reset above it) the story folds away
export function isStoryFolded(): boolean {
    return gameData.rebirthTwoCount + gameData.pactCount + gameData.unmakeCount > 0
}

export function BirthdayStory() {
    return (
        <p>
            You stumble across a strange looking amulet on your 25th birthday. It does not look like
            it has any worth on the market given that it&apos;s made from cheap-looking copper. However, you
            feel a weird urge to keep the amulet, so you slip it into your pocket for safekeeping.
        </p>
    )
}

export function ShiverStory({id, hidden}: {id?: string, hidden?: boolean}) {
    return (
        <p id={id} className={hidden ? "hidden" : undefined}>
            On your 45th birthday, you feel the amulet shiver uncontrollably in your pocket. You take it
            out and the constant shivering suddenly stops. More to your bizarre surprise, you notice
            a strange etching on the centre of the amulet.
        </p>
    )
}

export function EyeStory() {
    return (
        <>
            <p>
                On your 65th birthday, you once again encounter the strange, unexplained shivering from your
                amulet. But this time, a living eyeball emerges from the centre. Although terribly frightened,
                you realise you do not have many years to live left anyway so you consider touching the eye
                to see what happens.
            </p>
            <p>
                By touching the eyeball, you will be reborn and have to restart life again, losing all your levels and coins.
                However, you will gain <b>xp multipliers</b> for your jobs and skills equivalent to: <b>1 + the max level of the skill or job / 10.</b>{" "}
                This means you will learn everything again much more quickly than you did in your previous life. <span className="amulet-evil-hint">
                    Something tells you that the amulet might transform even further after living for <b>2 whole centuries</b>...</span>
            </p>
        </>
    )
}

export function EvilStory() {
    return (
        <>
            <p>
                Your gut instinct was right. The moment you hit the grand age of 200, you hear an ominous hum coming from the amulet.
                A mouth emerges from its surface and begins to cackle, and proceeds to say: &quot;So you&apos;ve made it this far... Are you ready to embrace evil?&quot;
            </p>
            <p>
                If you decide to embrace evil, all of your levels, coins and even max levels will be reset.
                You will be reborn as a fresh slate. However, you will unlock a new line of skills and gain <b>evil</b>,
                which will heavily impact your future lives.
            </p>
        </>
    )
}

export function PactStory() {
    return <p>At {PACT_AGE} the mouth stops laughing. A ledger opens across the amulet&apos;s face, one line left blank for your name.</p>
}

export function UnmakeStory() {
    return <p>At {UNMAKE_AGE} the ledger closes. An hourglass rises through the seal, its sand running upward, and every pact you signed begins to come undone.</p>
}

// How far the story has gone: the Pact's and Unmake Time's parts once
// each has been ready or done
function getReached() {
    return {
        pact: gameData.pactCount > 0 || isPactReady(),
        unmake: gameData.unmakeCount > 0 || isUnmakeReady(),
    }
}

// The folded story, closed until opened
export function AmuletStoryFold() {
    const {pact, unmake} = useGameValue(getReached, shallowEqual)
    return (
        <details id="amuletStory" className="amulet-story-fold">
            <summary>The amulet&apos;s story</summary>
            <div className="amulet-story amulet-flavour">
                <BirthdayStory />
                <ShiverStory />
                <EyeStory />
                <EvilStory />
                {pact && <PactStory />}
                {unmake && <UnmakeStory />}
            </div>
        </details>
    )
}
