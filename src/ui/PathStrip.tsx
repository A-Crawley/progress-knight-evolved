// The Path, in both headers: the reset the player is working toward and how
// far each of its gates is, and, once a reset is ready, a gold button to the
// Amulet. Under a vow the vow banner takes its place.

import { Fragment } from "react"
import { gameData } from "../game/state.ts"
import { sameData, useGameValue } from "./gameStore.ts"
import { classNames } from "./classNames.ts"
import { getGate, getPath } from "./path.ts"
import type { Gate } from "./path.ts"

// Whole numbers in full, "2,500", as the Amulet's cards show them
function format(value: number): string {
    return Math.floor(value).toLocaleString("en")
}

// Everything the strip shows, or null when it shows nothing
function getView() {
    if (gameData.vow) return null
    const {ready, next} = getPath()
    if (!ready && !next) return null
    return {
        ready: ready && {name: ready.name, reward: ready.reward?.() ?? null},
        next: next && {name: next.name, gates: next.gates.map(getGate)},
    }
}

// ids: the tablet header's strip has ids for tests; the phone's doesn't.
// onOpenAmulet: opens the Amulet tab.
export function PathStrip({ids, onOpenAmulet}: {ids: boolean, onOpenAmulet: () => void}) {
    const view = useGameValue(getView, sameData)
    if (!view) return null
    const {ready, next} = view
    const readyText = ready && <><b>{ready.name}</b> is ready{ready.reward && <> · <span className="path-reward">{ready.reward}</span></>}</>
    // Only a ready reset: the whole strip is the gold button
    if (ready && !next) {
        return (
            <button type="button" className="path-strip path-strip-ready" id={ids ? "pathStrip" : undefined} onClick={onOpenAmulet}>
                <span className="path-text">{readyText}</span>
                <ArrowIcon />
            </button>
        )
    }
    return (
        <div className="path-strip" id={ids ? "pathStrip" : undefined}>
            {next && (
                <span className="path-text">
                    <span className="path-kicker">Next</span>
                    {" "}
                    <b>{next.name}</b>
                    {next.gates.map(gate => <Fragment key={gate.kind}>{" "}<GateChip gate={gate} /></Fragment>)}
                </span>
            )}
            {" "}
            {ready && (
                <button type="button" className="path-ready" onClick={onOpenAmulet}>
                    <span>{readyText}</span>
                    <ArrowIcon />
                </button>
            )}
        </div>
    )
}

function GateChip({gate}: {gate: Gate}) {
    return (
        <span className={classNames("path-gate", gate.met && "met", gate.kind == "evil" && "path-gate-evil")}>
            <span className="path-gate-label">{gate.label}</span>
            {" "}
            <strong>{format(gate.have)} / {format(gate.need)}</strong>
            {gate.met && <> <span aria-label="reached">✓</span></>}
        </span>
    )
}

function ArrowIcon() {
    return (
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
    )
}
