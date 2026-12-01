// Analyses a playthrough recording (GAME-113's JSONL export): how each life
// went, where the player stopped deciding things, how their progress
// compares with the bot's and how often they chose what the bot would have.
// The result is a Report (types.ts); summary.ts and digest.ts write it out.
//
// No Node-only imports, so the recording viewer can use it in a page. With a
// bot, it loads saves into the game state (see bot.ts).

import type { RecordedEvent } from "../recording-types.ts"
import type { Bot } from "./bot.ts"
import { readRecording } from "./read.ts"
import { retimeEraUnlocks } from "../eraUnlocks.ts"
import { buildTimeline, emptyMinutes, isDecision, segmentKind, MINUTE } from "./timeline.ts"
import { buildLives } from "./lives.ts"
import { buildGaps, GAP_MS } from "./gaps.ts"
import { measureAgreement } from "./agreement.ts"
import { compareProgress } from "./progress.ts"
import { buildTimelineLines } from "./timelineLines.ts"
import { REPORT_FORMAT } from "./types.ts"
import type { AgreementCount, CommitGroup, Minutes, Report } from "./types.ts"

export interface AnalyseOptions {
    // Without one, the report has no progress or agreement
    bot?: Bot | null
    // The commit of the code doing the analysis, to warn about recordings
    // made on other code
    currentCommit?: string | null
    gapMs?: number
    maxBotStepsPerLife?: number
}

function addMinutes(to: Minutes, from: Minutes): void {
    for (const key of Object.keys(to) as (keyof Minutes)[]) to[key] += from[key]
}

function addCount(to: AgreementCount, from: AgreementCount | undefined): void {
    if (!from) return
    to.total += from.total
    to.agreed += from.agreed
}

export function analyse(text: string, options: AnalyseOptions = {}): Report {
    const {events, problems} = readRecording(text)
    return analyseEvents(events, problems, options)
}

export function analyseEvents(events: RecordedEvent[], problems: string[], options: AnalyseOptions = {}): Report {
    const {bot = null, currentCommit = null, gapMs = GAP_MS} = options
    // Recordings made before the recorder knew about eras count era jobs
    // and items as unlocked before the player could see them
    events = retimeEraUnlocks(events)
    const timeline = buildTimeline(events)
    const lives = buildLives(timeline)
    const gaps = buildGaps(timeline, gapMs)
    const notes = lives.flatMap(life => life.notes)

    const sessions = events.filter(event => event.kind == "session")
    const measured = bot ? measureAgreement(timeline, bot) : null
    const progress = bot ? compareProgress(timeline, lives, bot, options.maxBotStepsPerLife) : null

    // Results by the commit each session was recorded on
    const groups = new Map<string, CommitGroup>()
    const commitOf = new Map<string, string>()
    for (const session of sessions) {
        commitOf.set(session.session, session.commit)
        const group = groups.get(session.commit) ?? {commit: session.commit, dirty: false, sessions: 0, minutes: emptyMinutes(), decisions: 0, agreement: measured ? {total: 0, agreed: 0} : null}
        group.sessions++
        group.dirty ||= session.dirty
        if (group.agreement) addCount(group.agreement, measured?.bySession.get(session.session))
        groups.set(session.commit, group)
    }
    const groupOf = (session: string) => groups.get(commitOf.get(session) ?? "")
    for (const segment of timeline.segments) {
        const kind = segmentKind(segment)
        const group = groupOf(segment.session)
        if (kind && group) group.minutes[kind] += (segment.end - segment.start) / MINUTE
    }
    for (const event of events) {
        const group = groupOf(event.session)
        if (group && isDecision(event)) group.decisions++
    }

    const warnings: string[] = []
    if (problems.length) warnings.push(problems.length + " line(s) of the recording couldn't be read and were skipped.")
    if (!sessions.length && events.length) warnings.push("The recording has no session headers, so its commit is unknown.")
    if (currentCommit) {
        const others = [...groups.keys()].filter(commit => commit != currentCommit)
        if (others.length) {
            warnings.push("Recorded on other code than the code analysing it (" + currentCommit.slice(0, 7) + "): "
                + others.map(commit => commit.slice(0, 7)).join(", ") + ". The bot's choices and unlock times may not match the game as it was played.")
        }
    }
    const dirty = [...groups.values()].filter(group => group.dirty)
    if (dirty.length) warnings.push("Recorded with uncommitted changes on " + dirty.map(group => group.commit.slice(0, 7)).join(", ") + ".")

    const totals = {minutes: emptyMinutes(), decisions: 0, autoChanges: 0, unlocks: 0, notes: notes.length}
    for (const life of lives) {
        addMinutes(totals.minutes, life.minutes)
        totals.decisions += life.decisions
        totals.autoChanges += Object.values(life.autoChanges).reduce((a, b) => a + b, 0)
        totals.unlocks += life.unlocks.length
    }

    return {
        format: REPORT_FORMAT,
        currentCommit,
        warnings,
        recording: {
            sessions: sessions.length,
            events: events.length,
            startedAt: events.length ? new Date(timeline.start).toISOString() : null,
            endedAt: events.length ? new Date(timeline.end).toISOString() : null,
            problems,
        },
        totals,
        lives,
        gaps,
        notes,
        progress,
        agreement: measured?.agreement ?? null,
        commits: [...groups.values()],
        timeline: buildTimelineLines(timeline),
    }
}
