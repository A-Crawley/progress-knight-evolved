// The Amulet tab: the rebirths, and the story told as the player ages.

import type { CSSProperties } from "react"
import { headerRowColors, jobBaseData, namesById, skills } from "../game/data.ts"
import { getEvilGain, getTaskById, getVowToRepeat, isPactReady, isUnlocked, isUnmakeReady, isVowFulfillable } from "../game/engine.ts"
import { getNextTier } from "../game/trials.ts"
import { rebirthOne, rebirthTwo, touchTheEyeUnderVow } from "./actions.ts"
import { tierNames } from "./vowText.ts"
import { daysToYears, getLifespan, getMaxLevelMultiplier } from "../game/rules.ts"
import type { Skill } from "../game/classes.ts"
import type { TaskRequirementSpec } from "../game/types.ts"
import { gameData } from "../game/state.ts"
import { sameData, shallowEqual, useGameValue } from "./gameStore.ts"
import { classNames } from "./classNames.ts"
import { format, formatMultiplier } from "./format.ts"
import { PactCard, PactRow } from "./PactCard.tsx"
import { UnmakeCard } from "./UnmakeCard.tsx"
import { AmuletStoryFold, BirthdayStory, EvilStory, EyeStory, ShiverStory, isStoryFolded } from "./AmuletStory.tsx"
import { CompactReset } from "./CompactReset.tsx"

// The ages that Rebirth I and II wait for (the "rebirth_note_2" and
// "rebirth_note_3" unlocks in data.ts)
const EYE_AGE = 65
const EVIL_AGE = 200

// What Immortality needs, read from the data: "Apprentice mage 10, through
// the Arcane Association"
const immortalityNeeds = (() => {
    const spec = skills.find(skill => skill.id == "immortality")?.requires[0] as TaskRequirementSpec
    const name = namesById[spec.task]
    // "The Arcane Association" reads as "the Arcane Association" mid-sentence
    return {name, level: spec.level, place: "the " + jobBaseData[name].category.replace(/^The /, "")}
})()

// Everything the tab shows, so it renders only when some of it changes
function getView() {
    return {
        note1: isUnlocked("rebirth_note_1"),
        eyeReady: isUnlocked("rebirth_note_2"),
        evilReady: isUnlocked("rebirth_note_3"),
        teaserShown: isUnlocked("arcane_glimpse"),
        // The tasks that would give the biggest multipliers after touching the eye:
        // a rebirth keeps the highest level reached, and the multiplier is 1 + that / 10
        // (more with Lingering memories)
        bonuses: Object.values(gameData.taskData)
            .map(task => {
                const max = Math.max(task.maxLevel, task.level)
                return {name: task.name, category: task.baseData.category, max, gain: getMaxLevelMultiplier(max)}
            })
            .filter(bonus => bonus.max > 0)
            .sort((a, b) => b.max - a.max)
            .slice(0, 4),
        rebirths: gameData.rebirthOneCount,
        evilGain: getEvilGain().toFixed(1),
        // A ready Pact or Unmake Time, or a vow ready to be fulfilled, takes
        // the gold button
        higherReady: isPactReady() || isUnmakeReady() || isVowFulfillable(),
        underVow: gameData.vow !== null,
        repeat: getRepeat(),
        folded: isStoryFolded(),
        // A lower reset turns compact once a layer above it has been done
        evilCompact: gameData.pactCount + gameData.unmakeCount > 0,
        pactCompact: gameData.unmakeCount > 0,
    }
}

// With Vow keeper, the Trial to take again and the tier it would be:
// {id: "ascetic", label: "Ascetic II"}
function getRepeat() {
    const trial = getVowToRepeat()
    if (!trial) return null
    const tier = getNextTier(trial) ?? 0
    return {id: trial.id, label: trial.name + " " + tierNames[tier]}
}

export function AmuletTab() {
    const {note1, eyeReady, evilReady, teaserShown, bonuses, rebirths, evilGain, higherReady, underVow, repeat, folded, evilCompact, pactCompact} = useGameValue(getView, sameData)
    const eye = {eyeReady, bonuses, rebirths, higherReady, underVow, repeat}

    const head = (
        <header className="amulet-head">
            <h1 className="amulet-title">The Amulet</h1>
            <p className="amulet-subtitle">Every life leaves something behind. Choose when to let this one go.</p>
        </header>
    )

    // Before the first Embrace evil: the story, then the resets lowest first
    if (!folded) return (
        <div className="amulet">
            {head}
            <div className="amulet-story">
                <BirthdayStory />
                <ShiverStory id="rebirthNote1" hidden={!note1} />
            </div>
            <div className="amulet-cards">
                <EyeCard {...eye} />
                <EvilCard evilReady={evilReady} evilGain={evilGain} story />

                {/* Kept back until magic has been glimpsed, as it talks about it */}
                <EvilTeaser hidden={evilReady || !teaserShown} />

                <PactCard />

                <UnmakeCard />
            </div>
        </div>
    )

    // After it: the highest layer first, the resets below a layer already
    // done as compact rows, and the story folded away
    return (
        <div className="amulet">
            {head}
            <div className="amulet-cards">
                <UnmakeCard folded />
                {!pactCompact && <PactCard folded />}
                {!evilCompact && <>
                    <EvilCard evilReady={evilReady} evilGain={evilGain} story={false} />
                    <EvilTeaser hidden={evilReady} />
                </>}
                <section className="amulet-wide amulet-also" aria-labelledby="amuletAlsoLabel">
                    <h2 id="amuletAlsoLabel" className="card-label">Also</h2>
                    <ul>
                        {pactCompact && <PactRow />}
                        {evilCompact && (
                            <CompactReset id="evilRow" name="Embrace evil" detail={evilReady
                                ? <b className="amulet-also-evil">+<span id="evilGainDisplay">{evilGain}</span> evil</b>
                                : "At age " + EVIL_AGE}>
                                <button type="button" id="rebirthTwoButton" className="quiet-button amulet-evil-button"
                                    disabled={!evilReady} onClick={rebirthTwo}>Embrace evil</button>
                            </CompactReset>
                        )}
                        <EyeRow {...eye} />
                    </ul>
                    {underVow && <p id="vowLapseNote" className="amulet-fine">Touching the eye now lets your vow lapse.</p>}
                </section>
            </div>
            <AmuletStoryFold />
        </div>
    )
}

type EyeProps = Pick<ReturnType<typeof getView>, "eyeReady" | "bonuses" | "rebirths" | "higherReady" | "underVow" | "repeat">

// Rebirth I, as a card
function EyeCard({eyeReady, bonuses, rebirths, higherReady, underVow, repeat}: EyeProps) {
    return (
        <section id="rebirthNote2" className={classNames("amulet-card", !eyeReady && "hidden")}>
            <div className="amulet-card-head">
                <div className="amulet-ripple">
                    <EyeEmblem />
                </div>
                <div className="amulet-card-title">
                    <span className="amulet-kicker amulet-kicker-gold">Rebirth I · ready</span>
                    <h2>Touch the eye</h2>
                </div>
            </div>
            <div className="amulet-flavour">
                <EyeStory />
            </div>
            <div className="amulet-bonuses">
                <h3 className="card-label">Strongest bonuses next life</h3>
                {bonuses.length == 0 && <p className="amulet-none">Nothing yet. Level up a job or a skill and it shows here.</p>}
                {bonuses.map(({name, category, max, gain}) => (
                    <div key={name} className="amulet-bonus"
                        style={{"--cat": headerRowColors[category as keyof typeof headerRowColors]} as CSSProperties}>
                        <span aria-hidden="true" className="amulet-swatch"></span>
                        <span className="amulet-bonus-name">{name}</span>
                        <span className="amulet-bonus-max">max {format(max)}</span>
                        <strong className="amulet-bonus-gain">{formatMultiplier(gain)}</strong>
                    </div>
                ))}
            </div>
            <button type="button" id="rebirthOneButton" className={higherReady ? "quiet-button" : "amulet-cta"}
                onClick={rebirthOne}>Touch the eye</button>
            {repeat && <button type="button" id="vowKeeperButton" className="quiet-button"
                onClick={() => touchTheEyeUnderVow(repeat.id)}>Touch the eye under the vow of {repeat.label}</button>}
            <p className="amulet-fine">
                Resets coins, age, levels and items · {rebirths} {rebirths == 1 ? "rebirth" : "rebirths"} so far
            </p>
            {underVow && <p id="vowLapseNote" className="amulet-fine">Touching the eye now lets your vow lapse.</p>}
        </section>
    )
}

// Rebirth I, as a compact row: the strongest bonus it would give
function EyeRow({eyeReady, bonuses, higherReady, repeat}: EyeProps) {
    const best = bonuses[0]
    const detail = !eyeReady ? "At age " + EYE_AGE
        : best ? <>Strongest bonus <b className="amulet-also-gain">{formatMultiplier(best.gain)}</b> · {best.name}</>
        : "No bonuses yet"
    return (
        <CompactReset id="eyeRow" name="Touch the eye" detail={detail}>
            <button type="button" id="rebirthOneButton" className={higherReady || !eyeReady ? "quiet-button" : "amulet-cta"}
                disabled={!eyeReady} onClick={rebirthOne}>Touch the eye</button>
            {repeat && <button type="button" id="vowKeeperButton" className="quiet-button"
                disabled={!eyeReady} onClick={() => touchTheEyeUnderVow(repeat.id)}>Touch the eye under the vow of {repeat.label}</button>}
        </CompactReset>
    )
}

// Rebirth II, as a card. story: with its telling, before the story folds.
function EvilCard({evilReady, evilGain, story}: {evilReady: boolean, evilGain: string, story: boolean}) {
    return (
        <section id="rebirthNote3" className={classNames("amulet-card", !evilReady && "hidden")}>
            <div className="amulet-card-head">
                <EvilEmblem />
                <div className="amulet-card-title">
                    <span className="amulet-kicker amulet-kicker-evil">Rebirth II · ready</span>
                    <h2>Embrace evil</h2>
                </div>
            </div>
            {story && <div className="amulet-flavour"><EvilStory /></div>}
            <div className="amulet-reward">
                <span>Reward</span>
                <strong className="amulet-throb">+<span id="evilGainDisplay">{evilGain}</span> evil</strong>
            </div>
            <button type="button" id="rebirthTwoButton" className="quiet-button amulet-evil-button"
                onClick={rebirthTwo}>Embrace evil</button>
        </section>
    )
}

// Rebirth II before it's reachable: how far along the road to age 200 the
// player is, and what stretches the lifespan that far
function getTeaser() {
    const immortality = getTaskById("immortality") as Skill
    return {
        age: daysToYears(gameData.days),
        lifespan: daysToYears(getLifespan()),
        stretched: immortality.level > 0,
        stretch: immortality.getEffect().toFixed(1),
        immortalityUnlocked: isUnlocked("immortality"),
        evilGain: getEvilGain().toFixed(1),
    }
}

function EvilTeaser({hidden}: {hidden: boolean}) {
    const {age, lifespan, stretched, stretch, immortalityUnlocked, evilGain} = useGameValue(getTeaser, shallowEqual)
    const progress = Math.min(1, age / EVIL_AGE)
    return (
        <section id="rebirthTeaser" className={classNames("amulet-card amulet-locked", hidden && "hidden")}>
            <div className="amulet-card-head">
                <EvilEmblem />
                <div className="amulet-card-title">
                    <span className="amulet-kicker">
                        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>
                        Rebirth II
                    </span>
                    <h2>Embrace evil</h2>
                </div>
            </div>
            {[12, 27, 44, 61, 76, 90].map((left, index) => (
                <span key={left} aria-hidden="true" className={classNames("amulet-ember", index % 2 == 1 && "small")}
                    style={{left: left + "%", animationDelay: [0, 1.6, 3.1, 0.8, 2.4, 3.8][index] + "s"}}></span>
            ))}
            <p className="amulet-flavour">Give up everything, max levels included, for evil, which powers Dark magic.</p>
            <div className="amulet-road">
                <div className="amulet-road-line">
                    <span>Reach age {EVIL_AGE}</span>
                    <span className="amulet-road-age"><strong>{age}</strong> / {EVIL_AGE}</span>
                </div>
                <div role="img" aria-label={"Age " + age + " of " + EVIL_AGE} className="amulet-track">
                    <div style={{width: progress * 100 + "%"}}></div>
                </div>
            </div>
            {lifespan < EVIL_AGE ? (
                <div className="amulet-hint">
                    <h3 className="card-label">The road there</h3>
                    <p>
                        {stretched
                            ? <>Immortality has stretched your lifespan to {lifespan}, <b>×{stretch}</b>.</>
                            : <>Your lifespan is {lifespan}. Immortality is what stretches it.</>}
                    </p>
                    <p className="amulet-hint-note">
                        {immortalityUnlocked
                            ? <>Keep training Immortality to reach {EVIL_AGE}.</>
                            : <>Immortality unlocks with <b>{immortalityNeeds.name} {immortalityNeeds.level}</b>, through {immortalityNeeds.place}.</>}
                    </p>
                </div>
            ) : (
                <div className="amulet-hint">
                    <h3 className="card-label">The road there</h3>
                    <p>Your lifespan is {lifespan}, long enough to reach {EVIL_AGE}.</p>
                </div>
            )}
            <div className="amulet-reward">
                <span>Reward</span>
                <strong className="amulet-throb">+{evilGain} evil</strong>
            </div>
        </section>
    )
}

// The eye on the amulet: it blinks and glances about (css/styles.css)
function EyeEmblem() {
    return (
        <svg role="img" aria-label="The amulet's eye, watching" width="56" height="56" viewBox="0 0 56 56" className="amulet-emblem">
            <defs><clipPath id="amulet-eye-clip"><path d="M12 28 Q28 13 44 28 Q28 43 12 28 Z"></path></clipPath></defs>
            <circle cx="28" cy="28" r="26" className="amulet-gold-line" strokeWidth="2"></circle>
            <circle cx="28" cy="28" r="21" className="amulet-gold-line" strokeWidth="1" opacity="0.5"></circle>
            <g className="amulet-lid">
                <path d="M12 28 Q28 13 44 28 Q28 43 12 28 Z" className="amulet-eye-white" strokeWidth="1.5"></path>
                <g clipPath="url(#amulet-eye-clip)">
                    <g className="amulet-iris">
                        <circle cx="28" cy="28" r="6.5" className="amulet-gold-fill"></circle>
                        <circle cx="28" cy="28" r="2.6" className="amulet-dark-fill"></circle>
                    </g>
                </g>
            </g>
        </svg>
    )
}

// The grinning mouth: a rune ring that turns, glaring brows and fangs
function EvilEmblem() {
    return (
        <svg role="img" aria-label="The amulet's mouth, grinning with too many teeth" width="56" height="56" viewBox="0 0 56 56"
            className="amulet-emblem amulet-flicker">
            <circle cx="28" cy="28" r="26" className="amulet-evil-line" strokeWidth="2"></circle>
            <g className="amulet-turn">
                <circle cx="28" cy="28" r="22.5" className="amulet-evil-line" strokeWidth="1.2" strokeDasharray="1 3.2 4 3.2" opacity="0.7"></circle>
            </g>
            <g className="amulet-glare">
                <path d="M13.5 18.5 L25 23.6 L16 24.6 Z" className="amulet-evil-fill"></path>
                <path d="M42.5 18.5 L31 23.6 L40 24.6 Z" className="amulet-evil-fill"></path>
            </g>
            <g className="amulet-sneer">
                <path d="M10 28 Q28 34 46 28 Q28 54 10 28 Z" className="amulet-mouth" strokeWidth="1.6" strokeLinejoin="round"></path>
                <path d="M14.3 29.0 L15.5 32.0 L16.7 29.5 Z M18.2 29.8 L19.5 33.5 L20.8 30.2 Z M21.4 30.3 L23.0 37.2 L24.6 30.6 Z M25.7 30.7 L27.0 34.4 L28.3 30.7 Z M27.7 30.7 L29.0 34.4 L30.3 30.7 Z M31.4 30.6 L33.0 37.2 L34.6 30.3 Z M35.2 30.2 L36.5 33.5 L37.8 29.8 Z M39.3 29.5 L40.5 32.0 L41.7 29.0 Z M16.3 35.8 L17.5 34.4 L18.7 37.8 Z M19.8 38.6 L21.0 36.2 L22.2 40.0 Z M24.2 40.7 L25.5 37.7 L26.8 41.2 Z M29.2 41.2 L30.5 37.7 L31.8 40.7 Z M33.8 40.0 L35.0 36.2 L36.2 38.6 Z M37.3 37.8 L38.5 34.4 L39.7 35.8 Z" className="amulet-evil-fill"></path>
                <path d="M8 26.5 L10 28 M48 26.5 L46 28" className="amulet-evil-line" strokeWidth="1.6" strokeLinecap="round"></path>
            </g>
        </svg>
    )
}
