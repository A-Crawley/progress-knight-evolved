// The Scriptorium tab: Insight coming in, then a section per branch with a
// row per study, whose bar is its button. Before the Arcane glimpse opens it,
// the tab is glimpsed and says what opens it.

import { useRef } from "react"
import type { CSSProperties } from "react"
import { studyBranches, namesById, trials } from "../game/data.ts"
import { gameData } from "../game/state.ts"
import { getGameSpeed } from "../game/rules.ts"
import { getInsightRate, getStudyDaysLeft, isUnlocked } from "../game/engine.ts"
import { canStartStudy, getActiveStudies, getBranchStudies, getFreeScribeCount, getMaxVolumes, getScribeCount, getStudy, getStudyCost,
    getStudyProgress, getVolumeMultiplier, getVolumes, isScriptoriumOpen, isStudyComplete, isStudyRequirementMet, meetsStudyRequirements } from "../game/scriptorium.ts"
import { getTrial, isTrialOpen } from "../game/trials.ts"
import type { StudyBranch, StudyDefinition, StudyRequirement, StudyReset } from "../game/types.ts"
import { startStudy, stopStudy } from "./actions.ts"
import { sameData, shallowEqual, useGameValue } from "./gameStore.ts"
import { useFillBar } from "./fillBar.ts"
import { classNames } from "./classNames.ts"
import { format, formatDuration } from "./format.ts"
import { tierNames } from "./vowText.ts"

// What each branch's studies are about
const branchNotes: Record<StudyBranch, string> = {
    annals: "Lifespan and time",
    ledgers: "Coins and items",
    martial: "Military and Combat",
    grimoires: "Magic, Dark magic and the Infernal arts",
    notes: "Quality of life",
}

// What each reset is called, and the unlock that glimpses its layer: a study
// waiting on a reset is only glimpsed once the player knows of that reset
const resetInfo: Record<StudyReset, {name: string, glimpse?: string}> = {
    rebirthOneCount: {name: "Touch the eye", glimpse: "rebirth_tab"},
    rebirthTwoCount: {name: "Embrace evil", glimpse: "dark_glimpse"},
    pactCount: {name: "Pact", glimpse: "infernal_glimpse"},
    unmakeCount: {name: "Unmake Time", glimpse: "hourwardens_glimpse"},
    apotheosisCount: {name: "Apotheosis"},
}

// The Arcane glimpse's skills and level (data.ts), which open the Scriptorium
const OPENING_SKILLS = ["concentration", "meditation"]
const OPENING_LEVEL = 100

const whole = (value: number) => Math.floor(value).toLocaleString("en")

function ordinal(n: number): string {
    const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"
    return n + suffix
}

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX"]

// "Water clock", or with volumes the one a scribe would study next, "Water clock III"
function studyTitle(study: StudyDefinition): string {
    if (getMaxVolumes(study) == 1) return study.name
    const volume = Math.min(getVolumes(study.id) + 1, getMaxVolumes(study))
    return study.name + " " + (ROMAN[volume - 1] ?? volume)
}

// What a study does: its description, and with volumes what each adds and
// what the volumes finished give now, "Lifespan ×1.05 a volume · ×1.1 now"
function effectText(study: StudyDefinition): string {
    if (getMaxVolumes(study) == 1) return study.description
    const volumes = getVolumes(study.id)
    const now = volumes > 0 ? " · ×" + Number(getVolumeMultiplier(study, volumes).toFixed(2)) + " now" : ""
    return study.description + " a volume" + now
}

const isRequirementMet = isStudyRequirementMet

// "Annals of the long-lived", "your 1st Pact", "keeping the vow of Ascetic
// II" or "keeping a vow"
function requirementText(requirement: StudyRequirement): string {
    if (requirement.study !== undefined) return getStudy(requirement.study)?.name ?? requirement.study
    if (requirement.trial !== undefined) {
        const tier = requirement.tiers > 1 ? " " + tierNames[requirement.tiers - 1] : ""
        return "keeping the vow of " + (getTrial(requirement.trial)?.name ?? requirement.trial) + tier
    }
    if (requirement.tiersKept !== undefined) return requirement.tiersKept == 1 ? "keeping a vow" : "keeping " + requirement.tiersKept + " vows"
    return "your " + ordinal(requirement.count) + " " + resetInfo[requirement.resets].name
}

// A study not yet open is glimpsed one step ahead: every requirement not met
// is a study that can be started, a reset whose layer has been glimpsed, or
// a Trial tier to keep while a Trial can be taken
function isGlimpsed(study: StudyDefinition): boolean {
    return study.requires.every(requirement => {
        if (isRequirementMet(requirement)) return true
        if (requirement.study !== undefined) {
            const needed = getStudy(requirement.study)
            return needed !== undefined && meetsStudyRequirements(needed)
        }
        // A Trial's study shows once the Trial can be taken
        if (requirement.trial !== undefined) {
            const trial = getTrial(requirement.trial)
            return trial !== undefined && isTrialOpen(trial)
        }
        if (requirement.tiersKept !== undefined) return trials.some(isTrialOpen)
        const glimpse = resetInfo[requirement.resets].glimpse
        return glimpse !== undefined && isUnlocked(glimpse)
    })
}

type StudyState = "studied" | "active" | "open" | "locked"

function getStudyState(study: StudyDefinition): StudyState | null {
    if (isStudyComplete(study)) return "studied"
    if (getActiveStudies().includes(study.id)) return "active"
    if (meetsStudyRequirements(study)) return "open"
    return isGlimpsed(study) ? "locked" : null
}

// The real time a study being worked on needs, at today's rate and game
// speed: "1h 05m", or "paused" while no Insight comes in
export function studyTimeLeft(id: string): string {
    const days = getStudyDaysLeft(id)
    const speed = getGameSpeed()
    if (!isFinite(days) || speed <= 0) return "paused"
    return formatDuration(days / speed)
}

export function ScriptoriumTab() {
    const open = useGameValue(isScriptoriumOpen)
    if (!open) return <ScriptoriumGlimpse />
    return (
        <div className="prestige scriptorium" style={{"--offer": "var(--pk-cat-scriptorium)"} as CSSProperties}>
            <header className="prestige-shop-head scriptorium-head">
                <div>
                    <h1 className="prestige-title">Scriptorium</h1>
                    <p className="amulet-subtitle">Your scribes copy tomes while you live. Nothing here is lost when you are reborn.</p>
                </div>
                <InsightPurse />
            </header>
            {(Object.keys(studyBranches) as StudyBranch[]).map(branch => <BranchSection key={branch} branch={branch} />)}
        </div>
    )
}

function getPurse() {
    const free = getFreeScribeCount()
    return {
        rate: format(Math.round(getInsightRate())),
        held: Math.floor(gameData.scriptorium.insight),
        scribes: getScribeCount(),
        free,
    }
}

function InsightPurse() {
    const {rate, held, scribes, free} = useGameValue(getPurse, shallowEqual)
    return (
        <div className="prestige-purse">
            <span id="insightRate" className="prestige-to-spend">+{rate} <span>Insight a day</span></span>
            <span className="prestige-note">
                {scribes == 1 ? (free ? "Your scribe is free" : "Your scribe is at work") : free + " of " + scribes + " scribes free"}
                {held > 0 && " · " + whole(held) + " Insight held"}
            </span>
        </div>
    )
}

function getBranch(branch: StudyBranch) {
    const all = getBranchStudies(branch)
    const rows = all.map(study => ({id: study.id, state: getStudyState(study)})).filter(row => row.state !== null)
    return {
        rows: rows as {id: string, state: StudyState}[],
        studied: all.filter(isStudyComplete).length,
        total: all.length,
        toFind: all.length - rows.length,
    }
}

function BranchSection({branch}: {branch: StudyBranch}) {
    const {rows, studied, total, toFind} = useGameValue(() => getBranch(branch), sameData)
    if (rows.length == 0) return null
    return (
        <section id={branch + "Branch"} className="prestige-shop">
            <div className="prestige-shop-head">
                <div>
                    <h2>{studyBranches[branch]}</h2>
                    <p className="prestige-note">{branchNotes[branch]}</p>
                </div>
                <span className="prestige-note">{studied} of {total} complete</span>
            </div>
            <div className="prestige-offers">
                {rows.map(({id, state}) => <StudyRow key={id} id={id} state={state} />)}
                {toFind > 0 && <p className="prestige-more">{toFind} more to find</p>}
            </div>
        </section>
    )
}

const LockIcon = () => (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>
)

function StudyRow({id, state}: {id: string, state: StudyState}) {
    // Rows only list studies the game has
    const study = getStudy(id) as StudyDefinition
    if (state == "locked") {
        const needs = study.requires.filter(requirement => !isRequirementMet(requirement)).map(requirementText)
        return (
            <div className="prestige-row prestige-locked">
                <span className="prestige-name"><LockIcon />{study.name}</span>
                <span className="prestige-effect">Opens after {needs.join(" and ")}</span>
                <span></span>
            </div>
        )
    }
    if (state == "studied") {
        return (
            <div className="prestige-row study-studied">
                <span className="prestige-name prestige-owned">
                    <svg role="img" aria-label="Studied" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg>
                    {study.name}
                </span>
                <span>{effectText(study)}</span>
                <span className="prestige-status">{getMaxVolumes(study) > 1 ? "All " + getMaxVolumes(study) + " volumes" : "Studied"}</span>
            </div>
        )
    }
    return <StudyBar study={study} active={state == "active"} />
}

function getBar(study: StudyDefinition, active: boolean) {
    const progress = getStudyProgress(study.id)
    const owesExtra = study.extraCost !== undefined && !(study.id in gameData.scriptorium.progress)
    const extra = study.extraCost
    return {
        title: studyTitle(study),
        effect: effectText(study),
        cost: getStudyCost(study),
        progress: Math.floor(progress),
        canStart: canStartStudy(study.id),
        noScribe: getFreeScribeCount() == 0,
        extraCost: owesExtra && extra ? whole(extra.amount) + " " + extra.currency : null,
        extraShort: owesExtra && extra && gameData[extra.currency] < extra.amount ? whole(extra.amount - gameData[extra.currency]) + " " + extra.currency : null,
        timeLeft: active ? studyTimeLeft(study.id) : null,
    }
}

function StudyBar({study, active}: {study: StudyDefinition, active: boolean}) {
    const bar = useGameValue(() => getBar(study, active), shallowEqual)
    const fill = useRef<HTMLSpanElement>(null)
    useFillBar(fill, () => getStudyProgress(study.id) / getStudyCost(study), bar.title + active)
    // Short amounts in the bar, "75.0k / 150.0k Insight", and in full on hover
    const extra = bar.extraCost ? " · " + bar.extraCost : ""
    const cost = format(bar.cost) + " Insight" + extra
    const status = active ? (bar.timeLeft == "paused" ? "Paused" : bar.timeLeft + " left")
        : bar.canStart ? "Ready"
        : bar.extraShort ? bar.extraShort + " more"
        : bar.noScribe ? "No free scribe" : ""
    return (
        <div className={classNames("prestige-row", active && "study-active")}>
            <button type="button" className="prestige-bar study-bar" disabled={!active && !bar.canStart}
                title={active ? "Stop studying " + bar.title + ". Its progress is kept." : bar.title + ": " + whole(bar.cost) + " Insight" + extra}
                onClick={() => active ? stopStudy(study.id) : startStudy(study.id)}>
                <span ref={fill} aria-hidden="true" className={classNames("study-fill", active && "current")}></span>
                <span className="prestige-bar-text">
                    <span className="study-name">{bar.title}</span>
                    {active || bar.progress > 0
                        ? <span className="prestige-price study-cost study-progress">{format(bar.progress)} / {cost}</span>
                        : <span className={classNames("study-cost", !bar.canStart && "prestige-price")}>{cost}</span>}
                </span>
            </button>
            <span>{bar.effect}</span>
            <span className={classNames("prestige-status", (active || bar.canStart) && "prestige-ready", status == "No free scribe" && "study-no-scribe")}>{status}</span>
        </div>
    )
}

function getGlimpse() {
    return OPENING_SKILLS.map(id => {
        const task = gameData.taskData[namesById[id]]
        return {name: task.name, level: Math.min(task.level, OPENING_LEVEL)}
    })
}

// Before the Scriptorium opens: what opens it, and how close it is
function ScriptoriumGlimpse() {
    const skills = useGameValue(getGlimpse, sameData)
    return (
        <div className="prestige scriptorium" style={{"--offer": "var(--pk-cat-scriptorium)"} as CSSProperties}>
            <section id="scriptoriumGlimpse" className="prestige-shop amulet-dim">
                <div className="prestige-shop-head">
                    <div>
                        <h1 className="prestige-title"><LockIcon /> Scriptorium</h1>
                        <p className="prestige-note">A library whose scribes keep working through every life. Nothing studied here is ever lost.</p>
                    </div>
                </div>
                {skills.map(({name, level}) => (
                    <div key={name} className="amulet-road">
                        <div className="amulet-road-line">
                            <span>{name}</span>
                            <span className="amulet-road-age"><strong>{level}</strong> / {OPENING_LEVEL}</span>
                        </div>
                        <div role="img" aria-label={name + ": level " + level + " of " + OPENING_LEVEL} className="amulet-track scriptorium-track">
                            <div style={{width: level / OPENING_LEVEL * 100 + "%"}}></div>
                        </div>
                    </div>
                ))}
                <p className="prestige-note">Opens when both reach level {OPENING_LEVEL}, at the Arcane glimpse.</p>
            </section>
        </div>
    )
}

