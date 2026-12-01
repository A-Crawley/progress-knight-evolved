# Progress Knight Evolved

A continuation of [Progress Knight](https://github.com/ihtasham42/progress-knight) by Ihtasham42.

**Play it here: https://a-crawley.github.io/progress-knight-evolved/**

Saves and export strings from the original game can be imported and are upgraded automatically.

### Development
The game is built with [Vite](https://vite.dev/). You need Node.js 22 or later.

- `npm install`: install the tools
- `npm run dev`: run the game locally with live reloading (open the address it prints)
- `npm test`: unit and component tests (Vitest, React Testing Library)
- `npm run test:e2e`: browser tests (Playwright); run `npx playwright install chromium` once first
- `npm run lint`: lint
- `npm run typecheck`: TypeScript type checking
- `npm run build`: build the site into `dist/`; `npm run preview` serves the build

#### Running the bot
`npm run bot -- [--lives 40] [--minutes 10] [--evil 500] [--out lives.jsonl]` plays a scripted good player (`tools/bot/strategy.ts`) from a new game, life after life, until the first limit is hit. It needs Node 23.6 or later.

- **Each life:** how it ended, evil held, lifespan and age reached, real time with and without time warping, the job worked and the best-paid unlocked job, the Arcane levels and every Dark magic skill above level 0. `--out` writes each life's full report as a line of JSON.
- **Milestones:** at the end, the first life to reach each amount of evil (1 to 10,000) and each age (70 to 500), with the real time up to the end of that life, or "not reached".

#### Recording a playthrough
`npm run dev:record` runs the game on http://localhost:5180/progress-knight-evolved/ and records how you play, so the play can be compared with the bot's. Only this command includes the recorder: `npm run dev`, the tests and the built site never do. It makes no network requests.

- **The indicator.** While recording, a magenta frame runs round the page, a **DEV · ● REC** badge sits in the bottom-right corner (above the tab bar on phones), and the tab's title starts with `[REC]`. Pausing the recording from the badge turns all three grey (`[REC ⏸]`). Reloading the page starts recording again.
- **Notes.** Press **M** (or Note in the badge's menu) to mark the moment: bored, confused, stuck, fun or waiting, with optional text. Enter saves, Escape cancels.
- **What's recorded.** Each of your actions with the save from just before it; what automation and bankruptcy change on their own, with the cause; unlocks; the end of each life; your notes; tab and tooltip use; when the page is hidden, unfocused or idle; and a heartbeat with a snapshot and a save every 30 seconds (every 5 minutes while hidden). Every event has the real time, the active steps (game steps while the game is moving, so not while paused or dead) and the character's age in days. Each session (page load) also records the commit and whether there were uncommitted changes. The event types are in `src/dev/recording-types.ts`.
- **Export.** Recordings are kept in the browser (IndexedDB) for that address. Export JSONL in the badge's menu downloads every session, one event per line; the badge reminds you once 3 hours have passed since the last export. Delete clears them.
- Hot reload is off in record mode: reload the page to pick up a code change.

#### Analysing a recording
`npm run analyse -- recording.jsonl` compares an exported recording with the bot (`tools/bot/strategy.ts`) and prints a summary. It writes `report.json` into a folder beside the recording (or `--out dir`).

- **Lives:** real minutes active, hidden, paused and dead (the life over, waiting for the rebirth), decisions per active minute, automatic changes, unlocks and notes.
- **Gaps:** every 2+ minutes without a decision, classed as away, idle or browsing. A gap counts as a *drop-off* only if you were there and automation was off and changed nothing.
- **Progress against the bot:** the bot plays from the recording's first save for as many lives, and each unlock's time is compared in active steps and game days.
- **Agreement with the bot:** from the save before each job, skill, property or misc choice, what the bot would have picked; and at each heartbeat, whether it would be doing what you were.
- Results are grouped by commit, with a warning when the recording was made on other code or with uncommitted changes.
- `--claude` also writes `digest.md`, a Markdown digest of at most about 15k tokens to paste into a Claude chat. `--no-bot` skips the bot; `--max-bot-steps N` cuts the bot's lives short.

Don't commit real recordings: the tests use a synthetic one, `test/fixtures/recording.jsonl` (see `test/helpers/recording-fixture.js`).

#### How it's organised
- `src/game/`: the game itself, in TypeScript, with no access to the page.
  - `data.ts`: every job, skill, item and unlock. The format is documented at the top of the file and typed in `types.ts`, so `npm run typecheck` catches a misspelt id, stat or requirement.
  - `state.ts`: the game state, one plain object.
  - `engine.ts` (with `rules.ts` and `classes.ts`): formulas, game steps, rebirths and automation.
  - `save.ts`: saving, loading, import/export and upgrading saves from older versions.
- `src/ui/`: the page, a React app. The game state stays outside React; `gameStore.ts` tells the components to render it again about 10 times a second and after every player action. Player actions go through `actions.ts`, which calls the engine's functions, and components never change the game state while rendering.
- `src/main.tsx`: starts the game, the page and the timers. `backgroundTimer.ts` keeps the game running in a background tab.
- `src/dev/`: the playthrough recorder, loaded only by `npm run dev:record`. It sees the game through `observeActions` (`src/ui/actions.ts`, where every player action goes) and `observeSteps` (`engine.ts`). `src/dev/analysis/` analyses recordings; it has no Node-only imports, but with a bot it loads saves into the one game state, so in a page it needs a worker or a page of its own.
- `tools/`: the bot (`npm run bot`) and the playthrough analysis command (`npm run analyse`).

#### Tests
- `test/*.test.js`: the game logic, saves and the page in jsdom. `golden-run.test.js` plays two whole lives and compares them with a recording (`test/fixtures/golden-run.json`), so any change to game balance fails it.
- `test/components/`: each React component, with React Testing Library.
- `test/types/`: typos in game data that `npm run typecheck` must reject.
- `test/e2e/`: Playwright. `page-text.spec.js` plays a scripted game and compares the page's text with a recording (`test/fixtures/page-text.json`); `built-site.spec.js` checks the production build.

CI runs lint, type checking, the unit and component tests, the build and the browser tests on every pull request.

Pushes to `main` are published to GitHub Pages automatically.

---

# Progress Knight

### Introduction
Progress Knight is a text-based incremental game, developed by Ihtasham42, which can be played on your browser.

### What is Progress Knight about?
Progress Knight is a life-sim incremental based in a fantasy/medieval setting, where you must progress through the career ladder and acquire new skills to become the ultimate being.

You first start off as a beggar, barely being able to feed yourself as the days go by. However, over the years you learn new skills and gain plenty of work experience to enter new high paying jobs while managing your living expenses...

Will you decide to take the easy route of doing simple commoner work? Or will you go through harsh training to climb the ranks within the military? Or maybe will you decide to study hard and enrol in a magic academy, learning life-impacting spells? Your career path is open-ended, the decision is up to you.

Eventually, your age will catch up to you. You will be given an option to prestige and gain xp multipliers (based on the performance of your current life) for your next life at the cost of losing all your levels and assets. Fear not though, as you will re-gain your levels much, much more quickly than in your previous life...

### Where can I play the original Progress Knight?
The original game can be played on the following sites:  
- [Github Pages](https://ihtasham42.github.io/progress-knight/)  
- [Armor Games](https://armorgames.com/progress-knight-game/19095)
- [Crazy Games](https://www.crazygames.com/game/progress-knight)
