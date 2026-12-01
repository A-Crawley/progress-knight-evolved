// What the playthrough analysis reports (report.json is one Report). See
// analyse.ts for how it's worked out.
//
// Times: "minutes" are real minutes the recording covers. Progress is
// measured in active steps (game steps while the game moved: not paused, not
// dead; 20 a second at normal speed) and game days (the character's age in
// days), never raw steps, so pausing or leaving the game finished doesn't
// count as slow progress.

import type { NoteTag } from "../recording-types.ts"

export const REPORT_FORMAT = 1

// What the bot would have picked
export interface Picks {
    job: string
    skill: string
    property: string
    misc: string[]
}

export interface Minutes {
    // Shown, game running, life not over
    active: number
    // Page hidden (another tab, minimised)
    hidden: number
    // Shown, game paused
    paused: number
    // The life was over, waiting for a rebirth (dead time)
    dead: number
    // The recording itself was paused from the badge
    unrecorded: number
}

export interface Note {
    life: number
    // Real minutes since the recording started
    minute: number
    steps: number
    days: number
    tag: NoteTag | null
    text: string
}

export interface UnlockTime {
    name: string
    // Active steps since the life (or the recording) started
    steps: number
    days: number
}

export interface LifeReport {
    // 1-based within the recording
    life: number
    // The game's own count of this life, when a save or snapshot says
    gameLife: number | null
    // The recording started after this life did, or ended before it did
    partialStart: boolean
    partialEnd: boolean
    ended: "rebirthOne" | "rebirthTwo" | null
    commits: string[]
    minutes: Minutes
    activeSteps: number
    // The character's age in days when the life was last seen
    days: number
    decisions: number
    decisionsPerActiveMinute: number | null
    autoChanges: Record<string, number>
    unlocks: (UnlockTime & {firstEver: boolean})[]
    lifeOver: {steps: number, days: number} | null
    notes: Note[]
}

export type GapKind = "away" | "idle" | "browsing"

// A stretch of at least the gap length with no decisions
export interface Gap {
    life: number
    // Real minutes since the recording started
    startMinute: number
    minutes: number
    kind: GapKind
    // Shares of the gap's time, 0-1
    shares: {away: number, idle: number, browsing: number, paused: number, dead: number}
    // When the gap started
    automation: {autoPromote: boolean, autoLearn: boolean}
    autoChanges: number
    uiEvents: number
    // Interactivity dropped off: not away, and automation wasn't on or doing anything
    dropOff: boolean
    notes: Note[]
}

export interface ProgressRow {
    life: number
    name: string
    you: {steps: number, days: number} | null
    bot: {steps: number, days: number} | null
}

export type DecisionKind = "job" | "skill" | "property" | "misc"

export interface Disagreement {
    life: number
    minute: number
    kind: DecisionKind
    you: string
    bot: string
}

export interface AgreementCount {
    total: number
    agreed: number
}

export interface Agreement {
    // At each job, skill, property or misc choice, from the save just before it
    decisions: AgreementCount & {byKind: Record<DecisionKind, AgreementCount>, disagreements: Disagreement[]}
    // At each heartbeat, whether the bot would be doing what you were doing
    overTime: {heartbeats: number, byField: Record<DecisionKind, AgreementCount>, allFour: AgreementCount}
}

// One line of the condensed timeline: what happened, without heartbeats,
// tooltips or saves
export interface TimelineLine {
    // Real minutes since the recording started
    minute: number
    life: number
    // Years old
    age: number
    kind: "session" | "action" | "auto" | "unlock" | "lifeOver" | "note" | "attention" | "recording"
    text: string
}

export interface CommitGroup {
    commit: string
    dirty: boolean
    sessions: number
    minutes: Minutes
    decisions: number
    agreement: AgreementCount | null
}

export interface Report {
    format: number
    currentCommit: string | null
    warnings: string[]
    recording: {
        sessions: number
        events: number
        startedAt: string | null
        endedAt: string | null
        // Lines that couldn't be read, and why
        problems: string[]
    }
    totals: {minutes: Minutes, decisions: number, autoChanges: number, unlocks: number, notes: number}
    lives: LifeReport[]
    gaps: Gap[]
    notes: Note[]
    // Without a bot, null
    progress: ProgressRow[] | null
    agreement: Agreement | null
    commits: CommitGroup[]
    timeline: TimelineLine[]
}
