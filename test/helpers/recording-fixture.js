// Makes test/fixtures/recording.jsonl, the synthetic recording the analysis
// tests read. It plays the real game through the real recorder
// (src/dev/recorder.ts) on a made-up clock, so the events and saves are
// exactly what record mode writes. Regenerate it, after a change to what the
// recorder writes, with:
//   UPDATE_RECORDING=1 npx vitest run test/analysis.test.js
//
// The story, so the tests know what to expect:
// Session 1 (commit aaaa…, clean), life 1 from a new game:
//   0:00-2:00   playing; decisions every ~20 s, Farmer unlocks, auto-promote
//               moves to it, a "fun" note
//   2:00-8:00   page hidden for 6 minutes: an away gap (automation on)
//   8:00        back; auto-promote off; buys a Tent
//   8:00-11:30  shown, no input from 9:00: an idle gap with automation off
//   11:30       a decision (auto-learn off, which it already was)
//   11:30-14:30 browsing tabs and tooltips, deciding nothing: a browsing gap
//               with a "confused" note
//   14:30-15:30 paused for a minute
//   ~15:40      the life ends; 90 s of dead time; Touch the eye
// Session 2 (commit bbbb…, dirty), 10 minutes later, life 2:
//   playing with decisions; Farmer unlocks again (not first ever); a
//   "stuck" note; the recording paused for a minute and resumed

import { advanceGameTime, initGameData, update } from "../../src/game/engine.ts"
import { gameData } from "../../src/game/state.ts"
import { getLifespan } from "../../src/game/rules.ts"
import { selectProperty, selectTask, setAutoLearn, setAutoPromote, toggleMisc, togglePause, rebirthOne } from "../../src/ui/actions.ts"
import { Recorder, memoryMeta } from "../../src/dev/recorder.ts"
import { memoryStore, toJsonl } from "../../src/dev/storage.ts"

export const FIXTURE_COMMITS = {first: "a".repeat(40), second: "b".repeat(40)}
const START = Date.UTC(2026, 10, 20, 10, 0, 0)

export function makeRecording() {
    initGameData()
    update()
    const store = memoryStore()
    const meta = memoryMeta()
    let clock = START
    let recorder = null
    let hidden = false
    let lastBeat = clock

    // Real time passes and the game runs (as it does, hidden or not)
    function wait(ms) {
        const end = clock + ms
        while (clock < end) {
            const slice = Math.min(1000, end - clock)
            clock += slice
            advanceGameTime(slice)
            if (clock - lastBeat >= (hidden ? 5 * 60_000 : 30_000)) {
                recorder.heartbeat()
                lastBeat = clock
            }
        }
    }

    function session(commit, dirty) {
        recorder?.stop()
        recorder = new Recorder({store, meta, build: {commit, dirty}, now: () => clock})
        recorder.start()
        lastBeat = clock
    }

    // Session 1, life 1
    session(FIXTURE_COMMITS.first, false)
    wait(15_000)
    selectTask("Productivity")
    wait(20_000)
    setAutoPromote(true)
    wait(20_000)
    gameData.taskData["Beggar"].level = 10
    wait(5_000)
    recorder.note("fun", "first promotion")
    wait(15_000)
    selectTask("Concentration")
    wait(20_000)
    setAutoLearn(true)
    wait(25_000)

    recorder.attention("hidden")
    hidden = true
    wait(6 * 60_000)
    recorder.attention("visible")
    hidden = false

    setAutoPromote(false)
    setAutoLearn(false)
    selectProperty("Tent")
    wait(60_000)
    recorder.attention("idle")
    wait(150_000)
    recorder.attention("active")
    // Turning it off again (it already is) is still a decision; it ends the idle gap
    setAutoLearn(false)

    for (let i = 0; i < 6; i++) {
        recorder.ui({what: "tab", tab: i % 2 ? "jobs" : "skills"})
        wait(15_000)
        recorder.ui({what: "tooltip", target: "Farmer", ms: 1200})
        wait(15_000)
        if (i == 2) recorder.note("confused", "what does the Tent do?")
    }

    togglePause()
    wait(60_000)
    togglePause()
    wait(5_000)
    gameData.days = getLifespan() - 1
    wait(5_000)
    wait(90_000)
    rebirthOne()
    wait(2_000)
    recorder.stop()

    // Session 2, life 2
    clock += 10 * 60_000
    session(FIXTURE_COMMITS.second, true)
    wait(10_000)
    selectTask("Concentration")
    wait(20_000)
    toggleMisc("Book")
    wait(10_000)
    gameData.taskData["Beggar"].level = 10
    wait(5_000)
    selectTask("Farmer")
    wait(30_000)
    recorder.note("stuck", "")
    recorder.setRecording(false)
    wait(60_000)
    recorder.setRecording(true)
    wait(30_000)
    selectTask("Beggar")
    wait(10_000)
    recorder.stop()

    return toJsonl(store.events)
}
