// The bot the analysis compares the player with. It's passed in, so tests
// can use a fake one whose choices don't move with game balance; the real
// one (tools/bot/strategy.ts) is in realBot.ts.
//
// Both act on the one game state (state.ts): the analysis loads saves into
// it and lets the bot play from them, so it replaces any game being played.
// In a page that's playing (the viewer, stage 3), run the analysis in a
// worker or a page of its own.

import { gameData } from "../../game/state.ts"
import type { Picks } from "./types.ts"

export interface Bot {
    // What the bot would pick in the game as it is now. It may change the
    // game (the analysis loads a save before each call).
    choose(): Picks
    // Plays the life being lived to its end and ends it, calling onStep
    // after every step. Stops after maxSteps if the life lasts that long.
    playLife(onStep: () => void, maxSteps: number): void
}

// The player's (or bot's) picks in the game as it is now
export function currentPicks(): Picks {
    return {
        job: gameData.currentJob.name,
        skill: gameData.currentSkill.name,
        property: gameData.currentProperty.name,
        misc: gameData.currentMisc.map(item => item.name).sort(),
    }
}
