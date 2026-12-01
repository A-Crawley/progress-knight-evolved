// The real bot (tools/bot/strategy.ts) as the analysis's Bot. Its strategy
// is the one `npm run bot` plays; nothing here changes it.

import { chooseJob, chooseSkill, playLife, shop } from "../../../tools/bot/strategy.ts"
import { currentPicks } from "./bot.ts"
import type { Bot } from "./bot.ts"

export const realBot: Bot = {
    choose() {
        // The order the bot uses on a step where it does both (see step())
        shop()
        chooseJob()
        chooseSkill()
        return currentPicks()
    },
    playLife(onStep, maxSteps) {
        playLife(maxSteps, onStep)
    },
}
