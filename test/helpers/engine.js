// Loads only the game logic (data, state, rules, classes and engine) with no
// page: no document, no window, no timers. If any of these modules touched
// the page, loading or playing would throw.

import { vi } from "vitest"
import path from "node:path"
import { importModules, gameApi } from "./modules.js"

const DATA_MODULE = path.join(import.meta.dirname, "..", "..", "src/game/data.ts")
const ENGINE_MODULES = ["src/game/data.ts", "src/game/state.ts", "src/game/prestige.ts", "src/game/rules.ts", "src/game/classes.ts", "src/game/engine.ts"]

// options.offers: prestige shop offers to load in place of the game's own
// (test/fixtures/prestige-offers.json), so the shops can be tested before
// they have content
async function loadEngine(options = {}) {
    // In case a test in the same file loaded a page
    for (const name of ["window", "document", "localStorage", "location"]) delete globalThis[name]

    vi.resetModules()
    if (options.offers) {
        vi.doMock(DATA_MODULE, async importOriginal => ({...await importOriginal(), prestigeOffers: options.offers}))
    }
    let api
    try {
        api = gameApi(await importModules(ENGINE_MODULES))
    } finally {
        vi.doUnmock(DATA_MODULE)
    }

    // Start a new game the way the page does: build the state, then run
    // one game step.
    api.initGameData()
    api.update()

    return {
        api,
        get gameData() { return api.gameData },
        fastTicks(count) {
            for (let i = 0; i < count; i++) api.update()
        },
    }
}

export { loadEngine }
